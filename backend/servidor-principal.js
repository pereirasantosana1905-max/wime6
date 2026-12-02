const path = require("path");
// Carrega o .env da pasta "back end", não importa de onde o comando foi executado
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { initDatabase, getDbInfo } = require("./conexao-banco");
const { vapidKeys, notifyMatchParticipants, startOneHourReminderJob } = require("./servico-notificacoes-push");

const app = express();

// Encaminha erros de rotas async para o tratador de erros, em vez de derrubar o servidor
for (const method of ["get", "post", "put", "patch", "delete"]) {
  const original = app[method].bind(app);
  app[method] = (route, ...handlers) => {
    if (handlers.length === 0) return original(route); // app.get("config")
    const wrapped = handlers.map((h) =>
      typeof h === "function" && h.length < 4
        ? (req, res, next) => {
            try {
              const out = h(req, res, next);
              if (out && typeof out.catch === "function") out.catch(next);
            } catch (e) {
              next(e);
            }
          }
        : h
    );
    return original(route, ...wrapped);
  };
}
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "wime_super_secret_key_2026";

app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "../frontend"), { index: false }));
app.use(express.static(path.join(__dirname, "../frontend/html"), { index: false }));

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function optionalAuth(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  const token = authHeader.split(" ")[1];
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: "Token não fornecido." });

  const token = authHeader.split(" ")[1];
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Token inválido ou expirado." });
  }
}

// Helpers para adaptar API SQLite -> MySQL2
async function dbGet(pool, sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows[0];
}

