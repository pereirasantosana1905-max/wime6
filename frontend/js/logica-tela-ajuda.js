document.addEventListener("DOMContentLoaded", () => {
  const isLogged = Boolean(window.WimeAPI && WimeAPI.getToken());
  const sidebar = document.getElementById("ajudaSidebar");
  const topBar = document.getElementById("ajudaTopBar");
  const btnBackTop = document.getElementById("btnBackTop");
  const loggedUserBox = document.getElementById("loggedUserBox");
  const guestActionsBox = document.getElementById("guestActionsBox");
  const mainContent = document.querySelector(".main-content");

  if (isLogged) {
    WimeAPI.syncHeader();
  } else {
    if (sidebar) sidebar.style.display = "none";
    if (topBar) {
      topBar.style.left = "0";
      topBar.style.width = "100%";
    }
    if (mainContent) {
      mainContent.style.marginLeft = "0";
      mainContent.style.width = "100%";
    }
    if (btnBackTop) btnBackTop.href = "tela-inicial.html";
    if (loggedUserBox) loggedUserBox.style.display = "none";
    if (guestActionsBox) guestActionsBox.style.display = "flex";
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
});
