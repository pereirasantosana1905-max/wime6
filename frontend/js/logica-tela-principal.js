document.addEventListener("DOMContentLoaded", async () => {
  if (!window.WimeAPI || !WimeAPI.requireAuth()) return;

  WimeAPI.syncHeader();

  // Logout pelo menu hambúrguer
  const menuLogout = document.getElementById("menuLogout") || document.getElementById("btnMenuLogout");
  if (menuLogout) {
    menuLogout.addEventListener("click", (e) => {
      e.preventDefault();
      WimeAPI.auth.logout();
      window.location.href = "tela-inicial.html";
    });
  }

  // Menu Hambúrguer
  const menuBtn = document.getElementById("menuBtn");
  const hamburgerMenu = document.getElementById("hamburgerMenu");
  if (menuBtn && hamburgerMenu) {
    menuBtn.addEventListener("click", () => {
      menuBtn.classList.toggle("active");
      hamburgerMenu.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", hamburgerMenu.classList.contains("show"));
    });
  }

  const imgMap = {
    futebol: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=600&q=80",
    volei: "https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=600&q=80",
    basquete: "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=600&q=80",
    futevolei: "https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=600&q=80",
    tenis: "https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=600&q=80",
    xadrez: "https://images.unsplash.com/photo-1529699211952-734e80c4d42b?auto=format&fit=crop&w=600&q=80",
    tabuleiro: "https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=600&q=80"
  };

  const centerCoords = [-25.4284, -49.2733];
  let allMatches = [];

  // --- RENDERIZAÇÃO DOS CARDS ---
  const matchesList = document.getElementById("matchesList");

  function renderMatchCards(list, errorMsg = "") {
    matchesList.innerHTML = "";

    if (errorMsg) {
      matchesList.innerHTML = `
        <div style="text-align:center; padding:32px; background:#fff; border-radius:12px; border:1.5px solid #AC94DE;">
          <p style="color:#991b1b; font-weight:600; margin-bottom:10px;">⚠️ ${errorMsg}</p>
          <button type="button" class="btn-join" onclick="location.reload()">Tentar Novamente</button>
        </div>
      `;
      return;
    }

    if (list.length === 0) {
      matchesList.innerHTML = `
        <div style="text-align:center; padding:36px; background:#fff; border-radius:12px; border:1.5px solid #AC94DE;">
          <p style="font-size:1.05rem; font-weight:700; color:var(--color-dark); margin-bottom:6px;">Nenhuma partida ou grupo encontrado</p>
          <p style="color:var(--color-gray-text); font-size:0.9rem; margin-bottom:16px;">Tente ajustar os filtros ou crie uma nova partida ou grupo de interesse agora mesmo.</p>
          <button type="button" class="btn-join" id="btnEmptyCreate">➕ Criar Partida / Grupo</button>
        </div>
      `;
      const btnEmpty = document.getElementById("btnEmptyCreate");
      if (btnEmpty) btnEmpty.addEventListener("click", () => createMatchModal.classList.remove("hidden"));
      return;
    }

    list.forEach((m) => {
      const remaining = Math.max(0, m.max - m.current);
      const badgeVis = m.visibility === "privada" ? "🔒 Privada" : "🌐 Pública";
      const badgeTipo = m.tipo === "grupo" ? "👥 Grupo de Interesse" : "📅 Partida";
      const generoLabel = m.genero || "Misto";
      const generoIcon = generoLabel === "Mulher" ? "👩" : generoLabel === "Homem" ? "👨" : "🤝";
      const sportLabel = m.sport.charAt(0).toUpperCase() + m.sport.slice(1);
      const dateText =
        !m.date || m.date === "A definir"
          ? "🗓️ Data e horário a combinar"
          : `📅 ${m.date} às ${m.time}`;
      const slotsText =
        remaining === 0
          ? `Lotado (${m.current}/${m.max})`
          : `${remaining} ${remaining === 1 ? "vaga disponível" : "vagas disponíveis"} (${m.current}/${m.max})`;

      const card = document.createElement("article");
      card.className = "match-card";
      card.setAttribute("data-id", m.id);
      card.innerHTML = `
        <div class="match-image-container">
          <img src="${imgMap[m.sport] || imgMap.futebol}" alt="${m.title}" class="match-img">
          <span class="match-badge">${sportLabel}</span>
        </div>
        <div class="match-body">
          <div class="match-info">
            <h3>${m.title} <span class="visibility-badge">${badgeTipo}</span> <span class="visibility-badge">${generoIcon} ${generoLabel}</span> <span class="visibility-badge">${badgeVis}</span></h3>
            <p>📍 ${m.location} (${m.distance} km) • ${dateText}</p>
            <span class="slots-highlight ${remaining === 0 ? "full" : ""}">${slotsText}</span>
          </div>
          <div class="card-actions">
            <button class="btn-join btn-toggle-join ${m.joined ? "joined" : ""}">${m.joined ? "Confirmado ✓" : m.tipo === "grupo" ? "Tenho Interesse" : "Participar"}</button>
            <button class="btn-share" data-title="${m.title}" data-id="${m.id}">Convidar</button>
            <a href="tela-detalhes-partida.html?id=${m.id}" class="btn-room">Sala & Chat</a>
          </div>
        </div>
      `;
      matchesList.appendChild(card);
    });
  }

  // --- FILTROS COMBINADOS + SINCRONIZAÇÃO COM API ---
  const filterBtns = document.querySelectorAll(".filter-btn");
  const typeFilter = document.getElementById("typeFilter");
  const genderFilter = document.getElementById("genderFilter");
  const radiusFilter = document.getElementById("radiusFilter");
  const dateFilter = document.getElementById("dateFilter");
  const searchInput = document.getElementById("searchInput");
  const btnSearch = document.getElementById("btnSearch");
  let selectedSport = "todos";

  function applySearchFilter() {
    const term = searchInput.value.toLowerCase().trim();
    const filtered = allMatches.filter((m) =>
      `${m.title} ${m.sport} ${m.genero || ""} ${m.location} ${m.date} ${m.time}`.toLowerCase().includes(term)
    );
    renderMatchCards(filtered);
  }

  async function refreshMatches() {
    const maxRadius = parseInt(radiusFilter.value, 10);
    const tipo = typeFilter ? typeFilter.value : "todos";
    const genero = genderFilter ? genderFilter.value : "todos";

    try {
      allMatches = await WimeAPI.matches.list({
        sport: selectedSport,
        tipo,
        genero,
        radius: maxRadius,
        dateFilter: dateFilter.value,
        q: searchInput.value.trim()
      });
      renderMatchCards(allMatches);
    } catch (err) {
      if (!WimeAPI.isRunningOnServer()) {
        allMatches = [
          { id: "1", title: "Futebol Society da Terça", sport: "futebol", tipo: "partida", genero: "Misto", location: "Quadra Central", distance: 1.2, date: "2026-12-05", time: "19:00", visibility: "publica", current: 6, max: 10, joined: false },
          { id: "2", title: "Vôlei de Praia Feminino", sport: "volei", tipo: "partida", genero: "Mulher", location: "Arena Sol", distance: 2.5, date: "2026-12-06", time: "10:00", visibility: "publica", current: 4, max: 8, joined: false },
          { id: "3", title: "Basquete 3x3 Masculino", sport: "basquete", tipo: "grupo", genero: "Homem", location: "Praça da Espanha", distance: 1.8, date: "A definir", time: "A definir", visibility: "publica", current: 3, max: 6, joined: false }
        ].filter((m) => (genero === "todos" || m.genero === genero) && (selectedSport === "todos" || m.sport === selectedSport));
        renderMatchCards(allMatches);
      } else {
        renderMatchCards([], "Não foi possível carregar as partidas do servidor.");
      }
      console.error(err);
    }
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedSport = btn.getAttribute("data-sport");
      refreshMatches();
    });
  });

  if (typeFilter) typeFilter.addEventListener("change", refreshMatches);
  if (genderFilter) genderFilter.addEventListener("change", refreshMatches);
  radiusFilter.addEventListener("change", refreshMatches);
  dateFilter.addEventListener("change", refreshMatches);
  searchInput.addEventListener("input", applySearchFilter);
  if (btnSearch) btnSearch.addEventListener("click", refreshMatches);

  // --- CRIAR NOVA PARTIDA / GRUPO ---
  const btnCreateMatch = document.getElementById("btnCreateMatch");
  const createMatchModal = document.getElementById("createMatchModal");
  const btnCloseModal = document.getElementById("btnCloseModal");
  const btnCancelModal = document.getElementById("btnCancelModal");
  const formCreateMatch = document.getElementById("formCreateMatch");
  const matchTypeSelect = document.getElementById("matchType");
  const flexibleDateCheck = document.getElementById("flexibleDateCheck");
  const dateMatchInput = document.getElementById("dateMatch");
  const timeMatchInput = document.getElementById("timeMatch");
  const dateTimeRow = document.getElementById("dateTimeRow");

  const toggleModal = () => createMatchModal.classList.toggle("hidden");

  function syncFlexibleDateUI() {
    const isFlexible = flexibleDateCheck.checked;
    dateMatchInput.required = !isFlexible;
    timeMatchInput.required = !isFlexible;
    dateTimeRow.style.opacity = isFlexible ? "0.45" : "1";
    dateMatchInput.disabled = isFlexible;
    timeMatchInput.disabled = isFlexible;
  }

  matchTypeSelect.addEventListener("change", () => {
    if (matchTypeSelect.value === "grupo") {
      flexibleDateCheck.checked = true;
    } else {
      flexibleDateCheck.checked = false;
    }
    syncFlexibleDateUI();
  });

  flexibleDateCheck.addEventListener("change", syncFlexibleDateUI);

  btnCreateMatch.addEventListener("click", toggleModal);
  btnCloseModal.addEventListener("click", toggleModal);
  btnCancelModal.addEventListener("click", toggleModal);

  formCreateMatch.addEventListener("submit", async (e) => {
    e.preventDefault();
    const tipo = matchTypeSelect.value;
    const title = document.getElementById("titleMatch").value.trim();
    const sport = document.getElementById("sportCategory").value;
    const genero = document.getElementById("genderCategory") ? document.getElementById("genderCategory").value : "Misto";
    const location = document.getElementById("locationMatch").value.trim();
    const isFlexible = flexibleDateCheck.checked;
    const date = isFlexible ? "A definir" : dateMatchInput.value;
    const time = isFlexible ? "A definir" : timeMatchInput.value;
    const visibility = document.getElementById("visibilityMatch").value;
    const max = parseInt(document.getElementById("maxPlayersMatch").value, 10);
    const lat = centerCoords[0] + (Math.random() - 0.5) * 0.015;
    const lng = centerCoords[1] + (Math.random() - 0.5) * 0.015;

    try {
      const res = await WimeAPI.matches.create({
        title,
        sport,
        tipo,
        genero,
        location,
        lat,
        lng,
        date,
        time,
        visibility,
        maxPlayers: max
      });
      formCreateMatch.reset();
      syncFlexibleDateUI();
      toggleModal();

      if (visibility === "privada" && res && res.ID_PARTIDA) {
        window.location.href = `tela-detalhes-partida.html?id=${res.ID_PARTIDA}`;
        return;
      }
      await refreshMatches();
    } catch (err) {
      alert(err.message || "Erro ao criar.");
    }
  });

  // --- PARTICIPAR / CANCELAR PRESENÇA E COMPARTILHAR ---
  const shareModal = document.getElementById("shareModal");
  const shareMatchTitle = document.getElementById("shareMatchTitle");
  const shareLinkInput = document.getElementById("shareLinkInput");
  const btnShareWhatsApp = document.getElementById("btnShareWhatsApp");
  const btnShareInstagram = document.getElementById("btnShareInstagram");

  document.getElementById("btnCloseShare").addEventListener("click", () => shareModal.classList.add("hidden"));
  btnShareInstagram.addEventListener("click", () => {
    navigator.clipboard.writeText(shareLinkInput.value);
    alert("Link copiado! Cole na sua DM ou Stories do Instagram.");
  });

  matchesList.addEventListener("click", async (e) => {
    const card = e.target.closest(".match-card");
    if (!card) return;
    const matchId = card.getAttribute("data-id");
    const matchObj = allMatches.find((m) => String(m.id) === String(matchId));

    if (e.target.classList.contains("btn-toggle-join") && matchObj) {
      try {
        if (!matchObj.joined) {
          if (matchObj.current >= matchObj.max) {
            alert("Esta partida já está lotada!");
            return;
          }
          await WimeAPI.matches.join(matchObj.id);
        } else {
          await WimeAPI.matches.leave(matchObj.id);
        }
        await refreshMatches();
      } catch (err) {
        alert(err.message || "Erro ao atualizar presença.");
      }
    }

    if (e.target.classList.contains("btn-share") && matchObj) {
      const baseUrl = window.location.href.replace("tela-principal-partidas.html", `tela-detalhes-partida.html?id=${matchObj.id}`);
      shareMatchTitle.textContent = matchObj.title;
      shareLinkInput.value = baseUrl;
      const msg = encodeURIComponent(`Bora jogar "${matchObj.title}" no Wime? Confirme sua vaga aqui: ${baseUrl}`);
      btnShareWhatsApp.href = `https://api.whatsapp.com/send?text=${msg}`;
      shareModal.classList.remove("hidden");
    }
  });

  // --- VALIDAÇÃO PÓS-PARTIDA DINÂMICA ---
  async function checkPendingValidation() {
    try {
      const pending = await WimeAPI.matches.pendingValidation();
      if (!pending || !pending.ID_PARTIDA) return;

      const banner = document.getElementById("postMatchValidation");
      const textEl = document.getElementById("validationMatchText");
      textEl.innerHTML = `O jogo <em>${pending.TITULO}</em> (${pending.DATA_PARTIDA} às ${pending.HORA_PARTIDA}) realmente aconteceu?`;
      banner.classList.remove("hidden");

      const handleValidation = async (aconteceu) => {
        banner.classList.add("hidden");
        try {
          await WimeAPI.matches.validate(pending.ID_PARTIDA, aconteceu);
          alert(
            aconteceu
              ? "Obrigado! Local e organizador validados com sucesso."
              : "Registramos que a partida não ocorreu. Obrigado pelo feedback!"
          );
        } catch (err) {
          console.warn(err.message);
        }
      };

      document.getElementById("btnValidateYes").onclick = () => handleValidation(true);
      document.getElementById("btnValidateNo").onclick = () => handleValidation(false);
    } catch {
      // Sem validações pendentes
    }
  }

  // --- ONBOARDING ---
  const onboardingModal = document.getElementById("onboardingModal");
  const onboardingContent = document.getElementById("onboardingContent");
  const onboardingDots = document.getElementById("onboardingDots");
  const btnNextOnboarding = document.getElementById("btnNextOnboarding");
  const slides = [
    { icon: "🔍", title: "Encontre jogos perto de você", desc: "Filtre partidas e grupos de interesse por esporte, data ou raio de 5 km a 15 km." },
    { icon: "⚡", title: "Confirme em poucos cliques", desc: "Veja quantas vagas restam, garanta sua presença e entre no chat exclusivo para combinar os detalhes." },
    { icon: "➕", title: "Organize partidas ou grupos", desc: "Crie jogos com data marcada ou grupos com data a combinar e receba avisos quando alguém entrar." }
  ];
  let currentSlide = 0;

  function renderOnboarding() {
    const slide = slides[currentSlide];
    onboardingContent.innerHTML = `<div class="onboarding-icon">${slide.icon}</div><h4>${slide.title}</h4><p style="color:var(--color-gray-text); font-size:0.9rem; margin-top:6px;">${slide.desc}</p>`;
    onboardingDots.innerHTML = slides.map((_, i) => `<span class="step-dot ${i === currentSlide ? "active" : ""}"></span>`).join("");
    btnNextOnboarding.textContent = currentSlide === slides.length - 1 ? "Começar!" : "Próximo";
  }

  function closeOnboarding() {
    onboardingModal.classList.add("hidden");
    localStorage.setItem("wime_onboarding_done", "true");
  }

  if (!localStorage.getItem("wime_onboarding_done")) {
    renderOnboarding();
    onboardingModal.classList.remove("hidden");
  }

  btnNextOnboarding.addEventListener("click", () => {
    if (currentSlide < slides.length - 1) {
      currentSlide++;
      renderOnboarding();
    } else {
      closeOnboarding();
    }
  });
  document.getElementById("btnSkipOnboarding").addEventListener("click", closeOnboarding);
  document.getElementById("btnCloseOnboarding").addEventListener("click", closeOnboarding);
  document.getElementById("btnOpenOnboarding").addEventListener("click", () => {
    currentSlide = 0;
    renderOnboarding();
    onboardingModal.classList.remove("hidden");
  });

  await refreshMatches();
  await checkPendingValidation();
});
