var configScriptPath = new URL(document.currentScript.src).pathname;
var projectPath = configScriptPath.replace(/\/js\/config\.js$/, "");
var isLocalHost = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
var apiOrigin = isLocalHost && window.location.port === "5500"
  ? window.location.protocol + "//" + window.location.hostname
  : window.location.origin;
var apiBase = (projectPath === "" && !isLocalHost)
  ? window.location.origin
  : apiOrigin + projectPath + "/public";

window.SL_CONFIG = {
  API_BASE: apiBase,

  WA_NUMBER: "6285804600649",
  CATALOG_PAGE_SIZE: 12,
  ADMIN_PAGE_SIZE: 15,
  REFRESH_MS: 30000
};
