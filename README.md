# Wime — Plataforma de Partidas Esportivas e Lazer

**Trabalho Prático: Projeto Integrador**  
**Professores:** Hendrick Scheifer e Fernando Delbone  
**Disciplinas Integradas:** Inovação Tecnológica e Empreendedorismo / Programação Frontend / Programação Backend / Banco de Dados  

---

## 👥 Integrantes da Dupla e Funções

| Integrante | Função Principal | Responsabilidades no Projeto |
| :--- | :--- | :--- |
| **Ana Carolina** | **Full-Stack, Backend & Banco de Dados** | Arquitetura do projeto, API REST em Node.js/Express (`servidor-principal.js`), autenticação com JWT e bcrypt, integração com o frontend (`cliente-api.js`), modelagem MER e script MySQL (`banco-dados-mysql.sql`), conexão com Aiven/MySQL e modo local embutido (`conexao-banco.js`), Docker e documentação. |
| **Izabelly** | **Frontend & UI/UX Design** | Estruturação em HTML5 e estilização em CSS3 de todas as telas da aplicação (`frontend/html` e `frontend/css`), paleta de cores, layout e responsividade. |

---

## 📌 Sobre o Projeto

O **WIME** conecta praticantes de esportes e jogos de lazer (futebol, vôlei, basquete, futevôlei, tênis, xadrez e jogos de tabuleiro) para encontrar e organizar partidas próximas:

- Cadastro e login com autenticação segura (**JWT** + **bcrypt**).
- Preferência e filtro de partidas por gênero: **Misto**, **Mulher** ou **Homem**.
- Criação de **Partidas com data marcada** ou **Grupos de Interesse** (data a combinar).
- Mapa interativo (**Leaflet**), cálculo de distância (fórmula de Haversine), chat exclusivo da partida e notificações.
- **Modo visualização livre:** abrir qualquer arquivo `.html` diretamente (ou via Live Server) permite visualizar todas as telas uma por uma sem exigir login; a autenticação só é exigida quando rodando no servidor (`http://localhost:3000`).

---

## 📋 Pré-requisitos para Rodar em Outra Máquina

