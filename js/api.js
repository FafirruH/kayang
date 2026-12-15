(function (global) {
  "use strict";

  var CFG = global.SL_CONFIG || {};
  var BASE = String(CFG.API_BASE || "").replace(/\/+$/, "");
  var APP_ROOT = BASE.replace(/\/public$/, "");
  var STOCK_KEY = "sl_stock_changed";
  var unauthorizedHandlers = [];

  function ApiError(message, status, details) {
    this.name = "ApiError";
    this.message = message;
    this.status = status;
    this.details = details || {};
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.constructor = ApiError;

  function queryString(params) {
    var parts = [];
    Object.keys(params || {}).forEach(function (key) {
      var value = params[key];
      if (value === undefined || value === null || value === "") return;
      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
    });
    return parts.length ? "?" + parts.join("&") : "";
  }

  function request(method, path, query, body, options, isFormData) {
    var init = { method: method, credentials: "include", headers: { Accept: "application/json" } };
    if (options && options.signal) init.signal = options.signal;
    if (method !== "GET") {
      if (isFormData) {
        init.headers["X-Requested-With"] = "XMLHttpRequest";
        init.body = body;
      } else {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body || {});
      }
    }

    return fetch(BASE + path + queryString(query), init).then(function (res) {
      return res.text().then(function (text) {
        var json = null;
        if (text) {
          try { json = JSON.parse(text); } catch (e) { json = null; }
        }
        if (!res.ok) {
          var err = json && json.error ? json.error : {};
          var apiError = new ApiError(
            err.message || "Terjadi kesalahan pada server (" + res.status + ").",
            res.status,
            err.details
          );
          if (res.status === 401) {
            unauthorizedHandlers.forEach(function (fn) { try { fn(apiError); } catch (e) { } });
          }
          throw apiError;
        }
        if (!json || typeof json !== "object" || Array.isArray(json) ||
            !Object.prototype.hasOwnProperty.call(json, "data")) {
          throw new ApiError(
            "Respons server tidak valid. Perubahan belum dapat dikonfirmasi.",
            res.status
          );
        }
        return json;
      });
    }, function (error) {
      if (error && error.name === "AbortError") throw error;
      throw new ApiError("Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.", 0);
    });
  }

  function getAppConfig() {
    return global.fetch(APP_ROOT + "/api/config.php", {
      credentials: "include",
      headers: { Accept: "application/json" }
    }).then(function (res) {
      return res.json().then(function (json) {
        if (!res.ok || !json || !json.ok || !json.data) {
          throw new ApiError(
            json && json.message ? json.message : "Gagal memuat konfigurasi aplikasi.",
            res.status || 500
          );
        }
        return json.data;
      });
    });
  }

  function money(value) {
    var n = Math.round(Number(value) || 0);
    return "Rp " + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  var STATUS_CLASS = { PENDING: "badge--pending", COMPLETED: "badge--done", CANCELLED: "badge--off", EXPIRED: "badge--off" };
  var STATUS_TEXT  = { PENDING: "Pending", COMPLETED: "Selesai", CANCELLED: "Dibatalkan", EXPIRED: "Kedaluwarsa" };
  var TYPE_TEXT    = { OUT: "Penjualan", IN: "Pembelian", ADJ_IN: "Koreksi +", ADJ_OUT: "Koreksi -" };
  var STOCK_BADGE  = {
    "Tersedia": ["stock--ready", "Stok Tersedia"],
    "Menipis":  ["stock--low",   "Stok Menipis"],
    "Habis":    ["stock--empty", "Stok Habis"]
  };

  function statusBadgeClass(status) {
    return "badge " + (STATUS_CLASS[status] || "badge--pending");
  }

  function statusLabel(status) {
    return STATUS_TEXT[status] || status;
  }

  function typeLabel(type) {
    return TYPE_TEXT[type] || type;
  }

  function stockBadge(statusStok) {
    var pair = STOCK_BADGE[statusStok] || STOCK_BADGE["Tersedia"];
    return { cls: pair[0], text: pair[1] };
  }

  function shortDate(ts) {
    return ts ? new Date(ts).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-";
  }

  function debounce(fn, ms) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  function notifyStockChanged() {
    try { localStorage.setItem(STOCK_KEY, String(Date.now())); } catch (e) { }
  }

  function onStockChanged(callback) {
    global.addEventListener("storage", function (event) {
      if (event.key === STOCK_KEY) callback();
    });
  }

  function autoRefresh(fn, ms) {
    setInterval(function () { if (!document.hidden) fn(); }, ms || 30000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) fn(); });
  }

  global.SLApi = {
    ApiError: ApiError,
    base: BASE,
    getAppConfig: getAppConfig,
    get: function (path, query, options) { return request("GET", path, query, null, options); },
    post: function (path, body, options) { return request("POST", path, null, body, options); },
    upload: function (path, body, options) { return request("POST", path, null, body, options, true); },
    put: function (path, body, options) { return request("PUT", path, null, body, options); },
    patch: function (path, body, options) { return request("PATCH", path, null, body, options); },
    del: function (path, options) { return request("DELETE", path, null, {}, options); },
    productImageUrl: function (filename) {
      return typeof filename === "string" && /^[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(filename)
        ? BASE + "/uploads/products/" + filename
        : "";
    },
    onUnauthorized: function (fn) { unauthorizedHandlers.push(fn); },
    money: money,
    escHtml: escHtml,
    statusBadgeClass: statusBadgeClass,
    statusLabel: statusLabel,
    typeLabel: typeLabel,
    stockBadge: stockBadge,
    shortDate: shortDate,
    debounce: debounce,
    notifyStockChanged: notifyStockChanged,
    onStockChanged: onStockChanged,
    autoRefresh: autoRefresh
  };
})(window);
