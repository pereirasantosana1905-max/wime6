document.addEventListener("DOMContentLoaded", () => {
  const token = window.WimeAPI ? WimeAPI.getToken() : localStorage.getItem("wime_token");
  const savedUser = window.WimeAPI ? WimeAPI.getCurrentUser() : JSON.parse(localStorage.getItem("wime_user") || "null");

  const onServer = window.WimeAPI ? WimeAPI.isRunningOnServer() : false;
  const routes = {
    login: onServer && token ? "tela-principal-partidas.html" : "tela-login.html",
    cadastro: "tela-cadastro.html",
    explorar: !onServer || token ? "tela-principal-partidas.html" : "tela-login.html",
    ajuda: "tela-ajuda-suporte.html"
  };

  const loginBtn = document.querySelector('.pill-btn[data-action="login"] .pill-label');
  if (token && savedUser && savedUser.nome && loginBtn) {
    loginBtn.textContent = `Continuar como ${savedUser.nome}`;
  }

  document.querySelectorAll(".pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-action");
      const target = routes[action];
      if (target) {
        window.location.href = target;
      }
    });
  });
});
