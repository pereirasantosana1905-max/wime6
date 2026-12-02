document.addEventListener("DOMContentLoaded", async () => {
  if (!window.WimeAPI || !WimeAPI.requireAuth()) return;

  WimeAPI.syncHeader();

  const menuBtn = document.getElementById("menuBtn");
  const hamburgerMenu = document.getElementById("hamburgerMenu");
  if (menuBtn && hamburgerMenu) {
    menuBtn.addEventListener("click", () => {
      menuBtn.classList.toggle("active");
      hamburgerMenu.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", hamburgerMenu.classList.contains("show"));
    });
  }

  const avisosList = document.getElementById("avisosList");
  const btnMarkAllRead = document.getElementById("btnMarkAllRead");

  async function loadNotifications() {
    try {
      const notifications = await WimeAPI.notifications.list();
      if (!notifications.length) {
        avisosList.innerHTML = `
          <div class="info-card" style="text-align:center;">
            <p style="color:var(--color-gray-text);">Você não tem notificações no momento. Quando alguém entrar na sua partida ou grupo, ou quando houver mensagens e mudanças de horário, você será avisado aqui!</p>
          </div>
        `;
        return;
      }

      avisosList.innerHTML = notifications
        .map((n) => {
          const isUnread = !n.LIDA;
          const dateLabel = n.CRIADA_EM ? new Date(n.CRIADA_EM).toLocaleString("pt-BR") : "Recente";
          return `
            <div class="info-card" style="${isUnread ? "border-left: 4px solid var(--color-dark); background: #F6F4FF;" : ""}">
              <div class="card-title-group">
                <h3>${n.TITULO}</h3>
                <span class="date-badge">${isUnread ? "Nova • " : ""}${dateLabel}</span>
              </div>
              <p>${n.MENSAGEM} ${
                n.ID_PARTIDA
                  ? `<a href="tela-detalhes-partida.html?id=${n.ID_PARTIDA}" style="color:var(--color-primary); font-weight:700;">Abrir Sala & Chat →</a>`
                  : ""
              }</p>
            </div>
          `;
        })
        .join("");
    } catch (err) {
      avisosList.innerHTML = `<div class="info-card"><p>Erro ao carregar notificações: ${err.message}</p></div>`;
    }
  }

  if (btnMarkAllRead) {
    btnMarkAllRead.addEventListener("click", async () => {
      try {
        await WimeAPI.notifications.markAllRead();
        const badge = document.getElementById("notifBadgeCount");
        if (badge) badge.style.display = "none";
        await loadNotifications();
      } catch (err) {
        alert(err.message || "Erro ao marcar notificações.");
      }
    });
  }

  await loadNotifications();
});
