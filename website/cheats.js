// صفحة شفرات HEN (PS4 & PS5) — تصميم مطابق لمكتبة HEN الأصلية (صور مربعة 1:1 + نافذة تفاصيل وتبديل إصدارات داخلي)
window.CHEATS = {
  items: [],        // من Supabase game_cheats (شفرات مخصصة من لوحة الإدارة)
  catalog: [],      // من cheats_catalog.json (2,102 لعبة بصور PlayStation Store الرسمية)
  bucketCache: {},  // ذاكرة مؤقتة لملفات cheats_data المحلية
  activePlatform: "all",
  pageSize: 60,
  visibleCount: 60,

  fetchTimeout(url, ms = 4000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { cache: "default", signal: ctrl.signal }).finally(() => clearTimeout(t));
  },
  withTimeout(promise, ms = 4000) {
    return Promise.race([Promise.resolve(promise), new Promise((r) => setTimeout(() => r(null), ms))]).catch(() => null);
  },
  platformOf(entry) {
    const id = String(entry.id || "").toUpperCase();
    const pre = id.slice(0, 4), num = parseInt(id.slice(4), 10) || 0;
    if (pre === "PPSA") return "PS5";
    if (pre === "CUSA") return "PS4";
    if (pre === "SLPM") return "PS2";
    if (["SLUS", "SLES", "SCES", "SLPS"].includes(pre)) return num >= 20000 ? "PS2" : "PS1";
    if (pre === "SCUS") return "PS1";
    return entry.p || pre || "PS4";
  },
  normSearch(v) { return window.APP ? window.APP.normSearch(v) : String(v || "").toLowerCase(); },
  matchesSearch(hay, q) { return window.APP ? window.APP.matchesSearch(hay, q) : String(hay).toLowerCase().includes(String(q).toLowerCase()); },

  async init() {
    if (!document.getElementById("cheats-grid")) return;
    this.bindControls();

    const params = new URLSearchParams(window.location.search);
    const initialQ = params.get("q");
    if (initialQ) {
      const searchEl = document.getElementById("cheats-search");
      if (searchEl) searchEl.value = initialQ;
    }

    document.addEventListener("i18n:changed", () => this.render());
    document.addEventListener("auth:changed", () => this.loadCustomAndRender());
    // Local catalog first: never wait on Supabase for first render.
    await this.loadCatalog();
    this.render();
    this.loadCustom().then(() => this.render()).catch(() => {});
  },

  bindControls() {
    document.querySelectorAll("#cheats-platform-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activePlatform = btn.getAttribute("data-platform") || "all";
        this.visibleCount = this.pageSize;
        document.querySelectorAll("#cheats-platform-tabs .tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.render();
      });
    });

    for (const id of ["cheats-search", "cheats-version-filter"]) {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => {
        this.visibleCount = this.pageSize;
        this.render();
      });
    }
    const typeSel = document.getElementById("cheats-type-filter");
    if (typeSel) typeSel.addEventListener("change", () => {
      this.visibleCount = this.pageSize;
      this.render();
    });

    const modal = document.getElementById("cheat-modal");
    const closeBtn = document.getElementById("cheat-modal-close");
    if (closeBtn) closeBtn.addEventListener("click", () => this.closeCheatModal());
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) this.closeCheatModal();
      });
    }
  },

  closeCheatModal() {
    const modal = document.getElementById("cheat-modal");
    if (modal) modal.classList.add("hidden");
    if (window.APP && typeof window.APP.popModal === "function") {
      window.APP.popModal("cheat-modal");
    }
  },

  async loadCatalog() {
    try {
      const res = await this.fetchTimeout("cheats_catalog.json", 4000);
      if (res.ok) {
        const data = await res.json();
        this.catalog = Array.isArray(data) ? data : [];
      }
    } catch (err) {
      console.warn("Could not load cheats_catalog.json:", err);
      this.catalog = [];
    }
  },

  async loadCustom() {
    if (!window.AUTH || !window.AUTH.configured) {
      this.items = [];
      return;
    }
    const res = await this.withTimeout(window.AUTH.client
      .from("game_cheats")
      .select("*")
      .eq("published", true)
      .order("created_at", { ascending: false }), 4000);
    if (res && !res.error && Array.isArray(res.data)) this.items = res.data;
  },

  async loadCustomAndRender() {
    await this.loadCustom();
    this.render();
  },

  typeLabel(t) {
    if (t === "fps") return window.I18N.t("cheatTypeFps");
    if (t === "performance") return window.I18N.t("cheatTypePerf");
    return window.I18N.t("cheatTypeCheat");
  },

  uniqueFormats(entry) {
    const s = new Set();
    for (const v of (entry.vs || [])) {
      for (const f of (v.f || [])) s.add(String(f).toUpperCase());
    }
    return Array.from(s);
  },

  filteredCustom() {
    const q = (document.getElementById("cheats-search")?.value || "").trim().toLowerCase();
    const ver = (document.getElementById("cheats-version-filter")?.value || "").trim().toLowerCase();
    const type = document.getElementById("cheats-type-filter")?.value || "all";

    return this.items.filter((item) => {
      if (this.activePlatform !== "all" && (item.platform || "PS4").toUpperCase() !== this.activePlatform) return false;
      if (type !== "all" && item.cheat_type !== type) return false;
      if (ver && !String(item.game_version || "").toLowerCase().includes(ver)) return false;
      if (q) {
        const hay = `${item.game_title || ""} ${item.cusa || ""} ${item.title_ar || ""} ${item.title_en || ""} ${item.description_ar || ""} ${item.description_en || ""}`;
        if (!this.matchesSearch(hay, q)) return false;
      }
      return true;
    });
  },

  filteredCatalog() {
    const q = (document.getElementById("cheats-search")?.value || "").trim().toLowerCase();
    const ver = (document.getElementById("cheats-version-filter")?.value || "").trim().toLowerCase();
    const type = document.getElementById("cheats-type-filter")?.value || "all";

    return this.catalog.filter((e) => {
      if (this.activePlatform !== "all" && this.platformOf(e) !== this.activePlatform) return false;
      // Catalog entries match fps/performance by keywords found in their cheat names (kw).
      if ((type === "fps" || type === "performance") && !(e.kw || []).includes(type)) return false;
      if (type === "cheat" && ((e.kw || []).includes("fps") || (e.kw || []).includes("performance"))) return false;
      if (ver && !e.vs.some((x) => String(x.v || "").toLowerCase().includes(ver))) return false;
      if (q && !this.matchesSearch(`${e.t || ""} ${e.id || ""}`, q)) return false;
      return true;
    });
  },

  async loadGameVersionData(id, ver) {
    const bucket = String(id || "").slice(0, 6);
    if (bucket) {
      try {
        if (!this.bucketCache[bucket]) {
          const res = await this.fetchTimeout(`cheats_data/${encodeURIComponent(bucket)}.json`, 4000);
          if (res.ok) {
            this.bucketCache[bucket] = await res.json();
          } else {
            this.bucketCache[bucket] = null;
          }
        }
        const local = this.bucketCache[bucket]?.[id]?.[ver];
        if (local) {
          return {
            id,
            version: ver,
            cover: local.cov || "",
            sources: (Array.isArray(local.src) ? local.src : []).map((s) => ({
              file: s.f || "",
              format: s.fmt || "",
              process: s.proc || "",
              creators: s.c || "",
              rows: s.r || "",
              cheats: Array.isArray(s.ch) ? s.ch : []
            }))
          };
        }
      } catch (err) {
        console.warn("Local cheats_data read failed:", err);
      }
    }

    const res = await this.fetchTimeout(`/api/hencheats-game?id=${encodeURIComponent(id)}&ver=${encodeURIComponent(ver)}`, 4000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  },

  async openCheatModal(entry, selectedVersionObj) {
    const modal = document.getElementById("cheat-modal");
    const titleEl = document.getElementById("cheat-modal-title");
    const body = document.getElementById("cheat-modal-body");
    if (!modal || !titleEl || !body) return;

    const versions = entry.vs || [];
    const activeVer = selectedVersionObj || versions[versions.length - 1] || versions[0];
    if (!activeVer) return;

    const isAr = window.I18N.lang === "ar";
    titleEl.textContent = entry.t;
    body.textContent = "";

    // Header: Square cover + Title + ID + Version Switcher Tabs
    const head = document.createElement("div");
    head.className = "hc-detail-head";

    const coverImg = document.createElement("img");
    coverImg.className = "hc-detail-cover";
    coverImg.src = entry.img || "images/cover-default.svg";
    coverImg.alt = entry.t;
    coverImg.onerror = () => { coverImg.src = "images/cover-default.svg"; };

    const info = document.createElement("div");
    info.className = "hc-detail-info";

    const kRow = document.createElement("div");
    kRow.style.display = "flex";
    kRow.style.alignItems = "center";
    kRow.style.gap = "0.45rem";
    kRow.style.flexWrap = "wrap";
    kRow.style.marginBottom = "0.45rem";

    const platBadge = document.createElement("span");
    const entryPlat = this.platformOf(entry);
    platBadge.className = "badge " + (entryPlat === "PS5" ? "badge-ps5" : "badge-ps4");
    platBadge.textContent = entryPlat;

    const idBadge = document.createElement("span");
    idBadge.className = "badge mono";
    idBadge.textContent = entry.id;

    const copyIdBtn = document.createElement("button");
    copyIdBtn.type = "button";
    copyIdBtn.className = "btn btn-sm btn-outline";
    copyIdBtn.textContent = window.I18N.t("copyBtn");
    copyIdBtn.addEventListener("click", () => window.APP.copyText(entry.id));

    kRow.append(platBadge, idBadge, copyIdBtn);
    info.appendChild(kRow);

    const hTitle = document.createElement("h2");
    hTitle.style.margin = "0 0 0.6rem";
    hTitle.style.fontSize = "1.35rem";
    hTitle.textContent = entry.t;
    info.appendChild(hTitle);

    // Interactive Version Pills (switch versions without leaving modal)
    const verTabs = document.createElement("div");
    verTabs.className = "tabs";
    verTabs.style.marginBottom = "0";
    for (const vObj of versions) {
      const vb = document.createElement("button");
      vb.type = "button";
      vb.className = "tab-btn" + (vObj.v === activeVer.v ? " active" : "");
      vb.textContent = `v${vObj.v}`;
      vb.addEventListener("click", () => this.openCheatModal(entry, vObj));
      verTabs.appendChild(vb);
    }
    info.appendChild(verTabs);

    head.append(coverImg, info);
    body.appendChild(head);

    const contentWrap = document.createElement("div");
    const loading = document.createElement("p");
    loading.className = "muted";
    loading.textContent = window.I18N.t("loadingText");
    contentWrap.appendChild(loading);
    body.appendChild(contentWrap);

    modal.classList.remove("hidden");
    if (window.APP && typeof window.APP.pushModal === "function") {
      window.APP.pushModal("cheat-modal", () => this.closeCheatModal());
    }

    try {
      const data = await this.loadGameVersionData(entry.id, activeVer.v);
      contentWrap.textContent = "";

      if (data.cover) coverImg.src = data.cover;

      const sources = Array.isArray(data.sources) ? data.sources : [];
      const totalRows = sources.reduce((acc, s) => acc + ((s.cheats && s.cheats.length) || Number(s.rows) || 0), 0);

      // Summary stat cards
      const summary = document.createElement("div");
      summary.className = "hc-detail-summary";
      for (const [val, lbl] of [
        [`v${data.version}`, isAr ? "التحديث" : "Version"],
        [String(sources.length), isAr ? "الملفات" : "Files"],
        [String(totalRows), isAr ? "إجمالي الشفرات" : "Cheat Rows"],
        [this.uniqueFormats(entry).join(" / ") || "—", isAr ? "الصيغ" : "Formats"]
      ]) {
        const sc = document.createElement("div");
        sc.className = "stat-card";
        const vEl = document.createElement("div");
        vEl.className = "stat-val";
        vEl.style.fontSize = "1.1rem";
        vEl.textContent = val;
        const lEl = document.createElement("div");
        lEl.className = "stat-lbl";
        lEl.textContent = lbl;
        sc.append(vEl, lEl);
        summary.appendChild(sc);
      }
      summary.style.marginBottom = "1rem";
      contentWrap.appendChild(summary);

      if (!sources.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.textContent = window.I18N.t("cheatsEmpty");
        contentWrap.appendChild(empty);
        return;
      }

      // Source file cards
      for (const src of sources) {
        const card = document.createElement("div");
        card.className = "hc-source-card";

        const sh = document.createElement("div");
        sh.className = "hc-source-head";

        const left = document.createElement("div");
        left.style.display = "flex";
        left.style.alignItems = "center";
        left.style.gap = "0.45rem";
        left.style.flexWrap = "wrap";

        if (src.format) {
          const fb = document.createElement("span");
          fb.className = "hc-fmt-badge";
          fb.textContent = src.format.toUpperCase();
          left.appendChild(fb);
        }
        const fn = document.createElement("strong");
        fn.className = "mono";
        fn.style.fontSize = "0.86rem";
        fn.textContent = src.file || "Cheat File";
        left.appendChild(fn);

        sh.appendChild(left);

        if (Array.isArray(src.cheats) && src.cheats.length) {
          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "btn btn-sm btn-primary";
          copyBtn.textContent = window.I18N.t("cheatCopyCode");
          copyBtn.addEventListener("click", () => window.APP.copyText(src.cheats.join("\n")));
          sh.appendChild(copyBtn);
        }

        card.appendChild(sh);

        const meta = document.createElement("div");
        meta.className = "game-meta";
        for (const txt of [
          src.process ? `Process: ${src.process}` : "",
          src.creators ? `${isAr ? "المطوّر" : "Creator"}: ${src.creators}` : "",
          src.rows ? `${isAr ? "عدد الصفوف" : "Rows"}: ${src.rows}` : ""
        ]) {
          if (!txt) continue;
          const sp = document.createElement("span");
          sp.textContent = txt;
          meta.appendChild(sp);
        }
        card.appendChild(meta);

        if (Array.isArray(src.cheats) && src.cheats.length) {
          const ul = document.createElement("ul");
          ul.className = "hc-cheat-list";
          for (const ch of src.cheats) {
            const li = document.createElement("li");
            li.textContent = ch;
            ul.appendChild(li);
          }
          card.appendChild(ul);
        }

        contentWrap.appendChild(card);
      }
    } catch (err) {
      contentWrap.textContent = "";
      const p = document.createElement("div");
      p.className = "notice notice-danger";
      p.textContent = window.I18N.t("errorGeneric", { msg: err.message || String(err) });
      contentWrap.appendChild(p);
    }
  },

  render() {
    const grid = document.getElementById("cheats-grid");
    const countEl = document.getElementById("cheats-count");
    if (!grid) return;

    const customList = this.filteredCustom();
    const catalogList = this.filteredCatalog();
    const total = customList.length + catalogList.length;
    const isAr = window.I18N.lang === "ar";
    if (countEl) countEl.textContent = window.I18N.t("cheatsCount", { n: total });
    grid.textContent = "";
    document.querySelectorAll("#cheats-load-more-wrap").forEach((el) => el.remove());
    document.getElementById("cheats-load-more-wrap")?.remove();
    document.getElementById("cheats-custom-section")?.remove();

    if (!total) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = window.I18N.t("cheatsEmpty");
      grid.appendChild(p);
      return;
    }

    // 1. Custom cheats added from Admin Panel (shown cleanly above the square grid)
    if (customList.length) {
      const customSec = document.createElement("div");
      customSec.id = "cheats-custom-section";
      customSec.className = "cheats-grid";
      customSec.style.marginBottom = "1.5rem";

      for (const item of customList) {
        const card = document.createElement("article");
        card.className = "cheat-card";

        const head = document.createElement("div");
        head.className = "msg-head";
        head.style.marginBottom = "0";

        const badges = document.createElement("div");
        badges.style.display = "inline-flex";
        badges.style.gap = "0.35rem";
        badges.style.flexWrap = "wrap";

        const plat = (item.platform || "PS4").toUpperCase();
        const platBadge = document.createElement("span");
        platBadge.className = "badge " + (plat === "PS5" ? "badge-ps5" : "badge-ps4");
        platBadge.textContent = plat;

        const typeBadge = document.createElement("span");
        typeBadge.className = "badge " + (item.cheat_type === "fps" ? "badge-fps" : item.cheat_type === "performance" ? "badge-completed" : "badge-wip");
        typeBadge.textContent = this.typeLabel(item.cheat_type);

        badges.append(platBadge, typeBadge);
        head.appendChild(badges);

        const verSpan = document.createElement("span");
        verSpan.className = "muted mono";
        verSpan.textContent = `${item.cusa || ""} • ${item.game_version || "01.00"}`;
        head.appendChild(verSpan);

        const gameName = document.createElement("div");
        gameName.className = "muted";
        gameName.style.fontSize = "0.85rem";
        gameName.style.fontWeight = "700";
        gameName.textContent = item.game_title || "";

        const title = document.createElement("h3");
        title.className = "game-title";
        title.textContent = isAr ? (item.title_ar || item.title_en || "") : (item.title_en || item.title_ar || "");

        card.append(head, gameName, title);

        const descText = isAr ? (item.description_ar || item.description_en || "") : (item.description_en || item.description_ar || "");
        if (descText) {
          const desc = document.createElement("p");
          desc.className = "muted";
          desc.style.margin = "0";
          desc.style.fontSize = "0.88rem";
          desc.textContent = descText;
          card.appendChild(desc);
        }

        if (item.code && item.code.trim()) {
          const pre = document.createElement("pre");
          pre.className = "cheat-code-block";
          pre.textContent = item.code.trim();
          card.appendChild(pre);
        }

        const actions = document.createElement("div");
        actions.style.display = "flex";
        actions.style.gap = "0.5rem";
        actions.style.flexWrap = "wrap";
        actions.style.marginTop = "auto";

        if (item.code && item.code.trim()) {
          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "btn btn-sm btn-primary";
          copyBtn.textContent = window.I18N.t("cheatCopyCode");
          copyBtn.addEventListener("click", () => window.APP.copyText(item.code.trim()));
          actions.appendChild(copyBtn);
        }

        if (window.APP && window.APP.isValidDownloadUrl(item.file_url)) {
          const dl = document.createElement("a");
          dl.className = "btn btn-sm btn-success";
          dl.href = item.file_url.trim();
          dl.target = "_blank";
          dl.rel = "noopener noreferrer";
          dl.textContent = window.I18N.t("cheatDownloadFile");
          actions.appendChild(dl);
        }

        card.appendChild(actions);
        customSec.appendChild(card);
      }

      grid.parentNode.insertBefore(customSec, grid);
    }

    // 2. Full square-cover HEN Cheats grid (mirrors original layout cleanly)
    const slice = catalogList.slice(0, this.visibleCount);
    for (const e of slice) {
      const card = document.createElement("article");
      card.className = "hc-card";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", e.t || "");
      card.addEventListener("click", () => this.openCheatModal(e));
      card.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); this.openCheatModal(e); } });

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
      const ePlat = this.platformOf(e);
      platBadge.className = "badge " + (ePlat === "PS5" ? "badge-ps5" : "badge-ps4");
      platBadge.textContent = ePlat;
      badges.appendChild(platBadge);

      const grad = document.createElement("div");
      grad.className = "hc-cover-gradient";

      const fmtsRow = document.createElement("div");
      fmtsRow.className = "hc-cover-formats";
      for (const fmt of this.uniqueFormats(e)) {
        const fb = document.createElement("span");
        fb.className = "hc-fmt-badge";
        fb.textContent = fmt;
        fmtsRow.appendChild(fb);
      }

      coverWrap.append(img, badges, grad, fmtsRow);

      const body = document.createElement("div");
      body.className = "hc-body";

      const idRow = document.createElement("div");
      idRow.className = "hc-id-row";
      const idSpan = document.createElement("span");
      idSpan.className = "hc-id";
      idSpan.textContent = e.id;
      idRow.appendChild(idSpan);

      const title = document.createElement("h3");
      title.className = "hc-title";
      title.textContent = e.t;

      const meta = document.createElement("div");
      meta.className = "hc-meta";
      const vCount = (e.vs || []).length;
      const latest = (e.vs || [])[vCount - 1]?.v || "";
      meta.textContent = vCount === 1
        ? `v${latest}`
        : (isAr ? `${vCount} إصدارات • v${latest}` : `${vCount} versions • v${latest}`);

      body.append(idRow, title, meta);
      card.append(coverWrap, body);
      grid.appendChild(card);
    }

    if (catalogList.length > this.visibleCount) {
      const moreWrap = document.createElement("div");
      moreWrap.id = "cheats-load-more-wrap";
      moreWrap.style.textAlign = "center";
      moreWrap.style.marginTop = "1.5rem";

      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "btn btn-primary";
      const remain = catalogList.length - this.visibleCount;
      moreBtn.textContent = isAr ? `عرض المزيد (${remain} لعبة متبقية)` : `Load more (${remain} remaining)`;
      moreBtn.addEventListener("click", () => {
        this.visibleCount += this.pageSize;
        this.render();
      });
      moreWrap.appendChild(moreBtn);
      grid.parentNode.appendChild(moreWrap);
    }
  }
};

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => window.CHEATS.init()); else window.CHEATS.init();
