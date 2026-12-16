(function () {
  "use strict";

  var WA_NUMBER  = (window.SL_CONFIG && window.SL_CONFIG.WA_NUMBER) || "62895326202002";

  var form    = document.querySelector(".call-form");
  var btnSend = form ? form.querySelector(".btn-send") : null;
  if (!form || !btnSend) return;

  var config = null;

  SLApi.getAppConfig()
    .then(function (data) { config = data; })
    .catch(function () { config = { wa_number: WA_NUMBER, format_panggilan: null }; });

  var validator = window.SLValidate ? SLValidate.attach(form, [
    { name: "nama", required: true, requiredMessage: "Nama lengkap wajib diisi.",
      validate: function (v) { return SLValidate.isName(v.trim(), 2, 100) ? "" : "Nama lengkap harus 2-100 karakter."; } },
    { name: "alamat", required: true, requiredMessage: "Alamat / lokasi wajib diisi.",
      validate: function (v) { return SLValidate.cpLen(v.trim()) > 500 ? "Alamat maksimal 500 karakter." : ""; } },
    { name: "kendaraan", required: true, requiredMessage: "Kendaraan wajib diisi.",
      validate: function (v) { return SLValidate.cpLen(v.trim()) > 100 ? "Kendaraan maksimal 100 karakter." : ""; } },
    { name: "keluhan", required: true, requiredMessage: "Keluhan wajib diisi.",
      validate: function (v) { return SLValidate.cpLen(v.trim()) > 1000 ? "Keluhan maksimal 1000 karakter." : ""; } }
  ]) : null;

  function buildMessage() {
    var nama    = form.elements.nama.value.trim();
    var alamat  = form.elements.alamat.value.trim();
    var kendaraan = form.elements.kendaraan.value.trim();
    var keluhan = form.elements.keluhan.value.trim();

    var template = (config && config.format_panggilan)
      ? config.format_panggilan
      : "Halo Admin Sumber Lancar, saya ingin memanggil montir:\n\nNama: {nama}\nLokasi: {alamat}\nKendaraan: {kendaraan}\nKeluhan: {keluhan}\n\nMohon segera dibantu. Terima kasih.";

    return template
      .replace(/\{nama\}/g,    nama)
      .replace(/\{alamat\}/g,  alamat)
      .replace(/\{kendaraan\}/g, kendaraan)
      .replace(/\{motor\}/g,   kendaraan)
      .replace(/\{keluhan\}/g, keluhan)
      .replace(/Jenis Kendaraan:/gi, "Kendaraan:") +
      "\n\nSetelah mengirim pesan pemanggilan ini, silakan bagikan lokasi Anda lewat Share location atau Live location di WhatsApp.";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (validator && !validator.validateAll()) return;

    var number  = (config && config.wa_number) ? config.wa_number : "6285804600649";
    var message = buildMessage();
    var url     = "https://wa.me/" + number + "?text=" + encodeURIComponent(message);

    window.open(url, "_blank", "noopener");
  });
})();
