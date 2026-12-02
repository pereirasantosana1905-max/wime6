(function () {
  const isLocalDifferentPort =
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
    window.location.port !== "3000";

  // Verdadeiro apenas quando o protótipo está rodando de fato em um servidor (ex.: http://localhost:3000)
  // Falso quando a tela é aberta individualmente (file:// ou Live Server) para visualização
  function isRunningOnServer() {
    if (!window.location.origin.startsWith("http")) return false;
    if (isLocalDifferentPort) return false;
    return true;
  }

  const API_BASE =
    window.WIME_API_URL ||
    (!window.location.origin.startsWith("http") || isLocalDifferentPort
      ? "http://localhost:3000/api"
      : "/api");

  function getToken() {
    return localStorage.getItem("wime_token") || "";
  }

  function normalizeUser(raw) {
    if (!raw) return null;
    const esportesRaw = raw.ESPORTE ?? raw.esportes ?? "Futebol";
    const esportesList = Array.isArray(esportesRaw)
      ? esportesRaw
      : String(esportesRaw)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    return {
      id: raw.ID_USUARIO ?? raw.id ?? null,
      nome: raw.NOME ?? raw.nome ?? "Usuário Wime",
      email: raw.EMAIL ?? raw.email ?? "",
      endereco: raw.ENDERECO ?? raw.endereco ?? "",
      idade: raw.IDADE ?? raw.idade ?? "",
      nivel: raw.NIVEL ?? raw.nivel ?? "Intermediário",
      preferenciaGenero: raw.PREFERENCIA_GENERO ?? raw.preferencia_genero ?? raw.preferenciaGenero ?? "Misto",
      esportes: esportesList,
      foto: raw.FOTO ?? raw.foto ?? "",
      notificacoes: raw.NOTIFICACOES ?? raw.notificacoes ?? "todas"
    };
  }

  function setSession(token, rawUser) {
    if (token) localStorage.setItem("wime_token", token);
    if (rawUser) {
      const normalized = normalizeUser(rawUser);
      localStorage.setItem("wime_user", JSON.stringify(normalized));
      return normalized;
    }
    return null;
  }

  function clearSession() {
    localStorage.removeItem("wime_token");
    localStorage.removeItem("wime_user");
  }

  function getCurrentUser() {
    try {
      const saved = JSON.parse(localStorage.getItem("wime_user") || "null");
      if (saved) return saved;
      if (!isRunningOnServer()) {
        return {
          id: 0,
          nome: "Modo Visualização",
          email: "visualizacao@wime.app",
          endereco: "Centro",
          idade: 22,
          nivel: "Intermediário",
          preferenciaGenero: "Misto",
          esportes: ["Futebol", "Vôlei"],
          foto: "",
          notificacoes: "todas"
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  async function request(endpoint, options = {}) {
    const token = getToken();
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Erro HTTP ${response.status}`);
    }
    return data;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
  }

  const WimeAPI = {
    isRunningOnServer,
    getToken,
    getCurrentUser,
    setSession,
    clearSession,
    normalizeUser,

    requireAuth() {
      // Ao abrir as telas individualmente fora do servidor, libera a visualização sem exigir login
      if (!isRunningOnServer()) {
        return true;
      }
      if (!getToken()) {
        window.location.href = "tela-login.html";
        return false;
      }
      return true;
    },

    syncHeader() {
      const user = getCurrentUser();
      const headerName = document.querySelector(".user-name");
      const headerAvatar = document.querySelector(".profile-avatar");
      const userProfile = document.querySelector(".user-profile");

      if (user && user.nome) {
        if (headerName) headerName.textContent = user.nome;
        if (headerAvatar) {
          headerAvatar.innerHTML = user.foto
            ? `<img src="${user.foto}" alt="Avatar" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`
            : `<span class="avatar-placeholder">${user.nome.charAt(0).toUpperCase()}</span>`;
        }
      } else if (headerName) {
        headerName.textContent = "Visitante";
      }

      if (headerAvatar) {
        headerAvatar.style.cursor = "pointer";
        headerAvatar.title = "Ir para Ajustes / Perfil";
        headerAvatar.addEventListener("click", () => {
          window.location.href = getToken() ? "tela-ajustes-conta.html" : "tela-login.html";
        });
      }

      if (userProfile && !userProfile.querySelector(".btn-notif-mini") && getToken()) {
        const notifLink = document.createElement("a");
        notifLink.href = "tela-avisos-notificacoes.html";
        notifLink.className = "btn-notif-mini";
        notifLink.title = "Avisos e Notificações";
        notifLink.style.cssText =
          "position:relative; text-decoration:none; font-size:1.1rem; margin-right:6px; display:inline-flex; align-items:center;";
        notifLink.innerHTML = `🔔<span id="notifBadgeCount" style="display:none; position:absolute; top:-6px; right:-8px; background:#dc2626; color:#fff; font-size:0.68rem; font-weight:700; padding:1px 5px; border-radius:10px;">0</span>`;
        userProfile.insertBefore(notifLink, userProfile.firstChild);

        request("/notifications")
          .then((list) => {
            const unread = list.filter((n) => !n.LIDA).length;
            const badge = document.getElementById("notifBadgeCount");
            if (badge && unread > 0) {
              badge.textContent = unread > 9 ? "9+" : String(unread);
              badge.style.display = "inline-block";
            }
          })
          .catch(() => {});
      }

      if (userProfile && !userProfile.querySelector(".btn-logout-mini") && getToken()) {
        const logoutBtn = document.createElement("button");
        logoutBtn.type = "button";
        logoutBtn.className = "btn-logout-mini";
        logoutBtn.textContent = "Sair";
        logoutBtn.title = "Sair da conta";
        logoutBtn.style.cssText =
          "background:transparent; border:1.5px solid var(--color-dark); color:var(--color-dark); padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:pointer; margin-left:4px;";
        logoutBtn.addEventListener("click", () => {
          clearSession();
          window.location.href = "tela-inicial.html";
        });
        userProfile.appendChild(logoutBtn);
      }
    },

    // 1. Autenticação e Usuário (USUARIO / JOGADOR)
    auth: {
      async register(payload) {
        const data = await request("/auth/register", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        return { token: data.token, user: setSession(data.token, data.user) };
      },

      async login(email, senha) {
        const data = await request("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, senha })
        });
        return { token: data.token, user: setSession(data.token, data.user) };
      },

      async oauth(provider, email, nome, foto = "") {
        const data = await request("/auth/oauth", {
          method: "POST",
          body: JSON.stringify({ provider, email, nome, foto })
        });
        return { token: data.token, user: setSession(data.token, data.user) };
      },

      async me() {
        const data = await request("/auth/me");
        return setSession(null, data);
      },

      logout() {
        clearSession();
      }
    },

    users: {
      async getById(id) {
        const data = await request(`/users/${id}`);
        return {
          ...normalizeUser(data),
          partidasJogadas: data.PARTIDAS_JOGADAS ?? 0
        };
      },

      async updateMe(payload) {
        const updated = await request("/users/me", {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        return setSession(null, updated);
      },

      async deleteMe() {
        const res = await request("/users/me", { method: "DELETE" });
        clearSession();
        return res;
      }
    },

    // 2. Partidas, Locais e Participações (PARTIDA / LOCAL / PARTICIPA / CRIA)
    matches: {
      async list({ sport = "todos", tipo = "todos", genero = "todos", radius = 15, dateFilter = "todas", lat = -25.4284, lng = -49.2733, q = "" } = {}) {
        const params = new URLSearchParams({ sport, tipo, genero, radius, dateFilter, lat, lng, q });
        const rows = await request(`/matches?${params.toString()}`);
        return rows.map((m) => ({
          id: String(m.ID_PARTIDA),
          title: m.TITULO,
          sport: m.ESPORTE.toLowerCase(),
          tipo: m.TIPO || "partida",
          genero: m.CATEGORIA_GENERO || "Misto",
          location: m.LOCAL_NOME,
          address: m.LOCAL_ENDERECO,
          lat: m.LATITUDE,
          lng: m.LONGITUDE,
          distance: m.DISTANCIA_KM,
          date: m.DATA_PARTIDA,
          time: m.HORA_PARTIDA,
          visibility: m.VISIBILIDADE,
          status: m.STATUS,
          current: m.JOGADORES_ATUAIS,
          max: m.MAX_VAGAS,
          available: m.VAGAS_DISPONIVEIS,
          joined: Boolean(m.JA_PARTICIPA),
          organizerName: m.ORGANIZADOR_NOME
        }));
      },

      async pendingValidation() {
        return request("/matches/pending-validation");
      },

      async getById(id) {
        const m = await request(`/matches/${id}`);
        return {
          id: String(m.ID_PARTIDA),
          title: m.TITULO,
          sport: m.ESPORTE,
          tipo: m.TIPO || "partida",
          genero: m.CATEGORIA_GENERO || "Misto",
          location: m.LOCAL_NOME,
          address: m.LOCAL_ENDERECO,
          lat: m.LATITUDE,
          lng: m.LONGITUDE,
          date: m.DATA_PARTIDA,
          time: m.HORA_PARTIDA,
          visibility: m.VISIBILIDADE,
          status: m.STATUS,
          maxPlayers: m.MAX_VAGAS,
          currentPlayers: m.JOGADORES_ATUAIS,
          availableSlots: m.VAGAS_DISPONIVEIS,
          organizerId: m.ID_ORGANIZADOR,
          organizerName: m.ORGANIZADOR_NOME,
          participants: (m.PARTICIPANTES || []).map((p) => ({
            id: String(p.ID_USUARIO),
            name: p.NOME,
            foto: p.FOTO || "",
            level: p.NIVEL || "Intermediário",
            sports: p.ESPORTE || "Futebol"
          }))
        };
      },

      async create({ title, sport, tipo = "partida", genero = "Misto", location, address, lat, lng, date, time, visibility, maxPlayers }) {
        return request("/matches", {
          method: "POST",
          body: JSON.stringify({
            titulo: title,
            esporte: sport,
            tipo,
            categoria_genero: genero || "Misto",
            local_nome: location,
            endereco: address || location,
            latitude: lat ?? -25.4284,
            longitude: lng ?? -49.2733,
            data_partida: date || "A definir",
            hora_partida: time || "A definir",
            visibilidade: visibility || "publica",
            max_vagas: Number(maxPlayers)
          })
        });
      },

      async join(matchId) {
        return request(`/matches/${matchId}/join`, { method: "POST" });
      },

      async leave(matchId) {
        return request(`/matches/${matchId}/leave`, { method: "DELETE" });
      },

      async removeParticipant(matchId, userId) {
        return request(`/matches/${matchId}/participants/${userId}`, { method: "DELETE" });
      },

      async update(matchId, { date, time, status, tipo }) {
        return request(`/matches/${matchId}`, {
          method: "PATCH",
          body: JSON.stringify({ data_partida: date, hora_partida: time, status, tipo })
        });
      },

      async history() {
        const rows = await request("/history");
        return rows.map((m) => ({
          id: String(m.ID_PARTIDA),
          title: m.TITULO,
          sport: m.ESPORTE,
          location: m.LOCAL_NOME,
          date: m.DATA_PARTIDA,
          time: m.HORA_PARTIDA,
          maxPlayers: m.MAX_VAGAS,
          status: m.STATUS,
          isOrganizer: Boolean(m.IS_ORGANIZADOR),
          players: (m.JOGADORES || []).map((j) => ({
            id: String(j.ID_USUARIO),
            name: j.NOME
          }))
        }));
      },

      async validate(matchId, aconteceu) {
        return request(`/matches/${matchId}/validate`, {
          method: "POST",
          body: JSON.stringify({ aconteceu })
        });
      }
    },

    // 3. Chat Exclusivo (MENSAGEN)
    chat: {
      async getMessages(matchId) {
        const current = getCurrentUser();
        const rows = await request(`/matches/${matchId}/messages`);
        return rows.map((msg) => ({
          id: msg.ID_MENSAGEN,
          sender: msg.REMETENTE,
          text: msg.CONTEUDO,
          sentAt: msg.DATA_DE_ENVIO,
          mine: current && Number(current.id) === Number(msg.ID_USUARIO)
        }));
      },

      async sendMessage(matchId, text) {
        return request(`/matches/${matchId}/messages`, {
          method: "POST",
          body: JSON.stringify({ conteudo: text })
        });
      }
    },

    // 4. Denúncias e Notificações
    notifications: {
      async list() {
        return request("/notifications");
      },
      async markAllRead() {
        return request("/notifications/read", { method: "PATCH" });
      }
    },

    reports: {
      async create(targetType, description) {
        const current = getCurrentUser();
        return request("/reports", {
          method: "POST",
          body: JSON.stringify({
            tipo_alvo: targetType,
            descricao: description,
            id_usuario_denunciante: current ? current.id : null
          })
        });
      }
    },

    // 5. Notificações Web Push (PUSH_SUBSCRIPTION)
    push: {
      async subscribe() {
        if (!("serviceWorker" in navigator) || !("PushManager" in window) || !getToken()) return;
        try {
          const registration = await navigator.serviceWorker.register("../js/service-worker-push.js");
          const permission = await Notification.requestPermission();
          if (permission !== "granted") return;

          const { publicKey } = await request("/push/vapid-public-key");
          const subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey)
          });

          await request("/push/subscribe", {
            method: "POST",
            body: JSON.stringify({ subscription })
          });
        } catch (err) {
          console.warn("Push indisponível neste navegador:", err.message);
        }
      }
    }
  };

  window.WimeAPI = WimeAPI;
})();