async function dbAll(pool, sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function dbRun(pool, sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return { lastID: result.insertId, affectedRows: result.affectedRows };
}

async function createNotification(pool, userId, matchId, titulo, mensagem) {
  try {
    await dbRun(
      pool,
      "INSERT INTO NOTIFICACAO (ID_USUARIO, ID_PARTIDA, TITULO, MENSAGEM) VALUES (?, ?, ?, ?)",
      [userId, matchId || null, titulo, mensagem]
    );
  } catch (err) {
    console.warn("Aviso ao salvar notificação:", err.message);
  }
}

async function notifyMatchInApp(pool, matchId, excludeUserId, titulo, mensagem) {
  try {
    const members = await dbAll(
      pool,
      "SELECT ID_USUARIO FROM PARTICIPA WHERE ID_PARTIDA = ? AND (? IS NULL OR ID_USUARIO != ?)",
      [matchId, excludeUserId, excludeUserId]
    );
    for (const m of members) {
      await createNotification(pool, m.ID_USUARIO, matchId, titulo, mensagem);
    }
  } catch (err) {
    console.warn("Aviso ao notificar membros:", err.message);
  }
}

let pool = null;

app.use("/api", async (req, res, next) => {
  try {
    if (!pool) {
      pool = await initDatabase();
    }
    next();
  } catch (err) {
    res.status(500).json({ error: "Erro ao conectar ao banco de dados MySQL." });
  }
});

  // ==========================================
  // 1. AUTENTICAÇÃO E PERFIL (USUARIO / JOGADOR)
  // ==========================================

  app.post("/api/auth/register", async (req, res) => {
    const {
      nome,
      email,
      senha,
      endereco = "",
      esporte = "Futebol",
      idade = null,
      foto = "",
      nivel = "Intermediário",
      preferencia_genero = "Misto"
    } = req.body;
    if (!nome || !email || !senha) {
      return res.status(400).json({ error: "Nome, e-mail e senha são obrigatórios." });
    }

    try {
      const hash = await bcrypt.hash(senha, 10);
      const esporteStr = Array.isArray(esporte) ? esporte.join(", ") : esporte;
      const generoValido = ["Misto", "Mulher", "Homem"].includes(preferencia_genero) ? preferencia_genero : "Misto";

      const result = await dbRun(
        pool,
        `INSERT INTO USUARIO (NOME, EMAIL, SENHA_HASH, ENDERECO, ESPORTE, IDADE, FOTO, NIVEL, PREFERENCIA_GENERO)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [nome, email, hash, endereco, esporteStr, idade, foto, nivel, generoValido]
      );

      // Todo usuário cadastrado também é habilitado na especialização JOGADOR
      await dbRun(pool, "INSERT IGNORE INTO JOGADOR (ID_USUARIO) VALUES (?)", [result.lastID]);

      const user = await dbGet(
        pool,
        "SELECT ID_USUARIO, NOME, EMAIL, ENDERECO, ESPORTE, IDADE, FOTO, NIVEL, PREFERENCIA_GENERO FROM USUARIO WHERE ID_USUARIO = ?",
        [result.lastID]
      );
      const token = jwt.sign({ id: user.ID_USUARIO, email: user.EMAIL }, JWT_SECRET, { expiresIn: "7d" });

      res.status(201).json({ token, user });
    } catch (err) {
      if (err && err.code === "ER_DUP_ENTRY") {
        return res.status(400).json({ error: "E-mail já cadastrado." });
      }
      console.error("Erro no registro:", err);
      res.status(500).json({ error: "Erro ao criar conta no banco de dados." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, senha } = req.body;
    const user = await dbGet(pool, "SELECT * FROM USUARIO WHERE EMAIL = ?", [email]);
    if (!user || !user.SENHA_HASH || !(await bcrypt.compare(senha, user.SENHA_HASH))) {
      return res.status(401).json({ error: "E-mail ou senha incorretos." });
    }

    const token = jwt.sign({ id: user.ID_USUARIO, email: user.EMAIL }, JWT_SECRET, { expiresIn: "7d" });
    res.json({
      token,
      user: {
        ID_USUARIO: user.ID_USUARIO,
        NOME: user.NOME,
        EMAIL: user.EMAIL,
        ENDERECO: user.ENDERECO,
        ESPORTE: user.ESPORTE,
        IDADE: user.IDADE,
        FOTO: user.FOTO,
        NIVEL: user.NIVEL,
        PREFERENCIA_GENERO: user.PREFERENCIA_GENERO || "Misto"
      }
    });
  });

  app.post("/api/auth/oauth", async (req, res) => {
    const { provider, email, nome, foto = "" } = req.body;
    if (!provider || !email) {
      return res.status(400).json({ error: "Dados do provedor OAuth incompletos." });
    }

    let user = await dbGet(pool, "SELECT * FROM USUARIO WHERE EMAIL = ?", [email]);
    if (!user) {
      const result = await dbRun(
        pool,
        "INSERT INTO USUARIO (NOME, EMAIL, OAUTH_PROVIDER, ESPORTE, FOTO) VALUES (?, ?, ?, 'Futebol', ?)",
        [nome || `Usuário ${provider}`, email, provider, foto]
      );
      await dbRun(pool, "INSERT INTO JOGADOR (ID_USUARIO) VALUES (?)", [result.lastID]);
      user = await dbGet(pool, "SELECT * FROM USUARIO WHERE ID_USUARIO = ?", [result.lastID]);
    }

    const token = jwt.sign({ id: user.ID_USUARIO, email: user.EMAIL }, JWT_SECRET, { expiresIn: "7d" });
    res.json({ token, user });
  });

  app.get("/api/auth/me", authMiddleware, async (req, res) => {
    const user = await dbGet(
      pool,
      "SELECT ID_USUARIO, NOME, EMAIL, ENDERECO, ESPORTE, IDADE, FOTO, NIVEL, PREFERENCIA_GENERO, NOTIFICACOES FROM USUARIO WHERE ID_USUARIO = ?",
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: "Usuário não encontrado." });
    res.json(user);
  });

  app.get("/api/users/:id", async (req, res) => {
    const user = await dbGet(
      pool,
      "SELECT ID_USUARIO, NOME, ENDERECO, ESPORTE, IDADE, FOTO, NIVEL, PREFERENCIA_GENERO FROM USUARIO WHERE ID_USUARIO = ?",
      [req.params.id]
    );
    if (!user) return res.status(404).json({ error: "Jogador não encontrado." });

    const stats = await dbGet(pool, "SELECT COUNT(*) as partidas FROM PARTICIPA WHERE ID_USUARIO = ?", [user.ID_USUARIO]);
    user.PARTIDAS_JOGADAS = stats.partidas;
    res.json(user);
  });

  app.put("/api/users/me", authMiddleware, async (req, res) => {
    const {
      nome,
      email,
      endereco = "",
      esporte,
      idade = null,
      foto = "",
      nivel,
      preferencia_genero = "Misto",
      notificacoes = "todas"
    } = req.body;
    const esporteStr = Array.isArray(esporte) ? esporte.join(", ") : esporte;
    const generoValido = ["Misto", "Mulher", "Homem"].includes(preferencia_genero) ? preferencia_genero : "Misto";

    await dbRun(
      pool,
      `UPDATE USUARIO
       SET NOME = ?, EMAIL = ?, ENDERECO = ?, ESPORTE = ?, IDADE = ?, FOTO = ?, NIVEL = ?, PREFERENCIA_GENERO = ?, NOTIFICACOES = ?
       WHERE ID_USUARIO = ?`,
      [nome, email, endereco, esporteStr, idade, foto, nivel, generoValido, notificacoes, req.user.id]
    );

    const updated = await dbGet(
      pool,
      "SELECT ID_USUARIO, NOME, EMAIL, ENDERECO, ESPORTE, IDADE, FOTO, NIVEL, PREFERENCIA_GENERO, NOTIFICACOES FROM USUARIO WHERE ID_USUARIO = ?",
      [req.user.id]
    );
    res.json(updated);
  });

  app.delete("/api/users/me", authMiddleware, async (req, res) => {
    await dbRun(pool, "DELETE FROM USUARIO WHERE ID_USUARIO = ?", [req.user.id]);
    res.json({ message: "Conta e dados pessoais apagados permanentemente." });
  });

  // ==========================================
  // 2. PARTIDAS, LOCAIS E PARTICIPAÇÕES
  // ==========================================

  app.get("/api/matches", async (req, res) => {
    const { sport, tipo = "todos", genero = "todos", radius = 15, dateFilter, lat = -25.4284, lng = -49.2733, q = "" } = req.query;
    const currentUser = optionalAuth(req);

    const rows = await dbAll(pool, `
      SELECT p.*,
             COALESCE(p.HORARIO, 'A definir') AS HORA_PARTIDA,
             COALESCE(p.MAX_JOGADORES, 10) AS MAX_VAGAS,
             COALESCE(j.NOME_JOGO, 'Esporte') AS ESPORTE,
             l.NOME AS LOCAL_NOME, l.ENDERECO AS LOCAL_ENDERECO, l.LATITUDE, l.LONGITUDE,
             u.NOME AS ORGANIZADOR_NOME,
             (SELECT COUNT(*) FROM PARTICIPA pt WHERE pt.ID_PARTIDA = p.ID_PARTIDA) AS JOGADORES_ATUAIS
      FROM PARTIDA p
      JOIN LOCAL l ON l.ID_LOCAL = p.ID_LOCAL
      LEFT JOIN JOGOS j ON j.ID_JOGO = p.ID_JOGO
      JOIN CRIA c ON c.ID_PARTIDA = p.ID_PARTIDA
      JOIN USUARIO u ON u.ID_USUARIO = c.ID_USUARIO
      WHERE p.STATUS = 'ativa' AND p.VISIBILIDADE = 'publica'
      ORDER BY p.ID_PARTIDA DESC
    `);

    let joinedIds = new Set();
    if (currentUser) {
      const joinedRows = await dbAll(pool, "SELECT ID_PARTIDA FROM PARTICIPA WHERE ID_USUARIO = ?", [currentUser.id]);
      joinedIds = new Set(joinedRows.map((r) => Number(r.ID_PARTIDA)));
    }

    const todayStr = new Date().toISOString().split("T")[0];

    const filtered = rows
      .map((m) => {
        const distance = Number(calculateDistanceKm(Number(lat), Number(lng), m.LATITUDE, m.LONGITUDE).toFixed(1));
        return {
          ...m,
          TIPO: m.TIPO || "partida",
          CATEGORIA_GENERO: m.CATEGORIA_GENERO || "Misto",
          DISTANCIA_KM: distance,
          VAGAS_DISPONIVEIS: Math.max(0, m.MAX_VAGAS - m.JOGADORES_ATUAIS),
          JA_PARTICIPA: joinedIds.has(Number(m.ID_PARTIDA))
        };
      })
      .filter((m) => {
        const matchRadius = m.DISTANCIA_KM <= Number(radius);
        const matchSport = !sport || sport === "todos" || m.ESPORTE.toLowerCase() === sport.toLowerCase();
        const matchTipo = !tipo || tipo === "todos" || (m.TIPO || "partida") === tipo;
        const matchGenero = !genero || genero === "todos" || (m.CATEGORIA_GENERO || "Misto").toLowerCase() === genero.toLowerCase();
        const matchQuery = !q || `${m.TITULO} ${m.LOCAL_NOME} ${m.ESPORTE} ${m.CATEGORIA_GENERO || ""}`.toLowerCase().includes(q.toLowerCase());

        let matchDate = true;
        if (dateFilter === "hoje") {
          matchDate = m.DATA_PARTIDA === todayStr;
        } else if (dateFilter === "fimdesemana") {
          if (!m.DATA_PARTIDA || m.DATA_PARTIDA === "A definir") {
            matchDate = false;
          } else {
            const day = new Date(`${m.DATA_PARTIDA}T12:00:00`).getDay();
            matchDate = day === 0 || day === 6;
          }
        } else if (dateFilter === "adefinir") {
          matchDate = m.DATA_PARTIDA === "A definir" || m.TIPO === "grupo";
        }

        return matchRadius && matchSport && matchTipo && matchGenero && matchQuery && matchDate;
      });

    res.json(filtered);
  });

  app.get("/api/matches/pending-validation", authMiddleware, async (req, res) => {
    const todayStr = new Date().toISOString().split("T")[0];
    const pending = await dbGet(
      pool,
      `SELECT p.ID_PARTIDA, p.TITULO, p.DATA_PARTIDA, p.HORARIO AS HORA_PARTIDA, l.NOME AS LOCAL_NOME
       FROM PARTIDA p
       JOIN LOCAL l ON l.ID_LOCAL = p.ID_LOCAL
       JOIN PARTICIPA pt ON pt.ID_PARTIDA = p.ID_PARTIDA
       LEFT JOIN VALIDACAO_PARTIDA vp ON vp.ID_PARTIDA = p.ID_PARTIDA AND vp.ID_USUARIO = ?
       WHERE pt.ID_USUARIO = ?
         AND p.STATUS = 'ativa'
         AND p.DATA_PARTIDA <> 'A definir'
         AND p.DATA_PARTIDA < ?
         AND vp.ID_VALIDACAO IS NULL
       ORDER BY p.DATA_PARTIDA DESC
       LIMIT 1`,
      [req.user.id, req.user.id, todayStr]
    );
    res.json(pending || null);
  });

  app.get("/api/matches/:id", async (req, res) => {
    const match = await dbGet(
      pool,
      `SELECT p.*,
              COALESCE(p.HORARIO, 'A definir') AS HORA_PARTIDA,
              COALESCE(p.MAX_JOGADORES, 10) AS MAX_VAGAS,
              COALESCE(j.NOME_JOGO, 'Esporte') AS ESPORTE,
              l.NOME AS LOCAL_NOME, l.ENDERECO AS LOCAL_ENDERECO, l.LATITUDE, l.LONGITUDE,
              c.ID_USUARIO AS ID_ORGANIZADOR, u.NOME AS ORGANIZADOR_NOME
       FROM PARTIDA p
       JOIN LOCAL l ON l.ID_LOCAL = p.ID_LOCAL
       LEFT JOIN JOGOS j ON j.ID_JOGO = p.ID_JOGO
       JOIN CRIA c ON c.ID_PARTIDA = p.ID_PARTIDA
       JOIN USUARIO u ON u.ID_USUARIO = c.ID_USUARIO
       WHERE p.ID_PARTIDA = ?`,
      [req.params.id]
    );
    if (!match) return res.status(404).json({ error: "Partida não encontrada." });

    const participants = await dbAll(
      pool,
      `SELECT u.ID_USUARIO, u.NOME, u.FOTO, u.NIVEL, u.ESPORTE
       FROM PARTICIPA pt
       JOIN USUARIO u ON u.ID_USUARIO = pt.ID_USUARIO
       WHERE pt.ID_PARTIDA = ?`,
      [match.ID_PARTIDA]
    );

    res.json({
      ...match,
      JOGADORES_ATUAIS: participants.length,
      VAGAS_DISPONIVEIS: Math.max(0, match.MAX_VAGAS - participants.length),
      PARTICIPANTES: participants
    });
  });

  app.post("/api/matches", authMiddleware, async (req, res) => {
    const {
      titulo,
      esporte,
      tipo = "partida",
      categoria_genero = "Misto",
      local_nome,
      endereco,
      latitude = -25.4284,
      longitude = -49.2733,
      data_partida = "A definir",
      hora_partida = "A definir",
      visibilidade = "publica",
      max_vagas
    } = req.body;

    if (!titulo || !esporte || !local_nome || !max_vagas) {
      return res.status(400).json({ error: "Preencha título, esporte, local e número de vagas." });
    }

    const finalData = data_partida && data_partida.trim() ? data_partida.trim() : "A definir";
    const finalHora = hora_partida && hora_partida.trim() ? hora_partida.trim() : "A definir";
    const finalTipo = tipo === "grupo" ? "grupo" : "partida";
    const finalGenero = ["Misto", "Mulher", "Homem"].includes(categoria_genero) ? categoria_genero : "Misto";

    // Garante o usuário nas tabelas de especialização CRIADOR_DA_PARTIDA e JOGADOR
    await dbRun(pool, "INSERT IGNORE INTO CRIADOR_DA_PARTIDA (ID_USUARIO) VALUES (?)", [req.user.id]);
    await dbRun(pool, "INSERT IGNORE INTO JOGADOR (ID_USUARIO) VALUES (?)", [req.user.id]);

    // Cria o registro em LOCAL e vincula em PARTIDA e CRIA
    const localResult = await dbRun(
      pool,
      "INSERT INTO LOCAL (NOME, ENDERECO, LATITUDE, LONGITUDE) VALUES (?, ?, ?, ?)",
      [local_nome, endereco || local_nome, latitude, longitude]
    );

    // Obtém ou cria a modalidade na tabela JOGOS
    let jogo = await dbGet(pool, "SELECT ID_JOGO FROM JOGOS WHERE LOWER(NOME_JOGO) = LOWER(?)", [esporte]);
    if (!jogo) {
      const jogoResult = await dbRun(
        pool,
        "INSERT INTO JOGOS (NOME_JOGO, CATEGORIA, DESCRICAO, QTD_MAX_PADRAO) VALUES (?, 'Esporte/Lazer', ?, ?)",
        [esporte, `Modalidade ${esporte}`, Number(max_vagas) || 10]
      );
      jogo = { ID_JOGO: jogoResult.lastID };
    }

    const partidaResult = await dbRun(
      pool,
      `INSERT INTO PARTIDA (TITULO, TIPO, CATEGORIA_GENERO, ENDERECO, DATA_PARTIDA, HORARIO, MAX_JOGADORES, VISIBILIDADE, ID_LOCAL, ID_JOGO)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [titulo, finalTipo, finalGenero, endereco || local_nome, finalData, finalHora, Number(max_vagas), visibilidade, localResult.lastID, jogo.ID_JOGO]
    );

    // Marca a especialização do usuário (CRIADOR) também na tabela USUARIO
    await dbRun(pool, "UPDATE USUARIO SET EH_CRIADOR = TRUE WHERE ID_USUARIO = ?", [req.user.id]);

    await dbRun(pool, "INSERT INTO CRIA (ID_USUARIO, ID_PARTIDA) VALUES (?, ?)", [req.user.id, partidaResult.lastID]);
    await dbRun(pool, "INSERT INTO PARTICIPA (ID_USUARIO, ID_PARTIDA) VALUES (?, ?)", [req.user.id, partidaResult.lastID]);

    res.status(201).json({ ID_PARTIDA: partidaResult.lastID, message: "Criado com sucesso!" });
  });

  app.post("/api/matches/:id/join", authMiddleware, async (req, res) => {
    const match = await dbGet(
      pool,
      `SELECT p.*, COALESCE(j.NOME_JOGO, 'Esporte') AS ESPORTE
       FROM PARTIDA p
       LEFT JOIN JOGOS j ON j.ID_JOGO = p.ID_JOGO
       WHERE p.ID_PARTIDA = ? AND p.STATUS = 'ativa'`,
      [req.params.id]
    );
    if (!match) return res.status(404).json({ error: "Partida indisponível." });

    const countRow = await dbGet(pool, "SELECT COUNT(*) as total FROM PARTICIPA WHERE ID_PARTIDA = ?", [match.ID_PARTIDA]);
    const alreadyIn = await dbGet(
      pool,
      "SELECT 1 FROM PARTICIPA WHERE ID_USUARIO = ? AND ID_PARTIDA = ?",
      [req.user.id, match.ID_PARTIDA]
    );
    if (!alreadyIn && Number(countRow.total) >= Number(match.MAX_JOGADORES)) {
      return res.status(400).json({ error: "Partida lotada." });
    }

    const already = await dbGet(
      pool,
      "SELECT 1 FROM PARTICIPA WHERE ID_USUARIO = ? AND ID_PARTIDA = ?",
      [req.user.id, match.ID_PARTIDA]
    );

    await dbRun(pool, "INSERT IGNORE INTO JOGADOR (ID_USUARIO) VALUES (?)", [req.user.id]);
    await dbRun(pool, "INSERT IGNORE INTO PARTICIPA (ID_USUARIO, ID_PARTIDA) VALUES (?, ?)", [req.user.id, match.ID_PARTIDA]);

    if (!already) {
      const creator = await dbGet(pool, "SELECT ID_USUARIO FROM CRIA WHERE ID_PARTIDA = ?", [match.ID_PARTIDA]);
      const joiningUser = await dbGet(pool, "SELECT NOME FROM USUARIO WHERE ID_USUARIO = ?", [req.user.id]);
      if (creator && Number(creator.ID_USUARIO) !== Number(req.user.id) && joiningUser) {
        const isFlex = match.DATA_PARTIDA === "A definir" || match.TIPO === "grupo";
        const msg = isFlex
          ? `${joiningUser.NOME} demonstrou interesse em "${match.TITULO}" (${match.ESPORTE}). Entre no chat para combinar a data e o horário!`
          : `${joiningUser.NOME} confirmou presença em "${match.TITULO}".`;
        await createNotification(pool, creator.ID_USUARIO, match.ID_PARTIDA, "👋 Novo participante interessado!", msg);
        await notifyMatchParticipants(
          pool,
          match.ID_PARTIDA,
          { title: "👋 Novo participante!", body: msg },
          req.user.id
        );
      }
    }

    res.json({ message: "Presença confirmada!" });
  });

  app.delete("/api/matches/:id/leave", authMiddleware, async (req, res) => {
    await dbRun(pool, "DELETE FROM PARTICIPA WHERE ID_PARTIDA = ? AND ID_USUARIO = ?", [req.params.id, req.user.id]);
    res.json({ message: "Presença cancelada e vaga liberada." });
  });

  app.delete("/api/matches/:id/participants/:userId", authMiddleware, async (req, res) => {
    const creator = await dbGet(pool, "SELECT * FROM CRIA WHERE ID_PARTIDA = ?", [req.params.id]);
    if (!creator || Number(creator.ID_USUARIO) !== Number(req.user.id)) {
      return res.status(403).json({ error: "Apenas o organizador pode remover participantes." });
    }

    await dbRun(pool, "DELETE FROM PARTICIPA WHERE ID_PARTIDA = ? AND ID_USUARIO = ?", [req.params.id, req.params.userId]);
    res.json({ message: "Participante removido e vaga liberada." });
  });

  app.patch("/api/matches/:id", authMiddleware, async (req, res) => {
    const creator = await dbGet(pool, "SELECT * FROM CRIA WHERE ID_PARTIDA = ?", [req.params.id]);
    const match = await dbGet(pool, "SELECT * FROM PARTIDA WHERE ID_PARTIDA = ?", [req.params.id]);
    if (!creator || !match || Number(creator.ID_USUARIO) !== Number(req.user.id)) {
      return res.status(403).json({ error: "Apenas o organizador pode alterar esta partida." });
    }

    const { data_partida, hora_partida, status, tipo } = req.body;
    const nextData = data_partida || match.DATA_PARTIDA;
    const nextHora = hora_partida || match.HORARIO;
    const nextTipo = tipo || match.TIPO;

    if (
      (data_partida && data_partida !== match.DATA_PARTIDA) ||
      (hora_partida && hora_partida !== match.HORARIO) ||
      (tipo && tipo !== match.TIPO)
    ) {
      await dbRun(
        pool,
        "UPDATE PARTIDA SET DATA_PARTIDA = ?, HORARIO = ?, TIPO = ? WHERE ID_PARTIDA = ?",
        [nextData, nextHora, nextTipo, match.ID_PARTIDA]
      );
      const bodyText = `O organizador definiu/alterou "${match.TITULO}" para ${nextData} às ${nextHora}.`;
      await notifyMatchInApp(pool, match.ID_PARTIDA, req.user.id, "📅 Data/Horário Definido!", bodyText);
      await notifyMatchParticipants(
        pool,
        match.ID_PARTIDA,
        { title: "📅 Data/Horário Definido!", body: bodyText },
        req.user.id
      );
    }

    if (status === "cancelada") {
      await dbRun(pool, "UPDATE PARTIDA SET STATUS = 'cancelada' WHERE ID_PARTIDA = ?", [match.ID_PARTIDA]);
      const cancelBody = `O organizador cancelou "${match.TITULO}".`;
      await notifyMatchInApp(pool, match.ID_PARTIDA, req.user.id, "🚨 Partida Cancelada", cancelBody);
      await notifyMatchParticipants(
        pool,
        match.ID_PARTIDA,
        { title: "🚨 Partida Cancelada", body: cancelBody },
        req.user.id
      );
    }

    res.json({ message: "Partida atualizada e participantes notificados." });
  });

  app.get("/api/history", authMiddleware, async (req, res) => {
    const matches = await dbAll(
      pool,
      `SELECT p.*,
              COALESCE(p.HORARIO, 'A definir') AS HORA_PARTIDA,
              p.MAX_JOGADORES AS MAX_VAGAS,
              COALESCE(j.NOME_JOGO, 'Esporte') AS ESPORTE,
              l.NOME AS LOCAL_NOME, (c.ID_USUARIO = ?) AS IS_ORGANIZADOR
       FROM PARTIDA p
       JOIN LOCAL l ON l.ID_LOCAL = p.ID_LOCAL
       LEFT JOIN JOGOS j ON j.ID_JOGO = p.ID_JOGO
       JOIN PARTICIPA pt ON pt.ID_PARTIDA = p.ID_PARTIDA
       LEFT JOIN CRIA c ON c.ID_PARTIDA = p.ID_PARTIDA
       WHERE pt.ID_USUARIO = ?
       ORDER BY p.DATA_PARTIDA DESC, p.HORARIO DESC`,
      [req.user.id, req.user.id]
    );

    for (const m of matches) {
      m.JOGADORES = await dbAll(
        pool,
        `SELECT u.ID_USUARIO, u.NOME FROM PARTICIPA pt JOIN USUARIO u ON u.ID_USUARIO = pt.ID_USUARIO WHERE pt.ID_PARTIDA = ?`,
        [m.ID_PARTIDA]
      );
    }

    res.json(matches);
  });

  app.post("/api/matches/:id/validate", authMiddleware, async (req, res) => {
    const { aconteceu } = req.body;
    await dbRun(
      pool,
      "INSERT INTO VALIDACAO_PARTIDA (ID_PARTIDA, ID_USUARIO, ACONTECEU) VALUES (?, ?, ?)",
      [req.params.id, req.user.id, aconteceu ? 1 : 0]
    );
    res.json({ message: "Validação registrada. Obrigado!" });
  });

  // ==========================================
  // 3. CHAT (MENSAGEN), PUSH E DENÚNCIAS
  // ==========================================

  app.get("/api/matches/:id/messages", authMiddleware, async (req, res) => {
    const isMember = await dbGet(
      pool,
      "SELECT 1 FROM PARTICIPA WHERE ID_PARTIDA = ? AND ID_USUARIO = ?",
      [req.params.id, req.user.id]
    );
    if (!isMember) {
      return res.status(403).json({ error: "Confirme sua presença para acessar o chat exclusivo." });
    }

    const messages = await dbAll(
      pool,
      `SELECT m.ID_MENSAGEN, m.DATA_DE_ENVIO, m.CONTEUDO, m.ID_USUARIO, u.NOME AS REMETENTE
       FROM MENSAGEN m
       JOIN USUARIO u ON u.ID_USUARIO = m.ID_USUARIO
       WHERE m.ID_PARTIDA = ?
       ORDER BY m.ID_MENSAGEN ASC`,
      [req.params.id]
    );
    res.json(messages);
  });

  app.post("/api/matches/:id/messages", authMiddleware, async (req, res) => {
    const isMember = await dbGet(
      pool,
      "SELECT 1 FROM PARTICIPA WHERE ID_PARTIDA = ? AND ID_USUARIO = ?",
      [req.params.id, req.user.id]
    );
    if (!isMember) {
      return res.status(403).json({ error: "Apenas participantes confirmados podem enviar mensagens." });
    }

    const user = await dbGet(pool, "SELECT NOME FROM USUARIO WHERE ID_USUARIO = ?", [req.user.id]);
    const match = await dbGet(pool, "SELECT TITULO FROM PARTIDA WHERE ID_PARTIDA = ?", [req.params.id]);
    const { conteudo } = req.body;

    const result = await dbRun(
      pool,
      "INSERT INTO MENSAGEN (CONTEUDO, ID_PARTIDA, ID_USUARIO) VALUES (?, ?, ?)",
      [conteudo, req.params.id, req.user.id]
    );

    await notifyMatchInApp(
      pool,
      req.params.id,
      req.user.id,
      `💬 Nova mensagem em ${match.TITULO}`,
      `${user.NOME}: ${conteudo}`
    );

    await notifyMatchParticipants(
      pool,
      req.params.id,
      { title: `💬 Nova mensagem em ${match.TITULO}`, body: `${user.NOME}: ${conteudo}` },
      req.user.id
    );

    res.status(201).json({ ID_MENSAGEN: result.lastID, REMETENTE: user.NOME, CONTEUDO: conteudo });
  });

  app.get("/api/notifications", authMiddleware, async (req, res) => {
    const notifications = await dbAll(
      pool,
      `SELECT ID_NOTIFICACAO, ID_PARTIDA, TITULO, MENSAGEM, LIDA, CRIADA_EM
       FROM NOTIFICACAO
       WHERE ID_USUARIO = ?
       ORDER BY ID_NOTIFICACAO DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json(notifications);
  });

  app.patch("/api/notifications/read", authMiddleware, async (req, res) => {
    await dbRun(pool, "UPDATE NOTIFICACAO SET LIDA = TRUE WHERE ID_USUARIO = ?", [req.user.id]);
    res.json({ message: "Notificações marcadas como lidas." });
  });

  app.get("/api/push/vapid-public-key", (req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post("/api/push/subscribe", authMiddleware, async (req, res) => {
    await dbRun(
      pool,
      "INSERT INTO PUSH_SUBSCRIPTION (ID_USUARIO, SUBSCRIPTION_JSON) VALUES (?, ?)",
      [req.user.id, JSON.stringify(req.body.subscription)]
    );
    res.status(201).json({ message: "Notificações push ativadas." });
  });

  app.post("/api/reports", async (req, res) => {
    const { tipo_alvo = "Geral", descricao, id_usuario_denunciante = null } = req.body;
    if (!descricao) return res.status(400).json({ error: "Descreva o motivo da denúncia." });

    await dbRun(
      pool,
      "INSERT INTO DENUNCIA (ID_USUARIO_DENUNCIANTE, TIPO_ALVO, DESCRICAO) VALUES (?, ?, ?)",
      [id_usuario_denunciante, tipo_alvo, descricao]
    );
    res.status(201).json({ message: "Denúncia registrada com sucesso." });
  });

  app.get("/", (req, res) => {
    res.redirect("/html/tela-inicial.html");
  });

  app.get("/html/inicio.html", (req, res) => {
    res.redirect("/html/tela-inicial.html");
  });

  // Rota de diagnóstico: mostra se o servidor está no ar e qual banco está em uso
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", banco: getDbInfo() });
  });

  // Tratador central de erros: responde JSON em vez de derrubar o servidor
  app.use((err, req, res, next) => {
    console.error(`Erro em ${req.method} ${req.originalUrl}:`, err.message);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: "Erro interno no servidor. Tente novamente." });
  });

  process.on("unhandledRejection", (reason) => {
    console.error("Erro assíncrono não tratado:", reason && reason.message ? reason.message : reason);
  });

  initDatabase()
    .then((connectedPool) => {
      pool = connectedPool;
      startOneHourReminderJob(pool);
      const server = app.listen(PORT, () => {
        console.log("");
        console.log(`🚀 Servidor WIME rodando em: http://localhost:${PORT}`);
        console.log(`   Banco em uso: ${getDbInfo().client} (${getDbInfo().detail})`);
        console.log("   Para parar: Ctrl + C");
        console.log("");
      });
      server.on("error", (err) => {
        if (err.code === "EADDRINUSE") {
          console.error(`❌ A porta ${PORT} já está em uso. Feche o outro programa ou altere PORT no arquivo back end/.env.`);
        } else {
          console.error("Falha ao iniciar servidor:", err.message);
        }
        process.exit(1);
      });
    })
    .catch((err) => {
      console.error("Falha ao iniciar servidor:", err.message);
      process.exit(1);
    });

  module.exports = app;
