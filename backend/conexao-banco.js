// ====================================================================
// WIME - Conexão com o Banco de Dados (MySQL / Aiven defaultdb + Fallback Local)
// ====================================================================
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const fs = require("fs");
const mysql = require("mysql2/promise");

const SCHEMA_PATH = path.join(__dirname, "banco-dados-mysql.sql");
const SQLITE_FILE = process.env.SQLITE_FILE || path.join(__dirname, "data", "wime_local.sqlite");

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "defaultdb",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
  ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {})
};

const CLIENT = (process.env.DB_CLIENT || "mysql").toLowerCase();
const FALLBACK_ENABLED = process.env.DB_FALLBACK_SQLITE !== "false";
const RETRIES = Math.max(1, Number(process.env.DB_CONNECT_RETRIES) || 2);

let pool = null;
let initPromise = null;
let dbInfo = { client: null, detail: null };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readSchema() {
  return fs.readFileSync(SCHEMA_PATH, "utf8");
}

// Garante que bancos MySQL já existentes (como defaultdb no Aiven) recebam colunas novas sem erro
async function ensureMysqlColumns(connPool) {
  async function getCols(table) {
    const [rows] = await connPool.query(`SHOW COLUMNS FROM \`${table}\``);
    return new Set(rows.map((r) => r.Field.toUpperCase()));
  }

  try {
    // 1. Garante tabela JOGOS e modalidades básicas
    await connPool.query(`
      CREATE TABLE IF NOT EXISTS JOGOS (
        ID_JOGO INT AUTO_INCREMENT PRIMARY KEY,
        NOME_JOGO VARCHAR(100) NOT NULL,
        CATEGORIA VARCHAR(50) NOT NULL,
        DESCRICAO TEXT,
        QTD_MAX_PADRAO INT DEFAULT 10
      )
    `);
    await connPool.query(`
      INSERT IGNORE INTO JOGOS (ID_JOGO, NOME_JOGO, CATEGORIA, DESCRICAO, QTD_MAX_PADRAO) VALUES
      (1, 'Futebol', 'Coletivo', 'Futebol society e campo para equipes amadoras', 10),
      (2, 'Vôlei', 'Coletivo', 'Vôlei de quadra e areia', 12),
      (3, 'Basquete', 'Coletivo', 'Basquete 3x3 e quadra inteira', 6),
      (4, 'Xadrez', 'Individual/Mesa', 'Jogos de tabuleiro tático e partidas rápidas', 2),
      (5, 'Tênis', 'Individual/Duplas', 'Tênis de quadra rápida e saibro', 4)
    `);

    // 2. Garante colunas novas em USUARIO
    const userCols = await getCols("USUARIO");
    if (!userCols.has("PREFERENCIA_GENERO")) {
      await connPool.query("ALTER TABLE USUARIO ADD COLUMN PREFERENCIA_GENERO VARCHAR(20) DEFAULT 'Misto'");
    }
    if (!userCols.has("EH_CRIADOR")) {
      await connPool.query("ALTER TABLE USUARIO ADD COLUMN EH_CRIADOR BOOLEAN DEFAULT FALSE");
    }
    if (!userCols.has("EH_JOGADOR")) {
      await connPool.query("ALTER TABLE USUARIO ADD COLUMN EH_JOGADOR BOOLEAN DEFAULT TRUE");
    }

    // 3. Garante colunas novas em PARTIDA (compatibilidade com tabelas antigas do defaultdb)
    const matchCols = await getCols("PARTIDA");
    if (!matchCols.has("HORARIO")) {
      await connPool.query("ALTER TABLE PARTIDA ADD COLUMN HORARIO VARCHAR(20) NOT NULL DEFAULT 'A definir'");
      if (matchCols.has("HORA_PARTIDA")) {
        await connPool.query("UPDATE PARTIDA SET HORARIO = COALESCE(HORA_PARTIDA, 'A definir') WHERE HORARIO = 'A definir'");
      }
    }
    if (!matchCols.has("MAX_JOGADORES")) {
      await connPool.query("ALTER TABLE PARTIDA ADD COLUMN MAX_JOGADORES INT NOT NULL DEFAULT 10");
      if (matchCols.has("MAX_VAGAS")) {
        await connPool.query("UPDATE PARTIDA SET MAX_JOGADORES = COALESCE(MAX_VAGAS, 10)");
      }
    }
    if (!matchCols.has("ID_JOGO")) {
      await connPool.query("ALTER TABLE PARTIDA ADD COLUMN ID_JOGO INT NULL DEFAULT 1");
    }
    if (!matchCols.has("CATEGORIA_GENERO")) {
      await connPool.query("ALTER TABLE PARTIDA ADD COLUMN CATEGORIA_GENERO VARCHAR(20) DEFAULT 'Misto'");
    }
    // Se existirem colunas legadas sem valor padrão, torna-as opcionais para não travar novos INSERTs
    if (matchCols.has("ESPORTE")) {
      await connPool.query("ALTER TABLE PARTIDA MODIFY COLUMN ESPORTE VARCHAR(50) NULL DEFAULT 'Esporte'").catch(() => {});
    }
    if (matchCols.has("HORA_PARTIDA")) {
      await connPool.query("ALTER TABLE PARTIDA MODIFY COLUMN HORA_PARTIDA VARCHAR(20) NULL DEFAULT 'A definir'").catch(() => {});
    }
    if (matchCols.has("MAX_VAGAS")) {
      await connPool.query("ALTER TABLE PARTIDA MODIFY COLUMN MAX_VAGAS INT NULL DEFAULT 10").catch(() => {});
    }
  } catch (err) {
    console.warn("Aviso ao verificar colunas extras:", err.message);
  }
}

