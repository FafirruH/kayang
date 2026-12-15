(function () {
  "use strict";

  var DEFAULT_TEMPLATE = "Halo Admin Sumber Lancar, saya lupa password akun saya:\n\nUsername: {username}\nNama Lengkap: {nama}\n\nMohon bantuannya untuk reset password. Terima kasih.";
  var WA_NUMBER = (window.SL_CONFIG && window.SL_CONFIG.WA_NUMBER) || "6285804600649";

  var form = document.getElementById("forgot-form");
  var msg = document.getElementById("auth-msg");
  if (!form) return;

  var config = null;
  if (window.SLApi) {
    SLApi.getAppConfig().then(function (data) { config = data; }).catch(function () { config = null; });
  }

  function showError(text) {
    msg.textContent = text;
    msg.className = "auth-msg auth-msg--error";
    msg.hidden = false;
  }

  var validator = window.SLValidate ? SLValidate.attach(form, [
    { name: "username", required: true,
      validate: function (v) { return SLValidate.isUsername(v.trim()) ? "" : SLValidate.messages.username; } },
    { name: "nama_lengkap", required: true,
      validate: function (v) { return SLValidate.isName(v.trim(), 2, 100) ? "" : "Nama lengkap harus 2-100 karakter."; } }
  ]) : null;

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    msg.hidden = true;

    if (validator) {
      if (!validator.validateAll()) return;
    } else {
      var username = form.elements.username.value.trim();
      var nama = form.elements.nama_lengkap.value.trim();
      if (username.length < 3) { showError("Username minimal 3 karakter."); form.elements.username.focus(); return; }
      if (nama.length < 2) { showError("Nama lengkap wajib diisi."); form.elements.nama_lengkap.focus(); return; }
    }

    var username = form.elements.username.value.trim();
    var nama = form.elements.nama_lengkap.value.trim();

    var template = (config && config.format_lupa_password) || DEFAULT_TEMPLATE;
    var text = template
      .replace(/\{username\}/g, username)
      .replace(/\{nama\}/g, nama);
    var number = (config && config.wa_number) || WA_NUMBER;

    window.open("https://wa.me/" + number + "?text=" + encodeURIComponent(text), "_blank", "noopener");
  });
})();
