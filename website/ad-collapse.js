// Collapse ad containers that did not fill, without hiding a visible creative.
// Deliberately simple: a few timed checks only, NO MutationObserver (a previous
// observer version froze the page in an endless loop). Containers reserve no
// height in CSS, so an unfilled slot is already invisible; this script only
// adds spacing (ad-filled) when a creative is present and removes a slot that
// is still empty/unknown at the final check.
(function () {
  "use strict";
  var SELECTOR = ".mondiad-banner-wrap, .ad-slot, .adsterra-wrap";
  var CHECKS = [5000, 10000, 20000, 40000, 60000];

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
      return null;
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
    var text = clone.textContent.replace(/Advertisement|إعلان/g, "").trim();
    return text ? "filled" : "empty";
  }

  function evaluate(finalCheck) {
    document.querySelectorAll(SELECTOR).forEach(function (box) {
      if (box.classList.contains("hidden")) return;
      // Temporarily un-hide to measure: a late creative inside a
      // display:none slot reports zero size and would stay hidden forever.
      var wasEmpty = box.classList.contains("ad-empty");
      if (wasEmpty) box.classList.remove("ad-empty");
      var state = containerState(box);
      if (state === "filled") {
        if (!box.classList.contains("ad-filled")) box.classList.add("ad-filled");
        if (box.classList.contains("ad-empty")) box.classList.remove("ad-empty");
      } else if (state === "empty" || (finalCheck && state === "unknown")) {
        if (!box.classList.contains("ad-empty")) box.classList.add("ad-empty");
        if (box.classList.contains("ad-filled")) box.classList.remove("ad-filled");
      }
    });
  }

  function start() {
    CHECKS.forEach(function (delay, i) {
      window.setTimeout(function () { evaluate(i === CHECKS.length - 1); }, delay);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
