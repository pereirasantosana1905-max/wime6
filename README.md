# Wime — Plataforma de Partidas Esportivas e Lazer

**Trabalho Prático: Projeto Integrador**  
**Dupla:** Ana Carolina (Full-Stack, Backend & Banco de Dados) e Izabelly (Frontend, HTML & CSS)

---

## 📂 Organização das Pastas e Arquivos

```
wim3/
├── backend/
│   ├── servidor-principal.js          # Servidor Express e API REST
│   ├── conexao-banco.js               # Conexão MySQL / Aiven (defaultdb + SSL) e fallback local
│   ├── servico-notificacoes-push.js   # Notificações Push e lembrete 1h antes
│   ├── banco-dados-mysql.sql          # Script SQL completo (DDL + DML)
│   ├── package.json                   # Dependências do backend
│   └── .env                           # Credenciais do Aiven MySQL (defaultdb)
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
│   ├── js/                            # Lógica das telas (cliente-api.js, logica-tela-*.js)
│   └── img/                           # Imagens (logo-wime.jpeg)
├── iniciar.bat                        # Inicia o servidor com 2 cliques (Windows)
├── iniciar_local.bat                  # Inicia em modo 100% local/offline (Windows)
├── iniciar.sh                         # Inicia o servidor (Mac/Linux)
├── Dockerfile                         # Containerização da aplicação
└── docker-compose.yml                 # MySQL 8.0 + Aplicação via Docker
```

---

## 👀 Visualizando Telas Individualmente (Sem Login)

Para olhar o visual de qualquer tela uma por uma (abrindo o arquivo `.html` direto ou pelo Live Server), **não é exigido login**. A exigência de autenticação só entra em ação quando o protótipo está rodando no servidor (`http://localhost:3000`).

---

## 🚀 Como Rodar o Protótipo Completo (Aiven MySQL `defaultdb`)

1. **Pelo atalho (Windows):** dê dois cliques em **`iniciar.bat`**.
2. **Ou pelo terminal:**
   ```bash
   cd backend
   npm install
   node servidor-principal.js
   ```
3. Acesse no navegador: **`http://localhost:3000`**
4. Para conferir o banco ativo: **`http://localhost:3000/api/health`**
