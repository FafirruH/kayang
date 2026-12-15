(function () {
  "use strict";

  var Auth = window.SLAuth;
  var form = document.getElementById("config-form");
  if (!form) return;

  var message = document.getElementById("auth-msg");
  var FIELDS = ["username", "nama_lengkap", "no_telepon", "alamat", "password"];
  var original = { username: "", nama_lengkap: "", no_telepon: "", alamat: "" };

  var modal = document.getElementById("verify-modal");
  var verifyForm = document.getElementById("verify-form");
  var verifyInput = document.getElementById("verify-password");
  var verifyError = document.getElementById("verify-error");
  var verifySubmit = document.getElementById("verify-submit");
  var verifyCancel = document.getElementById("verify-cancel");
  var pending = null;
  var lastFocus = null;

  function showMessage(text, type) {
    message.textContent = text;
    message.className = "auth-msg auth-msg--" + type;
    message.hidden = !text;
  }

  function setFieldError(name, text) {
    var input = document.getElementById(name);
    var error = document.getElementById(name + "-error");
    if (!input || !error) return;
    if (text) {
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", error.id);
      error.textContent = text;
      error.hidden = false;
    } else {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
      error.hidden = true;
    }
  }

  var validator = window.SLValidate ? SLValidate.attach(form, [
    { name: "username", required: true,
      validate: function (v) { return SLValidate.isUsername(v.trim()) ? "" : SLValidate.messages.username; } },
    { name: "nama_lengkap", required: true,
      validate: function (v) { return SLValidate.isName(v.trim(), 2, 100) ? "" : SLValidate.messages.nama; } },
    { name: "no_telepon", required: true, digitOnly: true,
      validate: function (v) { return SLValidate.isCustomerPhone(v.trim()) ? "" : SLValidate.messages.customerPhone; } },
    { name: "alamat",
      validate: function (v) { return SLValidate.cpLen(v.trim()) > 500 ? SLValidate.messages.alamat : ""; } },
    { name: "password", isBlankEmpty: true,
      validate: function (v) { return SLValidate.isPassword(v, 6, 72) ? "" : SLValidate.messages.passwordShort; } }
  ]) : null;

  function fill(data) {
    original = {
      username: data.username || "",
      nama_lengkap: data.nama_lengkap || "",
      no_telepon: data.no_telepon || "",
      alamat: data.alamat || ""
    };
    form.elements.username.value = original.username;
    form.elements.nama_lengkap.value = original.nama_lengkap;
    form.elements.no_telepon.value = original.no_telepon;
    form.elements.alamat.value = original.alamat;
    form.elements.password.value = "";
    if (validator) validator.clear();
  }

  function loadProfile() {
    var local = Auth.getProfile && Auth.getProfile();
    if (local) fill(local);
    if (!window.SLApi) return;
    SLApi.get("/api/auth/me").then(function (res) {
      if (res && res.data && res.data.username) fill(res.data);
    }).catch(function () { });
  }

  function collectChanges() {
    var values = {
      username: form.elements.username.value.trim(),
      nama_lengkap: form.elements.nama_lengkap.value.trim(),
      no_telepon: form.elements.no_telepon.value.trim(),
      alamat: form.elements.alamat.value.trim(),
      password: form.elements.password.value
    };
    if (validator) {
      if (!validator.validateAll()) return null;
    } else {
      var ok = true;
      function fail(name, text) { setFieldError(name, text); if (ok) form.elements[name].focus(); ok = false; }
      if (!SLValidate.isUsername(values.username)) fail("username", SLValidate.messages.username);
      if (!SLValidate.isName(values.nama_lengkap, 2, 100)) fail("nama_lengkap", SLValidate.messages.nama);
      if (!SLValidate.isCustomerPhone(values.no_telepon.replace(/[\s\-().+]/g, ""))) fail("no_telepon", SLValidate.messages.customerPhone);
      if (SLValidate.cpLen(values.alamat) > 500) fail("alamat", SLValidate.messages.alamat);
      if (values.password !== "" && !SLValidate.isPassword(values.password, 6, 72)) fail("password", SLValidate.messages.passwordShort);
      if (!ok) return null;
    }

    var changes = {};
    if (values.username.toLowerCase() !== original.username.toLowerCase()) changes.username = values.username;
    if (values.nama_lengkap !== original.nama_lengkap) changes.nama_lengkap = values.nama_lengkap;
    if (values.no_telepon !== original.no_telepon) changes.no_telepon = values.no_telepon;
    if (values.alamat !== original.alamat) changes.alamat = values.alamat;
    if (values.password !== "") changes.password = values.password;
    return changes;
  }

  function openModal() {
    lastFocus = document.activeElement;
    verifyInput.value = "";
    verifyError.hidden = true;
    verifyInput.removeAttribute("aria-invalid");
    modal.hidden = false;
    verifyInput.focus();
  }

  function closeModal() {
    modal.hidden = true;
    pending = null;
    verifyInput.value = "";
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function modalError(text) {
    verifyError.textContent = text;
    verifyError.hidden = !text;
    if (text) verifyInput.setAttribute("aria-invalid", "true");
    else verifyInput.removeAttribute("aria-invalid");
  }

  verifyCancel.addEventListener("click", closeModal);
  modal.addEventListener("click", function (event) {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", function (event) {
    if (modal.hidden) return;
    if (event.key === "Escape") { closeModal(); return; }
    if (event.key === "Tab") {
      var items = modal.querySelectorAll("input, button");
      var first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  function afterSaved(data) {
    try {
      var raw = localStorage.getItem(Auth.SESSION_KEY);
      var session = raw ? JSON.parse(raw) : null;
      if (session && session.source === "backend") {
        session.username = data.username || session.username;
        session.name = data.nama_lengkap || session.name;
        localStorage.setItem(Auth.SESSION_KEY, JSON.stringify(session));
      }
    } catch (e) { }

    closeModal();
    fill({
      username: data.username || original.username,
      nama_lengkap: data.nama_lengkap || original.nama_lengkap,
      no_telepon: data.no_telepon || original.no_telepon,
      alamat: data.alamat || original.alamat
    });
    showMessage("Perubahan akun berhasil disimpan.", "ok");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleFieldErrors(details) {
    var shown = false;
    Object.keys(details || {}).forEach(function (key) {
      if (key === "current_password") { modalError(String(details[key])); shown = true; }
    });
    return shown;
  }

  verifyForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!pending) return;
    var current = verifyInput.value;
    if (current === "") { modalError("Password wajib diisi."); verifyInput.focus(); return; }

    modalError("");
    verifySubmit.disabled = true;
    verifySubmit.textContent = "Memverifikasi...";

    function done() {
      verifySubmit.disabled = false;
      verifySubmit.textContent = "Verifikasi";
    }

    if (window.SLApi) {
      var body = { current_password: current };
      Object.keys(pending).forEach(function (k) { body[k] = pending[k]; });

      SLApi.patch("/api/auth/me", body)
        .then(function (res) {
          done();
          afterSaved(res.data || {});
        })
        .catch(function (err) {
          done();
          if (err && err.status === 422 && err.details) {
            if (handleFieldErrors(err.details)) { verifyInput.focus(); return; }
            var details = err.details;
            closeModal();
            Object.keys(details).forEach(function (key) {
              if (FIELDS.indexOf(key) !== -1) setFieldError(key, String(details[key]));
            });
            showMessage(err.message || "Data tidak valid.", "error");
            return;
          }
          if (err && err.status === 0 && Auth.updateProfile) {
            var local = Auth.updateProfile(current, pending);
            if (local.ok) { afterSaved(pending); return; }
            modalError(local.error);
            return;
          }
          if (err && err.status === 401) { window.location.replace(Auth.loginUrl(Auth.currentPath())); return; }
          modalError(err && err.message ? err.message : "Gagal menyimpan. Coba lagi.");
        });
      return;
    }

    var local = Auth.updateProfile(current, pending);
    done();
    if (local.ok) afterSaved(pending);
    else modalError(local.error);
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    showMessage("", "info");
    FIELDS.forEach(function (name) { setFieldError(name, ""); });

    var changes = collectChanges();
    if (changes === null) return;
    if (Object.keys(changes).length === 0) {
      showMessage("Belum ada data yang diubah.", "info");
      return;
    }
    pending = changes;
    openModal();
  });

  loadProfile();
})();
