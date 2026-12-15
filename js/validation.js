(function (global) {
  "use strict";

  function cpLen(value) {
    return Array.from(value).length;
  }

  function byteLen(value) {
    return typeof TextEncoder === "function"
      ? new TextEncoder().encode(value).length
      : value.length;
  }

  var CUSTOMER_PHONE = /^(08|62)\d{8,13}$/;
  var GENERIC_PHONE  = /^[0-9+\- ]+$/;
  var USERNAME       = /^[A-Za-z0-9_.]+$/;

  function isUsername(value) {
    return cpLen(value) >= 3 && cpLen(value) <= 50 && USERNAME.test(value);
  }

  function isName(value, min, max) {
    return cpLen(value) >= min && cpLen(value) <= max;
  }

  function isPassword(value, min, max) {
    return cpLen(value) >= min && byteLen(value) <= max;
  }

  function isCustomerPhone(value) {
    return /^\d+$/.test(value) && value.length <= 15 && CUSTOMER_PHONE.test(value);
  }

  function isGenericPhone(value) {
    return value.length >= 8 && value.length <= 20 && GENERIC_PHONE.test(value);
  }

  var MESSAGES = {
    required:          "Wajib diisi.",
    username:          "Username hanya boleh 3-50 karakter berupa huruf, angka, titik, atau garis bawah.",
    nama:              "Nama lengkap harus 2-100 karakter.",
    password:          "Password minimal 8 karakter dan maksimal 72 byte.",
    passwordShort:     "Password minimal 6 karakter.",
    passwordConfirm:   "Konfirmasi password tidak cocok.",
    customerPhone:     "Masukkan nomor WhatsApp yang valid, contoh: 081234567890.",
    customerPhoneOnly: "Nomor WhatsApp hanya boleh berisi angka.",
    genericPhone:      "Nomor telepon harus 8-20 karakter (angka, +, -, atau spasi).",
    alamat:            "Alamat maksimal 500 karakter."
  };

  // Field spec: { name, errorId?, describedby?, required?, requiredMessage?,
  //   isBlankEmpty?, digitOnly?, digitMessage?, validate?(value, form), revalidate?[] }
  function attach(form, spec) {
    if (!form || !Array.isArray(spec)) return null;

    var byName = {};
    spec.forEach(function (field) { byName[field.name] = field; });

    function setError(field, message) {
      var input = form.elements[field.name];
      var error = document.getElementById(field.errorId || field.name + "-error");
      if (!input) return;
      if (message) {
        input.setAttribute("aria-invalid", "true");
        if (error) {
          error.textContent = message;
          error.hidden = false;
          if (error.id) input.setAttribute("aria-describedby", error.id);
        }
      } else {
        input.removeAttribute("aria-invalid");
        if (error) {
          error.hidden = true;
          if (error.id && input.getAttribute("aria-describedby") === error.id) {
            if (field.describedby) input.setAttribute("aria-describedby", field.describedby);
            else input.removeAttribute("aria-describedby");
          }
        }
      }
    }

    function messageFor(field, showRequired) {
      var input = form.elements[field.name];
      if (!input) return "";
      var value = input.value;
      var empty = field.isBlankEmpty ? value === "" : !value.trim();
      if (empty) {
        return showRequired && field.required ? (field.requiredMessage || MESSAGES.required) : "";
      }
      return field.validate ? (field.validate(value, form) || "") : "";
    }

    function validateField(name, showRequired) {
      var field = byName[name];
      if (!field) return true;
      var message = messageFor(field, showRequired);
      setError(field, message);
      return !message;
    }

    function validateAll() {
      var firstInvalid = null;
      spec.forEach(function (field) {
        if (!validateField(field.name, true) && !firstInvalid) {
          firstInvalid = form.elements[field.name];
        }
      });
      if (firstInvalid && typeof firstInvalid.focus === "function") firstInvalid.focus();
      return !firstInvalid;
    }

    spec.forEach(function (field) {
      var input = form.elements[field.name];
      if (!input) return;

      input.addEventListener("input", function () {
        if (field.digitOnly && /\D/.test(input.value)) {
          input.value = input.value.replace(/\D/g, "");
          setError(field, field.digitMessage || MESSAGES.customerPhoneOnly);
          return;
        }
        validateField(field.name, false);
        (field.revalidate || []).forEach(function (name) { validateField(name, false); });
      });

      input.addEventListener("blur", function () {
        validateField(field.name, true);
        (field.revalidate || []).forEach(function (name) { validateField(name, false); });
      });

      if (field.digitOnly) {
        input.addEventListener("beforeinput", function (event) {
          if (event.inputType && event.inputType.indexOf("insert") === 0 &&
              typeof event.data === "string" && /\D/.test(event.data)) {
            event.preventDefault();
            setError(field, field.digitMessage || MESSAGES.customerPhoneOnly);
          }
        });
        input.addEventListener("paste", function (event) {
          var pasted = event.clipboardData && event.clipboardData.getData("text");
          if (typeof pasted === "string" && /\D/.test(pasted)) {
            event.preventDefault();
            setError(field, field.digitMessage || MESSAGES.customerPhoneOnly);
          }
        });
      }
    });

    return {
      validateAll: validateAll,
      validateField: validateField,
      setError: function (name, message) {
        var field = byName[name];
        if (field) setError(field, message);
      },
      clear: function () { spec.forEach(function (field) { setError(field, ""); }); },
      applyServerErrors: function (details) {
        var firstInvalid = null;
        Object.keys(details || {}).forEach(function (name) {
          if (!byName[name]) return;
          var detail = details[name];
          setError(byName[name], Array.isArray(detail) ? detail.join(" ") : String(detail));
          if (!firstInvalid) firstInvalid = form.elements[name];
        });
        if (firstInvalid && typeof firstInvalid.focus === "function") firstInvalid.focus();
        return !!firstInvalid;
      }
    };
  }

  global.SLValidate = {
    cpLen: cpLen,
    byteLen: byteLen,
    isUsername: isUsername,
    isName: isName,
    isPassword: isPassword,
    isCustomerPhone: isCustomerPhone,
    isGenericPhone: isGenericPhone,
    messages: MESSAGES,
    attach: attach
  };
})(window);
