(function () {
  "use strict";

  var ROOT = new URL(document.currentScript.src).pathname.replace(/\/admin\/js\/wa\.js$/, "");
  var API = ROOT + "/api/config.php";

  var SAMPLE_PESANAN = {
    items:   "- Oli Mesin Yamalube 1L x2\n- Busi NGK CPR9EA x1",
    total:   "Rp 135.000",
    invoice: "INV-1024",
  };
  var SAMPLE_PANGGILAN = {
    nama:    "Budi Santoso",
    alamat:  "Jl. Melati No. 5, Malang",
    kendaraan: "Toyota Avanza 2018",
    motor:     "Toyota Avanza 2018",   // placeholder lama, tetap didukung
    keluhan:   "Mesin tidak bisa distarter, bunyi klik saja",
  };

  var PLACEHOLDERS_PESANAN   = ["items", "total", "invoice"];
  var PLACEHOLDERS_PANGGILAN = ["nama", "alamat", "kendaraan", "motor", "keluhan"];
  var LOCATION_SHARE_NOTE = "Setelah mengirim pesan pemanggilan ini, silakan bagikan lokasi Anda lewat Share location atau Live location di WhatsApp.";

  var form = document.getElementById("wa-form");
  if (!form) return;

  var elNomor     = form.elements.nomor;
  var elNama      = form.elements.nama;
  var elFormat    = form.elements.format;
  var elFormatPanggil = form.elements.format_panggilan;
  var elFormatLupa = form.elements.format_lupa_password;
  var elNomorPermission = document.getElementById("wa-nomor-permission");
  var elStatus    = document.getElementById("wa-status");
  var elPreviewTo = document.getElementById("wa-preview-to");
  var elPreviewBody        = document.getElementById("wa-preview-body");
  var elPreviewPanggilBody = document.getElementById("wa-preview-panggil-body");
  var currentUser = window.SLAuth && window.SLAuth.getCurrentUser();
  var canChangeNumber = !!currentUser && String(currentUser.username).toLowerCase() === "admin";

  elNomor.readOnly = !canChangeNumber;
  if (elNomorPermission) elNomorPermission.hidden = canChangeNumber;

  function fillTemplate(text, sample) {
    return text.replace(/\{(\w+)\}/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(sample, key) ? sample[key] : match;
    });
  }

  function updatePreview() {
    var number    = elNomor.value.trim();
    var recipient = elNama.value.trim();
    if (elPreviewTo) {
      elPreviewTo.textContent = [number || "Nomor belum diisi", recipient || "Nama belum diisi"].join(" · ");
    }
    if (elPreviewBody) {
      elPreviewBody.textContent = elFormat.value.trim()
        ? fillTemplate(elFormat.value, SAMPLE_PESANAN)
        : "Format pesanan masih kosong.";
    }
    if (elPreviewPanggilBody && elFormatPanggil) {
      elPreviewPanggilBody.textContent = elFormatPanggil.value.trim()
        ? fillTemplate(elFormatPanggil.value, SAMPLE_PANGGILAN)
          .replace(/Jenis Kendaraan:/gi, "Kendaraan:") + "\n\n" + LOCATION_SHARE_NOTE
        : "Format panggilan masih kosong.";
    }
  }

  function setError(field, message) {
    var errId = "wa-" + field.name + "-error";
    var errEl = document.getElementById(errId);
    if (!errEl) return;
    if (message) {
      field.setAttribute("aria-invalid", "true");
      errEl.textContent = message;
      errEl.hidden = false;
    } else {
      field.removeAttribute("aria-invalid");
      errEl.hidden = true;
    }
  }

  function cleanPhone(value) {
    return value.replace(/[\s\-().+]/g, "");
  }

  function unknownPlaceholders(text, known) {
    var found = [];
    text.replace(/\{(\w+)\}/g, function (match, key) {
      if (known.indexOf(key) === -1 && found.indexOf(match) === -1) found.push(match);
      return match;
    });
    return found;
  }

  function validate() {
    var firstInvalid = null;

    function check(field, message) {
      setError(field, message);
      if (message && !firstInvalid) firstInvalid = field;
    }

    var number = cleanPhone(elNomor.value);
    check(elNomor, /^(08|62)\d{8,13}$/.test(number)
      ? "" : "Masukkan nomor WhatsApp yang valid, misalnya 081234567890 atau 6281234567890.");

    check(elNama, elNama.value.trim() ? "" : "Nama penerima wajib diisi.");

    var textPesanan = elFormat.value.trim();
    var unknownP    = unknownPlaceholders(textPesanan, PLACEHOLDERS_PESANAN);
    if (!textPesanan) {
      check(elFormat, "Format pesanan wajib diisi.");
    } else if (unknownP.length) {
      check(elFormat, "Placeholder tidak dikenal: " + unknownP.join(", ") + ". Gunakan {items}, {total}, atau {invoice}.");
    } else {
      check(elFormat, "");
    }

    if (elFormatPanggil) {
      var textPanggil  = elFormatPanggil.value.trim();
      var unknownPangg = unknownPlaceholders(textPanggil, PLACEHOLDERS_PANGGILAN);
      if (!textPanggil) {
        check(elFormatPanggil, "Format panggilan wajib diisi.");
      } else if (unknownPangg.length) {
        check(elFormatPanggil, "Placeholder tidak dikenal: " + unknownPangg.join(", ") +
          ". Gunakan {nama}, {alamat}, {kendaraan}, atau {keluhan}.");
      } else {
        check(elFormatPanggil, "");
      }
    }

    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  function loadConfig() {
    fetch(API)
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json.ok) return;
        var c = json.data;
        elNomor.value  = c.wa_number  || "";
        elNama.value   = c.wa_nama    || "";
        elFormat.value = c.format_pesanan || "";
        if (elFormatPanggil) elFormatPanggil.value = c.format_panggilan || "";
        if (elFormatLupa) elFormatLupa.value = c.format_lupa_password || "";
        updatePreview();
      })
      .catch(function () {
        updatePreview();
      });
  }

  var liveFields = [elNomor, elNama, elFormat];
  if (elFormatPanggil) liveFields.push(elFormatPanggil);

  liveFields.forEach(function (field) {
    field.addEventListener("input", function () {
      setError(field, "");
      elStatus.hidden = true;
      updatePreview();
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    elStatus.hidden = true;
    if (!validate()) return;

    var payload = {
      wa_number:        cleanPhone(elNomor.value),
      wa_nama:          elNama.value.trim(),
      format_pesanan:   elFormat.value,
      format_panggilan: elFormatPanggil ? elFormatPanggil.value : undefined,
      format_lupa_password: elFormatLupa ? elFormatLupa.value : undefined,
    };

    var submitBtn = form.querySelector("[type=submit]");
    if (submitBtn) submitBtn.disabled = true;

    fetch(API, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(payload),
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (submitBtn) submitBtn.disabled = false;
        if (!json.ok) throw new Error(json.message || "Gagal menyimpan.");
        elNomor.value = json.data.wa_number;
        updatePreview();
        elStatus.className   = "form-status form-status--ok";
        elStatus.textContent = "Tersimpan.";
        elStatus.hidden      = false;
      })
      .catch(function (err) {
        if (submitBtn) submitBtn.disabled = false;
        elStatus.className   = "form-status form-status--error";
        elStatus.textContent = "Gagal menyimpan: " + err.message;
        elStatus.hidden      = false;
      });
  });

  loadConfig();
})();
