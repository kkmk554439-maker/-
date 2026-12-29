// Shared behaviour for static pages and permanent patch pages.
(function () {
  "use strict";
  function themeButton() {
    var btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.textContent = dark ? "☀️" : "🌙";
    btn.setAttribute("aria-label", dark ? "المظهر الفاتح" : "المظهر الداكن");
  }
  document.addEventListener("DOMContentLoaded", function () {
    themeButton();
    var btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("arabpatch_theme", next); } catch (_) {}
      themeButton();
    });
    document.querySelectorAll(".static-menu").forEach(function (menu) {
      menu.addEventListener("click", function (event) {
        if (event.target.closest("a")) menu.removeAttribute("open");
      });
    });
    document.addEventListener("click", function (event) {
      document.querySelectorAll(".static-menu[open]").forEach(function (menu) {
        if (!menu.contains(event.target)) menu.removeAttribute("open");
      });
    });
  });
})();
