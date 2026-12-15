(function () {
  "use strict";

  var Auth = window.SLAuth;
  var params = new URLSearchParams(window.location.search);
  var message = document.getElementById("auth-msg");

  var current = Auth.getCurrentUser();
  if (current) {
    Auth.redirectAfterLogin(current, params.get("next"));
    return;
  }

  function showMessage(text, type) {
    message.textContent = text;
    message.className = "auth-msg auth-msg--" + type;
    message.hidden = false;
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

  var loginForm = document.getElementById("login-form");
  if (loginForm) {
    if (params.get("registered") === "1") {
      showMessage("Akun berhasil dibuat. Silakan masuk.", "ok");
    } else if (params.get("required") === "1") {
      showMessage("Silakan masuk untuk melanjutkan.", "info");
    }

    var loginValidator = window.SLValidate ? SLValidate.attach(loginForm, [
      { name: "username", required: true, requiredMessage: "Username wajib diisi.",
        validate: function (v) { return SLValidate.isUsername(v.trim()) ? "" : SLValidate.messages.username; } },
      { name: "password", required: true, requiredMessage: "Password wajib diisi." }
    ]) : null;

    loginForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var usernameEl = loginForm.elements.username;
      var passwordEl = loginForm.elements.password;
      var submitBtn  = loginForm.querySelector("[type=submit]");

      if (loginValidator) {
        if (!loginValidator.validateAll()) return;
      } else if (usernameEl.value.trim() === "" || passwordEl.value === "") {
        showMessage("Username dan password wajib diisi.", "error");
        (usernameEl.value.trim() === "" ? usernameEl : passwordEl).focus();
        return;
      }

      if (window.SLApi) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Masuk...";

        SLApi.post("/api/auth/login", {
          username: usernameEl.value.trim(),
          password: passwordEl.value
        })
        .then(function (res) {
          var u = res.data || res;
          var frontendRole = u.role === "ADMIN" ? "admin" : (u.role === "MECHANIC" ? "mechanic" : "client");
          try {
            localStorage.setItem(Auth.SESSION_KEY, JSON.stringify({
              id: u.id,
              username: u.username,
              name: u.nama_lengkap || u.username,
              role: frontendRole,
              source: "backend"
            }));
          } catch (e) { }

          var user = { username: u.username, name: u.nama_lengkap || u.username, role: frontendRole };
          Auth.redirectAfterLogin(user, params.get("next"));
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Login";
          passwordEl.value = "";
          passwordEl.focus();
          var msg = err && err.status === 401
            ? "Username atau password salah."
            : err && err.status === 0
              ? "Gagal terhubung ke server. Periksa koneksi lalu coba lagi."
              : err && err.message
                ? err.message
                : "Login gagal. Coba lagi.";
          showMessage(msg, "error");
        });

        return;
      }

      var result = Auth.login(usernameEl.value, passwordEl.value);
      if (!result.ok) {
        showMessage(result.error, "error");
        passwordEl.value = "";
        passwordEl.focus();
        return;
      }
      Auth.redirectAfterLogin(result.user, params.get("next"));
    });
  }

  var registerForm = document.getElementById("register-form");
  if (registerForm) {
    var registerFields = ["username", "nama_lengkap", "password", "password2", "no_whatsapp", "alamat"];

    function codePointLength(value) {
      return Array.from(value).length;
    }

    function passwordByteLength(value) {
      return typeof TextEncoder === "function"
        ? new TextEncoder().encode(value).length
        : value.length;
    }

    var usernameField = registerForm.elements.username;
    var usernameStatus = document.getElementById("username-status");
    var usernameTimer = null;
    var usernameRequestId = 0;
    var usernameController = null;
    var checkedUsername = "";
    var usernameAvailability = null;
    var usernameCheckPromise = null;

    function setUsernameStatus(text, type) {
      if (!usernameStatus) return;
      usernameStatus.textContent = text;
      usernameStatus.className = "auth-field__status" + (type ? " auth-field__status--" + type : "");
      usernameStatus.hidden = !text;
    }

    function cancelUsernameCheck() {
      clearTimeout(usernameTimer);
      usernameTimer = null;
      usernameRequestId += 1;
      if (usernameController) usernameController.abort();
      usernameController = null;
      checkedUsername = "";
      usernameAvailability = null;
      usernameCheckPromise = null;
      setUsernameStatus("", "");
    }

    function checkUsernameAvailability(username) {
      if (checkedUsername === username) {
        if (usernameAvailability !== null) return Promise.resolve(usernameAvailability);
        if (usernameCheckPromise) return usernameCheckPromise;
      }

      if (!window.SLApi) {
        setUsernameStatus("Tidak dapat memeriksa username karena API belum tersedia.", "error");
        return Promise.resolve(null);
      }

      clearTimeout(usernameTimer);
      usernameTimer = null;
      if (usernameController) usernameController.abort();
      var requestId = ++usernameRequestId;
      checkedUsername = username;
      usernameAvailability = null;
      setUsernameStatus("Memeriksa ketersediaan username...", "pending");

      var controller = typeof AbortController === "function" ? new AbortController() : null;
      usernameController = controller;
      var request = SLApi.get(
        "/api/auth/username-availability",
        { username: username },
        controller ? { signal: controller.signal } : undefined
      ).then(function (res) {
        if (requestId !== usernameRequestId || usernameField.value.trim() !== username) return null;
        var data = res.data || res;
        if (!data || typeof data.available !== "boolean") {
          throw new Error("Respons pemeriksaan username tidak valid.");
        }

        usernameAvailability = data.available;
        usernameController = null;
        usernameCheckPromise = null;
        if (data.available) {
          setFieldError("username", "");
          setUsernameStatus("Username tersedia.", "ok");
        } else {
          setFieldError("username", "Username sudah dipakai.");
          setUsernameStatus("", "");
        }
        return data.available;
      }).catch(function (err) {
        if (requestId !== usernameRequestId || (err && err.name === "AbortError")) return null;
        usernameController = null;
        usernameAvailability = null;
        usernameCheckPromise = null;
        setUsernameStatus("Gagal memeriksa username. Coba lagi.", "error");
        return null;
      });
      usernameCheckPromise = request;
      return request;
    }

    function validateRegisterField(name, showRequired) {
      var value = registerForm.elements[name].value;
      var trimmed = value.trim();
      var error = "";
      var isEmpty = name === "password" || name === "password2" ? value === "" : !trimmed;

      if (isEmpty) {
        if (showRequired && name !== "alamat") error = "Wajib diisi.";
      } else if (name === "username") {
        if (codePointLength(trimmed) < 3 || codePointLength(trimmed) > 50 ||
            !/^[A-Za-z0-9_.]+$/.test(trimmed)) {
          error = "Username hanya boleh 3-50 karakter berupa huruf, angka, titik, atau garis bawah.";
        }
      } else if (name === "nama_lengkap") {
        if (codePointLength(trimmed) < 2 || codePointLength(trimmed) > 100) {
          error = "Nama lengkap harus 2-100 karakter.";
        }
      } else if (name === "password") {
        var passwordLength = codePointLength(value);
        if (passwordLength < 8 || passwordByteLength(value) > 72) {
          error = "Password minimal 8 karakter dan maksimal 72 byte.";
        }
      } else if (name === "password2") {
        var confirmationLength = codePointLength(value);
        if (confirmationLength < 8 || passwordByteLength(value) > 72) {
          error = "Konfirmasi password minimal 8 karakter dan maksimal 72 byte.";
        } else if (value !== registerForm.elements.password.value) {
          error = "Konfirmasi password tidak cocok.";
        }
      } else if (name === "no_whatsapp") {
        if (!/^\d+$/.test(value)) {
          error = "Nomor WhatsApp hanya boleh berisi angka.";
        } else if (value.length > 15 || !/^(08|62)\d{8,13}$/.test(value)) {
          error = "Masukkan nomor WhatsApp yang valid, contoh: 081234567890.";
        }
      } else if (name === "alamat" && codePointLength(trimmed) > 500) {
        error = "Alamat maksimal 500 karakter.";
      }

      setFieldError(name, error);
      return !error;
    }

    registerFields.forEach(function (name) {
      var field = registerForm.elements[name];
      field.addEventListener("input", function () {
        message.hidden = true;
        if (name === "no_whatsapp" && /\D/.test(field.value)) {
          field.value = field.value.replace(/\D/g, "");
          setFieldError(name, "Nomor WhatsApp hanya boleh berisi angka.");
          return;
        }
        var valid = validateRegisterField(name, false);
        if (name === "username") {
          cancelUsernameCheck();
          if (valid && field.value.trim()) {
            var value = field.value.trim();
            setUsernameStatus("Memeriksa ketersediaan username...", "pending");
            usernameTimer = setTimeout(function () {
              checkUsernameAvailability(value);
            }, 350);
          }
        }
        if (name === "password") validateRegisterField("password2", false);
      });
      field.addEventListener("blur", function () {
        var valid = validateRegisterField(name, true);
        if (name === "username") {
          if (valid && field.value.trim()) checkUsernameAvailability(field.value.trim());
          else cancelUsernameCheck();
        }
        if (name === "password") validateRegisterField("password2", false);
      });
    });

    var whatsappField = registerForm.elements.no_whatsapp;
    whatsappField.addEventListener("beforeinput", function (event) {
      if (event.inputType && event.inputType.indexOf("insert") === 0 &&
          typeof event.data === "string" && /\D/.test(event.data)) {
        event.preventDefault();
        setFieldError("no_whatsapp", "Nomor WhatsApp hanya boleh berisi angka.");
      }
    });
    whatsappField.addEventListener("paste", function (event) {
      var pasted = event.clipboardData && event.clipboardData.getData("text");
      if (typeof pasted === "string" && /\D/.test(pasted)) {
        event.preventDefault();
        setFieldError("no_whatsapp", "Nomor WhatsApp hanya boleh berisi angka.");
      }
    });

    registerForm.addEventListener("submit", function (event) {
      event.preventDefault();
      message.hidden = true;
      var firstInvalid = null;
      registerFields.forEach(function (name) {
        if (!validateRegisterField(name, true) && !firstInvalid) {
          firstInvalid = registerForm.elements[name];
        }
      });
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      var username    = registerForm.elements.username.value.trim();
      var nama_lengkap = registerForm.elements.nama_lengkap.value.trim();
      var password    = registerForm.elements.password.value;
      var password2   = registerForm.elements.password2.value;
      var no_whatsapp = registerForm.elements.no_whatsapp.value.trim();
      var alamat      = registerForm.elements.alamat.value.trim();

      var submitBtn = registerForm.querySelector("[type=submit]");
      if (checkedUsername !== username || usernameAvailability !== true) {
        if (checkedUsername === username && usernameAvailability === false) {
          setFieldError("username", "Username sudah dipakai.");
          usernameField.focus();
          return;
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Memeriksa username...";
        }
        checkUsernameAvailability(username).then(function (available) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Register";
          }
          if (usernameField.value.trim() !== username) return;
          if (available) {
            if (typeof registerForm.requestSubmit === "function") {
              registerForm.requestSubmit();
            } else {
              registerForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
            }
          } else if (available === false) {
            usernameField.focus();
          }
        });
        return;
      }

      if (window.SLApi) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Mendaftar...";

        SLApi.post("/api/auth/register", {
          username:     username,
          password:     password,
          password2:    password2,
          nama_lengkap: nama_lengkap,
          no_telepon:   no_whatsapp,
          alamat:       alamat
        })
        .then(function () {
          window.location.href = "login.html?registered=1";
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Register";
          if (err && err.status === 409 && /username/i.test(err.message || "")) {
            checkedUsername = username;
            usernameAvailability = false;
            setFieldError("username", "Username sudah dipakai.");
            usernameField.focus();
          }
          var firstErrorField = null;
          var details = err && err.status === 422 ? err.details : null;
          if (details) {
            registerFields.forEach(function (name) {
              if (!Object.prototype.hasOwnProperty.call(details, name)) return;
              var detail = details[name];
              if (Array.isArray(detail)) detail = detail.join(" ");
              setFieldError(name, String(detail));
              if (!firstErrorField) firstErrorField = registerForm.elements[name];
            });
          }
          if (firstErrorField) firstErrorField.focus();
          var msg = err && err.status === 422 && err.details
            ? Object.values(err.details).join(" ")
            : (err && err.message ? err.message : "Gagal mendaftar. Coba lagi.");
          showMessage(msg, "error");
        });
        return;
      }

      var result = Auth.registerClient({
        username: username,
        nama_lengkap: nama_lengkap,
        password: password,
        password2: password2,
        no_whatsapp: no_whatsapp,
        alamat: alamat
      });
      if (!result.ok) {
        if (result.field) {
          setFieldError(result.field, result.error);
          registerForm.elements[result.field].focus();
        } else {
          showMessage(result.error, "error");
        }
        return;
      }
      window.location.href = "login.html?registered=1";
    });
  }
})();