- **[Node.js](https://nodejs.org/) versão 18 ou superior** *(único item obrigatório)*.
- **Git** *(opcional — também é possível baixar o ZIP direto do GitHub)*.
- **MySQL 8.x** ou **Docker** *(opcionais — necessários apenas para as Opções 3 e 4)*.

---

## 🚀 Passo a Passo para Executar o Projeto

Primeiro, baixe o projeto na máquina:

```bash
git clone https://github.com/pereirasantosana1905-max/wime6.git
cd wime6
```

*(Ou extraia o arquivo `.zip` do projeto e abra a pasta `wime6`).*

Depois, escolha uma das **4 opções abaixo**:

---

### Opção 1: Execução Mais Rápida (Sem Instalar MySQL — Recomendado)

O projeto possui um **banco de dados embutido local** que usa exatamente o mesmo script `backend/banco-dados-mysql.sql` caso nenhum MySQL esteja configurado.

- **No Windows (2 cliques):** dê dois cliques no arquivo **`iniciar.bat`** (ou **`iniciar_local.bat`**). Ele instala as dependências automaticamente na primeira vez, sobe o servidor e abre o navegador.
- **Pelo terminal (Windows / Mac / Linux):**
  ```bash
  cd backend
  npm install
  node servidor-principal.js
  ```
- **Acesse no navegador:** 👉 **`http://localhost:3000`**

---

### Opção 2: Conectando ao Banco MySQL na Nuvem (Aiven)

1. Dentro da pasta **`backend/`**, crie um arquivo chamado **`.env`** (você pode copiar o `backend/.env.example`) e preencha com os dados do Aiven:

   ```env
   DB_CLIENT=mysql
   DB_HOST=mysql-624757a-escola-9893.j.aivencloud.com
   DB_PORT=15589
   DB_USER=avnadmin
   DB_PASSWORD=COLE_A_SENHA_ATUAL_DO_AIVEN_AQUI
   DB_NAME=defaultdb
   DB_SSL=true
   DB_FALLBACK_SQLITE=true
   JWT_SECRET=wime_super_secret_key_2026
   PORT=3000
   ```

   > **Onde pegar a senha do Aiven:** no painel do serviço no Aiven (em *Service URI* / *Password* → **Show**) ou na mensagem da entrega. *(A senha não é salva diretamente no repositório público do GitHub porque o Aiven revoga automaticamente senhas expostas em repositórios públicos).*

2. No terminal, dentro da pasta **`backend/`**, execute:
   ```bash
   npm install
   node servidor-principal.js
   ```
3. O servidor conecta ao **`defaultdb`** com **SSL obrigatório**, cria/atualiza as tabelas automaticamente e fica disponível em:
   👉 **`http://localhost:3000`**

---

### Opção 3: Conectando ao MySQL Instalado Localmente (MySQL Workbench / XAMPP)

1. Certifique-se de que o serviço do **MySQL** está rodando na máquina (porta padrão `3306`).
2. Abra o **MySQL Workbench** (ou terminal MySQL) e execute o script oficial do projeto:
   ```text
   backend/banco-dados-mysql.sql
   ```
   *(Esse script cria o banco `defaultdb`, todas as tabelas com PK, FK, NOT NULL, UNIQUE e `ON DELETE CASCADE`, além dos dados iniciais de teste).*
3. Crie o arquivo **`backend/.env`** apontando para o MySQL local com o usuário e a senha da máquina:

   ```env
   DB_CLIENT=mysql
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=SUA_SENHA_DO_MYSQL_LOCAL
   DB_NAME=defaultdb
   DB_SSL=false
   DB_FALLBACK_SQLITE=true
   JWT_SECRET=wime_super_secret_key_2026
   PORT=3000
   ```

4. No terminal, dentro da pasta **`backend/`**, execute:
   ```bash
   npm install
   node servidor-principal.js
   ```
5. Acesse no navegador:
   👉 **`http://localhost:3000`**

---

### Opção 4: Execução via Docker (1 Único Comando)

Se a máquina tiver o **Docker Desktop** instalado:

1. Na raiz do projeto, execute:
   ```bash
   docker compose up --build
   ```
2. O Docker sobe automaticamente o container **MySQL 8.0** + aplicação Node.js com as credenciais internas já configuradas:
   - **Banco:** `defaultdb`
   - **Usuário da aplicação:** `wime_user` | **Senha:** `wimepassword`
   - **Usuário root do container:** `root` | **Senha:** `rootpassword`
   - **Porta externa do MySQL:** `3307` *(para não conflitar com um MySQL já instalado no computador)*
3. Acesse no navegador:
   👉 **`http://localhost:3000`**

---

### 🔍 Como Conferir se o Banco Está Conectado

Com o servidor rodando, abra no navegador:
👉 **`http://localhost:3000/api/health`**

O retorno mostra na hora qual banco está ativo (`"client": "mysql"` para Aiven/MySQL local/Docker, ou `"client": "sqlite"` para o banco embutido).

---

## 🔑 Contas de Teste Prontas para Login

O banco já vem populado com contas prontas para avaliação:

| Nome | E-mail | Senha | Perfil / Esporte |
| :--- | :--- | :--- | :--- |
| **Lucas Mendes** | `lucas@wime.app` | `123456` | Organizador / Futebol |
| **Mariana Silva** | `mariana@wime.app` | `123456` | Organizadora / Vôlei |
| **Rafael Costa** | `rafael@wime.app` | `123456` | Jogador / Basquete |
| **Ana Santos** | `ana@wime.app` | `123456` | Organizadora / Xadrez |

*(Também é possível criar contas novas diretamente em **Criar Nova Conta**).*

---

## 👀 Visualizando Telas Individualmente (Sem Login)

Para abrir qualquer tela isoladamente e ver o layout (por duplo clique no arquivo `.html` ou pelo Live Server do VS Code), basta abrir qualquer arquivo em `frontend/html/`. O sistema detecta automaticamente que não está rodando no servidor principal e libera a visualização sem redirecionar para o login.

---

## 📂 Estrutura de Pastas e Arquivos

```text
wime6/
├── backend/
│   ├── servidor-principal.js          # Servidor Express e API REST
│   ├── conexao-banco.js               # Conexão MySQL (Aiven SSL / Local / Docker) + fallback local
│   ├── servico-notificacoes-push.js   # Notificações Push e lembrete de 1h antes
│   ├── banco-dados-mysql.sql          # Script SQL completo (DDL + DML + SELECTs)
│   ├── package.json                   # Dependências do backend
│   └── .env.example                   # Modelo de configuração de variáveis de ambiente
├── frontend/
│   ├── html/
│   │   ├── tela-inicial.html
│   │   ├── tela-login.html
│   │   ├── tela-cadastro.html
│   │   ├── tela-principal-partidas.html
│   │   ├── tela-detalhes-partida.html
│   │   ├── tela-perfil-usuario.html
│   │   ├── tela-ajustes-conta.html
│   │   ├── tela-historico-partidas.html
│   │   ├── tela-avisos-notificacoes.html
│   │   ├── tela-favoritos.html
│   │   ├── tela-ajuda-suporte.html
│   │   ├── tela-denuncia.html
│   │   ├── tela-precos-planos.html
│   │   └── tela-recursos.html
│   ├── css/                           # Folhas de estilo (estilo-tela-*.css)
│   ├── js/                            # Scripts e integração (cliente-api.js, logica-tela-*.js)
│   └── img/                           # Imagens (logo-wime.jpeg)
├── iniciar.bat                        # Atalho 2 cliques no Windows (MySQL/Aiven + fallback local)
├── iniciar_local.bat                  # Atalho 2 cliques no Windows (modo 100% local/offline)
├── iniciar.sh                         # Atalho para Mac / Linux
├── package.json                       # Scripts na raiz (npm start, npm run local)
├── Dockerfile                         # Imagem Docker da aplicação
├── docker-compose.yml                 # Orquestração MySQL 8.0 + Aplicação
└── README.md                          # Documentação e guia de execução
```