async function initMysql() {
  let lastErr = null;

  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const bootstrap = await mysql.createConnection({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        connectTimeout: dbConfig.connectTimeout,
        multipleStatements: true,
        ...(dbConfig.ssl ? { ssl: dbConfig.ssl } : {})
      });

      try {
        const sql = readSchema().replace(/\bdefaultdb\b/g, dbConfig.database);
        await bootstrap.query(sql);
      } catch (schemaErr) {
        console.warn("Aviso ao aplicar banco-dados-mysql.sql:", schemaErr.message);
      } finally {
        await bootstrap.end();
      }

      const created = mysql.createPool(dbConfig);
      await created.query("SELECT 1");
      await ensureMysqlColumns(created);
      dbInfo = { client: "mysql", detail: `${dbConfig.database} em ${dbConfig.host}:${dbConfig.port}` };
      console.log(`✅ Conectado ao MySQL (${dbInfo.detail}).`);
      return created;
    } catch (err) {
      lastErr = err;
      console.warn(`Tentativa ${attempt}/${RETRIES} de conectar ao MySQL falhou: ${err.code || ""} ${err.message}`);
      if (attempt < RETRIES) await sleep(3000);
    }
  }
  throw lastErr;
}

function mysqlSchemaToSqlite(sql) {
  return sql
    .replace(/--.*$/gm, "")
    .replace(/CREATE\s+DATABASE[^;]*;/gi, "")
    .replace(/^\s*USE\s+[^;]*;/gim, "")
    .replace(/^\s*SELECT\s+\*\s+FROM[^;]*;/gim, "")
    .replace(/INT\s+AUTO_INCREMENT\s+PRIMARY\s+KEY/gi, "INTEGER PRIMARY KEY AUTOINCREMENT")
    .replace(/INSERT\s+IGNORE/gi, "INSERT OR IGNORE");
}

function adaptQuery(sql) {
  return sql.replace(/INSERT\s+IGNORE/gi, "INSERT OR IGNORE");
}

function normalizeParam(v) {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof Date) return v.toISOString().slice(0, 19).replace("T", " ");
  if (v !== null && typeof v === "object") return JSON.stringify(v);
  return v;
}

async function initSqlite() {
  const initSqlJs = require("sql.js");
  const SQL = await initSqlJs();

  fs.mkdirSync(path.dirname(SQLITE_FILE), { recursive: true });
  const db = fs.existsSync(SQLITE_FILE)
    ? new SQL.Database(fs.readFileSync(SQLITE_FILE))
    : new SQL.Database();

  db.run("PRAGMA foreign_keys = ON;");
  db.exec(mysqlSchemaToSqlite(readSchema()));

  let saveTimer = null;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        fs.writeFileSync(SQLITE_FILE, Buffer.from(db.export()));
        db.run("PRAGMA foreign_keys = ON;");
      } catch (e) {
        console.warn("Aviso ao salvar banco local:", e.message);
      }
    }, 150);
  }
  persist();

  function run(sql, params = []) {
    const text = adaptQuery(sql).trim();
    const values = params.map(normalizeParam);
    try {
      if (/^(SELECT|WITH|PRAGMA)\b/i.test(text)) {
        const stmt = db.prepare(text);
        stmt.bind(values);
        const rows = [];
        while (stmt.step()) rows.push(stmt.getAsObject());
        stmt.free();
        return [rows, []];
      }
      db.run(text, values);
      const affectedRows = db.getRowsModified();
      const idRes = db.exec("SELECT last_insert_rowid() AS id");
      const insertId = idRes.length ? Number(idRes[0].values[0][0]) : 0;
      persist();
      return [{ insertId, affectedRows }, []];
    } catch (err) {
      if (/UNIQUE constraint failed|PRIMARY KEY/i.test(err.message)) err.code = "ER_DUP_ENTRY";
      throw err;
    }
  }

  dbInfo = { client: "sqlite", detail: SQLITE_FILE };
  console.log(`✅ Usando banco embutido local (${SQLITE_FILE}).`);

  return {
    execute: async (sql, params) => run(sql, params),
    query: async (sql, params) => run(sql, params),
    end: async () => {}
  };
}

async function initDatabase() {
  if (pool) return pool;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      if (CLIENT === "sqlite") {
        pool = await initSqlite();
        return pool;
      }

      try {
        pool = await initMysql();
      } catch (err) {
        if (!FALLBACK_ENABLED) throw err;
        console.warn("⚠️  Não foi possível conectar ao MySQL. Usando banco embutido local:", err.message);
        pool = await initSqlite();
      }
      return pool;
    } catch (err) {
      initPromise = null;
      console.error("Erro ao iniciar o banco de dados:", err.message);
      throw err;
    }
  })();

  return initPromise;
}

module.exports = { initDatabase, getPool: () => pool, getDbInfo: () => dbInfo };
