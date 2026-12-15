(function () {
  "use strict";

  var form = document.getElementById("service-form");
  var submitButton = document.getElementById("service-submit");
  var configStatus = document.getElementById("service-config-status");
  var statusField = form ? form.elements.status : null;
  var noteField = form ? form.elements.catatan : null;
  var noteLabel = document.getElementById("catatan-label");
  var waNumber = "";
  var waName = "Admin Sumber Lancar";

  if (!form || !submitButton || !configStatus || !statusField || !noteField) return;

  SLApi.getAppConfig().then(function (config) {
    var number = String(config.wa_number || "").replace(/\D/g, "");
    if (!number) throw new Error("Nomor WhatsApp Admin belum diatur.");

    waNumber = number;
    waName = String(config.wa_nama || waName).trim() || waName;
    configStatus.textContent = "Pesan akan dikirim ke " + waName + ".";
    submitButton.disabled = false;
    submitButton.querySelector("span").textContent = "Kirim Konfirmasi via WhatsApp";
  }).catch(function (error) {
    console.error("[konfirmasi-servis] Gagal memuat konfigurasi WhatsApp Admin.", error);
    configStatus.classList.add("service-form__status--error");
    configStatus.textContent = "Nomor WhatsApp Admin tidak dapat dimuat. Muat ulang halaman untuk mencoba kembali.";
  });

  function setError(name, message) {
    var field = form.elements[name];
    var error = document.getElementById(name + "-error");
    if (!field || !error) return;

    if (message) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", error.id);
      error.textContent = message;
      error.hidden = false;
    } else {
      field.removeAttribute("aria-invalid");
      if (name === "catatan") field.setAttribute("aria-describedby", "catatan-hint");
      else field.removeAttribute("aria-describedby");
      error.hidden = true;
    }
  }

  var validator = window.SLValidate ? SLValidate.attach(form, [
    { name: "pelanggan", required: true, requiredMessage: "Nama pelanggan wajib diisi.",
      validate: function (v) { return SLValidate.isName(v.trim(), 2, 100) ? "" : "Nama pelanggan harus 2-100 karakter."; } },
    { name: "kendaraan", required: true, requiredMessage: "Kendaraan wajib diisi.",
      validate: function (v) { return SLValidate.cpLen(v.trim()) > 100 ? "Kendaraan maksimal 100 karakter." : ""; } },
    { name: "catatan", describedby: "catatan-hint",
      validate: function (v) {
        if (statusField.value === "Belum selesai" && !v.trim()) {
          return "Catatan alasan servis belum selesai wajib diisi.";
        }
        return SLValidate.cpLen(v.trim()) > 1000 ? "Catatan maksimal 1000 karakter." : "";
      } }
  ]) : null;

  function updateNoteRequirement() {
    var needsNote = statusField.value === "Belum selesai";
    noteField.required = needsNote;
    noteLabel.textContent = needsNote ? "Catatan (wajib)" : "Catatan (opsional)";
    if (validator) validator.validateField("catatan", false);
    else if (!needsNote || noteField.value.trim()) setError("catatan", "");
  }

  statusField.addEventListener("change", updateNoteRequirement);
  updateNoteRequirement();

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    var pelanggan = form.elements.pelanggan.value.trim();
    var kendaraan = form.elements.kendaraan.value.trim();
    var catatan = noteField.value.trim();
    var status = statusField.value;

    if (validator) {
      if (!validator.validateAll()) return;
    } else {
      var firstInvalid = null;
      function check(name, value, message) {
        setError(name, value ? "" : message);
        if (!value && !firstInvalid) firstInvalid = form.elements[name];
      }
      check("pelanggan", pelanggan, "Nama pelanggan wajib diisi.");
      check("kendaraan", kendaraan, "Kendaraan wajib diisi.");
      if (status === "Belum selesai") check("catatan", catatan, "Catatan alasan servis belum selesai wajib diisi.");
      else setError("catatan", "");
      if (firstInvalid) { firstInvalid.focus(); return; }
    }
    if (!waNumber) return;

    var user = SLAuth.getCurrentUser();
    var mechanicName = user && user.name ? user.name : user.username;
    var message = [
      "Halo " + waName + ", saya ingin mengonfirmasi servis.",
      "",
      "Montir: " + mechanicName,
      "Nama pelanggan: " + pelanggan,
      "Kendaraan: " + kendaraan,
      "Status: " + status,
      "Catatan: " + (catatan || "-")
    ].join("\n");
    var url = "https://wa.me/" + waNumber + "?text=" + encodeURIComponent(message);

    window.open(url, "_blank", "noopener");
  });
})();
