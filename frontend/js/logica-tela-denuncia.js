document.addEventListener("DOMContentLoaded", () => {
  if (window.WimeAPI) {
    WimeAPI.syncHeader();
  }

  const menuBtn = document.getElementById("menuBtn");
  const hamburgerMenu = document.getElementById("hamburgerMenu");

  if (menuBtn && hamburgerMenu) {
    menuBtn.addEventListener("click", () => {
      menuBtn.classList.toggle("active");
      hamburgerMenu.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", hamburgerMenu.classList.contains("show"));
    });
  }

  const formDenuncia = document.getElementById("formDenuncia");
  const mensagemSucesso = document.getElementById("mensagemSucesso");

  if (formDenuncia && mensagemSucesso) {
    formDenuncia.addEventListener("submit", async (e) => {
      e.preventDefault();

      const motivo = document.getElementById("motivo").value;
      const denunciado = document.getElementById("denunciado").value.trim();
      const descricao = document.getElementById("descricao").value.trim();

      try {
        await WimeAPI.reports.create(motivo, `[Alvo: ${denunciado}] ${descricao}`);
        mensagemSucesso.classList.remove("hidden");
        formDenuncia.reset();

        setTimeout(() => {
          window.location.href = "tela-principal-partidas.html";
        }, 2200);
      } catch (err) {
        alert(err.message || "Não foi possível registrar a denúncia.");
      }
    });
  }
});
