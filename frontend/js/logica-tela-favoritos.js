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

  const favoritesList = document.getElementById("favoritesList");
  try {
    const matches = await WimeAPI.matches.history();
    if (!matches.length) {
      favoritesList.innerHTML = `
        <div class="info-card" style="text-align:center;">
          <p>Você ainda não participou de nenhuma partida. <a href="tela-principal-partidas.html" style="color:var(--color-primary); font-weight:700;">Explorar partidas</a></p>
        </div>
      `;
      return;
    }

    const seenLocations = new Map();
    matches.forEach((m) => {
      if (!seenLocations.has(m.location)) {
        seenLocations.set(m.location, { location: m.location, sport: m.sport, lastMatchId: m.id, lastTitle: m.title });
      }
    });

    favoritesList.innerHTML = Array.from(seenLocations.values())
      .map(
        (loc) => `
        <div class="info-card">
          <div class="card-title-group">
            <h3>${loc.location}</h3>
            <span class="fav-icon">★</span>
          </div>
          <p>🏅 ${loc.sport} • Última partida: <a href="tela-detalhes-partida.html?id=${loc.lastMatchId}" style="color:var(--color-primary); font-weight:600;">${loc.lastTitle}</a></p>
        </div>
      `
      )
      .join("");
  } catch (err) {
    favoritesList.innerHTML = `<div class="info-card"><p>Erro ao carregar locais: ${err.message}</p></div>`;
  }
});
