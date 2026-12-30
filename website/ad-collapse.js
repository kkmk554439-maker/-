// Collapse ad containers that did not fill, without hiding a visible creative.
// Cross-origin iframes cannot be inspected, so a loaded https iframe with a
// real banner size is treated as potentially filled and kept.
(function () {
  "use strict";
  var SELECTOR = ".mondiad-banner-wrap, .ad-slot";
  var CHECKS = [800, 2000, 4000, 7000, 10000, 14000];

  function visible(el) {
    if (!el || el.hidden) return false;
    var r = el.getBoundingClientRect();
    var style = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && style.display !== "none" && style.visibility !== "hidden";
  }

  function inspectableFrameFilled(frame) {
    try {
      var doc = frame.contentDocument;
      if (!doc || !doc.body) return null;
      var media = doc.body.querySelectorAll("img, video, canvas, a, ins, iframe");
      for (var i = 0; i < media.length; i++) {
        var el = media[i];
        var r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          if (el.tagName !== "IMG" || el.naturalWidth > 0) return true;
        }
      }
      var clone = doc.body.cloneNode(true);
      clone.querySelectorAll("script, style, noscript, link, meta").forEach(function (n) { n.remove(); });
      return clone.textContent.trim().length > 0;
    } catch (_) {
      return null; // Cross-origin: cannot prove it is empty.
    }
  }

  function frameState(frame) {
    if (!visible(frame)) return "empty";
    var inspected = inspectableFrameFilled(frame);
    if (inspected === true) return "filled";
    if (inspected === false) return "empty";
    var src = (frame.getAttribute("src") || "").trim();
    var rect = frame.getBoundingClientRect();
    if (/^https:\/\//i.test(src) && rect.width >= 200 && rect.height >= 50) return "filled";
    return "unknown";
  }

  function containerState(box) {
    var direct = box.querySelectorAll("img, video, canvas, ins");
    for (var i = 0; i < direct.length; i++) {
      var el = direct[i];
      if (visible(el) && (el.tagName !== "IMG" || el.naturalWidth > 0)) return "filled";
    }
    var links = box.querySelectorAll("a");
    for (var j = 0; j < links.length; j++) {
      if (visible(links[j]) && (links[j].textContent.trim() || links[j].querySelector("img, video, canvas"))) return "filled";
    }
    var frames = box.querySelectorAll("iframe");
    var unknown = false;
    for (var k = 0; k < frames.length; k++) {
      var state = frameState(frames[k]);
      if (state === "filled") return "filled";
      if (state === "unknown") unknown = true;
    }
    if (unknown) return "unknown";
    var clone = box.cloneNode(true);
    clone.querySelectorAll("script, style, noscript, iframe").forEach(function (n) { n.remove(); });
    // The dynamic slot's own "Advertisement" label is not a creative.
    var text = clone.textContent.replace(/Advertisement|إعلان/g, "").trim();
    return text ? "filled" : "empty";
  }

  function evaluate(finalCheck) {
    document.querySelectorAll(SELECTOR).forEach(function (box) {
      if (box.classList.contains("hidden")) return;
      var state = containerState(box);
      // Only touch the class list when it actually changes: classList.add/remove
      // rewrites the class attribute even for a no-op, which retriggers the
      // MutationObserver below in an endless microtask loop that freezes the page.
      if (state === "filled") {
        if (box.classList.contains("ad-empty")) box.classList.remove("ad-empty");
        if (box.classList.contains("mondiad-empty")) box.classList.remove("mondiad-empty");
      } else if (state === "empty") {
        if (!box.classList.contains("ad-empty")) box.classList.add("ad-empty");
      }
    });
  }

  function start() {
    CHECKS.forEach(function (delay, i) {
      window.setTimeout(function () { evaluate(i === CHECKS.length - 1); }, delay);
    });
    if ("MutationObserver" in window) {
      var scheduled = false;
      var observer = new MutationObserver(function () {
        if (scheduled) return;
        scheduled = true;
        window.setTimeout(function () { scheduled = false; evaluate(false); }, 250);
      });
      document.querySelectorAll(SELECTOR).forEach(function (box) {
        observer.observe(box, { childList: true, subtree: true, attributes: true });
      });
      window.setTimeout(function () { observer.disconnect(); }, 16000);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
