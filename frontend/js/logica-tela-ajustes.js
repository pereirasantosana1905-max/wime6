document.addEventListener("DOMContentLoaded", async () => {
  if (!window.WimeAPI || !WimeAPI.requireAuth()) return;

  WimeAPI.syncHeader();

  const menuBtn = document.getElementById("menuBtn");
  const hamburgerMenu = document.getElementById("hamburgerMenu");
  const formAjustes = document.getElementById("formAjustes");
  const fotoInput = document.getElementById("fotoPerfil");
  const avatarImg = document.getElementById("avatarPreviewImg");
  const avatarLetter = document.getElementById("avatarPreviewLetter");
  const btnDeletarConta = document.getElementById("btnDeletarConta");

  if (menuBtn && hamburgerMenu) {
    menuBtn.addEventListener("click", () => {
      menuBtn.classList.toggle("active");
      hamburgerMenu.classList.toggle("show");
      menuBtn.setAttribute("aria-expanded", hamburgerMenu.classList.contains("show"));
    });
  }

  function fillForm(user) {
    if (!user) return;
    if (user.nome) {
      document.getElementById("nome").value = user.nome;
      avatarLetter.textContent = user.nome.charAt(0).toUpperCase();
    }
    if (user.email) document.getElementById("email").value = user.email;
    if (user.endereco) document.getElementById("endereco").value = user.endereco;
    if (user.nivel) document.getElementById("nivel").value = user.nivel;
    const prefEl = document.getElementById("preferenciaGenero");
    if (prefEl && user.preferenciaGenero) prefEl.value = user.preferenciaGenero;
    if (user.notificacoes) document.getElementById("notificacoes").value = user.notificacoes;
    if (user.foto) {
      avatarImg.src = user.foto;
      avatarImg.style.display = "block";
      avatarLetter.style.display = "none";
    }
    if (Array.isArray(user.esportes)) {
      document.querySelectorAll('input[name="esportes"]').forEach((cb) => {
        cb.checked = user.esportes.includes(cb.value);
      });
    }
  }

  // Preenche primeiro com o cache da sessão e depois sincroniza com o MySQL
  fillForm(WimeAPI.getCurrentUser());
  try {
    const freshUser = await WimeAPI.auth.me();
    fillForm(freshUser);
    WimeAPI.syncHeader();
  } catch (err) {
    console.warn("Não foi possível atualizar dados do perfil:", err.message);
  }

  fotoInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      avatarImg.src = reader.result;
      avatarImg.style.display = "block";
      avatarLetter.style.display = "none";
    };
    reader.readAsDataURL(file);
  });

  formAjustes.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = document.getElementById("nome").value.trim();
    const email = document.getElementById("email").value.trim();
    const endereco = document.getElementById("endereco").value.trim();
    const nivel = document.getElementById("nivel").value;
    const preferenciaGenero = document.getElementById("preferenciaGenero") ? document.getElementById("preferenciaGenero").value : "Misto";
    const notificacoes = document.getElementById("notificacoes").value;
    const esportes = Array.from(document.querySelectorAll('input[name="esportes"]:checked')).map(
      (cb) => cb.value
    );
    const foto = avatarImg.style.display === "block" ? avatarImg.src : "";

    try {
      const updated = await WimeAPI.users.updateMe({
        nome,
        email,
        endereco,
        nivel,
        preferencia_genero: preferenciaGenero,
        esporte: esportes.length ? esportes : ["Futebol"],
        foto,
        notificacoes
      });
      fillForm(updated);
      WimeAPI.syncHeader();
      alert("Alterações salvas com sucesso no banco de dados!");
    } catch (err) {
      alert(err.message || "Erro ao salvar alterações.");
    }
  });

  btnDeletarConta.addEventListener("click", async () => {
    if (
      !confirm(
        "Tem certeza que deseja deletar sua conta e apagar todos os seus dados pessoais? Esta ação não pode ser desfeita."
      )
    ) {
      return;
    }

    try {
      await WimeAPI.users.deleteMe();
      localStorage.clear();
      alert("Sua conta e todos os seus dados foram apagados.");
      window.location.href = "tela-inicial.html";
    } catch (err) {
      alert(err.message || "Erro ao deletar conta.");
    }
  });
});
