// منطق الموقع الرئيسي: الألعاب، البحث، الفلترة، التفاصيل، المعرض، النسخ، والوضع الداكن/الفاتح
window.APP = {
  games: [],
  THEME_KEY: "arabpatch_theme",

  async init() {
    this.initTheme();
    window.I18N.init();
    this.applySiteConfig();
    this.bindControls();
    window.AUTH.init();
    window.CHAT.init();
    await this.loadSiteSettings();
    await this.loadGames();
    this.renderGames();
    if (window.ADMIN) window.ADMIN.init();

    document.addEventListener("i18n:changed", () => {
      this.applySiteConfig();
      this.updateThemeBtn();
      this.renderGames();
    });

    document.addEventListener("comments:counts", () => this.renderGames());
  },

  initTheme() {
    let theme = "dark";
    try {
      const saved = localStorage.getItem(this.THEME_KEY);
      if (saved === "light" || saved === "dark") theme = saved;
    } catch (_) {}
    document.documentElement.setAttribute("data-theme", theme);
    this.updateThemeBtn();
  },

  toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    const next = cur === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem(this.THEME_KEY, next); } catch (_) {}
    this.updateThemeBtn();
  },

  updateThemeBtn() {
    const btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    btn.textContent = isLight ? "🌙 " + window.I18N.t("themeDark") : "☀️ " + window.I18N.t("themeLight");
  },

  applySiteConfig() {
    const cfg = window.SITE_CONFIG || {};
    const nameEl = document.getElementById("site-name");
    if (nameEl) nameEl.textContent = window.I18N.siteName();

    document.querySelectorAll(".ad-slot").forEach((el) => {
      el.classList.toggle("hidden", cfg.SHOW_AD_PLACEHOLDERS === false);
    });

    const linkMap = [
      ["support-kofi-link", cfg.supportUrl],
      ["support-discord-link", cfg.discordUrl],
      ["support-github-link", cfg.githubUrl]
    ];
    for (const [id, url] of linkMap) {
      const a = document.getElementById(id);
      if (!a) continue;
      if (url) {
        a.href = url;
        a.classList.remove("hidden");
      } else {
        a.classList.add("hidden");
      }
    }

    const rights = document.getElementById("footer-rights");
    if (rights) rights.textContent = window.I18N.t("footerRights", { site: window.I18N.siteName() });
  },

  bindControls() {
    const langBtn = document.getElementById("lang-toggle-btn");
    if (langBtn) langBtn.addEventListener("click", () => window.I18N.toggle());

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) themeBtn.addEventListener("click", () => this.toggleTheme());

    for (const id of ["search-input", "filter-status", "filter-region", "sort-select"]) {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === "search-input" ? "input" : "change", () => this.renderGames());
    }

    const detailModal = document.getElementById("game-modal");
    const closeDetail = document.getElementById("game-modal-close");
    if (closeDetail) closeDetail.addEventListener("click", () => this.closeGameModal());
    if (detailModal) {
      detailModal.addEventListener("click", (e) => {
        if (e.target === detailModal) this.closeGameModal();
      });
    }

    const lightbox = document.getElementById("lightbox-modal");
    if (lightbox) {
      lightbox.addEventListener("click", () => lightbox.classList.add("hidden"));
    }
  },

  isValidDownloadUrl(url) {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (_) {
      return false;
    }
  },

  async loadSiteSettings() {
    if (!window.AUTH.configured) return;
    const { data, error } = await window.AUTH.client
      .from("site_settings")
      .select("site_name_ar, site_name_en, support_url, discord_url, github_url")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return;
    const cfg = window.SITE_CONFIG || {};
    if (data.site_name_ar) cfg.siteNameAr = data.site_name_ar;
    if (data.site_name_en) cfg.siteNameEn = data.site_name_en;
    cfg.supportUrl = data.support_url || cfg.supportUrl;
    cfg.discordUrl = data.discord_url || cfg.discordUrl;
    cfg.githubUrl = data.github_url || cfg.githubUrl;
    this.applySiteConfig();
  },

  async loadGames() {
    if (window.AUTH.configured) {
      const { data, error } = await window.AUTH.client
        .from("games")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) {
        this.games = data;
        return;
      }
    }
    try {
      const res = await fetch("games.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      this.games = Array.isArray(data) ? data.filter((g) => g.published === true) : [];
    } catch (err) {
      console.warn("Could not load games.json:", err);
      this.games = [];
    }
  },

  filteredGames() {
    const q = (document.getElementById("search-input")?.value || "").trim().toLowerCase();
    const status = document.getElementById("filter-status")?.value || "all";
    const region = document.getElementById("filter-region")?.value || "all";
    const sort = document.getElementById("sort-select")?.value || "newest";

    let list = this.games.filter((g) => {
      if (status !== "all" && g.status !== status) return false;
      if (region !== "all" && g.region !== region) return false;
      if (q) {
        const hay = `${g.title || ""} ${g.cusa || ""} ${g.region || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "progress") {
      list = [...list].sort((a, b) => (b.progress || 0) - (a.progress || 0));
    } else if (sort === "name") {
      list = [...list].sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
    }
    return list;
  },

  renderGames() {
    const grid = document.getElementById("games-grid");
    const countEl = document.getElementById("games-count");
    if (!grid) return;

    const list = this.filteredGames();
    if (countEl) countEl.textContent = window.I18N.t("gamesCount", { n: list.length });
    grid.textContent = "";

    if (!list.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = this.games.length ? window.I18N.t("noResults") : window.I18N.t("noPublishedGames");
      grid.appendChild(p);
      return;
    }

    for (const g of list) {
      const card = document.createElement("article");
      card.className = "game-card";

      const coverWrap = document.createElement("div");
      coverWrap.className = "game-cover-wrap";
      const img = document.createElement("img");
      img.className = "game-cover";
      img.src = g.cover || "images/cover-dbxv2.svg";
      img.alt = g.title || "Game cover";
      img.loading = "lazy";

      const badges = document.createElement("div");
      badges.className = "badge-row";
      const statusBadge = document.createElement("span");
      statusBadge.className = "badge " + (g.status === "completed" ? "badge-completed" : "badge-wip");
      statusBadge.textContent = g.status === "completed" ? window.I18N.t("statusCompleted") : window.I18N.t("statusWip");
      const platBadge = document.createElement("span");
      platBadge.className = "badge";
      platBadge.textContent = g.platform || window.I18N.t("platformLabel");
      badges.append(statusBadge, platBadge);
      coverWrap.append(img, badges);

      const body = document.createElement("div");
      body.className = "game-body";

      const title = document.createElement("h3");
      title.className = "game-title";
      title.textContent = g.title || "";

      const meta = document.createElement("div");
      meta.className = "game-meta";
      for (const txt of [
        g.cusa,
        g.region,
        `${window.I18N.t("updateLabel")} ${g.game_version || ""}`,
        `${window.I18N.t("patchLabel")} ${g.patch_version || ""}`,
        g.file_size || ""
      ]) {
        if (!txt) continue;
        const s = document.createElement("span");
        s.textContent = txt;
        meta.appendChild(s);
      }

      const progWrap = document.createElement("div");
      progWrap.className = "progress-wrap";
      const progLbl = document.createElement("div");
      progLbl.className = "progress-label";
      const lblLeft = document.createElement("span");
      lblLeft.textContent = window.I18N.t("progressLabel");
      const lblRight = document.createElement("span");
      lblRight.textContent = `${g.progress || 0}%`;
      progLbl.append(lblLeft, lblRight);
      const bar = document.createElement("div");
      bar.className = "progress-bar";
      const fill = document.createElement("div");
      fill.className = "progress-fill";
      fill.style.width = `${Math.max(0, Math.min(100, Number(g.progress) || 0))}%`;
      bar.appendChild(fill);
      progWrap.append(progLbl, bar);

      const footer = document.createElement("div");
      footer.className = "game-footer";
      const commentsEl = document.createElement("span");
      commentsEl.className = "muted";
      commentsEl.style.fontSize = "0.82rem";
      commentsEl.textContent = window.I18N.t("commentsCount", { n: window.CHAT.commentCounts[g.id] || 0 });

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-primary btn-sm";
      btn.textContent = window.I18N.t("viewDetails");
      btn.addEventListener("click", () => this.openGameModal(g));
      footer.append(commentsEl, btn);

      body.append(title, meta, progWrap, footer);
      card.append(coverWrap, body);
      grid.appendChild(card);
    }
  },

  openGameModal(g) {
    const modal = document.getElementById("game-modal");
    const titleEl = document.getElementById("game-modal-title");
    const body = document.getElementById("game-modal-body");
    if (!modal || !titleEl || !body) return;

    const isAr = window.I18N.lang === "ar";
    titleEl.textContent = g.title || "";
    body.textContent = "";

    // Cover
    const cover = document.createElement("img");
    cover.src = g.cover || "images/cover-dbxv2.svg";
    cover.alt = g.title || "";
    cover.style.width = "100%";
    cover.style.maxHeight = "300px";
    cover.style.objectFit = "cover";
    cover.style.borderRadius = "12px";
    cover.style.marginBottom = "0.9rem";
    body.appendChild(cover);

    // Description
    const desc = document.createElement("p");
    desc.textContent = isAr ? (g.description_ar || g.description_en || "") : (g.description_en || g.description_ar || "");
    body.appendChild(desc);

    // Warning
    const warn = document.createElement("div");
    warn.className = "notice";
    warn.textContent = window.I18N.t("matchWarning");
    body.appendChild(warn);

    // Compatibility Table
    const compatHeading = document.createElement("h4");
    compatHeading.textContent = window.I18N.t("compatTitle");
    body.appendChild(compatHeading);

    const table = document.createElement("table");
    table.className = "compat-table";
    const rows = [
      [window.I18N.t("compatCusa"), g.cusa, true],
      [window.I18N.t("compatRegion"), g.region, false],
      [window.I18N.t("compatGameVer"), g.game_version, false],
      [window.I18N.t("compatPatchVer"), g.patch_version, false],
      [window.I18N.t("compatSize"), g.file_size, false]
    ];
    if (g.sha256) rows.push([window.I18N.t("compatSha256"), g.sha256, true]);

    for (const [k, v, copyable] of rows) {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.textContent = k;
      const td = document.createElement("td");
      const valSpan = document.createElement("span");
      valSpan.className = copyable ? "mono" : "";
      valSpan.textContent = v || "—";
      td.appendChild(valSpan);
      if (copyable && v) {
        const cBtn = document.createElement("button");
        cBtn.type = "button";
        cBtn.className = "btn btn-sm btn-outline";
        cBtn.style.marginInlineStart = "0.5rem";
        cBtn.textContent = window.I18N.t("copyBtn");
        cBtn.addEventListener("click", () => this.copyText(v));
        td.appendChild(cBtn);
      }
      tr.append(th, td);
      table.appendChild(tr);
    }
    body.appendChild(table);

    // Action buttons (Download + Support)
    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "0.7rem";
    actions.style.flexWrap = "wrap";
    actions.style.marginBottom = "1rem";

    if (this.isValidDownloadUrl(g.download_url)) {
      const dl = document.createElement("a");
      dl.className = "btn btn-success";
      dl.href = g.download_url.trim();
      dl.target = "_blank";
      dl.rel = "noopener noreferrer";
      dl.textContent = window.I18N.t("downloadPkgBtn");
      actions.appendChild(dl);
    } else {
      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn btn-outline";
      dlBtn.textContent = window.I18N.t("downloadUnavailable");
      dlBtn.addEventListener("click", () => this.toast(window.I18N.t("downloadUnavailable"), "error"));
      actions.appendChild(dlBtn);
    }

    const supportHref = g.support_url || (window.SITE_CONFIG && window.SITE_CONFIG.supportUrl);
    if (supportHref) {
      const sup = document.createElement("a");
      sup.className = "btn btn-outline";
      sup.href = supportHref;
      sup.target = "_blank";
      sup.rel = "noopener noreferrer";
      sup.textContent = window.I18N.t("supportProjectBtn");
      actions.appendChild(sup);
    }
    body.appendChild(actions);

    // Screenshots
    if (Array.isArray(g.screenshots) && g.screenshots.length) {
      const sh = document.createElement("h4");
      sh.textContent = window.I18N.t("screenshotsTitle");
      const sgrid = document.createElement("div");
      sgrid.className = "screenshots-grid";
      for (const src of g.screenshots) {
        const thumb = document.createElement("img");
        thumb.src = src;
        thumb.alt = g.title || "Screenshot";
        thumb.className = "screenshot-thumb";
        thumb.addEventListener("click", () => this.openLightbox(src));
        sgrid.appendChild(thumb);
      }
      body.append(sh, sgrid);
    }

    // Install steps
    const steps = isAr ? (g.install_steps_ar || []) : (g.install_steps_en || []);
    if (steps.length) {
      const ih = document.createElement("h4");
      ih.textContent = window.I18N.t("installTitle");
      const ol = document.createElement("ol");
      ol.className = "guide-steps";
      for (const st of steps) {
        const li = document.createElement("li");
        li.textContent = st;
        ol.appendChild(li);
      }
      body.append(ih, ol);
    }

    // Notes
    const notes = isAr ? (g.notes_ar || g.notes_en) : (g.notes_en || g.notes_ar);
    if (notes) {
      const nh = document.createElement("h4");
      nh.textContent = window.I18N.t("notesTitle");
      const np = document.createElement("p");
      np.className = "muted";
      np.textContent = notes;
      body.append(nh, np);
    }

    // Ad Placeholder inside modal
    if (!window.SITE_CONFIG || window.SITE_CONFIG.SHOW_AD_PLACEHOLDERS !== false) {
      const ad = document.createElement("div");
      ad.className = "ad-slot";
      const adTitle = document.createElement("strong");
      adTitle.textContent = window.I18N.t("adLabel");
      const adHint = document.createElement("span");
      adHint.textContent = window.I18N.t("adHint");
      ad.append(adTitle, adHint);
      body.appendChild(ad);
    }

    // Comments section
    const ch = document.createElement("h4");
    ch.textContent = window.I18N.t("commentsTitle");
    body.appendChild(ch);

    if (!window.AUTH.configured) {
      const cNotice = document.createElement("div");
      cNotice.className = "notice";
      cNotice.textContent = window.I18N.t("supabaseNotConfiguredBody");
      body.appendChild(cNotice);
    } else if (!window.AUTH.user) {
      const cNotice = document.createElement("div");
      cNotice.className = "notice";
      cNotice.textContent = window.I18N.t("loginToComment");
      body.appendChild(cNotice);
    }

    const cForm = document.createElement("form");
    cForm.className = "chat-form";
    cForm.style.marginBottom = "0.9rem";

    const cInput = document.createElement("textarea");
    cInput.className = "textarea";
    cInput.maxLength = window.CHAT.maxLen();
    cInput.placeholder = window.I18N.t("commentPlaceholder");

    const cRow = document.createElement("div");
    cRow.className = "chat-form-row";

    const cTag = document.createElement("select");
    cTag.className = "select";
    cTag.style.width = "auto";
    for (const [val, key] of [["", "tagNone"], ["works", "tagWorks"], ["issue", "tagIssue"]]) {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = window.I18N.t(key);
      cTag.appendChild(opt);
    }

    const cSubmit = document.createElement("button");
    cSubmit.type = "submit";
    cSubmit.className = "btn btn-primary";
    cSubmit.textContent = window.I18N.t("sendBtn");
    cRow.append(cTag, cSubmit);
    cForm.append(cInput, cRow);

    cForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ok = await window.CHAT.postGameComment(g.id, cInput.value, cTag.value);
      if (ok) {
        cInput.value = "";
        cTag.value = "";
      }
    });
    body.appendChild(cForm);

    const cList = document.createElement("div");
    cList.id = "game-comments-list";
    cList.className = "messages-list";
    body.appendChild(cList);

    modal.classList.remove("hidden");
    window.CHAT.loadGameComments(g.id);
  },

  closeGameModal() {
    const modal = document.getElementById("game-modal");
    if (modal) modal.classList.add("hidden");
    window.CHAT.activeGameId = null;
  },

  openLightbox(src) {
    const lb = document.getElementById("lightbox-modal");
    const img = document.getElementById("lightbox-img");
    if (!lb || !img) return;
    img.src = src;
    lb.classList.remove("hidden");
  },

  async copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      this.toast(window.I18N.t("copiedToast"), "success");
    } catch (_) {
      this.toast(window.I18N.t("copyFailedToast"), "error");
    }
  },

  toast(message, type = "info") {
    const wrap = document.getElementById("toast-container");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }
};

document.addEventListener("DOMContentLoaded", () => window.APP.init());
