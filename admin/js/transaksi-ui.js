document.addEventListener("DOMContentLoaded", function () {
  var ft = document.getElementById("filter-toggle");
  var fp = document.getElementById("filter-panel");
  if (ft && fp) ft.addEventListener("click", function () {
    var open = fp.classList.toggle("is-open");
    ft.setAttribute("aria-expanded", open ? "true" : "false");
  });
});
