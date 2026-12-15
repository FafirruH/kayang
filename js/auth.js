(function (global) {
  "use strict";

  var ACCOUNTS_KEY = "sl_accounts_v1";
  var SESSION_KEY = "sl_auth_session_v1";
  var LEGACY_KEYS = ["sl_logged_in", "sl_admin_logged_in"];

  var HOME = { admin: "admin/index.html", client: "index.html", mechanic: "index.html" };
  var ROLES = ["admin", "client", "mechanic"];

  var _path     = window.location.pathname;
  var _adminIdx = _path.indexOf("/admin/");
  var _rootPath = _adminIdx !== -1
    ? _path.slice(0, _adminIdx + 1)
    : _path.slice(0, _path.lastIndexOf("/") + 1);
  var ROOT_URL  = new URL(_rootPath, window.location.href);

  function rootUrl(path) {
    return new URL(path, ROOT_URL).href;
  }

  function currentPath() {
    var rel = window.location.pathname.slice(ROOT_URL.pathname.length) || "index.html";
    if (rel.charAt(rel.length - 1) === "/") rel += "index.html";
    return rel + window.location.search;
  }

  function readJSON(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function removeKey(key) {
    try { localStorage.removeItem(key); } catch (e) { }
  }

  LEGACY_KEYS.forEach(removeKey);

  function seedAccounts() {
    return [];
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getAccounts() {
    removeKey(ACCOUNTS_KEY);
    return [];
  }

  function saveAccounts() {
    return false;
  }

  function norm(text) {
    return String(text || "").trim().toLowerCase();
  }

  function findByIdentity(identity) {
    var key = norm(identity);
    if (!key) return null;
    var list = getAccounts();
    for (var i = 0; i < list.length; i++) {
      if (norm(list[i].username) === key || (list[i].email && norm(list[i].email) === key)) return list[i];
    }
    return null;
  }

  function findByUsername(username) {
    var key = norm(username);
    var list = getAccounts();
    for (var i = 0; i < list.length; i++) {
      if (norm(list[i].username) === key) return list[i];
    }
    return null;
  }

  function publicAccount(acc) {
    return { id: acc.id, username: acc.username, name: acc.name || acc.username, no_whatsapp: acc.no_whatsapp || "", role: acc.role, joined: acc.joined, protected: !!acc.protected };
  }

  function clearSession() {
    removeKey(SESSION_KEY);
  }

  function getCurrentUser() {
    var session = readJSON(SESSION_KEY);
    if (!session || !session.username) return null;
    if (session.source === "backend") {
      if (ROLES.indexOf(session.role) === -1) {
        clearSession();
        return null;
      }
      return {
        id: session.id || null,
        username: session.username,
        name: session.name || session.username,
        role: session.role,
        source: "backend"
      };
    }
    var acc = findByUsername(session.username);
    if (!acc || ROLES.indexOf(acc.role) === -1) {
      clearSession();
      return null;
    }
    if (session.role !== acc.role) {
      writeJSON(SESSION_KEY, { username: acc.username, role: acc.role });
    }
    return { id: acc.id, username: acc.username, name: acc.name || acc.username, role: acc.role, source: "local" };
  }

  function isLoggedIn() {
    return getCurrentUser() !== null;
  }

  function canShop(user) {
    return !!user && (user.role === "client" || user.role === "mechanic");
  }

  function hasRole(role) {
    var user = getCurrentUser();
    return !!user && (user.role === role || (role === "shopper" && canShop(user)));
  }

  function homeFor(role) {
    return rootUrl(HOME[role] || HOME.client);
  }

  function login() {
    return { ok: false, error: "Server tidak dapat dihubungi. Coba lagi nanti." };
  }

  function logout() {
    clearSession();
  }

  function registerClient() {
    return { ok: false, error: "Server tidak dapat dihubungi. Coba lagi nanti." };
  }

  function listAccounts() {
    return getAccounts().map(publicAccount);
  }

  function isLockedAccount(acc) {
    var me = getCurrentUser();
    return !!acc.protected || (!!me && norm(me.username) === norm(acc.username));
  }

  function updateRole(id, role) {
    if (!hasRole("admin")) return { ok: false, error: "Hanya admin yang dapat mengubah role." };
    if (ROLES.indexOf(role) === -1) return { ok: false, error: "Role tidak valid." };
    var list = getAccounts();
    var acc = list.filter(function (a) { return a.id === id; })[0];
    if (!acc) return { ok: false, error: "Akun tidak ditemukan." };
    if (isLockedAccount(acc)) return { ok: false, error: "Akun ini tidak dapat diubah." };
    acc.role = role;
    saveAccounts(list);
    return { ok: true };
  }

  function deleteAccount(id) {
    if (!hasRole("admin")) return { ok: false, error: "Hanya admin yang dapat menghapus akun." };
    var list = getAccounts();
    var acc = list.filter(function (a) { return a.id === id; })[0];
    if (!acc) return { ok: false, error: "Akun tidak ditemukan." };
    if (isLockedAccount(acc)) return { ok: false, error: "Akun ini tidak dapat dihapus." };
    saveAccounts(list.filter(function (a) { return a.id !== id; }));
    return { ok: true };
  }

  function getProfile() {
    var user = getCurrentUser();
    if (!user) return null;
    var acc = findByUsername(user.username);
    return {
      username: user.username,
      nama_lengkap: (acc && acc.name) || user.name,
      no_telepon: (acc && acc.no_whatsapp) || "",
      alamat: (acc && acc.alamat) || "",
      role: user.role
    };
  }

  function updateProfile(currentPassword, changes) {
    var user = getCurrentUser();
    if (!user) return { ok: false, error: "Sesi berakhir. Silakan login ulang." };
    if (user.role !== "client") return { ok: false, error: "Akun admin tidak memiliki pengaturan akun." };
    var list = getAccounts();
    var acc = list.filter(function (a) { return norm(a.username) === norm(user.username); })[0];
    if (!acc) return { ok: false, error: "Akun tidak ditemukan di penyimpanan lokal." };
    if (!acc.password || acc.password !== currentPassword) {
      return { ok: false, field: "current_password", error: "Password salah." };
    }
    var username = String(changes.username || acc.username).trim();
    if (norm(username) !== norm(acc.username)) {
      if (findByUsername(username)) return { ok: false, field: "username", error: "Username sudah dipakai." };
      acc.username = username;
    }
    if (changes.nama_lengkap) acc.name = String(changes.nama_lengkap).trim();
    if (changes.no_telepon) acc.no_whatsapp = String(changes.no_telepon).trim();
    if (Object.prototype.hasOwnProperty.call(changes, "alamat")) acc.alamat = String(changes.alamat).trim();
    if (changes.password) acc.password = String(changes.password);
    if (!saveAccounts(list)) return { ok: false, error: "Penyimpanan browser tidak tersedia." };
    writeJSON(SESSION_KEY, { username: acc.username, role: acc.role });
    return { ok: true };
  }

  function safeNext(next, role) {
    var value = String(next || "");
    var ok = /^(admin\/)?[a-z0-9_-]+\.html(\?[a-z0-9_=&.%-]*)?$/i.test(value) &&
      !/^(admin\/)?(login|register)\.html/i.test(value);
    if (!ok) return null;
    var isAdminPage = value.indexOf("admin/") === 0;
    if (role === "admin" && !isAdminPage) return null;
    if (role !== "admin" && isAdminPage) return null;
    return rootUrl(value);
  }

  function redirectAfterLogin(user, next) {
    window.location.replace(safeNext(next, user.role) || homeFor(user.role));
  }

  function loginUrl(next) {
    return rootUrl("login.html?required=1&next=" + encodeURIComponent(next));
  }

  function requireRole(role) {
    var user = getCurrentUser();
    if (!user) {
      window.location.replace(loginUrl(currentPath()));
      return false;
    }
    var allowed = user.role === role || (role === "shopper" && canShop(user));
    if (!allowed) {
      window.location.replace(homeFor(user.role) + "?denied=1");
      return false;
    }
    return true;
  }

  function showNotice(message) {
    var host = document.querySelector("main") || document.body;
    var old = document.querySelector(".access-notice");
    if (old) old.remove();
    var box = document.createElement("p");
    box.className = "access-notice";
    box.setAttribute("role", "alert");
    box.textContent = message;
    host.insertBefore(box, host.firstChild);
  }

  function showDeniedFromQuery() {
    var params = new URLSearchParams(window.location.search);
    if (params.get("denied") !== "1") return;
    showNotice("Akses ditolak: akun Anda tidak memiliki izin untuk halaman tersebut.");
    params.delete("denied");
    var query = params.toString();
    try {
      window.history.replaceState(null, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
    } catch (e) { }
  }

  global.SLAuth = {
    login: login,
    logout: logout,
    registerClient: registerClient,
    getCurrentUser: getCurrentUser,
    isLoggedIn: isLoggedIn,
    canShop: canShop,
    hasRole: hasRole,
    requireRole: requireRole,
    homeFor: homeFor,
    rootUrl: rootUrl,
    currentPath: currentPath,
    loginUrl: loginUrl,
    safeNext: safeNext,
    redirectAfterLogin: redirectAfterLogin,
    getProfile: getProfile,
    updateProfile: updateProfile,
    listAccounts: listAccounts,
    isLockedAccount: isLockedAccount,
    updateRole: updateRole,
    deleteAccount: deleteAccount,
    showNotice: showNotice,
    showDeniedFromQuery: showDeniedFromQuery,
    SESSION_KEY: SESSION_KEY
  };
})(window);
