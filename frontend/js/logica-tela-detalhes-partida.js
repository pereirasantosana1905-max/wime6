document.addEventListener("DOMContentLoaded", async () => {
  if (!window.WimeAPI || !WimeAPI.requireAuth()) return;

  WimeAPI.syncHeader();

  // Menu hambúrguer
  const menuBtn = document.getElementById("menuBtn");
  const hamburgerMenu = document.getElementById("hamburgerMenu");
  if (menuBtn && hamburgerMenu) {
    menuBtn.addEventListener("click", () => {
      menuBtn.classList.toggle("active");
      hamburgerMenu.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", hamburgerMenu.classList.contains("show"));
    });
  }

  const savedUser = WimeAPI.getCurrentUser() || {};
  const currentUserId = savedUser.id;
  const params = new URLSearchParams(window.location.search);
  const matchId = params.get("id");

  if (!matchId) {
    window.location.href = "tela-principal-partidas.html";
    return;
  }

  let match = null;
  let players = [];
  let isUserJoined = false;
  let isOrganizer = false;
  let isCanceled = false;
  let messages = [];
  let chatInterval = null;
  let matchMapInstance = null;

  // Elementos da tela
  const matchTitleEl = document.getElementById("matchTitle");
  const matchSportEl = document.getElementById("matchSport");
  const matchVisibilityEl = document.getElementById("matchVisibility");
  const matchStatusEl = document.getElementById("matchStatus");
  const matchMetaEl = document.getElementById("matchMeta");
  const slotsCountEl = document.getElementById("slotsCount");
  const slotsAvailableEl = document.getElementById("slotsAvailable");
  const playersListEl = document.getElementById("playersList");
  const btnTogglePresence = document.getElementById("btnTogglePresence");
  const organizerPanel = document.getElementById("organizerPanel");
  const chatLockedBox = document.getElementById("chatLockedBox");
  const chatMessagesEl = document.getElementById("chatMessages");
  const chatForm = document.getElementById("chatForm");
  const chatAccessBadge = document.getElementById("chatAccessBadge");

  // Toast de notificação
  const pushToast = document.getElementById("pushToast");
  const pushTitle = document.getElementById("pushTitle");
  const pushBody = document.getElementById("pushBody");
  let toastTimeout;

  function showNotification(title, body) {
    pushTitle.textContent = title;
    pushBody.textContent = body;
    pushToast.classList.remove("hidden");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      pushToast.classList.add("hidden");
    }, 5000);
  }

  document.getElementById("closePushBtn").addEventListener("click", () => {
    pushToast.classList.add("hidden");
  });

  async function fetchMatch() {
    try {
      const apiMatch = await WimeAPI.matches.getById(matchId);
      match = {
        id: apiMatch.id,
        title: apiMatch.title,
        sport: apiMatch.sport.charAt(0).toUpperCase() + apiMatch.sport.slice(1),
        tipo: apiMatch.tipo || "partida",
        location: apiMatch.location,
        address: apiMatch.address || apiMatch.location,
        lat: Number(apiMatch.lat) || -25.4284,
        lng: Number(apiMatch.lng) || -49.2733,
        date: apiMatch.date,
        time: apiMatch.time,
        visibility: apiMatch.visibility === "privada" ? "🔒 Privada (Link)" : "🌐 Pública",
        maxPlayers: Number(apiMatch.maxPlayers),
        organizerId: Number(apiMatch.organizerId),
        organizerName: apiMatch.organizerName
      };
      isCanceled = apiMatch.status === "cancelada";
      isOrganizer = currentUserId && Number(apiMatch.organizerId) === Number(currentUserId);
      isUserJoined = currentUserId && apiMatch.participants.some((p) => Number(p.id) === Number(currentUserId));
      players = apiMatch.participants || [];
      return true;
    } catch (err) {
      document.querySelector(".main-content").innerHTML = `
        <section class="match-header-card" style="text-align:center; padding:40px;">
          <h2>Partida não encontrada</h2>
          <p style="margin: 12px 0 20px; color: var(--color-gray-text);">${err.message || "Esta partida pode ter sido removida."}</p>
          <a href="tela-principal-partidas.html" class="btn-primary-action" style="text-decoration:none; display:inline-block;">Voltar para Partidas</a>
        </section>
      `;
      return false;
    }
  }

  function renderMatchMap() {
    const addrEl = document.getElementById("matchAddressText");
    if (addrEl) addrEl.textContent = `${match.location} — ${match.address}`;

    if (typeof L === "undefined" || !document.getElementById("matchMap")) return;
    if (matchMapInstance) {
      matchMapInstance.remove();
      matchMapInstance = null;
    }

    matchMapInstance = L.map("matchMap").setView([match.lat, match.lng], 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap"
    }).addTo(matchMapInstance);

    L.marker([match.lat, match.lng])
      .addTo(matchMapInstance)
      .bindPopup(`<strong>${match.title}</strong><br>${match.location}`)
      .openPopup();
  }

  function renderMatch() {
    if (!match) return;
    matchTitleEl.textContent = match.title;
    matchSportEl.textContent = match.tipo === "grupo" ? `${match.sport} • Grupo` : match.sport;
    matchVisibilityEl.textContent = match.visibility;

    const isFlexible = !match.date || match.date === "A definir";
    matchMetaEl.innerHTML = isFlexible
      ? `📍 ${match.location} • 🗓️ <span id="matchTimeDisplay">Data e horário a combinar</span>`
      : `📍 ${match.location} • 📅 ${match.date} • 🕒 <span id="matchTimeDisplay">${match.time}</span>`;

    const newDateInput = document.getElementById("newDateInput");
    const newTimeInput = document.getElementById("newTimeInput");
    if (newDateInput && match.date && match.date !== "A definir") newDateInput.value = match.date;
    if (newTimeInput && match.time && match.time !== "A definir") newTimeInput.value = match.time;

    renderMatchMap();

    const totalConfirmed = players.length;
    const remaining = Math.max(0, match.maxPlayers - totalConfirmed);

    slotsCountEl.textContent = `${totalConfirmed}/${match.maxPlayers}`;
    slotsAvailableEl.textContent =
      remaining === 0
        ? "Partida lotada"
        : `${remaining} ${remaining === 1 ? "vaga disponível" : "vagas disponíveis"}`;

    if (isCanceled) {
      matchStatusEl.textContent = "Cancelada";
      matchStatusEl.className = "status-tag canceled";
      btnTogglePresence.disabled = true;
      btnTogglePresence.textContent = "Partida Cancelada";
      chatLockedBox.classList.add("hidden");
      chatMessagesEl.classList.remove("hidden");
      chatForm.classList.add("hidden");
      chatAccessBadge.textContent = "Encerrado";
    } else if (isUserJoined) {
      matchStatusEl.textContent = "Ativa";
      matchStatusEl.className = "status-tag active";
      btnTogglePresence.disabled = false;
      btnTogglePresence.textContent = "Cancelar Minha Presença";
      btnTogglePresence.classList.add("leave");
      chatLockedBox.classList.add("hidden");
      chatMessagesEl.classList.remove("hidden");
      chatForm.classList.remove("hidden");
      chatAccessBadge.textContent = "Acesso liberado";
    } else {
      matchStatusEl.textContent = "Ativa";
      matchStatusEl.className = "status-tag active";
      btnTogglePresence.disabled = remaining === 0;
      btnTogglePresence.textContent = remaining === 0 ? "Partida Lotada" : "Confirmar Presença";
      btnTogglePresence.classList.remove("leave");
      chatLockedBox.classList.remove("hidden");
      chatMessagesEl.classList.add("hidden");
      chatForm.classList.add("hidden");
      chatAccessBadge.textContent = "Bloqueado";
    }

    organizerPanel.classList.toggle("hidden", !isOrganizer || isCanceled);
    renderPlayers();
  }

  function renderPlayers() {
    playersListEl.innerHTML = "";

    if (players.length === 0) {
      playersListEl.innerHTML = `<li class="player-item" style="color:var(--color-gray-text);">Nenhum participante confirmado ainda.</li>`;
      return;
    }

    players.forEach((player) => {
      const isMe = currentUserId && Number(player.id) === Number(currentUserId);
      const isPlayerOrg = Number(player.id) === Number(match.organizerId);
      const roleLabel = isPlayerOrg ? "Organizador" : "Confirmado";

      const avatarContent = player.foto
        ? `<img src="${player.foto}" alt="${player.name}" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`
        : player.name.charAt(0).toUpperCase();

      const li = document.createElement("li");
      li.className = "player-item";
      li.innerHTML = `
        <a href="tela-perfil-usuario.html?user=${player.id}" class="player-link">
          <div class="player-avatar">${avatarContent}</div>
          <div class="player-info">
            <strong>${player.name}${isMe ? " (Você)" : ""}</strong>
            <small>${roleLabel} • Nível ${player.level || "Intermediário"} • ${player.sports || "Esportes"}</small>
          </div>
        </a>
        ${
          isOrganizer && !isCanceled && !isMe
            ? `<button type="button" class="btn-remove-player" data-id="${player.id}">Remover</button>`
            : ""
        }
      `;
      playersListEl.appendChild(li);
    });
  }

  function renderMessages() {
    if (messages.length === 0) {
      chatMessagesEl.innerHTML = `<p style="text-align:center; color:var(--color-gray-text); font-size:0.9rem; margin:auto;">Nenhuma mensagem ainda. Comece a conversa!</p>`;
      return;
    }

    chatMessagesEl.innerHTML = messages
      .map(
        (m) => `
        <div class="msg-bubble ${m.mine ? "mine" : ""}">
          <span class="msg-sender">${m.sender}</span>
          <span>${m.text}</span>
        </div>
      `
      )
      .join("");
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  async function loadChatMessages() {
    if (!isUserJoined) return;
    try {
      messages = await WimeAPI.chat.getMessages(matchId);
      renderMessages();
    } catch (err) {
      console.warn("Erro ao carregar mensagens:", err.message);
    }
  }

  function startChatPolling() {
    if (chatInterval) clearInterval(chatInterval);
    if (isUserJoined && !isCanceled) {
      chatInterval = setInterval(loadChatMessages, 5000);
    }
  }

  btnTogglePresence.addEventListener("click", async () => {
    try {
      if (isUserJoined) {
        if (!confirm("Deseja cancelar sua presença? Sua vaga será liberada imediatamente.")) return;
        await WimeAPI.matches.leave(matchId);
        showNotification("Presença cancelada", "Sua vaga foi liberada.");
      } else {
        await WimeAPI.matches.join(matchId);
        showNotification("Presença confirmada!", `Você entrou na sala de "${match.title}".`);
      }
      await fetchMatch();
      renderMatch();
      await loadChatMessages();
      startChatPolling();
    } catch (err) {
      alert(err.message || "Não foi possível atualizar sua presença.");
    }
  });

  playersListEl.addEventListener("click", async (e) => {
    if (e.target.classList.contains("btn-remove-player")) {
      const id = e.target.getAttribute("data-id");
      const target = players.find((p) => String(p.id) === String(id));
      if (target && confirm(`Remover ${target.name} da partida?`)) {
        try {
          await WimeAPI.matches.removeParticipant(matchId, id);
          await fetchMatch();
          renderMatch();
          showNotification("Participante removido", `${target.name} foi removido e 1 vaga foi liberada.`);
        } catch (err) {
          alert(err.message || "Erro ao remover participante.");
        }
      }
    }
  });

  document.getElementById("btnUpdateTime").addEventListener("click", async () => {
    const newDate = document.getElementById("newDateInput").value;
    const newTime = document.getElementById("newTimeInput").value;
    if (!newDate && !newTime) {
      alert("Informe a data ou o horário para salvar.");
      return;
    }
    try {
      await WimeAPI.matches.update(matchId, {
        date: newDate || undefined,
        time: newTime || undefined,
        tipo: newDate ? "partida" : undefined
      });
      await fetchMatch();
      renderMatch();
      showNotification("📅 Data/Horário Atualizado!", `Os participantes de "${match.title}" foram notificados.`);
    } catch (err) {
      alert(err.message || "Erro ao atualizar data/horário.");
    }
  });

  document.getElementById("btnCancelMatch").addEventListener("click", async () => {
    if (!confirm("Tem certeza que deseja cancelar esta partida? Todos os participantes serão avisados.")) return;
    try {
      await WimeAPI.matches.update(matchId, { status: "cancelada" });
      await fetchMatch();
      renderMatch();
      startChatPolling();
      showNotification("🚨 Partida Cancelada", `A partida "${match.title}" foi cancelada.`);
    } catch (err) {
      alert(err.message || "Erro ao cancelar partida.");
    }
  });

  document.getElementById("btnShareWhatsApp").addEventListener("click", () => {
    const url = window.location.href;
    const text = encodeURIComponent(`Bora jogar "${match.title}" no Wime? Confirme sua vaga: ${url}`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  });

  document.getElementById("btnShareInstagram").addEventListener("click", () => {
    navigator.clipboard.writeText(window.location.href);
    alert("Link direto da partida copiado!");
  });

  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("chatInput");
    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    try {
      await WimeAPI.chat.sendMessage(matchId, text);
      await loadChatMessages();
    } catch (err) {
      alert(err.message || "Erro ao enviar mensagem.");
      input.value = text;
    }
  });

  const ok = await fetchMatch();
  if (ok) {
    renderMatch();
    await loadChatMessages();
    startChatPolling();
  }
});
