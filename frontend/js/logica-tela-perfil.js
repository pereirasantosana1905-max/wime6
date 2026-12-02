document.addEventListener("DOMContentLoaded", async () => {
  if (!window.WimeAPI || !WimeAPI.requireAuth()) return;

  WimeAPI.syncHeader();

  const params = new URLSearchParams(window.location.search);
  const currentUser = WimeAPI.getCurrentUser() || {};
  const rawUserParam = params.get("user");
  const targetId = !rawUserParam || rawUserParam === "voce" ? currentUser.id : rawUserParam;

  function renderProfile({ name, foto, bio, level, matches, location, sports, isOwn }) {
    const avatarEl = document.getElementById("playerBigAvatar");
    if (foto) {
      avatarEl.innerHTML = `<img src="${foto}" alt="${name}" style="width:100%; height:100%; object-fit:cover; border-radius:50%;">`;
    } else {
      avatarEl.textContent = (name || "U").charAt(0).toUpperCase();
    }

    document.getElementById("playerName").textContent = name || "Jogador Wime";
    document.getElementById("playerBio").textContent = bio || "Membro da comunidade esportiva Wime.";
    document.getElementById("playerLevel").textContent = level || "Intermediário";
    document.getElementById("playerMatches").textContent = matches ?? 0;
    document.getElementById("playerLocation").textContent = location || "Não informada";

    const tagsContainer = document.getElementById("playerSportsTags");
    const list = Array.isArray(sports) && sports.length ? sports : ["Futebol"];
    tagsContainer.innerHTML = list.map((sport) => `<span class="sport-pill">${sport}</span>`).join("");

    const btnEdit = document.getElementById("btnEditMyProfile");
    const btnReport = document.getElementById("btnReportProfile");
    if (isOwn) {
      if (btnEdit) btnEdit.style.display = "inline-block";
      if (btnReport) btnReport.style.display = "none";
    }
  }

  try {
    const data = await WimeAPI.users.getById(targetId);
    const isOwn = currentUser.id && Number(data.id) === Number(currentUser.id);
    renderProfile({
      name: data.nome,
      foto: data.foto,
      bio: `Jogador nível ${data.nivel || "Intermediário"} na comunidade Wime.`,
      level: data.nivel,
      matches: data.partidasJogadas,
      location: data.endereco || "Não informada",
      sports: data.esportes,
      isOwn
    });
  } catch (err) {
    document.getElementById("playerName").textContent = "Perfil não encontrado";
    document.getElementById("playerBio").textContent = err.message || "Não foi possível carregar os dados deste jogador.";
  }
});
