// منطق الموقع الرئيسي: الألعاب، البحث، الفلترة، القصة، الإعلانات الآمنة، الإحصائيات، والوضع الداكن/الفاتح
window.APP = {
  games: [],
  pcGames: [],
  fpsItems: [],
  cheatsCount: null,
  visibleCount: 24,
  settings: null,
  activePlatform: "all",
  THEME_KEY: "arabpatch_theme",
  modalStack: [],
  _poppingHistory: false,

  slugify(v) {
    return String(v || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  },
  patchSlug(g) {
    let base = this.slugify(g.title) || "patch";
    const idPart = this.slugify(g.id);
    if (idPart && !base.includes(idPart)) base += "-" + idPart;
    return base;
  },
  patchUrl(g) { return "/patch/" + this.patchSlug(g); },
  dateBadge(g) {
    const now = Date.now(), day = 86400000;
    const created = g.created_at ? Date.parse(g.created_at) : NaN;
    const updated = g.updated_at ? Date.parse(g.updated_at) : NaN;
    if (!isNaN(updated) && now - updated >= 0 && now - updated < 30 * day && (isNaN(created) || updated - created > day)) return "upd";
    if (!isNaN(created) && now - created >= 0 && now - created < 30 * day) return "new";
    return null;
  },

  gameDate(g) {
    const t = Date.parse(g.created_at || g.updated_at || "");
    return isNaN(t) ? null : t;
  },
  byNewest(a, b) {
    const da = this.gameDate(a), db = this.gameDate(b);
    if (da === null && db === null) return 0;
    if (da === null) return 1;
    if (db === null) return -1;
    return db - da;
  },
  normSearch(v) {
    return String(v || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .replace(/['’`]/g, "").replace(/[^a-z0-9\u0600-\u06FF]+/g, " ").trim().replace(/\s+/g, " ");
  },
  matchesSearch(hay, q) {
    const h = this.normSearch(hay), nq = this.normSearch(q);
    if (!nq) return true;
    if (h.includes(nq)) return true;
    const alts = [];
    if (/(^| )gta( |$)/.test(nq)) alts.push(nq.replace(/(^| )gta( |$)/, "$1grand theft auto$2"));
    if (nq.includes("grand theft auto")) alts.push(nq.replace("grand theft auto", "gta"));
    if (nq.includes("assassin creed")) alts.push(nq.replace("assassin creed", "assassins creed"));
    if (nq.includes("assassins creed")) alts.push(nq.replace("assassins creed", "assassin creed"));
    return alts.some((a) => h.includes(a.trim()));
  },
  fmtDate(v, isAr) {
    const d = new Date(v);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(isAr ? "ar" : "en");
  },
  has60(e) {
    return (e.patches || []).some((x) => /60\s*fps/i.test(x.n || ""));
  },

  withTimeout(promise, ms = 4000) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise((resolve) => setTimeout(() => resolve(null), ms))
    ]).catch(() => null);
  },

  async init() {
    this.initTheme();
    window.I18N.init();
    this.applySiteConfig();
    this.bindControls();
    window.AUTH.init();
    if (new URLSearchParams(window.location.search).get("login") === "1" && window.AUTH.openModal) {
      window.setTimeout(() => window.AUTH.openModal("login"), 0);
    }
    window.CHAT.init();
    // لا تحجب عرض المحتوى على Supabase: مهلة قصوى ثم عرض بالبيانات المحلية
    this.withTimeout(this.loadSiteSettings(), 4000);
    const isHome = !!document.getElementById("games-grid");
    if (isHome) {
      // Cheats count must not block first render.
      this.loadCheatsCount().then(() => this.updateHeroStats()).catch(() => {});
      await Promise.all([
        this.withTimeout(this.loadGames(), 8000),
        this.withTimeout(this.loadPcGames(), 8000),
        this.withTimeout(this.loadFpsRailData(), 8000)
      ]);
    }
    const urlQ = new URLSearchParams(window.location.search).get("q");
    const mainSearch = document.getElementById("search-input");
    if (urlQ && mainSearch) mainSearch.value = urlQ;
    this.renderHeroStack();
    this.renderRails();
    this.renderGames();
    this.updateHeroStats();
    this.recordVisit();
    if (window.ADMIN) window.ADMIN.init();

    document.addEventListener("i18n:changed", () => {
      this.applySiteConfig();
      this.updateThemeBtn();
      this.renderHeroStack();
      this.renderRails();
      this.renderGames();
      this.updateHeroStats();
    });

    document.addEventListener("comments:counts", () => {
      this.renderRails();
      this.renderGames();
    });
  },

  initTheme() {
    let theme = "light";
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
    btn.textContent = isLight ? "🌙" : "☀️";
    btn.title = isLight ? window.I18N.t("themeDark") : window.I18N.t("themeLight");
  },

  applySiteConfig() {
    const cfg = window.SITE_CONFIG || {};
    const s = this.settings || {};
    const isAr = window.I18N.lang === "ar";

    const nameEl = document.getElementById("site-name");
    if (nameEl) {
      const full = String(window.I18N.siteName() || "").trim();
      nameEl.textContent = "";
      const m = full.match(/^(.*?)\s+(PS4|PS5)$/i);
      if (m) {
        nameEl.appendChild(document.createTextNode(m[1]));
        const suf = document.createElement("span");
        suf.className = "site-name-suffix";
        suf.textContent = " " + m[2];
        nameEl.appendChild(suf);
      } else {
        nameEl.textContent = full;
      }
    }

    // Dynamic site logo & favicon (site_settings.logo_url -> images/logo.jpg -> fallback letter badge)
    const rawLogo = (s.logo_url || "").trim();
    const logoSrc = (rawLogo && this.isValidDownloadUrl(rawLogo)) ? rawLogo : "images/logo.jpg";
    document.querySelectorAll(".brand-logo").forEach((img) => {
      const mark = img.parentElement && img.parentElement.querySelector(".brand-mark");
      img.classList.remove("hidden");
      if (mark) mark.classList.add("hidden");
      if (img.getAttribute("data-applied-src") !== logoSrc) {
        img.setAttribute("data-applied-src", logoSrc);
        img.onerror = () => {
          if (img.src.indexOf("images/logo.jpg") === -1 && logoSrc !== "images/logo.jpg") {
            img.src = "images/logo.jpg";
            return;
          }
          img.classList.add("hidden");
          if (mark) mark.classList.remove("hidden");
        };
        img.src = logoSrc;
      }
    });
    const fav = document.querySelector('link[rel="icon"]');
    if (fav) fav.href = logoSrc;

    // Dynamic motivational Hero from site_settings (with i18n fallbacks)
    const hBadge = document.getElementById("hero-badge");
    if (hBadge) {
      hBadge.textContent = (isAr ? s.hero_badge_ar : s.hero_badge_en) || window.I18N.t("heroBadge");
    }
    const hTitle = document.getElementById("hero-title");
    if (hTitle) {
      hTitle.textContent = window.I18N.t("heroTitle");
    }
    const hSub = document.getElementById("hero-subtitle");
    if (hSub) {
      hSub.textContent = (isAr ? s.hero_subtitle_ar : s.hero_subtitle_en) || window.I18N.t("heroSubtitle");
    }

    // Dynamic Ads (completely hidden unless admin enables ads_enabled in Supabase)
    this.renderAdSlots();

    const linkMap = [
      ["support-whatsapp-link", s.whatsapp_url || cfg.whatsappUrl],
      ["support-kofi-link", s.support_url || cfg.supportUrl],
      ["support-discord-link", s.discord_url || cfg.discordUrl],
      ["support-github-link", s.github_url || cfg.githubUrl]
    ];
    for (const [id, url] of linkMap) {
      const a = document.getElementById(id);
      if (!a) continue;
      if (url && this.isValidDownloadUrl(url) && !this.isPlaceholderSupportUrl(url)) {
        a.href = url.trim();
        a.classList.remove("hidden");
      } else {
        a.classList.add("hidden");
      }
    }

    const rights = document.getElementById("footer-rights");
    if (rights) rights.textContent = window.I18N.t("footerRights", { site: window.I18N.siteName() });
  },

  renderAdSlots() {
    const s = this.settings || {};
    const enabled = s.ads_enabled === true;
    const bannerImg = (s.ad_banner_image || "").trim();
    const bannerUrl = (s.ad_banner_url || "").trim();
    const adCode = (s.ad_code || "").trim();

    // Ad code that is only <script> tags (no banner element such as a
    // data-mndbanid div, img, a or ins) can never fill: the network script
    // has nothing to render into, so showing the slot only leaves a large
    // empty white box. Keep it hidden until complete code is saved.
    const adCodeCanFill = /<(div|img|a|ins|iframe|video|canvas)[\s>]/i.test(adCode);

    document.querySelectorAll(".ad-slot").forEach((slot) => {
      slot.textContent = "";
      if (!enabled || (!bannerImg && !adCodeCanFill)) {
        slot.classList.add("hidden");
        return;
      }

      slot.classList.remove("hidden");
      slot.setAttribute("aria-label", window.I18N.t("adLabel"));

      if (bannerImg && this.isValidDownloadUrl(bannerImg)) {
        const img = document.createElement("img");
        img.src = bannerImg;
        img.alt = window.I18N.t("adLabel");
        img.loading = "lazy";
        if (bannerUrl && this.isValidDownloadUrl(bannerUrl)) {
          const a = document.createElement("a");
          a.href = bannerUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer sponsored";
          a.appendChild(img);
          slot.appendChild(a);
        } else {
          slot.appendChild(img);
        }
      } else if (adCode) {
        // Isolated sandboxed iframe prevents untrusted ad scripts from accessing site DOM or Supabase auth tokens
        const iframe = document.createElement("iframe");
        iframe.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
        iframe.setAttribute("loading", "lazy");
        iframe.setAttribute("title", "Advertisement");
        iframe.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;display:flex;justify-content:center;align-items:center;background:transparent;}</style></head><body>${adCode}</body></html>`;
        slot.appendChild(iframe);
      }
    });
  },

  updateHeroStats() {
    const totalEl = document.getElementById("hero-stat-total");
    const ps4El = document.getElementById("hero-stat-ps4");
    const ps5El = document.getElementById("hero-stat-ps5");
    const cheatsEl = document.getElementById("hero-stat-cheats");
    if (!totalEl) return;

    const total = this.games.length + this.pcGames.length;
    const ps4 = this.games.filter((g) => (g.platform || "PS4").toUpperCase() === "PS4").length;
    const ps5 = this.games.filter((g) => (g.platform || "").toUpperCase() === "PS5").length;
    totalEl.textContent = String(total);
    if (ps4El) ps4El.textContent = String(ps4);
    if (ps5El) ps5El.textContent = String(ps5);
    if (cheatsEl) cheatsEl.textContent = this.cheatsCount === null ? "—" : String(this.cheatsCount);
  },

  bindControls() {
    const langBtn = document.getElementById("lang-toggle-btn");
    if (langBtn) langBtn.addEventListener("click", () => window.I18N.toggle());

    // Graceful logo fallback if images/logo.jpg has not been uploaded yet
    document.querySelectorAll(".brand-logo").forEach((img) => {
      const showFallback = () => {
        img.classList.add("hidden");
        const mark = img.parentElement && img.parentElement.querySelector(".brand-mark");
        if (mark) mark.classList.remove("hidden");
      };
      img.addEventListener("error", showFallback, { once: true });
      if (img.complete && img.naturalWidth === 0) showFallback();
    });

    const themeBtn = document.getElementById("theme-toggle-btn");
    if (themeBtn) themeBtn.addEventListener("click", () => this.toggleTheme());

    // Side Drawer controls (smooth slide transition + mobile back button)
    const drawer = document.getElementById("side-drawer");
    const backdrop = document.getElementById("drawer-backdrop");
    let drawerTimer = null;
    const openDrawer = () => {
      if (!drawer || !backdrop) return;
      clearTimeout(drawerTimer);
      backdrop.classList.remove("hidden");
      drawer.classList.remove("hidden");
      requestAnimationFrame(() => drawer.classList.add("open"));
      this.pushModal("side-drawer", closeDrawer);
    };
    const closeDrawer = () => {
      if (!drawer || !backdrop) return;
      drawer.classList.remove("open");
      backdrop.classList.add("hidden");
      drawerTimer = setTimeout(() => drawer.classList.add("hidden"), 250);
      this.popModal("side-drawer");
    };
    const openBtn = document.getElementById("drawer-open-btn");
    const closeBtn = document.getElementById("drawer-close-btn");
    if (openBtn) openBtn.addEventListener("click", openDrawer);
    if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
    if (backdrop) backdrop.addEventListener("click", closeDrawer);
    if (drawer) {
      drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeDrawer));
    }

    // Header & Hero pill search forms jump smoothly to active catalog
    const jumpSearch = (val) => {
      const targetInput = document.getElementById("search-input")
        || document.getElementById("fps-search")
        || document.getElementById("cheats-search")
        || document.getElementById("pc-search");
      if (targetInput) {
        targetInput.value = val;
        targetInput.dispatchEvent(new Event("input", { bubbles: true }));
        (document.getElementById("catalog") || targetInput).scrollIntoView({ behavior: "smooth" });
      } else {
        window.location.href = `index.html?q=${encodeURIComponent(val)}#catalog`;
      }
    };
    const headerForm = document.getElementById("header-search-form");
    if (headerForm) {
      headerForm.addEventListener("submit", (e) => {
        e.preventDefault();
        jumpSearch((document.getElementById("header-search-input")?.value || "").trim());
      });
    }
    const heroForm = document.getElementById("hero-search-form");
    if (heroForm) {
      heroForm.addEventListener("submit", (e) => {
        e.preventDefault();
        jumpSearch((document.getElementById("hero-search-input")?.value || "").trim());
      });
    }

    // Quick platform chips & "View All" rail buttons
    const selectPlatformAndScroll = (plat) => {
      this.activePlatform = plat || "all";
      document.querySelectorAll("#platform-tabs .tab-btn").forEach((b) => {
        b.classList.toggle("active", (b.getAttribute("data-platform") || "all") === this.activePlatform);
      });
      this.visibleCount = 24;
      this.renderGames();
      document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
    };
    document.querySelectorAll("[data-quick-plat]").forEach((btn) => {
      btn.addEventListener("click", () => selectPlatformAndScroll(btn.getAttribute("data-quick-plat")));
    });
    document.querySelectorAll("[data-view-all]").forEach((btn) => {
      btn.addEventListener("click", () => selectPlatformAndScroll(btn.getAttribute("data-view-all")));
    });

    // Global Request Localization / Report Broken Link modal triggers
    document.querySelectorAll("[data-open-request]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        const wasDrawer = this.modalStack.some((m) => m.id === "side-drawer");
        closeDrawer();
        const openReq = () => this.openRequestModal({ type: el.getAttribute("data-open-request") || "request" });
        if (wasDrawer) setTimeout(openReq, 350); else openReq();
      });
    });

    for (const id of ["search-input", "filter-status", "filter-region", "sort-select"]) {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === "search-input" ? "input" : "change", () => { this.visibleCount = 24; this.renderGames(); });
    }

    document.querySelectorAll("#platform-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activePlatform = btn.getAttribute("data-platform") || "all";
        document.querySelectorAll("#platform-tabs .tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.visibleCount = 24;
        this.renderGames();
      });
    });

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
      lightbox.addEventListener("click", () => this.closeLightbox());
    }

    // Mobile Back button (popstate) closes open modals one-by-one instead of leaving the site
    window.addEventListener("popstate", () => {
      if (this.modalStack.length > 0) {
        const top = this.modalStack.pop();
        this._poppingHistory = true;
        try {
          if (top && typeof top.onClose === "function") top.onClose();
        } finally {
          this._poppingHistory = false;
        }
        document.body.style.overflow = this.modalStack.length ? "hidden" : "";
      }
    });

    // Escape key closes the topmost open modal
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.modalStack.length > 0) {
        const top = this.modalStack[this.modalStack.length - 1];
        if (top && typeof top.onClose === "function") top.onClose();
      }
    });
  },

  pushModal(id, onClose, url) {
    const existing = this.modalStack.find((m) => m.id === id);
    if (existing) {
      existing.onClose = onClose;
      return;
    }
    this.modalStack.push({ id, onClose });
    document.body.style.overflow = "hidden";
    try {
      history.pushState({ arabpatchModal: id, depth: this.modalStack.length }, "", url || undefined);
    } catch (_) {}
  },

  popModal(id) {
    const idx = this.modalStack.findIndex((m) => m.id === id);
    if (idx === -1) return;
    this.modalStack.splice(idx, 1);
    document.body.style.overflow = this.modalStack.length ? "hidden" : "";
    if (!this._poppingHistory && history.state && history.state.arabpatchModal === id) {
      try { history.back(); } catch (_) {}
    }
  },

  async recordVisit() {
    if (!window.AUTH.configured) return;
    try {
      const seenKey = "arabpatch_visit_logged_" + (window.location.pathname || "/");
      if (sessionStorage.getItem(seenKey)) return;
      let vid = localStorage.getItem("arabpatch_visitor_id");
      if (!vid) {
        vid = (crypto && crypto.randomUUID) ? crypto.randomUUID() : `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem("arabpatch_visitor_id", vid);
      }
      const { error } = await window.AUTH.client.from("site_visits").insert({
        visitor_id: vid,
        page: window.location.pathname || "/"
      });
      if (!error) sessionStorage.setItem(seenKey, "1");
    } catch (_) {}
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

  isPlaceholderSupportUrl(url) {
    if (!url || typeof url !== "string") return true;
    return /^https?:\/\/(www\.)?(ko-fi\.com|discord\.com|github\.com)\/?$/i.test(url.trim());
  },

  async loadSiteSettings() {
    if (!window.AUTH.configured) return;
    let res;
    try {
      res = await this.withTimeout(window.AUTH.client
        .from("site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle(), 4000);
    } catch (_) { return; }

    if (!res || res.error || !res.data) return;
    this.settings = res.data;
    const cfg = window.SITE_CONFIG || {};
    if (res.data.site_name_ar) cfg.siteNameAr = res.data.site_name_ar;
    if (res.data.site_name_en) cfg.siteNameEn = res.data.site_name_en;
    if (res.data.support_url) cfg.supportUrl = res.data.support_url;
    if (res.data.whatsapp_url) cfg.whatsappUrl = res.data.whatsapp_url;
    if (res.data.discord_url) cfg.discordUrl = res.data.discord_url;
    if (res.data.github_url) cfg.githubUrl = res.data.github_url;

    window.CHAT.setChatEnabled(res.data.chat_enabled !== false);
    this.applySiteConfig();
  },

  async loadCheatsCount() {
    let catalogCount = 0;
    try {
      const res = await fetch("/api/home-data", { cache: "default" });
      if (res.ok) {
        const data = await res.json();
        catalogCount = Number(data.cheatsCatalogCount) || 0;
        if (Array.isArray(data.cheatsCatalogIds)) this.catalogIds = new Set(data.cheatsCatalogIds);
        if (Array.isArray(data.fpsRail) && data.fpsRail.length) { this.fpsItems = data.fpsRail; this.renderRails(); }
      }
    } catch (_) {}
    this.cheatsCount = catalogCount;
    this.updateHeroStats();
    let customCount = 0;
    if (window.AUTH.configured) {
      const res = await this.withTimeout(window.AUTH.client
        .from("game_cheats")
        .select("id")
        .eq("published", true), 4000);
      if (res && !res.error && Array.isArray(res.data)) customCount = res.data.length;
    }
    this.cheatsCount = customCount + catalogCount;
  },

  async loadGames() {
    // المحلي أولاً حتى تظهر البطاقات حتى لو بطؤ Supabase أو تعطل
    let localGames = [];
    try {
      const res = await fetch("games.json", { cache: "default" });
      if (res.ok) {
        const data = await res.json();
        localGames = Array.isArray(data) ? data.filter((g) => g.published === true) : [];
      }
    } catch (err) {
      console.warn("Could not load games.json:", err);
    }
    this.games = localGames;
    if (localGames.length) { this.updateFilterOptions(); this.renderHeroStack(); this.renderRails(); this.renderGames(); this.updateHeroStats(); }
    let remoteGames = [];
    if (window.AUTH.configured) {
      const res = await this.withTimeout(window.AUTH.client
        .from("games")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false }), 4000);
      if (res && !res.error && Array.isArray(res.data)) remoteGames = res.data;
    }
    const merged = new Map();
    for (const g of localGames) merged.set(g.id, g);
    for (const g of remoteGames) merged.set(g.id, g);
    this.games = Array.from(merged.values());
    this.updateFilterOptions();
  },

  updateFilterOptions() {
    const hideDead = (selId, values) => {
      const sel = document.getElementById(selId);
      if (!sel) return;
      for (const opt of sel.options) {
        if (opt.value === "all") continue;
        opt.hidden = !values.has(opt.value);
        opt.disabled = opt.hidden;
      }
      if (sel.selectedOptions[0] && sel.selectedOptions[0].hidden) sel.value = "all";
    };
    if (!this.games.length) return;
    hideDead("filter-region", new Set(this.games.map((g) => g.region).filter(Boolean)));
    hideDead("filter-status", new Set(this.games.map((g) => g.status).filter(Boolean)));
  },

  async loadPcGames() {
    try {
      const res = await fetch("pc_games.json", { cache: "default" });
      if (!res.ok) return;
      const data = await res.json();
      const arr = Array.isArray(data) ? data : (data && Array.isArray(data.games) ? data.games : []);
      this.pcGames = arr.filter((g) => g && /^[a-z0-9-]+$/.test(g.slug || "") && g.title_en).map((g) => ({
        _pc: true, slug: g.slug, title: g.title_en, title_ar: g.title_ar || "",
        platform: "PC", cover: g.cover_local || "", game_version: g.game_version || "",
        patch_version: g.patch_version || "", file_size: g.file_size || "",
        created_at: g.added_at || "", updated_at: g.updated_at || "",
        description_ar: g.description_ar || "", search: g.search || "",
        words: g.words || g.total_words || 0, downloads: g.downloads || 0, badge: g.badge || ""
      }));
      this.renderGames(); this.updateHeroStats();
    } catch (err) { console.warn("Could not load pc_games.json:", err); }
  },

  async loadFpsRailData() {
    if (!document.getElementById("fps-rail") || this.fpsItems.length) return;
    try {
      const res = await fetch("/api/home-data", { cache: "default" });
      if (res.ok) {
        const data = await res.json();
        this.fpsItems = Array.isArray(data.fpsRail) ? data.fpsRail : []; this.renderRails();
      }
    } catch (_) {
      this.fpsItems = [];
    }
  },

  enText(v) {
    let out = String(v || "");
    const names = {
      "ترجمة مع دبلجة": "Translation + Dubbing", "آفاق التعريب": "Afaq Localization",
      "عمرو شاهين": "Amr Shaheen", "ماجد العتيبي": "Majed Al-Otaibi",
      "حمد الفايدي": "Hamad Al-Faydi", "محمد، @rs0_s": "Mohammed, @rs0_s",
      "حمزة الحمود": "Hamza Al-Hammoud", "نديم قيروط": "Nadeem Qirout",
      "مجد العروبة": "Majd Al-Orouba", "شبكة ترس": "Tirs Network",
      "موقع تعريبات": "Taareebat Website", "العب بالعربي": "Play in Arabic",
      "الوكر": "Al-Wakr", "هشام": "Hesham", " و": " and "
    };
    for (const [ar, en] of Object.entries(names)) out = out.split(ar).join(en);
    return out;
  },
  teamName(g, isAr = true) {
    const direct = g.translator || g.author || g.source;
    if (direct) return String(direct).trim();
    const notes = isAr ? (g.notes_ar || g.notes_en || "") : this.enText(g.notes_en || g.notes_ar || "");
    return String(notes)
      .replace(/^\s*(?:فريق التعريب|المترجم|المصدر|Localization team|Translator|Source)\s*[:：]\s*/i, "")
      .split(/\r?\n/)[0].trim();
  },

  variantLabel(g, isAr = true) {
    if (g._pc) {
      const parts = [];
      if (g.title_ar && isAr) parts.push(g.title_ar);
      if (g.words) parts.push(Number(g.words).toLocaleString(isAr ? "ar-SA-u-nu-latn" : "en-US") + (isAr ? " كلمة معرّبة" : " words translated"));
      if (g.file_size) parts.push(g.file_size);
      return parts.join(" · ");
    }
    const title = String(g.title || "");
    const desc = String(g.description_ar || g.description_en || "");
    const parts = [];
    if (/60\s*FPS/i.test(title + " " + desc)) parts.push("+60FPS");
    if (/دبلجة/.test(title + " " + desc)) parts.push(isAr ? "ترجمة + دبلجة" : "Translation + dubbing");
    if (/شامل للثلاثية|الثلاثية بالكامل/.test(desc)) parts.push(isAr ? "الثلاثية كاملة" : "Full trilogy");
    else if (/يشمل الجزء الأول فقط/.test(desc)) parts.push(isAr ? "الجزء الأول فقط" : "Part 1 only");
    const team = this.teamName(g, isAr);
    if (team && !title.toLowerCase().includes(team.toLowerCase())) parts.push(team);
    if (g.patch_version) parts.push((isAr ? "باتش " : "Patch ") + g.patch_version);
    if (g.file_size) parts.push(g.file_size);
    return [...new Set(parts.filter(Boolean))].join(" · ");
  },

  buildPortraitCard(g, topType = "") {
    const isAr = window.I18N.lang === "ar";
    const card = document.createElement("a");
    card.className = "pg-card";
    card.href = g._pc ? "/pc/" + g.slug : this.patchUrl(g);
    if (!g._pc) card.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      this.openGameModal(g);
    });

    const wrap = document.createElement("div");
    wrap.className = "pg-poster-wrap";

    const img = document.createElement("img");
    img.className = "pg-poster";
    img.src = g.cover || "images/cover-default.svg";
    img.alt = (isAr ? "غلاف لعبة " : "Cover of ") + (g.title || "");
    img.width = 600; img.height = 800;
    img.loading = "lazy";
    img.onerror = () => { img.src = "images/cover-default.svg"; };

    const grad = document.createElement("div");
    grad.className = "pg-poster-grad";

    topType = g.status === "wip" ? "upd" : (this.dateBadge(g) || "");
    if (topType === "new" || topType === "upd") {
      const tb = document.createElement("span");
      tb.className = "pg-top-badge " + (topType === "new" ? "pg-top-new" : "pg-top-upd");
      tb.textContent = g.status === "wip" ? (isAr ? "قيد التطوير" : "WIP") : (topType === "new" ? (isAr ? "جديدة" : "NEW") : (isAr ? "محدث" : "UPD"));
      wrap.appendChild(tb);
    }

    const plat = (g.platform || "PS4").toUpperCase();
    const bb = document.createElement("span");
    bb.className = "pg-bottom-badge";
    bb.textContent = `${plat} · AR`;

    wrap.append(img, grad, bb);

    const title = document.createElement("h3");
    title.className = "pg-title";
    title.textContent = g.title || "";

    const meta = document.createElement("span");
    meta.className = "pg-meta mono";
    meta.dir = "ltr";
    meta.textContent = [g.platform, g.region, g.game_version ? "v" + g.game_version : ""].filter(Boolean).join(" · ");
    const variant = document.createElement("span");
    variant.className = "pg-variant";
    variant.dir = "auto";
    variant.textContent = this.variantLabel(g, isAr);
    card.setAttribute("aria-label", [g.title, meta.textContent, variant.textContent].filter(Boolean).join(" — "));
    card.append(wrap, title, meta, variant);
    return card;
  },

  renderHeroStack() {
    const stack = document.getElementById("hero-covers-stack");
    if (!stack) return;
    stack.textContent = "";
    const top3 = [...this.games].sort((a, b) => this.byNewest(a, b)).slice(0, 3);
    if (!top3.length) return;
    // Center card gets index 1 for visual balance
    const ordered = top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3;
    for (const g of ordered) {
      const card = document.createElement("a");
      card.className = "hero-stack-card";
      card.href = this.patchUrl(g);
      card.title = g.title || "";
      card.setAttribute("aria-label", g.title || "");
      card.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        history.pushState({}, "", this.patchUrl(g));
        this.openGameModal(g);
      });
      const img = document.createElement("img");
      img.src = g.cover || "images/cover-default.svg";
      img.alt = (window.I18N.lang === "ar" ? "غلاف لعبة " : "Cover of ") + (g.title || ""); img.width = 600; img.height = 800;
      img.onerror = () => { img.src = "images/cover-default.svg"; };
      card.appendChild(img);
      stack.appendChild(card);
    }
  },

  renderRails() {
    const isAr = window.I18N.lang === "ar";
    const setText = (id, ar, en) => {
      const el = document.getElementById(id);
      if (el) el.textContent = isAr ? ar : en;
    };
    setText("rail-trending-title", "💬 الأكثر تعليقاً", "💬 Most Commented");
    setText("rail-ps5-title", "🎮 تعريبات PS5", "🎮 PS5 Arabic Patches");
    setText("rail-ps4-title", "🕹️ تعريبات PS4", "🕹️ PS4 Arabic Patches");
    setText("rail-fps-title", "⚡ أحدث الشفرات ورفع الفريمات (60FPS)", "⚡ Latest 60FPS & Cheats");

    // 1. Trending / Top Ranked Rail with large outlined numbers behind cards
    const trendEl = document.getElementById("trending-rail");
    if (trendEl) {
      trendEl.textContent = "";
      const ranked = [...this.games]
        .sort((a, b) => (window.CHAT.commentCounts[b.id] || 0) - (window.CHAT.commentCounts[a.id] || 0) || ((b.progress || 0) - (a.progress || 0)))
        .slice(0, 10);
      ranked.forEach((g, idx) => {
        const holder = document.createElement("div");
        holder.className = "rail-rank-item";
        const num = document.createElement("span");
        num.className = "rank-num";
        num.textContent = String(idx + 1);
        holder.append(num, this.buildPortraitCard(g, idx < 3 ? "new" : ""));
        trendEl.appendChild(holder);
      });
    }

    // 2. PS5 Rail
    const ps5El = document.getElementById("ps5-rail");
    if (ps5El) {
      ps5El.textContent = "";
      const list = this.games.filter((g) => (g.platform || "").toUpperCase() === "PS5").sort((a, b) => this.byNewest(a, b)).slice(0, 14);
      list.forEach((g, i) => ps5El.appendChild(this.buildPortraitCard(g, i < 4 ? "new" : "upd")));
      document.getElementById("rail-ps5")?.classList.toggle("hidden", list.length === 0);
    }

    // 3. PS4 Rail
    const ps4El = document.getElementById("ps4-rail");
    if (ps4El) {
      ps4El.textContent = "";
      const list = this.games.filter((g) => (g.platform || "PS4").toUpperCase() === "PS4").sort((a, b) => this.byNewest(a, b)).slice(0, 14);
      list.forEach((g, i) => ps4El.appendChild(this.buildPortraitCard(g, i < 4 ? "new" : (i < 8 ? "upd" : ""))));
      document.getElementById("rail-ps4")?.classList.toggle("hidden", list.length === 0);
    }

    // 4. Latest 60FPS & Cheats Rail
    const fpsEl = document.getElementById("fps-rail");
    if (fpsEl) {
      fpsEl.textContent = "";
      for (const f of this.fpsItems) {
        const card = document.createElement("a");
        card.className = "pg-card";
        card.href = `/fps?q=${encodeURIComponent((f.ids && f.ids[0]) || f.t || "")}`;

        const wrap = document.createElement("div");
        wrap.className = "pg-poster-wrap";
        const img = document.createElement("img");
        img.className = "pg-poster";
        img.src = f.img || "images/cover-default.svg";
        img.alt = (isAr ? "غلاف لعبة " : "Cover of ") + (f.t || ""); img.width = 600; img.height = 800;
        img.loading = "lazy";
        img.onerror = () => { img.src = "images/cover-default.svg"; };

        const grad = document.createElement("div");
        grad.className = "pg-poster-grad";

        const bb = document.createElement("span");
        bb.className = "pg-bottom-badge pg-bottom-fps";
        bb.textContent = "60FPS";

        wrap.append(img, grad, bb);
        const t = document.createElement("h3");
        t.className = "pg-title";
        t.textContent = f.t || "";

        card.append(wrap, t);
        fpsEl.appendChild(card);
      }
      document.getElementById("rail-fps")?.classList.toggle("hidden", this.fpsItems.length === 0);
    }
  },

  filteredGames() {
    const q = (document.getElementById("search-input")?.value || "").trim().toLowerCase();
    const status = document.getElementById("filter-status")?.value || "all";
    const region = document.getElementById("filter-region")?.value || "all";
    const sort = document.getElementById("sort-select")?.value || "newest";

    const source = this.activePlatform === "PC" ? this.pcGames
      : this.activePlatform === "all" ? [...this.games, ...this.pcGames] : this.games;
    let list = source.filter((g) => {
      if (this.activePlatform !== "all" && (g.platform || "PS4").toUpperCase() !== this.activePlatform) return false;
      if (status !== "all" && g.status !== status) return false;
      if (region !== "all" && g.region !== region) return false;
      if (q) {
        const hay = `${g.title || ""} ${g.title_ar || ""} ${g.search || ""} ${g.cusa || ""} ${g.region || ""} ${g.platform || ""} ${g.game_version || ""} ${g.patch_version || ""} ${g.file_size || ""} ${g.notes_ar || ""} ${g.notes_en || ""} ${this.variantLabel(g, true)} ${this.variantLabel(g, false)}`;
        if (!this.matchesSearch(hay, q)) return false;
      }
      return true;
    });

    if (sort === "newest") {
      list = [...list].sort((a, b) => this.byNewest(a, b));
    } else if (sort === "progress") {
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
      p.textContent = (this.games.length || this.pcGames.length) ? window.I18N.t("noResults") : window.I18N.t("noPublishedGames");
      grid.appendChild(p);
      const lm0 = document.getElementById("games-load-more-wrap");
      if (lm0) lm0.textContent = "";
      return;
    }

    list.slice(0, this.visibleCount).forEach((g) => {
      grid.appendChild(this.buildPortraitCard(g, ""));
    });
    const lmWrap = document.getElementById("games-load-more-wrap");
    if (lmWrap) {
      lmWrap.textContent = "";
      if (list.length > this.visibleCount) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-outline";
        btn.textContent = window.I18N.t("loadMoreBtn") + " (" + (list.length - this.visibleCount) + ")";
        btn.addEventListener("click", () => { this.visibleCount += 24; this.renderGames(); });
        lmWrap.appendChild(btn);
      }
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
    cover.src = g.cover || "images/cover-default.svg";
    cover.alt = g.title || "";
    cover.style.width = "100%";
    cover.style.maxHeight = "310px";
    cover.style.objectFit = "cover";
    cover.style.borderRadius = "14px";
    cover.style.marginBottom = "1rem";
    cover.onerror = () => { cover.onerror = null; cover.src = "images/cover-default.svg"; };
    body.appendChild(cover);
    // Description
    const desc = document.createElement("p");
    desc.style.whiteSpace = "pre-line";
    desc.textContent = isAr ? (g.description_ar || g.description_en || "") : this.enText(g.description_en || g.description_ar || "");
    body.appendChild(desc);

    // Cinematic Game Story Section (with optional Spoiler Reveal toggle)
    const storyText = isAr ? (g.story_ar || g.story_en || "") : (g.story_en || g.story_ar || "");
    if (storyText.trim()) {
      const sBox = document.createElement("div");
      sBox.className = "story-box";

      const sHead = document.createElement("div");
      sHead.className = "story-header";
      const sTitle = document.createElement("h4");
      sTitle.textContent = "📖 " + window.I18N.t("storyTitle");

      const sToggle = document.createElement("button");
      sToggle.type = "button";
      sToggle.className = "btn btn-sm btn-outline";
      sToggle.textContent = window.I18N.t("storyShowBtn");
      sHead.append(sTitle, sToggle);

      const sWarn = document.createElement("div");
      sWarn.className = "muted";
      sWarn.style.fontSize = "0.82rem";
      sWarn.style.marginBottom = "0.45rem";
      sWarn.textContent = "⚠️ " + window.I18N.t("storySpoilerNotice");

      const sPara = document.createElement("p");
      sPara.className = "story-text spoiler-blur";
      sPara.textContent = storyText.trim();

      let revealed = false;
      sToggle.addEventListener("click", () => {
        revealed = !revealed;
        sPara.classList.toggle("spoiler-blur", !revealed);
        sToggle.textContent = revealed ? window.I18N.t("storyHideBtn") : window.I18N.t("storyShowBtn");
      });

      sBox.append(sHead, sWarn, sPara);
      body.appendChild(sBox);
    }

    // Compatibility Warning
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
    if (g.progress !== undefined && g.progress !== null && g.progress !== "") rows.push([window.I18N.t("detailProgress"), g.progress + "%", false]);
    const variant = this.variantLabel(g, isAr);
    if (variant) rows.push([isAr ? "تمييز هذه النسخة" : "This version", variant, false]);
    const translator = this.teamName(g, isAr);
    if (translator) rows.push([window.I18N.t("detailTranslator"), translator, false]);
    if (g.file_name) rows.push([window.I18N.t("detailFileName"), g.file_name, true]);
    const firmware = g.firmware_required || g.required_firmware || g.required_system_or_hen;
    if (firmware) rows.push([window.I18N.t("detailFirmware"), firmware, true]);
    if (g.updated_at && this.fmtDate(g.updated_at, isAr)) rows.push([window.I18N.t("detailUpdated"), this.fmtDate(g.updated_at, isAr), false]);
    if (g.link_last_checked_at && this.fmtDate(g.link_last_checked_at, isAr)) rows.push([window.I18N.t("detailLinkChecked"), this.fmtDate(g.link_last_checked_at, isAr), false]);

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

    // Organized Download Section
    const dlBox = document.createElement("div");
    dlBox.className = "download-box";
    const dlTitle = document.createElement("h4");
    dlTitle.className = "download-box-title";
    dlTitle.textContent = "📥 " + window.I18N.t("downloadSectionTitle");
    dlBox.appendChild(dlTitle);

    const validLinks = [];
    if (Array.isArray(g.links)) {
      for (const l of g.links) {
        if (l && this.isValidDownloadUrl(l.url)) validLinks.push({ label: l.label || "", url: l.url.trim() });
      }
    }
    if (!validLinks.length && this.isValidDownloadUrl(g.download_url)) {
      validLinks.push({ label: "", url: g.download_url.trim() });
    }

    if (validLinks.length) {
      const dlGrid = document.createElement("div");
      dlGrid.className = "download-links-grid";
      validLinks.forEach((lnk, idx) => {
        const a = document.createElement("a");
        a.className = "dl-link-card" + (idx === 0 ? " dl-link-primary" : "");
        a.href = lnk.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        let host = "";
        try { host = new URL(lnk.url).hostname.replace(/^www\./, ""); } catch (_) {}
        const mainText = document.createElement("span");
        mainText.textContent = lnk.label || host || window.I18N.t("downloadLinkNum", { n: idx + 1 });
        const hostSpan = document.createElement("span");
        hostSpan.className = "dl-link-host";
        hostSpan.textContent = host || "↗";
        a.append(mainText, hostSpan);
        dlGrid.appendChild(a);
      });
      dlBox.appendChild(dlGrid);
    } else {
      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "btn btn-outline";
      dlBtn.textContent = window.I18N.t("downloadUnavailable");
      dlBtn.addEventListener("click", () => this.toast(window.I18N.t("downloadUnavailable"), "error"));
      dlBox.appendChild(dlBtn);
    }

    const supportHref = g.support_url || (this.settings && this.settings.support_url) || (window.SITE_CONFIG && window.SITE_CONFIG.supportUrl);
    const extraWrap = document.createElement("div");
    extraWrap.style.marginTop = "0.75rem";
    extraWrap.style.display = "flex";
    extraWrap.style.gap = "0.5rem";
    extraWrap.style.flexWrap = "wrap";

    // Direct internal link to Cheats section filtered by this game's CUSA/PPSA (no external redirect)
    const firstCusa = String(g.cusa || "").split(/[\s\/,]+/).find(Boolean);
    const henUrl = firstCusa
      ? `/cheats?q=${encodeURIComponent(firstCusa.toUpperCase())}`
      : "/cheats";
    const henLink = document.createElement("a");
    henLink.className = "btn btn-cyan btn-sm";
    henLink.href = henUrl;
    henLink.textContent = window.I18N.t("gameCheatsLinkBtn");
    const knownMissingHen = ["CUSA14638","PPSA25907","PPSA08560","PPSA37142","PPSA09826","PPSA02343","CUSA36847","CUSA01009","CUSA00495","CUSA00504","CUSA37522","CUSA00035","CUSA08004","CUSA03773","CUSA00342","CUSA01013","CUSA16746","CUSA15487"];
    const henKnown = firstCusa && (this.catalogIds ? this.catalogIds.has(firstCusa.toUpperCase()) : !knownMissingHen.includes(firstCusa.toUpperCase()));
    if (henKnown) extraWrap.appendChild(henLink);

    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "btn btn-warning btn-sm";
    reportBtn.textContent = isAr ? "⚠️ إبلاغ عن رابط معطل" : "⚠️ Report Broken Link";
    reportBtn.addEventListener("click", () => {
      this.openRequestModal({
        type: "broken_link",
        game_title: g.title || "",
        platform: (g.platform || "PS4").toUpperCase(),
        cusa: g.cusa || ""
      });
    });
    extraWrap.appendChild(reportBtn);

    if (supportHref && this.isValidDownloadUrl(supportHref) && !this.isPlaceholderSupportUrl(supportHref)) {
      const sup = document.createElement("a");
      sup.className = "btn btn-outline btn-sm";
      sup.href = supportHref;
      sup.target = "_blank";
      sup.rel = "noopener noreferrer";
      sup.textContent = "❤️ " + window.I18N.t("supportProjectBtn");
      extraWrap.appendChild(sup);
    }
    dlBox.appendChild(extraWrap);
    body.appendChild(dlBox);

    // Patch Trust Feedback Voting (works / issue)
    const fbBar = document.createElement("div");
    fbBar.className = "feedback-bar";
    const worksBtn = document.createElement("button");
    worksBtn.type = "button";
    worksBtn.className = "btn btn-sm btn-outline";
    worksBtn.textContent = isAr ? "✅ شغّال (—)" : "✅ Works (—)";
    const issueBtn = document.createElement("button");
    issueBtn.type = "button";
    issueBtn.className = "btn btn-sm btn-outline";
    issueBtn.textContent = isAr ? "⚠️ فيها مشكلة (—)" : "⚠️ Issue (—)";
    fbBar.append(worksBtn, issueBtn);
    body.appendChild(fbBar);

    const refreshFeedback = async () => {
      if (!window.AUTH.configured) return;
      const { data, error } = await window.AUTH.client
        .from("game_feedback")
        .select("user_id, vote")
        .eq("game_id", g.id);
      if (error || !Array.isArray(data)) return;
      const wCnt = data.filter((r) => r.vote === "works").length;
      const iCnt = data.filter((r) => r.vote === "issue").length;
      const myVote = window.AUTH.user ? (data.find((r) => r.user_id === window.AUTH.user.id)?.vote || "") : "";
      worksBtn.textContent = isAr ? `✅ شغّال (${wCnt})` : `✅ Works (${wCnt})`;
      issueBtn.textContent = isAr ? `⚠️ فيها مشكلة (${iCnt})` : `⚠️ Issue (${iCnt})`;
      worksBtn.classList.toggle("btn-success", myVote === "works");
      worksBtn.classList.toggle("btn-outline", myVote !== "works");
      issueBtn.classList.toggle("btn-warning", myVote === "issue");
      issueBtn.classList.toggle("btn-outline", myVote !== "issue");
    };

    const submitVote = async (voteVal) => {
      if (!window.AUTH.configured) return;
      if (!window.AUTH.user) {
        this.toast(isAr ? "سجّل دخولك للتصويت على حالة الباتش" : "Sign in to vote", "info");
        window.AUTH.openModal("login");
        return;
      }
      if (window.AUTH.isBanned()) {
        this.toast(window.I18N.t("chatBannedNotice"), "error");
        return;
      }
      const { error } = await window.AUTH.client
        .from("game_feedback")
        .upsert(
          { game_id: g.id, user_id: window.AUTH.user.id, vote: voteVal, updated_at: new Date().toISOString() },
          { onConflict: "game_id,user_id" }
        );
      if (error) {
        this.toast(isAr ? "شغّل supabase_migration_v4.sql أولاً لتفعيل التصويت." : error.message, "error");
        return;
      }
      this.toast(isAr ? "شكراً لتقييمك!" : "Thanks for voting!", "success");
      refreshFeedback();
    };

    worksBtn.addEventListener("click", () => submitVote("works"));
    issueBtn.addEventListener("click", () => submitVote("issue"));
    refreshFeedback();

    // Screenshots (only show section if valid non-empty screenshots exist and load)
    const validShots = Array.isArray(g.screenshots)
      ? g.screenshots.map((s) => String(s || "").trim()).filter(Boolean)
      : [];
    if (validShots.length) {
      const sh = document.createElement("h4");
      sh.textContent = window.I18N.t("screenshotsTitle");
      const sgrid = document.createElement("div");
      sgrid.className = "screenshots-grid";
      for (const src of validShots) {
        const thumb = document.createElement("img");
        thumb.src = src;
        thumb.alt = (g.title || "") + " — " + (isAr ? "لقطة شاشة" : "screenshot");
        thumb.width = 1280; thumb.height = 720; thumb.loading = "lazy";
        thumb.className = "screenshot-thumb";
        thumb.addEventListener("error", () => {
          thumb.remove();
          if (!sgrid.children.length) {
            sh.remove();
            sgrid.remove();
          }
        });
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
    const notes = isAr ? (g.notes_ar || g.notes_en) : this.enText(g.notes_en || g.notes_ar || "");
    if (notes) {
      const nh = document.createElement("h4");
      nh.textContent = window.I18N.t("notesTitle");
      const np = document.createElement("p");
      np.className = "muted";
      np.textContent = notes;
      body.append(nh, np);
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
    } else if (window.AUTH.user && window.AUTH.isBanned()) {
      const cNotice = document.createElement("div");
      cNotice.className = "notice notice-danger";
      cNotice.textContent = window.I18N.t("chatBannedNotice");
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
    cInput.setAttribute("aria-label", window.I18N.t("commentPlaceholder"));
    if (!window.AUTH.user || window.AUTH.isBanned()) cInput.disabled = true;

    const cRow = document.createElement("div");
    cRow.className = "chat-form-row";

    const cTag = document.createElement("select");
    cTag.className = "select";
    cTag.style.width = "auto";
    cTag.setAttribute("aria-label", isAr ? "وسم التعليق" : "Comment tag");
    if (!window.AUTH.user || window.AUTH.isBanned()) cTag.disabled = true;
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
    if (!window.AUTH.user || window.AUTH.isBanned()) cSubmit.disabled = true;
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
    this.pushModal("game-modal", () => this.closeGameModal(), this.patchUrl(g));
    window.CHAT.loadGameComments(g.id);
  },

  closeGameModal() {
    const modal = document.getElementById("game-modal");
    if (modal) modal.classList.add("hidden");
    window.CHAT.activeGameId = null;
    this.popModal("game-modal");
  },

  openLightbox(src) {
    const lb = document.getElementById("lightbox-modal");
    if (!lb || !src) return;
    lb.textContent = "";
    const img = document.createElement("img");
    img.id = "lightbox-img";
    img.className = "lightbox-img";
    img.alt = "Screenshot preview";
    img.src = src;
    lb.appendChild(img);
    lb.classList.remove("hidden");
    this.pushModal("lightbox-modal", () => this.closeLightbox());
  },

  closeLightbox() {
    const lb = document.getElementById("lightbox-modal");
    if (lb) {
      lb.classList.add("hidden");
      lb.textContent = "";
    }
    this.popModal("lightbox-modal");
  },

  openRequestModal(prefill = {}) {
    const isAr = window.I18N.lang === "ar";
    let modal = document.getElementById("request-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "request-modal";
      modal.className = "modal-backdrop hidden";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      const box = document.createElement("div");
      box.className = "modal modal-sm";
      const hd = document.createElement("div");
      hd.className = "modal-header";
      const h3 = document.createElement("h3");
      h3.id = "request-modal-title";
      const cb = document.createElement("button");
      cb.type = "button";
      cb.className = "btn btn-outline btn-sm";
      cb.textContent = window.I18N.t("closeBtn");
      cb.addEventListener("click", () => this.closeRequestModal());
      hd.append(h3, cb);
      const bd = document.createElement("div");
      bd.id = "request-modal-body";
      box.append(hd, bd);
      modal.appendChild(box);
      modal.addEventListener("click", (e) => { if (e.target === modal) this.closeRequestModal(); });
      document.body.appendChild(modal);
    }

    const titleEl = document.getElementById("request-modal-title");
    const bodyEl = document.getElementById("request-modal-body");
    titleEl.textContent = isAr ? "📩 طلب تعريب / إبلاغ عن رابط معطل" : "📩 Request Patch / Report Broken Link";
    bodyEl.textContent = "";

    const form = document.createElement("form");
    const mkGroup = (labelTxt, el) => {
      const g = document.createElement("div");
      g.className = "form-group";
      const l = document.createElement("label");
      l.textContent = labelTxt;
      g.append(l, el);
      form.appendChild(g);
      return el;
    };

    const fType = document.createElement("select");
    fType.className = "select";
    for (const [val, txt] of [["request", isAr ? "طلب تعريب لعبة جديدة" : "Request new localization"], ["broken_link", isAr ? "إبلاغ عن رابط معطل" : "Report broken link"]]) {
      const o = document.createElement("option");
      o.value = val; o.textContent = txt;
      if ((prefill.type || "request") === val) o.selected = true;
      fType.appendChild(o);
    }
    mkGroup(isAr ? "نوع الطلب" : "Request Type", fType);

    const fGame = document.createElement("input");
    fGame.type = "text"; fGame.className = "input"; fGame.required = true; fGame.maxLength = 140;
    fGame.value = prefill.game_title || "";
    mkGroup(isAr ? "اسم اللعبة" : "Game Title", fGame);

    const fPlat = document.createElement("select");
    fPlat.className = "select";
    for (const p of ["PS4", "PS5", "PC", "BOTH"]) {
      const o = document.createElement("option");
      o.value = p; o.textContent = p === "BOTH" ? (isAr ? "PS4 وPS5 وPC" : "PS4, PS5 & PC") : p;
      if ((prefill.platform || "PS4") === p) o.selected = true;
      fPlat.appendChild(o);
    }
    mkGroup(isAr ? "المنصة" : "Platform", fPlat);

    const fCusa = document.createElement("input");
    fCusa.type = "text"; fCusa.className = "input"; fCusa.maxLength = 60;
    fCusa.value = prefill.cusa || "";
    fCusa.placeholder = "CUSA00000 / PPSA00000 / Steam";
    mkGroup(isAr ? "رمز اللعبة (اختياري)" : "Title ID (optional)", fCusa);

    const fMsg = document.createElement("textarea");
    fMsg.className = "textarea"; fMsg.maxLength = 1000;
    fMsg.placeholder = isAr ? "تفاصيل إضافية أو الرابط المعطل..." : "Additional details or broken link...";
    mkGroup(isAr ? "ملاحظاتك" : "Details", fMsg);

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "btn btn-primary";
    submit.style.width = "100%";
    submit.textContent = isAr ? "إرسال للإدارة" : "Submit Request";
    form.appendChild(submit);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!window.AUTH.configured) {
        this.toast(window.I18N.t("supabaseNotConfiguredTitle"), "error");
        return;
      }
      submit.disabled = true;
      const { error } = await window.AUTH.client.from("site_requests").insert({
        type: fType.value,
        game_title: fGame.value.trim(),
        platform: fPlat.value,
        cusa: fCusa.value.trim().toUpperCase(),
        message: fMsg.value.trim(),
        status: "open"
      });
      submit.disabled = false;
      if (error) {
        this.toast(isAr ? `تعذّر الإرسال: ${error.message}` : error.message, "error");
        return;
      }
      this.toast(isAr ? "تم إرسال طلبك للإدارة بنجاح!" : "Submitted successfully!", "success");
      this.closeRequestModal();
    });

    bodyEl.appendChild(form);
    modal.classList.remove("hidden");
    this.pushModal("request-modal", () => this.closeRequestModal());
  },

  closeRequestModal() {
    const m = document.getElementById("request-modal");
    if (m) m.classList.add("hidden");
    this.popModal("request-modal");
  },

  closeLightbox() {
    const lb = document.getElementById("lightbox-modal");
    if (lb) lb.classList.add("hidden");
    this.popModal("lightbox-modal");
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

const __bootApp = () => { window.APP.init(); };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", __bootApp);
else __bootApp();
