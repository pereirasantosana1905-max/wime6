document.addEventListener("DOMContentLoaded", async () => {
  if (!window.WimeAPI || !WimeAPI.requireAuth()) return;

  WimeAPI.syncHeader();

  const menuBtn = document.getElementById("menuBtn");
  const hamburgerMenu = document.getElementById("hamburgerMenu");
  const upcomingList = document.getElementById("upcomingList");
  const pastList = document.getElementById("pastList");

  if (menuBtn && hamburgerMenu) {
    menuBtn.addEventListener("click", () => {
      menuBtn.classList.toggle("active");
      hamburgerMenu.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", hamburgerMenu.classList.contains("show"));
    });
  }

  async function loadUserHistory() {
    try {
      const matches = await WimeAPI.matches.history();
      const todayStr = new Date().toISOString().split("T")[0];

      const activeMatches = matches.filter((m) => m.status === "ativa" && m.date >= todayStr);
      const pastMatches = matches.filter((m) => m.status !== "ativa" || m.date < todayStr);

      if (activeMatches.length === 0) {
        upcomingList.innerHTML = `
          <div class="empty-state">
            Você ainda não tem partidas futuras confirmadas. <a href="tela-principal-partidas.html" style="color:var(--color-primary); font-weight:700;">Explorar partidas</a>
          </div>
        `;
      } else {
        upcomingList.innerHTML = activeMatches
          .map(
            (m) => `
            <div class="info-card" data-id="${m.id}">
              <div class="card-title-group">
                <h3>${m.title} <span class="role-badge ${m.isOrganizer ? "org" : "part"}">${m.isOrganizer ? "Organizador" : "Participante"}</span></h3>
                <span class="status-badge" style="background:var(--color-accent); color:var(--color-dark); border:1px solid var(--color-dark);">${m.isOrganizer ? "Ativa" : "Confirmado"}</span>
              </div>
              <p>📍 ${m.location} • 📅 ${m.date} às ${m.time} • 👥 ${m.players.length}/${m.maxPlayers} Jogadores</p>
              <div>
                <a href="tela-detalhes-partida.html?id=${m.id}" class="btn-open-room">Abrir Sala & Chat</a>
                <button class="btn-cancel-slot" data-id="${m.id}" data-action="${m.isOrganizer ? "cancelar-evento" : "sair"}">
                  ${m.isOrganizer ? "Cancelar partida" : "Cancelar minha presença"}
                </button>
              </div>
            </div>
          `
          )
          .join("");
      }

      if (pastMatches.length === 0) {
        pastList.innerHTML = `<div class="empty-state">Nenhuma partida anterior registrada ainda.</div>`;
      } else {
        pastList.innerHTML = pastMatches
          .map((m) => {
            const playersLinks = m.players
              .map((p) => `<a href="tela-perfil-usuario.html?user=${p.id}">${p.name}</a>`)
              .join(", ");

            return `
              <div class="info-card">
                <div class="card-title-group">
                  <h3>${m.title} <span class="role-badge ${m.isOrganizer ? "org" : "part"}">${m.isOrganizer ? "Organizador" : "Participante"}</span></h3>
                  <span class="status-badge encerrado">${m.status === "cancelada" ? "Cancelada" : "Encerrado"}</span>
                </div>
                <p>📍 ${m.location} • 📅 ${m.date} às ${m.time} • 👥 ${m.players.length}/${m.maxPlayers} Jogadores</p>
                ${playersLinks ? `<div class="played-with">👥 Jogadores: ${playersLinks}</div>` : ""}
              </div>
            `;
          })
          .join("");
      }
    } catch (err) {
      upcomingList.innerHTML = `<div class="empty-state">Erro ao carregar histórico: ${err.message}</div>`;
      pastList.innerHTML = "";
    }
  }

  if (upcomingList) {
    upcomingList.addEventListener("click", async (e) => {
      if (e.target.classList.contains("btn-cancel-slot")) {
        const action = e.target.getAttribute("data-action");
        const card = e.target.closest(".info-card");
        const matchId = e.target.getAttribute("data-id");

        try {
          if (action === "sair") {
            if (!confirm("Deseja cancelar sua presença? Sua vaga será liberada imediatamente.")) return;
            await WimeAPI.matches.leave(matchId);
            card.remove();
            alert("Presença cancelada e vaga liberada!");
          } else if (action === "cancelar-evento") {
            if (!confirm("Deseja cancelar esta partida? Todos os participantes confirmados serão notificados.")) return;
            await WimeAPI.matches.update(matchId, { status: "cancelada" });
            await loadUserHistory();
            alert("Partida cancelada e notificações enviadas aos participantes.");
          }
        } catch (err) {
          alert(err.message || "Erro ao atualizar partida.");
        }
      }
    });
  }

  await loadUserHistory();
});
