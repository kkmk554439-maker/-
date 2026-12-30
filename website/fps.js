// قسم مستقل لباتشات رفع الفريمات 60FPS وتحسين الدقة (PS4 & PS5) — من GitHub (illusionyy/PS-Game-Patch)
window.FPS = {
  items: [],
  activePlatform: "all",
  visibleCount: 48,

  has60(e) { return (e.patches || []).some((x) => /60\s*fps/i.test(x.n || "")); },
  normSearch(v) { return window.APP ? window.APP.normSearch(v) : String(v || "").toLowerCase(); },
  matchesSearch(hay, q) { return window.APP ? window.APP.matchesSearch(hay, q) : String(hay).toLowerCase().includes(String(q).toLowerCase()); },

  async init() {
    if (!document.getElementById("fps-grid")) return;
    this.bindControls();

    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) {
      const searchEl = document.getElementById("fps-search");
      if (searchEl) searchEl.value = q;
    }

    document.addEventListener("i18n:changed", () => {
      this.applyLang();
      this.render();
    });

    await this.loadData();
    this.applyLang();
    this.render();
  },

  applyLang() {
    const isAr = window.I18N.lang === "ar";
    document.title = isAr
      ? "باتشات رفع الفريمات 60FPS — عرب باتش"
      : "60FPS Frame-Rate Patches — ArabPatch";
    const setText = (id, ar, en) => {
      const el = document.getElementById(id);
      if (el) el.textContent = isAr ? ar : en;
    };
    setText("fps-heading", "⚡ باتشات رفع الفريمات 60FPS وتحسين الدقة (PS4 & PS5)", "⚡ 60FPS Frame-Rate & Resolution Patches (PS4 & PS5)");
    setText("fps-subtitle", "مستودع رسمي مفتوح المصدر من GitHub (illusionyy/PS-Game-Patch) — قسم مستقل عن شفرات HEN مع تحميل ملفات XML مباشرة.", "Open-source GitHub repository (illusionyy/PS-Game-Patch) — separate from HEN Cheats, with direct XML downloads.");
    setText("fps-warn-title", "⚠️ تنبيه قبل التركيب", "⚠️ Before Installing");
    setText("fps-warn-body", "تأكد من مطابقة رمز اللعبة (CUSA / PPSA) ورقم التحديث (AppVer) قبل تفعيل الباتش عبر GoldHEN أو Itemzflow. يُنصح بحفظ نسخة احتياطية من ملفات الحفظ.", "Verify matching Title ID (CUSA / PPSA) and AppVer before enabling patches in GoldHEN or Itemzflow. Always back up your saves.");
    setText("fps-opt-all", "النوع: الكل", "Type: All");
    setText("fps-opt-fps", "رفع الفريمات (60FPS / 120FPS)", "60FPS / 120FPS Unlock");
    setText("fps-opt-other", "تحسينات أخرى ودقة", "Resolution & Other Mods");
  },

  bindControls() {
    document.querySelectorAll("#fps-platform-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activePlatform = btn.getAttribute("data-platform") || "all";
        document.querySelectorAll("#fps-platform-tabs .tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.visibleCount = 48;
        this.render();
      });
    });
    for (const id of ["fps-search", "fps-version-filter"]) {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => { this.visibleCount = 48; this.render(); });
    }
    const typeSel = document.getElementById("fps-type-filter");
    if (typeSel) typeSel.addEventListener("change", () => { this.visibleCount = 48; this.render(); });

    const modal = document.getElementById("fps-modal");
    const closeBtn = document.getElementById("fps-modal-close");
    if (closeBtn) closeBtn.addEventListener("click", () => this.closeModal());
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) this.closeModal();
      });
    }
  },

  closeModal() {
    const modal = document.getElementById("fps-modal");
    if (modal) modal.classList.add("hidden");
    if (window.APP && typeof window.APP.popModal === "function") {
      window.APP.popModal("fps-modal");
    }
  },

  async loadData() {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch("fps_patches.json", { cache: "default", signal: ctrl.signal }).finally(() => clearTimeout(timer));
      if (res.ok) {
        const data = await res.json();
        this.items = Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn("Could not load fps_patches.json:", err);
      this.items = [];
    }
  },

  filtered() {
    const q = (document.getElementById("fps-search")?.value || "").trim().toLowerCase();
    const ver = (document.getElementById("fps-version-filter")?.value || "").trim().toLowerCase();
    const type = document.getElementById("fps-type-filter")?.value || "all";

    return this.items.filter((e) => {
      if (this.activePlatform !== "all" && e.p !== this.activePlatform) return false;
      if (type === "fps" && !e.fps) return false;
      if (type === "other" && e.fps) return false;
      if (ver && !(e.patches || []).some((p) => String(p.v || "").toLowerCase() === "mask" || String(p.v || "").toLowerCase().includes(ver))) return false;
      if (q) {
        const hay = `${e.t || ""} ${(e.ids || []).join(" ")} ${(e.patches || []).map((p) => p.n || "").join(" ")}`;
        if (!this.matchesSearch(hay, q)) return false;
      }
      return true;
    });
  },

  openModal(entry) {
    const modal = document.getElementById("fps-modal");
    const titleEl = document.getElementById("fps-modal-title");
    const body = document.getElementById("fps-modal-body");
    if (!modal || !titleEl || !body) return;

    const isAr = window.I18N.lang === "ar";
    titleEl.textContent = entry.t;
    body.textContent = "";

    const head = document.createElement("div");
    head.className = "hc-detail-head";

    const cover = document.createElement("img");
    cover.className = "hc-detail-cover";
    cover.src = entry.img || "images/cover-default.svg";
    cover.alt = entry.t;
    cover.onerror = () => { cover.src = "images/cover-default.svg"; };

    const info = document.createElement("div");
    info.className = "hc-detail-info";

    const kRow = document.createElement("div");
    kRow.style.display = "flex";
    kRow.style.gap = "0.45rem";
    kRow.style.flexWrap = "wrap";
    kRow.style.marginBottom = "0.45rem";

    const pb = document.createElement("span");
    pb.className = "badge " + (entry.p === "PS5" ? "badge-ps5" : "badge-ps4");
    pb.textContent = entry.p;
    kRow.appendChild(pb);

    if (this.has60(entry)) {
      const fb = document.createElement("span");
      fb.className = "badge badge-fps";
      fb.textContent = "60FPS";
      kRow.appendChild(fb);
    }

    const hTitle = document.createElement("h2");
    hTitle.style.margin = "0 0 0.5rem";
    hTitle.style.fontSize = "1.35rem";
    hTitle.textContent = entry.t;

    const idsWrap = document.createElement("div");
    idsWrap.style.display = "flex";
    idsWrap.style.gap = "0.35rem";
    idsWrap.style.flexWrap = "wrap";
    idsWrap.style.marginBottom = "0.75rem";
    for (const id of (entry.ids || [])) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm btn-outline mono";
      btn.textContent = id;
      btn.addEventListener("click", () => window.APP.copyText(id));
      idsWrap.appendChild(btn);
    }

    const dlRow = document.createElement("div");
    dlRow.style.display = "flex";
    dlRow.style.gap = "0.5rem";
    dlRow.style.flexWrap = "wrap";

    if (entry.file) {
      const dl = document.createElement("a");
      dl.className = "btn btn-sm btn-success";
      dl.href = `/api/fps-download?plat=${encodeURIComponent(entry.p)}&file=${encodeURIComponent(entry.file)}`;
      dl.setAttribute("download", entry.file);
      dl.textContent = isAr ? `تحميل مباشر (${entry.file})` : `Download XML (${entry.file})`;
      dlRow.appendChild(dl);
    }

    info.append(kRow, hTitle, idsWrap, dlRow);
    head.append(cover, info);
    body.appendChild(head);

    const patches = Array.isArray(entry.patches) ? entry.patches : [];
    for (const p of patches) {
      const card = document.createElement("div");
      card.className = "hc-source-card";

      const sh = document.createElement("div");
      sh.className = "hc-source-head";

      const left = document.createElement("div");
      left.style.display = "flex";
      left.style.alignItems = "center";
      left.style.gap = "0.45rem";
      left.style.flexWrap = "wrap";

      if (p.fps) {
        const fb = document.createElement("span");
        fb.className = "badge badge-fps";
        fb.textContent = "FPS";
        left.appendChild(fb);
      }

      const name = document.createElement("strong");
      name.style.fontSize = "0.95rem";
      name.textContent = p.n || "Patch";
      left.appendChild(name);
      sh.appendChild(left);

      if (p.v) {
        const vb = document.createElement("span");
        vb.className = "badge mono";
        vb.textContent = String(p.v).toLowerCase() === "mask" ? (isAr ? "أي إصدار" : "Any version") : `AppVer: ${p.v}`;
        sh.appendChild(vb);
      }
      card.appendChild(sh);

      const meta = document.createElement("div");
      meta.className = "game-meta";
      for (const txt of [
        p.a ? `${isAr ? "المطوّر" : "Author"}: ${p.a}` : "",
        p.e ? `Elf: ${p.e}` : "",
        p.pv ? `PatchVer: ${p.pv}` : "",
        p.l ? `${isAr ? "التعديلات" : "Lines"}: ${p.l}` : ""
      ]) {
        if (!txt) continue;
        const sp = document.createElement("span");
        sp.textContent = txt;
        meta.appendChild(sp);
      }
      card.appendChild(meta);

      if (p.note) {
        const note = document.createElement("p");
        note.className = "muted";
        note.style.margin = "0.45rem 0 0";
        note.style.fontSize = "0.84rem";
        note.textContent = p.note;
        card.appendChild(note);
      }
      body.appendChild(card);
    }

    modal.classList.remove("hidden");
    if (window.APP && typeof window.APP.pushModal === "function") {
      window.APP.pushModal("fps-modal", () => this.closeModal());
    }
  },

  render() {
    const grid = document.getElementById("fps-grid");
    const countEl = document.getElementById("fps-count");
    if (!grid) return;

    const list = this.filtered();
    const isAr = window.I18N.lang === "ar";
    if (countEl) {
      countEl.textContent = isAr ? `${list.length} لعبة` : `${list.length} games`;
    }
    grid.textContent = "";
    grid.parentNode.querySelectorAll(".load-more-wrap").forEach((el) => el.remove());

    if (!list.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = isAr ? "لا توجد نتائج مطابقة." : "No matching patches found.";
      grid.appendChild(p);
      return;
    }

    for (const e of list.slice(0, this.visibleCount)) {
      const card = document.createElement("article");
      card.className = "hc-card";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", e.t || "");
      card.addEventListener("click", () => this.openModal(e));
      card.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); this.openModal(e); } });

      const coverWrap = document.createElement("div");
      coverWrap.className = "hc-cover-wrap";

      const img = document.createElement("img");
      img.className = "hc-cover";
      img.src = e.img || "images/cover-default.svg";
      img.alt = (window.I18N.lang === "ar" ? "غلاف لعبة " : "Cover of ") + (e.t || ""); img.width = 600; img.height = 600;
      img.loading = "lazy";
      img.onerror = () => { img.src = "images/cover-default.svg"; };

      const badges = document.createElement("div");
      badges.className = "badge-row";
      const platBadge = document.createElement("span");
      platBadge.className = "badge " + (e.p === "PS5" ? "badge-ps5" : "badge-ps4");
      platBadge.textContent = e.p;
      badges.appendChild(platBadge);

      if (this.has60(e)) {
        const fb = document.createElement("span");
        fb.className = "badge badge-fps";
        fb.textContent = "60FPS";
        badges.appendChild(fb);
      }

      const grad = document.createElement("div");
      grad.className = "hc-cover-gradient";

      const fmtsRow = document.createElement("div");
      fmtsRow.className = "hc-cover-formats";
      const xmlB = document.createElement("span");
      xmlB.className = "hc-fmt-badge";
      xmlB.textContent = "XML";
      fmtsRow.appendChild(xmlB);
      const cntB = document.createElement("span");
      cntB.className = "hc-fmt-badge";
      cntB.textContent = isAr ? `${(e.patches || []).length} باتش` : `${(e.patches || []).length} patches`;
      fmtsRow.appendChild(cntB);

      coverWrap.append(img, badges, grad, fmtsRow);

      const body = document.createElement("div");
      body.className = "hc-body";

      const idRow = document.createElement("div");
      idRow.className = "hc-id-row";
      const idSpan = document.createElement("span");
      idSpan.className = "hc-id";
      idSpan.textContent = (e.ids || [])[0] || e.p;
      idRow.appendChild(idSpan);

      const title = document.createElement("h3");
      title.className = "hc-title";
      title.textContent = e.t;

      const meta = document.createElement("div");
      meta.className = "hc-meta";
      const extraIds = (e.ids || []).length > 1 ? ` +${e.ids.length - 1} IDs` : "";
      meta.textContent = `${e.p} • ${(e.patches || []).length} ${isAr ? "تعديل" : "mods"}${extraIds}`;

      body.append(idRow, title, meta);
      card.append(coverWrap, body);
      grid.appendChild(card);
    }
    if (list.length > this.visibleCount) {
      const wrap = document.createElement("div");
      wrap.className = "load-more-wrap";
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "btn btn-outline";
      btn.textContent = window.I18N.t("loadMoreBtn") + " (" + (list.length - this.visibleCount) + ")";
      btn.addEventListener("click", () => { this.visibleCount += 48; this.render(); });
      wrap.appendChild(btn);
      grid.parentNode.appendChild(wrap);
    }
  }
};

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => window.FPS.init()); else window.FPS.init();
