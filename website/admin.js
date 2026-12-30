// لوحة الإدارة الشاملة — محمية بتسجيل الدخول وصلاحية admin عبر Supabase Auth + RLS
window.ADMIN = {
  activeTab: "games",
  editingId: null,
  editingCheatId: null,
  allGames: [],
  allCheats: [],
  allMembers: [],
  memberSearch: "",
  aiSubTab: "copilot",
  aiLogsSearch: "",
  aiMessages: [],
  aiBusy: false,

  init() {
    document.addEventListener("auth:changed", () => {
      this._authReady = true;
      this.render();
    });
    document.addEventListener("i18n:changed", () => this.render());
    this.render();
  },

  async loadAllGames() {
    if (!window.AUTH.configured || !window.AUTH.isAdmin()) return [];
    const { data, error } = await window.AUTH.client
      .from("games")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return [];
    this.allGames = data || [];
    return this.allGames;
  },

  async loadAllCheats() {
    if (!window.AUTH.configured || !window.AUTH.isAdmin()) return [];
    const { data, error } = await window.AUTH.client
      .from("game_cheats")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) return [];
    this.allCheats = data || [];
    return this.allCheats;
  },

  async loadAllMembers() {
    if (!window.AUTH.configured || !window.AUTH.isAdmin()) return [];
    let res = await window.AUTH.client
      .from("profiles")
      .select("id, display_name, role, is_banned, ban_reason, created_at")
      .order("created_at", { ascending: false });
    if (res.error) {
      res = await window.AUTH.client
        .from("profiles")
        .select("id, display_name, role, is_banned, created_at")
        .order("created_at", { ascending: false });
    }
    if (res.error) {
      res = await window.AUTH.client
        .from("profiles")
        .select("id, display_name, role, created_at")
        .order("created_at", { ascending: false });
    }
    this.allMembers = (res.data || []).map((m) => ({
      ...m,
      is_banned: Boolean(m.is_banned),
      ban_reason: m.ban_reason || ""
    }));
    return this.allMembers;
  },

  async render() {
    const container = document.getElementById("admin-content");
    if (!container) return;
    const isAr = window.I18N.lang === "ar";
    container.textContent = "";

    // Show clean loading indicator immediately so mobile users never see a blank panel
    if (window.AUTH.configured && this._authReady !== true) {
      const lp = document.createElement("div");
      lp.className = "loading-panel";
      const sp = document.createElement("div");
      sp.className = "spinner";
      const txt = document.createElement("div");
      txt.textContent = isAr ? "جارٍ التحقق من صلاحيات المشرف وتحميل البيانات..." : "Verifying admin permissions and loading data...";
      lp.append(sp, txt);
      container.appendChild(lp);
      // Auth fires auth:changed quickly; ensure flag flips once checked
      if (!this._waitingAuthInit) {
        this._waitingAuthInit = true;
        setTimeout(() => { this._authReady = true; this.render(); }, 1800);
      }
      if (window.AUTH.user || !window.AUTH.configured) {
        this._authReady = true;
      } else {
        return;
      }
      container.textContent = "";
    }

    if (!window.AUTH.configured) {
      const box = document.createElement("div");
      box.className = "notice";
      const s = document.createElement("strong");
      s.textContent = window.I18N.t("supabaseNotConfiguredTitle");
      const p = document.createElement("span");
      p.textContent = window.I18N.t("supabaseNotConfiguredBody");
      box.append(s, p);
      container.appendChild(box);
      return;
    }

    if (!window.AUTH.user) {
      const box = document.createElement("div");
      box.className = "notice";
      const p = document.createElement("span");
      p.textContent = window.I18N.t("adminLoginHint") + " ";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-sm btn-primary";
      btn.textContent = window.I18N.t("loginBtn");
      btn.addEventListener("click", () => window.AUTH.openModal("login"));
      box.append(p, btn);
      container.appendChild(box);
      return;
    }

    if (!window.AUTH.isAdmin()) {
      const box = document.createElement("div");
      box.className = "notice notice-danger";
      box.textContent = window.I18N.t("adminNotAllowed");
      container.appendChild(box);
      return;
    }

    const lp = document.createElement("div");
    lp.className = "loading-panel";
    const sp = document.createElement("div");
    sp.className = "spinner";
    const ltxt = document.createElement("div");
    ltxt.textContent = isAr ? "جارٍ تحميل لوحة الإدارة..." : "Loading admin panel...";
    lp.append(sp, ltxt);
    container.appendChild(lp);

    const frag = document.createDocumentFragment();
    try {
      await this.renderStats(frag);
    } catch (err) {
      const errBox = document.createElement("div");
      errBox.className = "notice notice-danger";
      errBox.textContent = (isAr ? "تعذّر تحميل الإحصائيات: " : "Stats load failed: ") + (err.message || err);
      frag.appendChild(errBox);
    }
    this.renderOllpllSync(frag);
    this.renderHencheatSync(frag);
    this.renderPcSync(frag);
    this.renderSelfRepair(frag);
    this.renderConnectedServices(frag);

    const tabs = document.createElement("div");
    tabs.className = "tabs";
    const tabDefs = [
      ["games", window.I18N.t("adminTabGames")],
      ["cheats", window.I18N.t("adminTabCheats")],
      ["requests", isAr ? "الطلبات والبلاغات" : "Requests & Reports"],
      ["members", window.I18N.t("adminTabMembers")],
      ["moderation", window.I18N.t("adminTabMod")],
      ["settings", window.I18N.t("adminTabSettings")],
      ["ai", isAr ? "🤖 المساعد الذكي" : "🤖 AI Copilot"]
    ];
    for (const [id, label] of tabDefs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab-btn" + (this.activeTab === id ? " active" : "");
      b.textContent = label;
      b.addEventListener("click", () => {
        this.activeTab = id;
        this.render();
      });
      tabs.appendChild(b);
    }
    frag.appendChild(tabs);

    try {
      if (this.activeTab === "cheats") {
        await this.loadAllCheats();
        this.renderCheatsTab(frag);
      } else if (this.activeTab === "requests") {
        await this.renderRequestsTab(frag);
      } else if (this.activeTab === "members") {
        await this.loadAllMembers();
        this.renderMembersTab(frag);
      } else if (this.activeTab === "moderation") {
        await this.renderModerationTab(frag);
      } else if (this.activeTab === "settings") {
        this.renderSettingsTab(frag);
      } else if (this.activeTab === "ai") {
        this.renderAiCopilotTab(frag);
      } else {
        await this.loadAllGames();
        this.renderGamesTab(frag);
      }
    } catch (err) {
      const errBox = document.createElement("div");
      errBox.className = "notice notice-danger";
      errBox.textContent = (isAr ? "تعذّر تحميل هذا التبويب: " : "Tab failed to load: ") + (err.message || err);
      frag.appendChild(errBox);
    }
    container.textContent = "";
    container.appendChild(frag);
  },

  async renderRequestsTab(container) {
    const isAr = window.I18N.lang === "ar";
    const h = document.createElement("h3");
    h.style.marginTop = "0";
    h.textContent = isAr ? "📩 طلبات التعريب وبلاغات الروابط المعطلة" : "📩 Localization Requests & Broken Links";
    container.appendChild(h);

    const { data, error } = await window.AUTH.client
      .from("site_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      const n = document.createElement("div");
      n.className = "notice";
      n.textContent = isAr
        ? `تعذّر تحميل الطلبات (${error.message}). شغّل supabase_migration_v4.sql في Supabase أولاً.`
        : `Could not load requests (${error.message}). Run supabase_migration_v4.sql first.`;
      container.appendChild(n);
      return;
    }

    const list = document.createElement("div");
    list.className = "messages-list";
    const rows = Array.isArray(data) ? data : [];
    if (!rows.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = isAr ? "لا توجد طلبات أو بلاغات حالياً." : "No requests or reports yet.";
      list.appendChild(p);
      container.appendChild(list);
      return;
    }

    for (const r of rows) {
      const item = document.createElement("div");
      item.className = "msg-item";
      const head = document.createElement("div");
      head.className = "msg-head";

      const left = document.createElement("div");
      left.className = "msg-author";
      const typeB = document.createElement("span");
      typeB.className = "badge " + (r.type === "broken_link" ? "badge-banned" : "badge-ps5");
      typeB.textContent = r.type === "broken_link" ? (isAr ? "رابط معطل" : "Broken Link") : (isAr ? "طلب تعريب" : "Request");

      const platB = document.createElement("span");
      platB.className = "badge";
      platB.textContent = r.platform || "PS4";

      const stB = document.createElement("span");
      stB.className = "badge " + (r.status === "done" ? "badge-completed" : "badge-wip");
      stB.textContent = r.status === "done" ? (isAr ? "مكتمل ✓" : "Done ✓") : (isAr ? "مفتوح" : "Open");

      const title = document.createElement("strong");
      title.textContent = r.game_title + (r.cusa ? ` (${r.cusa})` : "");
      left.append(typeB, platB, stB, title);

      const btns = document.createElement("div");
      btns.style.display = "inline-flex";
      btns.style.gap = "0.35rem";

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "btn btn-sm " + (r.status === "done" ? "btn-outline" : "btn-success");
      toggleBtn.textContent = r.status === "done" ? (isAr ? "إعادة فتح" : "Reopen") : (isAr ? "وسم مكتمل" : "Mark Done");
      toggleBtn.addEventListener("click", async () => {
        const nextSt = r.status === "done" ? "open" : "done";
        await window.AUTH.client.from("site_requests").update({ status: nextSt }).eq("id", r.id);
        this.render();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger";
      delBtn.textContent = window.I18N.t("deleteBtn");
      delBtn.addEventListener("click", async () => {
        if (!confirm(window.I18N.t("confirmDelete"))) return;
        await window.AUTH.client.from("site_requests").delete().eq("id", r.id);
        window.APP.toast(window.I18N.t("adminDeletedToast"), "success");
        this.render();
      });

      btns.append(toggleBtn, delBtn);
      head.append(left, btns);
      item.appendChild(head);

      if (r.message) {
        const msg = document.createElement("p");
        msg.className = "msg-content";
        msg.textContent = r.message;
        item.appendChild(msg);
      }
      list.appendChild(item);
    }
    container.appendChild(list);
  },

  async renderStats(container) {
    const wrap = document.createElement("div");
    wrap.style.marginBottom = "1.25rem";

    const heading = document.createElement("h3");
    heading.style.margin = "0 0 0.7rem";
    heading.textContent = window.I18N.t("adminStatsTitle");
    wrap.appendChild(heading);

    const [dbGames, dbCheats, dbMembers] = await Promise.all([
      this.loadAllGames(),
      this.loadAllCheats(),
      this.loadAllMembers()
    ]);

    if (!window.APP.games.length) await window.APP.loadGames();
    const merged = new Map();
    for (const g of (window.APP.games || [])) merged.set(g.id, g);
    for (const g of dbGames) merged.set(g.id, g);
    const all = Array.from(merged.values());

    const totalGames = all.length;
    const ps4Count = all.filter((g) => (g.platform || "PS4").toUpperCase() === "PS4").length;
    const ps5Count = all.filter((g) => (g.platform || "").toUpperCase() === "PS5").length;
    const pubCount = all.filter((g) => g.published !== false).length;
    const draftCount = totalGames - pubCount;
    const pubCheats = dbCheats.filter((c) => c.published).length;

    let totalVisits = "—";
    let uniqueVisitors = "—";
    let todayVisits = "—";
    let needMigration = false;
    try {
      const { data, error } = await window.AUTH.client
        .from("site_visits")
        .select("visitor_id, created_at")
        .limit(5000);
      if (error) {
        needMigration = true;
      } else if (Array.isArray(data)) {
        totalVisits = data.length;
        uniqueVisitors = new Set(data.map((r) => r.visitor_id)).size;
        const today = new Date().toISOString().slice(0, 10);
        todayVisits = data.filter((r) => String(r.created_at || "").slice(0, 10) === today).length;
      }
    } catch (_) {
      needMigration = true;
    }

    let chatMsgsCount = "—";
    try {
      const { count } = await window.AUTH.client
        .from("chat_messages")
        .select("id", { count: "exact", head: true });
      if (typeof count === "number") chatMsgsCount = count;
    } catch (_) {}
    const bannedCount = dbMembers.filter((m) => m.is_banned).length;
    const isArStats = window.I18N.lang === "ar";
    const chatStateLbl = window.CHAT.chatEnabled !== false
      ? (isArStats ? "مفتوح" : "Open")
      : (isArStats ? "متوقف" : "Paused");

    const grid = document.createElement("div");
    grid.className = "stats-grid";
    const cards = [
      [window.I18N.t("adminStatTotalVisits"), totalVisits],
      [window.I18N.t("adminStatUniqueVisitors"), uniqueVisitors],
      [window.I18N.t("adminStatTodayVisits"), todayVisits],
      [window.I18N.t("adminStatTotalGames"), totalGames],
      [window.I18N.t("adminStatPS4"), ps4Count],
      [window.I18N.t("adminStatPS5"), ps5Count],
      [window.I18N.t("adminStatPublished"), pubCount],
      [window.I18N.t("adminStatDrafts"), draftCount],
      [window.I18N.t("adminStatCheats"), pubCheats],
      [window.I18N.t("adminStatMembers"), dbMembers.length],
      [isArStats ? "الأعضاء المحظورون" : "Banned Members", bannedCount],
      [isArStats ? "رسائل الشات" : "Chat Messages", chatMsgsCount],
      [isArStats ? "حالة الشات" : "Chat Status", chatStateLbl]
    ];

    for (const [label, val] of cards) {
      const card = document.createElement("div");
      card.className = "stat-card";
      const vEl = document.createElement("div");
      vEl.className = "stat-val";
      vEl.textContent = String(val);
      const lEl = document.createElement("div");
      lEl.className = "stat-lbl";
      lEl.textContent = label;
      card.append(vEl, lEl);
      grid.appendChild(card);
    }

    wrap.appendChild(grid);
    if (needMigration) {
      const hint = document.createElement("p");
      hint.className = "muted";
      hint.style.fontSize = "0.8rem";
      hint.style.margin = "0.5rem 0 0";
      hint.textContent = window.I18N.t("adminVisitsHint");
      wrap.appendChild(hint);
    }
    container.appendChild(wrap);
  },

  renderOllpllSync(container) {
    const box = document.createElement("div");
    box.style.background = "var(--bg-input)";
    box.style.border = "1px solid var(--border)";
    box.style.borderRadius = "12px";
    box.style.padding = "0.95rem 1rem";
    box.style.marginBottom = "1.25rem";

    const title = document.createElement("h4");
    title.style.margin = "0 0 0.55rem";
    title.textContent = window.I18N.t("adminSyncTitle");

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "0.6rem";
    row.style.flexWrap = "wrap";
    row.style.alignItems = "center";

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = "btn btn-sm btn-primary";
    checkBtn.textContent = window.I18N.t("adminSyncBtn");

    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "btn btn-sm btn-success hidden";

    const status = document.createElement("div");
    status.className = "muted";
    status.style.fontSize = "0.85rem";
    status.style.marginTop = "0.55rem";

    let pendingNew = [];

    checkBtn.addEventListener("click", async () => {
      checkBtn.disabled = true;
      importBtn.classList.add("hidden");
      status.textContent = window.I18N.t("adminSyncChecking");
      try {
        const res = await fetch("/api/ollpll", { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const remote = (data.translations || []).filter((t) => !t.hidden);
        const ps4 = remote.filter((t) => (t.platform || "").toUpperCase() === "PS4").length;
        const ps5 = remote.filter((t) => (t.platform || "").toUpperCase() === "PS5").length;
        if (!window.APP.games.length) await window.APP.loadGames();
        const existingIds = new Set((window.APP.games || []).map((g) => g.id));
        pendingNew = remote.filter((t) => t.id && !existingIds.has(t.id));

        status.textContent = window.I18N.t("adminSyncResult", {
          total: remote.length,
          ps4,
          ps5,
          newCount: pendingNew.length
        });

        if (pendingNew.length > 0) {
          importBtn.textContent = window.I18N.t("adminSyncImportBtn", { n: pendingNew.length });
          importBtn.classList.remove("hidden");
        } else {
          status.textContent += " — " + window.I18N.t("adminSyncNoNew");
        }
      } catch (_) {
        status.textContent = window.I18N.t("adminSyncCorsError");
      } finally {
        checkBtn.disabled = false;
      }
    });

    importBtn.addEventListener("click", async () => {
      if (!pendingNew.length) return;
      importBtn.disabled = true;
      const payloads = pendingNew.map((t) => {
        const ids = (t.ids || []).map((i) => i.id).filter(Boolean);
        const links = (t.links || []).filter((l) => l && l.url);
        const plat = (t.platform || "PS4").toUpperCase() === "PS5" ? "PS5" : "PS4";
        const cusa = ids.join(" / ") || String(t.id || "").toUpperCase();
        return {
          id: String(t.id).toLowerCase(),
          title: t.name || t.id,
          platform: plat,
          cusa,
          region: "ALL",
          game_version: t.gameUpdate || "01.00",
          patch_version: t.version || "1.0",
          file_size: t.size || "",
          sha256: "",
          status: "completed",
          progress: 100,
          published: true,
          cover: t.cover || "",
          screenshots: Array.isArray(t.screenshots) ? t.screenshots : [],
          description_ar: t.description || "",
          description_en: `Arabic localization for ${t.name || t.id} (${plat}).`,
          install_steps_ar: [`تأكد من مطابقة (${cusa}) والتحديث (${t.gameUpdate || "01.00"}).`],
          install_steps_en: [`Match (${cusa}) and update (${t.gameUpdate || "01.00"}).`],
          notes_ar: t.team ? `فريق التعريب: ${t.team}` : "",
          notes_en: t.team ? `Localization team: ${t.team}` : "",
          download_url: links[0]?.url || "",
          links: links.map((l) => ({ label: l.label || "", url: l.url })),
          support_url: "",
          updated_at: new Date().toISOString()
        };
      });

      const { error } = await window.AUTH.client.from("games").upsert(payloads, { onConflict: "id" });
      importBtn.disabled = false;
      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }
      window.APP.toast(window.I18N.t("adminSyncImported", { n: payloads.length }), "success");
      await window.APP.loadGames();
      window.APP.renderGames();
      this.render();
    });

    row.append(checkBtn, importBtn);
    box.append(title, row, status);
    container.appendChild(box);
  },

  renderHencheatSync(container) {
    const isAr = window.I18N.lang === "ar";
    const box = document.createElement("div");
    box.style.background = "var(--bg-input)";
    box.style.border = "1px solid var(--border)";
    box.style.borderRadius = "12px";
    box.style.padding = "0.95rem 1rem";
    box.style.marginBottom = "1.25rem";

    const title = document.createElement("h4");
    title.style.margin = "0 0 0.55rem";
    title.textContent = isAr
      ? "⚡ مزامنة تلقائية من موقع شفرات HEN (hencheats.vercel.app)"
      : "⚡ Auto-Sync from HEN Cheats (hencheats.vercel.app)";

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "0.6rem";
    row.style.flexWrap = "wrap";
    row.style.alignItems = "center";

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = "btn btn-sm btn-cyan";
    checkBtn.textContent = isAr ? "فحص الألعاب الجديدة الآن" : "Scan for New Games";

    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.className = "btn btn-sm btn-success hidden";

    const status = document.createElement("div");
    status.className = "muted";
    status.style.fontSize = "0.85rem";
    status.style.marginTop = "0.55rem";
    status.setAttribute("aria-live", "polite");

    let pendingNew = [];

    const lastCheckText = () => {
      const time = new Date().toLocaleTimeString(isAr ? "ar-SA" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit"
      });
      return isAr ? `آخر فحص: ${time}` : `Last checked: ${time}`;
    };

    checkBtn.addEventListener("click", async () => {
      checkBtn.disabled = true;
      checkBtn.textContent = isAr ? "جارٍ الفحص…" : "Scanning…";
      importBtn.classList.add("hidden");
      status.textContent = isAr ? "جارٍ فحص مكتبة HEN Cheats..." : "Scanning HEN Cheats catalog...";
      try {
        const [remoteRes, localRes] = await Promise.all([
          fetch("/api/hencheats-catalog", { cache: "no-store" }),
          fetch("cheats_catalog.json", { cache: "default" })
        ]);
        if (!remoteRes.ok) throw new Error(`HTTP ${remoteRes.status}`);
        const remoteData = await remoteRes.json();
        const remoteGames = Array.isArray(remoteData.games) ? remoteData.games : [];

        const existingKeys = new Set();
        if (localRes.ok) {
          const localGames = await localRes.json();
          if (Array.isArray(localGames)) {
            for (const g of localGames) {
              const id = String(g.id || "").toUpperCase();
              if (!id) continue;
              for (const v of (g.vs || [])) {
                existingKeys.add(`${id}@${String(v.v || "").trim()}`);
              }
            }
          }
        }
        for (const c of (this.allCheats || [])) {
          if (c.cusa && c.game_version) {
            existingKeys.add(`${String(c.cusa).toUpperCase()}@${String(c.game_version).trim()}`);
          }
        }

        const ps4 = remoteGames.filter((g) => g.p === "PS4").length;
        const ps5 = remoteGames.filter((g) => g.p === "PS5").length;

        pendingNew = [];
        for (const g of remoteGames) {
          const newVers = (g.vs || []).filter((v) => !existingKeys.has(`${g.id}@${v.v}`));
          for (const v of newVers) {
            pendingNew.push({ game: g, ver: v.v, formats: v.f || [] });
          }
        }

        status.textContent = isAr
          ? `الإجمالي في HEN Cheats: ${remoteGames.length} لعبة (PS4: ${ps4} • PS5: ${ps5}) — الإصدارات الجديدة: ${pendingNew.length}`
          : `HEN Cheats total: ${remoteGames.length} games (PS4: ${ps4} • PS5: ${ps5}) — New versions: ${pendingNew.length}`;

        if (pendingNew.length > 0) {
          importBtn.textContent = isAr
            ? `إضافة ${pendingNew.length} لعبة/إصدار جديد تلقائياً`
            : `Auto-Import ${pendingNew.length} New Entries`;
          importBtn.classList.remove("hidden");
          checkBtn.textContent = isAr
            ? "تم الفحص ✓ وُجدت إصدارات جديدة — إعادة الفحص"
            : "Scan complete ✓ New versions found — Scan again";
        } else {
          status.textContent += isAr ? " — مكتبتك محدّثة بالكامل!" : " — Your library is up to date!";
          checkBtn.textContent = isAr
            ? "تم الفحص ✓ مكتبتك محدّثة — إعادة الفحص"
            : "Scan complete ✓ Library up to date — Scan again";
        }
        status.textContent += ` (${lastCheckText()})`;
      } catch (err) {
        status.textContent = isAr
          ? `تعذر الفحص: ${err.message || err} (${lastCheckText()})`
          : `Scan failed: ${err.message || err} (${lastCheckText()})`;
        checkBtn.textContent = isAr ? "فشل الفحص — إعادة المحاولة" : "Scan failed — Try again";
      } finally {
        checkBtn.disabled = false;
      }
    });

    importBtn.addEventListener("click", async () => {
      if (!pendingNew.length) return;
      importBtn.disabled = true;
      let added = 0;
      let failed = 0;
      const payloads = [];

      for (let i = 0; i < pendingNew.length; i++) {
        const item = pendingNew[i];
        status.textContent = isAr
          ? `جارٍ سحب تفاصيل ${item.game.t} (${i + 1}/${pendingNew.length})...`
          : `Fetching ${item.game.t} (${i + 1}/${pendingNew.length})...`;
        let codeLines = [];
        try {
          const detailRes = await fetch(
            `/api/hencheats-game?id=${encodeURIComponent(item.game.id)}&ver=${encodeURIComponent(item.ver)}`
          );
          if (detailRes.ok) {
            const detail = await detailRes.json();
            for (const s of (detail.sources || [])) {
              const header = `=== ${s.file || s.format || "Cheat"} (${s.creators || ""}) ===`;
              codeLines.push(header);
              for (const ch of (s.cheats || [])) codeLines.push(`• ${ch}`);
            }
          }
        } catch (_) {}

        payloads.push({
          game_title: item.game.t,
          platform: item.game.p === "PS5" ? "PS5" : "PS4",
          cusa: item.game.id,
          game_version: item.ver,
          cheat_type: "cheat",
          title_ar: `شفرات ${item.game.t} (v${item.ver})`,
          title_en: `${item.game.t} Cheats (v${item.ver})`,
          description_ar: item.formats.length ? `الصيغ: ${item.formats.join(" / ")}` : "مستوردة تلقائياً من HEN Cheats",
          description_en: item.formats.length ? `Formats: ${item.formats.join(" / ")}` : "Auto-imported from HEN Cheats",
          code: codeLines.join("\n"),
          file_url: "",
          published: true
        });
      }

      // Insert in batches of 50
      for (let i = 0; i < payloads.length; i += 50) {
        const batch = payloads.slice(i, i + 50);
        const { error } = await window.AUTH.client.from("game_cheats").insert(batch);
        if (error) {
          failed += batch.length;
        } else {
          added += batch.length;
        }
      }

      importBtn.disabled = false;
      importBtn.classList.add("hidden");
      pendingNew = [];
      status.textContent = isAr
        ? `تم استيراد ${added} لعبة/إصدار جديد إلى قاعدة البيانات${failed ? ` (فشل ${failed})` : ""}.`
        : `Imported ${added} new entries to database${failed ? ` (${failed} failed)` : ""}.`;
      window.APP.toast(status.textContent, failed ? "error" : "success");
      this.render();
    });

    row.append(checkBtn, importBtn);
    box.append(title, row, status);
    container.appendChild(box);
  },

  renderPcSync(container) {
    const isAr = window.I18N.lang === "ar";
    const box = document.createElement("div");
    box.style.background = "var(--bg-input)";
    box.style.border = "1px solid var(--border)";
    box.style.borderRadius = "12px";
    box.style.padding = "0.95rem 1rem";
    box.style.marginBottom = "1.25rem";

    const title = document.createElement("h4");
    title.style.margin = "0 0 0.55rem";
    title.textContent = isAr
      ? "🖥️ استيراد/تحديث بيانات قسم PC (مستقل محلياً)"
      : "🖥️ Import/Update PC Data (stored locally)";

    const desc = document.createElement("p");
    desc.className = "muted";
    desc.style.fontSize = "0.85rem";
    desc.style.margin = "0 0 0.65rem";
    desc.textContent = isAr
      ? "قسم PC مستقل تماماً: بياناته وصفحاته محفوظة داخل هذا الموقع في pc_games.json ولا يعتمد على arabpatch.com وقت العرض، فلن ينكسر عند حذف الموقع القديم. هذه الأداة اختيارية للاستيراد/التحديث قبل الحذف: تجلب أحدث البطاقات، تدمجها مع البيانات المحلية، وتحفظ نسخة في المتصفح مع زر تنزيل JSON محدّث لاستبدال pc_games.json به."
      : "The PC section is fully independent: its data and pages live on this site in pc_games.json and do not depend on arabpatch.com at display time. This optional import tool fetches the latest cards, merges them with local data, saves a browser copy and offers an updated JSON download.";

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "0.6rem";
    row.style.flexWrap = "wrap";
    row.style.alignItems = "center";

    const fetchBtn = document.createElement("button");
    fetchBtn.type = "button";
    fetchBtn.className = "btn btn-sm btn-cyan";
    fetchBtn.textContent = isAr ? "استيراد/تحديث بيانات PC الآن" : "Import/Update PC Data Now";
    row.appendChild(fetchBtn);

    const status = document.createElement("div");
    status.className = "muted";
    status.style.fontSize = "0.85rem";
    status.style.marginTop = "0.55rem";
    status.setAttribute("aria-live", "polite");

    const newList = document.createElement("div");
    newList.style.fontSize = "0.85rem";
    newList.style.marginTop = "0.45rem";

    fetchBtn.addEventListener("click", async () => {
      fetchBtn.disabled = true;
      fetchBtn.textContent = isAr ? "جارٍ الجلب…" : "Fetching…";
      status.textContent = isAr ? "جارٍ الاستيراد والتحديث…" : "Importing and updating…";
      newList.replaceChildren();
      try {
        const [remoteRes, localRes] = await Promise.all([
          fetch("/api/pc-catalog?refresh=1", { cache: "no-store", headers: { Accept: "application/json" } }),
          fetch("pc_games.json", { cache: "default" })
        ]);
        if (!remoteRes.ok) throw new Error(`HTTP ${remoteRes.status}`);
        const remoteData = await remoteRes.json();
        const remote = Array.isArray(remoteData.games) ? remoteData.games : [];
        if (!remote.length) throw new Error(isAr ? "لا بطاقات في الرد" : "No cards in response");

        let local = [];
        if (localRes.ok) {
          const localData = await localRes.json();
          local = Array.isArray(localData) ? localData : (localData.games || []);
        }
        const localSlugs = new Set(local.map((g) => g.slug));
        const newGames = remote.filter((g) => g.slug && !localSlugs.has(g.slug));
        const time = new Date().toLocaleTimeString(isAr ? "ar-SA-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" });

        status.textContent = isAr
          ? `تم الاستيراد ✓ — المصدر: ${remote.length} تعريب PC • المحفوظ محلياً: ${local.length} • الجديد: ${newGames.length} • آخر جلب: ${time} • الموقع الجديد مستقل ولا يعتمد على القديم`
          : `Imported ✓ — Source: ${remote.length} • Stored locally: ${local.length} • New: ${newGames.length} • Last fetch: ${time} • This site is independent`;
        try {
          const localBySlug = new Map(local.map((g) => [g.slug, g]));
          const merged = remote.map((g) => ({ ...(localBySlug.get(g.slug) || {}), ...g, url: "/pc/" + g.slug, cover_local: "/images/pc/" + g.slug + ".svg" }));
          localStorage.setItem("pc_import_merged", JSON.stringify({ fetched_at: new Date().toISOString(), count: merged.length, games: merged }));
          const dl = document.createElement("a");
          dl.href = URL.createObjectURL(new Blob([JSON.stringify({ fetched_at: new Date().toISOString(), count: merged.length, games: merged }, null, 1)], { type: "application/json" }));
          dl.download = "pc_games.json";
          dl.textContent = isAr ? "⬇ تنزيل pc_games.json المحدّث" : "⬇ Download updated pc_games.json";
          dl.style.display = "inline-block"; dl.style.marginTop = "0.45rem"; dl.style.fontWeight = "700";
          newList.appendChild(dl);
        } catch (_) {}
        fetchBtn.textContent = isAr
          ? `تم الاستيراد ✓ (${remote.length}) — إعادة الاستيراد`
          : `Imported ✓ (${remote.length}) — Import again`;

        if (newGames.length) {
          const head = document.createElement("div");
          head.textContent = isAr ? "الجديد المستورد (يحتاج صفحة تفاصيل قبل النشر):" : "Newly imported (needs a detail page before publishing):";
          newList.appendChild(head);
          for (const g of newGames) {
            const line = document.createElement("div");
            const a = document.createElement("a");
            a.href = "/pc/" + g.slug;
            a.textContent = `${g.title_en}${g.title_ar ? " — " + g.title_ar : ""}`;
            line.appendChild(a);
            newList.appendChild(line);
          }
        }
      } catch (err) {
        status.textContent = (isAr ? "فشل الجلب: " : "Fetch failed: ") + (err.message || err);
        fetchBtn.textContent = isAr ? "فشل الجلب — إعادة المحاولة" : "Fetch failed — Retry";
      } finally {
        fetchBtn.disabled = false;
      }
    });

    box.append(title, desc, row, status, newList);
    container.appendChild(box);
  },

  renderSelfRepair(container) {
    const isAr = window.I18N.lang === "ar";
    const box = document.createElement("div");
    box.style.background = "var(--bg-input)";
    box.style.border = "1px solid var(--border)";
    box.style.borderRadius = "12px";
    box.style.padding = "0.95rem 1rem";
    box.style.marginBottom = "1.25rem";

    const title = document.createElement("h4");
    title.style.margin = "0 0 0.55rem";
    title.textContent = isAr
      ? "🛠️ الفحص الذاتي وإصلاح الموقع تلقائياً"
      : "🛠️ Self-Diagnostics & Auto-Repair";

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "0.6rem";
    row.style.flexWrap = "wrap";

    const diagBtn = document.createElement("button");
    diagBtn.type = "button";
    diagBtn.className = "btn btn-sm btn-primary";
    diagBtn.textContent = isAr ? "فحص صحة الموقع الآن" : "Run Diagnostics";

    const repairBtn = document.createElement("button");
    repairBtn.type = "button";
    repairBtn.className = "btn btn-sm btn-success";
    repairBtn.textContent = isAr ? "إصلاح تلقائي وتنظيف الكاش" : "Auto-Repair & Clear Cache";

    const list = document.createElement("div");
    list.style.display = "grid";
    list.style.gap = "0.35rem";
    list.style.marginTop = "0.65rem";
    list.style.fontSize = "0.84rem";

    const addRow = (label, ok, detail) => {
      const item = document.createElement("div");
      item.style.display = "flex";
      item.style.justifyContent = "space-between";
      item.style.gap = "0.6rem";
      item.style.padding = "0.38rem 0.65rem";
      item.style.borderRadius = "8px";
      item.style.background = "var(--bg-card)";
      item.style.border = `1px solid ${ok ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.45)"}`;

      const l = document.createElement("span");
      l.textContent = `${ok ? "✅" : "❌"} ${label}`;
      const r = document.createElement("span");
      r.className = "muted mono";
      r.textContent = detail;
      item.append(l, r);
      list.appendChild(item);
    };

    const runChecks = async () => {
      list.textContent = "";
      // 1. Supabase auth & site_settings
      if (window.AUTH.configured) {
        try {
          const { data, error } = await window.AUTH.client.from("site_settings").select("id, chat_enabled").eq("id", 1).maybeSingle();
          addRow("Supabase (site_settings)", !error && Boolean(data), error ? error.message : (data ? "OK (id=1)" : "MISSING ROW"));
        } catch (err) {
          addRow("Supabase (site_settings)", false, err.message || String(err));
        }
        try {
          const { error } = await window.AUTH.client.from("games").select("id").limit(1);
          addRow("Supabase (games)", !error, error ? error.message : "OK");
        } catch (err) {
          addRow("Supabase (games)", false, err.message || String(err));
        }
        try {
          const { error } = await window.AUTH.client.from("game_cheats").select("id").limit(1);
          addRow("Supabase (game_cheats)", !error, error ? error.message : "OK");
        } catch (err) {
          addRow("Supabase (game_cheats)", false, err.message || String(err));
        }
      } else {
        addRow("Supabase", false, "NOT CONFIGURED");
      }

      // 2. Local data assets & Worker proxies
      for (const [label, url] of [
        ["games.json", "games.json"],
        ["cheats_catalog.json", "cheats_catalog.json"],
        ["cheats_data/CUSA00.json", "cheats_data/CUSA00.json"],
        ["Proxy /api/ollpll", "/api/ollpll"],
        ["Proxy /api/hencheats-catalog", "/api/hencheats-catalog"]
      ]) {
        try {
          const res = await fetch(url, { cache: "no-store" });
          addRow(label, res.ok, `HTTP ${res.status}`);
        } catch (err) {
          addRow(label, false, err.message || "FETCH ERR");
        }
      }
    };

    diagBtn.addEventListener("click", async () => {
      diagBtn.disabled = true;
      await runChecks();
      diagBtn.disabled = false;
    });

    repairBtn.addEventListener("click", async () => {
      repairBtn.disabled = true;
      diagBtn.disabled = true;
      const fixed = [];
      try {
        // 1. Reset stale/corrupted local cache keys (preserve Supabase session & theme/lang)
        for (const k of Object.keys(localStorage)) {
          if (k.startsWith("arabpatch_cache_") || k.startsWith("arabpatch_visit_")) {
            localStorage.removeItem(k);
          }
        }
        sessionStorage.clear();
        if (window.CHEATS) window.CHEATS.bucketCache = {};
        fixed.push(isAr ? "تم تنظيف الكاش" : "Cache cleared");

        // 2. Repair missing site_settings row in Supabase
        if (window.AUTH.configured && window.AUTH.isAdmin()) {
          const { data } = await window.AUTH.client.from("site_settings").select("id").eq("id", 1).maybeSingle();
          if (!data) {
            const { error } = await window.AUTH.client.from("site_settings").upsert({
              id: 1,
              site_name_ar: "عرب باتش PS4",
              site_name_en: "ArabPatch PS4",
              chat_enabled: true
            });
            if (!error) fixed.push(isAr ? "تم إنشاء إعدادات الموقع الافتراضية" : "Restored default site_settings");
          }
        }

        // 3. Reload fresh data
        await window.APP.loadSiteSettings();
        await window.APP.loadGames();
        await window.APP.loadCheatsCount();
        window.APP.renderGames();
        window.APP.updateHeroStats();
        fixed.push(isAr ? "تم تحديث البيانات" : "Data refreshed");

        window.APP.toast(fixed.join(" • "), "success");
      } catch (err) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: err.message || String(err) }), "error");
      } finally {
        await runChecks();
        repairBtn.disabled = false;
        diagBtn.disabled = false;
      }
    });

    row.append(diagBtn, repairBtn);
    box.append(title, row, list);
    container.appendChild(box);
  },

  renderConnectedServices(container) {
    const wrap = document.createElement("div");
    wrap.style.marginBottom = "1.35rem";

    const h = document.createElement("h4");
    h.style.margin = "0 0 0.6rem";
    h.textContent = window.I18N.t("adminLinksTitle");
    wrap.appendChild(h);

    const grid = document.createElement("div");
    grid.className = "services-grid";

    const services = [
      ["adminLinkSiteName", "adminLinkSiteDesc", "https://ps4-arabic.05350-patch.workers.dev"],
      ["adminLinkCheatsName", "adminLinkCheatsDesc", "cheats.html"],
      ["adminLinkCfName", "adminLinkCfDesc", "https://dash.cloudflare.com/"],
      ["adminLinkSbName", "adminLinkSbDesc", "https://supabase.com/dashboard/project/gwpcocmldonxumwqpjis"],
      ["adminLinkGhName", "adminLinkGhDesc", "https://github.com/kkmk554439-maker/-"],
      ["adminLinkOllpllName", "adminLinkOllpllDesc", "https://ollpll.com/"]
    ];

    for (const [nameKey, descKey, url] of services) {
      const a = document.createElement("a");
      a.className = "service-card";
      a.href = url;
      if (url.startsWith("http")) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }

      const title = document.createElement("div");
      title.style.fontWeight = "800";
      title.style.fontSize = "0.9rem";
      title.style.marginBottom = "0.25rem";
      title.textContent = window.I18N.t(nameKey) + " ↗";

      const desc = document.createElement("div");
      desc.className = "muted";
      desc.style.fontSize = "0.78rem";
      desc.style.lineHeight = "1.45";
      desc.textContent = window.I18N.t(descKey);

      a.append(title, desc);
      grid.appendChild(a);
    }

    wrap.appendChild(grid);
    container.appendChild(wrap);
  },

  renderGamesTab(container) {
    const editing = this.editingId ? this.allGames.find((x) => x.id === this.editingId) : null;
    const formTitle = document.createElement("h3");
    formTitle.style.marginTop = "0";
    formTitle.textContent = editing ? window.I18N.t("adminEditGame") : window.I18N.t("adminAddGame");
    container.appendChild(formTitle);

    const form = document.createElement("form");
    form.style.marginBottom = "1.5rem";

    const row1 = this.grid2(form);
    const fId = this.addInput(row1, window.I18N.t("adminFieldId"), "text", editing?.id || "", true);
    if (editing) fId.readOnly = true;
    const fTitle = this.addInput(row1, window.I18N.t("adminFieldTitle"), "text", editing?.title || "", true);

    const row2 = this.grid2(form);
    const fPlat = this.addSelect(row2, window.I18N.t("adminFieldPlatform"), ["PS4", "PS5"], editing?.platform || "PS4");
    const fCusa = this.addInput(row2, window.I18N.t("adminFieldCusa"), "text", editing?.cusa || "", true);

    const row3 = this.grid2(form);
    const fRegion = this.addSelect(row3, window.I18N.t("adminFieldRegion"), ["ALL", "USA", "EUR", "JPN"], editing?.region || "ALL");
    const fGameVer = this.addInput(row3, window.I18N.t("adminFieldGameVer"), "text", editing?.game_version || "01.00", false);

    const row4 = this.grid2(form);
    const fPatchVer = this.addInput(row4, window.I18N.t("adminFieldPatchVer"), "text", editing?.patch_version || "v1.0", false);
    const fSize = this.addInput(row4, window.I18N.t("adminFieldSize"), "text", editing?.file_size || "", false);

    const row5 = this.grid2(form);
    const fStatus = this.addSelect(row5, window.I18N.t("adminFieldStatus"), ["completed", "wip"], editing?.status || "completed");
    const fProg = this.addInput(row5, window.I18N.t("adminFieldProgress"), "number", String(editing?.progress ?? 100), false);
    fProg.min = "0"; fProg.max = "100";

    const fSha = this.addInput(form, window.I18N.t("adminFieldSha256"), "text", editing?.sha256 || "", false);
    const fCover = this.addInput(form, window.I18N.t("adminFieldCover"), "text", editing?.cover || "", false);
    const fDownload = this.addInput(form, window.I18N.t("adminFieldDownload"), "url", editing?.download_url || "", false);
    const existingExtra = Array.isArray(editing?.links)
      ? editing.links.map((l) => `${l.label || ""}|${l.url || ""}`).join("\n")
      : "";
    const fExtraLinks = this.addTextarea(form, window.I18N.t("adminFieldExtraLinks"), existingExtra);
    const fSupport = this.addInput(form, window.I18N.t("adminFieldSupport"), "url", editing?.support_url || "", false);

    const fDescAr = this.addTextarea(form, window.I18N.t("adminFieldDescAr"), editing?.description_ar || "");
    const fDescEn = this.addTextarea(form, window.I18N.t("adminFieldDescEn"), editing?.description_en || "");
    const fStoryAr = this.addTextarea(form, window.I18N.t("adminFieldStoryAr"), editing?.story_ar || "");
    const fStoryEn = this.addTextarea(form, window.I18N.t("adminFieldStoryEn"), editing?.story_en || "");

    const aiStoryBtn = document.createElement("button");
    aiStoryBtn.type = "button";
    aiStoryBtn.className = "btn btn-sm btn-cyan";
    aiStoryBtn.style.marginBottom = "0.85rem";
    const isArGame = window.I18N.lang === "ar";
    aiStoryBtn.textContent = isArGame
      ? "✨ تنسيق/توليد القصة بالمساعد الذكي (مسودة للمراجعة)"
      : "✨ Generate/Polish Story with AI (Draft)";
    aiStoryBtn.addEventListener("click", async () => {
      const gName = fTitle.value.trim();
      if (!gName) {
        window.APP.toast(isArGame ? "اكتب اسم اللعبة أولاً" : "Enter game title first", "error");
        return;
      }
      aiStoryBtn.disabled = true;
      try {
        const res = await this.callAdminAi(
          `Write a cinematic, engaging, spoiler-safe story summary in Arabic (story_ar) and English (story_en) for the game "${gName}" (${fPlat.value}). Return proposal type "update_story" with {id:"${fId.value.trim() || gName}", story_ar, story_en}.`,
          fStoryAr.value || fDescAr.value
        );
        const prop = (res.proposals || []).find((p) => p && p.data && (p.data.story_ar || p.data.story_en));
        if (prop) {
          if (prop.data.story_ar) fStoryAr.value = prop.data.story_ar;
          if (prop.data.story_en) fStoryEn.value = prop.data.story_en;
          window.APP.toast(isArGame ? "تم تعبئة المسودة — راجعها ثم احفظ" : "Draft filled — review before saving", "success");
        } else {
          window.APP.toast(res.reply || (isArGame ? "لم يصل مقترح قصة" : "No story proposal returned"), "info");
        }
      } catch (err) {
        window.APP.toast(err.message || String(err), "error");
      } finally {
        aiStoryBtn.disabled = false;
      }
    });
    form.appendChild(aiStoryBtn);
    const fStepsAr = this.addTextarea(form, window.I18N.t("adminFieldStepsAr"), (editing?.install_steps_ar || []).join("\n"));
    const fStepsEn = this.addTextarea(form, window.I18N.t("adminFieldStepsEn"), (editing?.install_steps_en || []).join("\n"));
    const fNotesAr = this.addTextarea(form, window.I18N.t("adminFieldNotesAr"), editing?.notes_ar || "");
    const fNotesEn = this.addTextarea(form, window.I18N.t("adminFieldNotesEn"), editing?.notes_en || "");

    const pubWrap = document.createElement("label");
    pubWrap.style.display = "inline-flex";
    pubWrap.style.alignItems = "center";
    pubWrap.style.gap = "0.5rem";
    pubWrap.style.marginBottom = "1rem";
    const fPub = document.createElement("input");
    fPub.type = "checkbox";
    fPub.checked = Boolean(editing?.published);
    pubWrap.append(fPub, document.createTextNode(window.I18N.t("adminFieldPublished")));
    form.appendChild(pubWrap);

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "0.6rem";
    actions.style.flexWrap = "wrap";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = window.I18N.t("adminSaveGame");
    actions.appendChild(saveBtn);

    if (editing) {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-outline";
      cancelBtn.textContent = window.I18N.t("adminCancelEdit");
      cancelBtn.addEventListener("click", () => {
        this.editingId = null;
        this.render();
      });
      actions.appendChild(cancelBtn);
    }
    form.appendChild(actions);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const parsedLinks = fExtraLinks.value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const idx = line.indexOf("|");
          if (idx > -1) return { label: line.slice(0, idx).trim(), url: line.slice(idx + 1).trim() };
          return { label: "", url: line };
        })
        .filter((l) => l.url);

      const primaryDl = fDownload.value.trim() || (parsedLinks[0]?.url || "");
      const payload = {
        id: fId.value.trim().toLowerCase().replace(/\s+/g, "-"),
        title: fTitle.value.trim(),
        platform: fPlat.value,
        cusa: fCusa.value.trim().toUpperCase(),
        region: fRegion.value,
        game_version: fGameVer.value.trim() || "01.00",
        patch_version: fPatchVer.value.trim() || "v1.0",
        file_size: fSize.value.trim(),
        sha256: fSha.value.trim(),
        status: fStatus.value,
        progress: Math.max(0, Math.min(100, Number(fProg.value) || 0)),
        published: fPub.checked,
        cover: fCover.value.trim(),
        download_url: primaryDl,
        links: parsedLinks,
        support_url: fSupport.value.trim(),
        description_ar: fDescAr.value.trim(),
        description_en: fDescEn.value.trim(),
        story_ar: fStoryAr.value.trim(),
        story_en: fStoryEn.value.trim(),
        install_steps_ar: fStepsAr.value.split("\n").map((s) => s.trim()).filter(Boolean),
        install_steps_en: fStepsEn.value.split("\n").map((s) => s.trim()).filter(Boolean),
        notes_ar: fNotesAr.value.trim(),
        notes_en: fNotesEn.value.trim(),
        updated_at: new Date().toISOString()
      };

      const { error } = await window.AUTH.client.from("games").upsert(payload, { onConflict: "id" });
      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }
      this.editingId = null;
      window.APP.toast(window.I18N.t("adminSavedToast"), "success");
      await window.APP.loadGames();
      window.APP.renderGames();
      this.render();
    });

    container.appendChild(form);

    const list = document.createElement("div");
    list.className = "messages-list";
    for (const g of this.allGames) {
      const row = document.createElement("div");
      row.className = "msg-item";
      const head = document.createElement("div");
      head.className = "msg-head";

      const info = document.createElement("div");
      info.className = "msg-author";
      const plat = (g.platform || "PS4").toUpperCase();
      const pBadge = document.createElement("span");
      pBadge.className = "badge " + (plat === "PS5" ? "badge-ps5" : "badge-ps4");
      pBadge.textContent = plat;
      const t = document.createElement("span");
      t.textContent = `${g.title} (${g.cusa})`;
      const st = document.createElement("span");
      st.className = "badge " + (g.published ? "badge-completed" : "badge-wip");
      st.textContent = g.published ? window.I18N.t("adminPublished") : window.I18N.t("adminDraft");
      info.append(pBadge, t, st);

      const btns = document.createElement("div");
      btns.style.display = "inline-flex";
      btns.style.gap = "0.4rem";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm btn-outline";
      editBtn.textContent = window.I18N.t("adminEditGame");
      editBtn.addEventListener("click", () => {
        this.editingId = g.id;
        this.render();
      });

      const togglePubGameBtn = document.createElement("button");
      togglePubGameBtn.type = "button";
      togglePubGameBtn.className = "btn btn-sm " + (g.published ? "btn-warning" : "btn-success");
      togglePubGameBtn.textContent = g.published
        ? (window.I18N.lang === "ar" ? "تحويل لمسودة" : "Set Draft")
        : (window.I18N.lang === "ar" ? "نشر" : "Publish");
      togglePubGameBtn.addEventListener("click", async () => {
        const { error } = await window.AUTH.client
          .from("games")
          .update({ published: !g.published, updated_at: new Date().toISOString() })
          .eq("id", g.id);
        if (error) {
          window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
          return;
        }
        window.APP.toast(window.I18N.t("adminSavedToast"), "success");
        await window.APP.loadGames();
        window.APP.renderGames();
        this.render();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger";
      delBtn.textContent = window.I18N.t("adminDeleteGame");
      delBtn.addEventListener("click", async () => {
        if (!confirm(window.I18N.t("confirmDelete"))) return;
        const { error } = await window.AUTH.client.from("games").delete().eq("id", g.id);
        if (error) {
          window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
          return;
        }
        window.APP.toast(window.I18N.t("adminDeletedToast"), "success");
        await window.APP.loadGames();
        window.APP.renderGames();
        this.render();
      });

      btns.append(togglePubGameBtn, editBtn, delBtn);
      head.append(info, btns);
      row.appendChild(head);
      list.appendChild(row);
    }
    container.appendChild(list);
  },

  renderCheatsTab(container) {
    const editing = this.editingCheatId ? this.allCheats.find((c) => c.id === this.editingCheatId) : null;
    const h = document.createElement("h3");
    h.style.marginTop = "0";
    h.textContent = editing ? window.I18N.t("adminEditCheat") : window.I18N.t("adminAddCheat");
    container.appendChild(h);

    const form = document.createElement("form");
    form.style.marginBottom = "1.5rem";

    const row1 = this.grid2(form);
    const fGame = this.addInput(row1, window.I18N.t("adminCheatGame"), "text", editing?.game_title || "", true);
    const fPlat = this.addSelect(row1, window.I18N.t("adminFieldPlatform"), ["PS4", "PS5"], editing?.platform || "PS4");

    const row2 = this.grid2(form);
    const fCusa = this.addInput(row2, window.I18N.t("adminFieldCusa"), "text", editing?.cusa || "", true);
    const fVer = this.addInput(row2, window.I18N.t("adminFieldGameVer"), "text", editing?.game_version || "01.00", true);

    const fType = this.addSelect(form, window.I18N.t("adminCheatType"), ["fps", "cheat", "performance"], editing?.cheat_type || "fps");

    const row3 = this.grid2(form);
    const fTitleAr = this.addInput(row3, window.I18N.t("adminCheatTitleAr"), "text", editing?.title_ar || "", true);
    const fTitleEn = this.addInput(row3, window.I18N.t("adminCheatTitleEn"), "text", editing?.title_en || "", false);

    const fDescAr = this.addTextarea(form, window.I18N.t("adminCheatDescAr"), editing?.description_ar || "");
    const fDescEn = this.addTextarea(form, window.I18N.t("adminCheatDescEn"), editing?.description_en || "");
    const fCode = this.addTextarea(form, window.I18N.t("adminCheatCode"), editing?.code || "");
    const fUrl = this.addInput(form, window.I18N.t("adminCheatFileUrl"), "url", editing?.file_url || "", false);

    const pubWrap = document.createElement("label");
    pubWrap.style.display = "inline-flex";
    pubWrap.style.alignItems = "center";
    pubWrap.style.gap = "0.5rem";
    pubWrap.style.marginBottom = "1rem";
    const fPub = document.createElement("input");
    fPub.type = "checkbox";
    fPub.checked = Boolean(editing?.published);
    pubWrap.append(fPub, document.createTextNode(window.I18N.t("adminFieldPublished")));
    form.appendChild(pubWrap);

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "0.6rem";
    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = window.I18N.t("adminSaveCheat");
    actions.appendChild(saveBtn);

    if (editing) {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-outline";
      cancelBtn.textContent = window.I18N.t("adminCancelEdit");
      cancelBtn.addEventListener("click", () => {
        this.editingCheatId = null;
        this.render();
      });
      actions.appendChild(cancelBtn);
    }
    form.appendChild(actions);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        game_title: fGame.value.trim(),
        platform: fPlat.value,
        cusa: fCusa.value.trim().toUpperCase(),
        game_version: fVer.value.trim() || "01.00",
        cheat_type: fType.value,
        title_ar: fTitleAr.value.trim(),
        title_en: fTitleEn.value.trim(),
        description_ar: fDescAr.value.trim(),
        description_en: fDescEn.value.trim(),
        code: fCode.value.trim(),
        file_url: fUrl.value.trim(),
        published: fPub.checked,
        updated_at: new Date().toISOString()
      };
      const req = editing
        ? window.AUTH.client.from("game_cheats").update(payload).eq("id", editing.id)
        : window.AUTH.client.from("game_cheats").insert(payload);
      const { error } = await req;
      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }
      this.editingCheatId = null;
      window.APP.toast(window.I18N.t("adminSavedToast"), "success");
      this.render();
    });

    container.appendChild(form);

    const list = document.createElement("div");
    list.className = "messages-list";
    if (!this.allCheats.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = window.I18N.t("adminCheatsEmptyList");
      list.appendChild(p);
    }
    for (const c of this.allCheats) {
      const row = document.createElement("div");
      row.className = "msg-item";
      const head = document.createElement("div");
      head.className = "msg-head";

      const info = document.createElement("div");
      info.className = "msg-author";
      const pBadge = document.createElement("span");
      pBadge.className = "badge " + (c.platform === "PS5" ? "badge-ps5" : "badge-ps4");
      pBadge.textContent = c.platform;
      const t = document.createElement("span");
      t.textContent = `${c.game_title} — ${c.title_ar} (${c.cusa})`;
      const st = document.createElement("span");
      st.className = "badge " + (c.published ? "badge-completed" : "badge-wip");
      st.textContent = c.published ? window.I18N.t("adminPublished") : window.I18N.t("adminDraft");
      info.append(pBadge, t, st);

      const btns = document.createElement("div");
      btns.style.display = "inline-flex";
      btns.style.gap = "0.4rem";

      const togglePubCheatBtn = document.createElement("button");
      togglePubCheatBtn.type = "button";
      togglePubCheatBtn.className = "btn btn-sm " + (c.published ? "btn-warning" : "btn-success");
      togglePubCheatBtn.textContent = c.published
        ? (window.I18N.lang === "ar" ? "تحويل لمسودة" : "Set Draft")
        : (window.I18N.lang === "ar" ? "نشر" : "Publish");
      togglePubCheatBtn.addEventListener("click", async () => {
        const { error } = await window.AUTH.client
          .from("game_cheats")
          .update({ published: !c.published, updated_at: new Date().toISOString() })
          .eq("id", c.id);
        if (error) {
          window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
          return;
        }
        window.APP.toast(window.I18N.t("adminSavedToast"), "success");
        this.render();
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-sm btn-outline";
      editBtn.textContent = window.I18N.t("adminEditCheat");
      editBtn.addEventListener("click", () => {
        this.editingCheatId = c.id;
        this.render();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger";
      delBtn.textContent = window.I18N.t("deleteBtn");
      delBtn.addEventListener("click", async () => {
        if (!confirm(window.I18N.t("confirmDelete"))) return;
        const { error } = await window.AUTH.client.from("game_cheats").delete().eq("id", c.id);
        if (error) {
          window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
          return;
        }
        window.APP.toast(window.I18N.t("adminDeletedToast"), "success");
        this.render();
      });

      btns.append(togglePubCheatBtn, editBtn, delBtn);
      head.append(info, btns);
      row.appendChild(head);
      list.appendChild(row);
    }
    container.appendChild(list);
  },

  renderMembersTab(container) {
    const isAr = window.I18N.lang === "ar";
    const h = document.createElement("h3");
    h.style.marginTop = "0";
    h.textContent = window.I18N.t("adminMembersTitle");
    container.appendChild(h);

    const search = document.createElement("input");
    search.type = "search";
    search.className = "input";
    search.style.marginBottom = "0.85rem";
    search.placeholder = isAr ? "ابحث باسم العضو..." : "Search member name...";
    search.value = this.memberSearch || "";
    container.appendChild(search);

    const list = document.createElement("div");
    list.className = "messages-list";
    container.appendChild(list);

    const renderList = () => {
      list.textContent = "";
      const q = (search.value || "").trim().toLowerCase();
      this.memberSearch = search.value;
      const filtered = this.allMembers.filter((m) => !q || String(m.display_name || "").toLowerCase().includes(q));
      if (!filtered.length) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = window.I18N.t("adminNoMembers");
        list.appendChild(p);
        return;
      }

      for (const m of filtered) {
        const row = document.createElement("div");
        row.className = "msg-item";
        const head = document.createElement("div");
        head.className = "msg-head";

        const info = document.createElement("div");
        info.className = "msg-author";
        const av = document.createElement("div");
        av.className = "avatar avatar-sm";
        av.style.background = window.AUTH.avatarColor(m.display_name);
        av.textContent = (m.display_name || "?").trim().charAt(0).toUpperCase();

        const name = document.createElement("span");
        name.textContent = m.display_name || "Member";

        const rBadge = document.createElement("span");
        rBadge.className = "badge " + (m.role === "admin" ? "badge-admin" : "");
        rBadge.textContent = m.role === "admin" ? window.I18N.t("roleAdmin") : window.I18N.t("roleMember");

        const bBadge = document.createElement("span");
        bBadge.className = "badge " + (m.is_banned ? "badge-banned" : "badge-completed");
        bBadge.textContent = m.is_banned ? window.I18N.t("statusBanned") : window.I18N.t("statusActive");

        info.append(av, name, rBadge, bBadge);

        const right = document.createElement("div");
        right.style.display = "inline-flex";
        right.style.alignItems = "center";
        right.style.gap = "0.5rem";

        const dt = document.createElement("span");
        dt.className = "msg-time";
        dt.textContent = m.created_at && !isNaN(Date.parse(m.created_at)) ? new Date(m.created_at).toLocaleDateString(isAr ? "ar-EG" : "en-US") : "";
        right.appendChild(dt);

        if (m.role !== "admin" && m.id !== window.AUTH.user.id) {
          const banBtn = document.createElement("button");
          banBtn.type = "button";
          banBtn.className = "btn btn-sm " + (m.is_banned ? "btn-success" : "btn-danger");
          banBtn.textContent = m.is_banned ? window.I18N.t("adminUnbanBtn") : window.I18N.t("adminBanBtn");
          banBtn.addEventListener("click", async () => {
            const next = !m.is_banned;
            let reason = "";
            if (next) {
              reason = prompt(isAr ? "سبب الحظر (اختياري):" : "Ban reason (optional):", "") || "";
            }
            let { error } = await window.AUTH.client
              .from("profiles")
              .update({ is_banned: next, ban_reason: next ? reason.trim() : "" })
              .eq("id", m.id);
            if (error && String(error.message || "").includes("ban_reason")) {
              ({ error } = await window.AUTH.client
                .from("profiles")
                .update({ is_banned: next })
                .eq("id", m.id));
            }
            if (error) {
              window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
              return;
            }
            window.APP.toast(window.I18N.t(next ? "adminMemberBannedToast" : "adminMemberUnbannedToast"), "success");
            this.render();
          });
          right.appendChild(banBtn);
        }

        head.append(info, right);
        row.appendChild(head);
        if (m.is_banned && m.ban_reason) {
          const rp = document.createElement("div");
          rp.className = "muted";
          rp.style.fontSize = "0.78rem";
          rp.textContent = `${isAr ? "السبب" : "Reason"}: ${m.ban_reason}`;
          row.appendChild(rp);
        }
        list.appendChild(row);
      }
    };

    search.addEventListener("input", renderList);
    renderList();
  },

  async renderModerationTab(container) {
    // Global chat pause/resume control
    const chatBox = document.createElement("div");
    chatBox.style.background = "var(--bg-input)";
    chatBox.style.border = "1px solid var(--border)";
    chatBox.style.borderRadius = "12px";
    chatBox.style.padding = "0.95rem 1rem";
    chatBox.style.marginBottom = "1.25rem";

    const enabled = window.CHAT.chatEnabled !== false;
    const ct = document.createElement("h4");
    ct.style.margin = "0 0 0.35rem";
    ct.textContent = window.I18N.t("adminModChatToggle");
    const cs = document.createElement("p");
    cs.className = "muted";
    cs.style.margin = "0 0 0.65rem";
    cs.textContent = enabled ? window.I18N.t("adminChatEnabledLabel") : window.I18N.t("adminChatDisabledLabel");

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "btn btn-sm " + (enabled ? "btn-warning" : "btn-success");
    toggleBtn.textContent = enabled ? window.I18N.t("adminChatPauseBtn") : window.I18N.t("adminChatResumeBtn");
    toggleBtn.addEventListener("click", async () => {
      const next = !enabled;
      const { error } = await window.AUTH.client
        .from("site_settings")
        .update({ chat_enabled: next, updated_at: new Date().toISOString() })
        .eq("id", 1);
      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }
      window.CHAT.setChatEnabled(next);
      window.APP.toast(window.I18N.t("adminSavedToast"), "success");
      this.render();
    });
    chatBox.append(ct, cs, toggleBtn);
    container.appendChild(chatBox);

    // Recent chat messages
    const chH = document.createElement("h4");
    chH.textContent = window.I18N.t("adminRecentChatTitle");
    container.appendChild(chH);

    const { data: chatRows } = await window.AUTH.client
      .from("chat_messages")
      .select("id, user_id, content, created_at, profiles(display_name, role)")
      .order("created_at", { ascending: false })
      .limit(30);
    this.renderModList(container, chatRows || [], "chat_messages", "chatEmpty");

    // Recent game comments
    const cmH = document.createElement("h4");
    cmH.textContent = window.I18N.t("adminRecentCommentsTitle");
    container.appendChild(cmH);

    const { data: commentRows } = await window.AUTH.client
      .from("game_comments")
      .select("id, game_id, user_id, content, tag, created_at, profiles(display_name, role)")
      .order("created_at", { ascending: false })
      .limit(30);
    this.renderModList(container, commentRows || [], "game_comments", "noComments");
  },

  renderModList(container, rows, table, emptyKey) {
    const list = document.createElement("div");
    list.className = "messages-list";
    if (!rows.length) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = window.I18N.t(emptyKey);
      list.appendChild(p);
    }
    for (const r of rows) {
      const item = document.createElement("div");
      item.className = "msg-item";
      const head = document.createElement("div");
      head.className = "msg-head";

      const who = document.createElement("div");
      who.className = "msg-author";
      const n = document.createElement("span");
      n.textContent = (r.profiles && r.profiles.display_name) || "Member";
      who.appendChild(n);
      if (r.game_id) {
        const gBadge = document.createElement("span");
        gBadge.className = "badge";
        gBadge.textContent = r.game_id;
        who.appendChild(gBadge);
      }

      const btnsWrap = document.createElement("div");
      btnsWrap.style.display = "inline-flex";
      btnsWrap.style.gap = "0.35rem";
      btnsWrap.style.flexWrap = "wrap";

      if (r.user_id && r.user_id !== window.AUTH.user.id && (!r.profiles || r.profiles.role !== "admin")) {
        const banBtn = document.createElement("button");
        banBtn.type = "button";
        banBtn.className = "btn btn-sm btn-warning";
        banBtn.textContent = window.I18N.lang === "ar" ? "حظر العضو" : "Ban User";
        banBtn.addEventListener("click", async () => {
          if (!confirm(window.I18N.lang === "ar" ? "هل تريد حظر هذا العضو؟" : "Ban this member?")) return;
          const { error } = await window.AUTH.client.from("profiles").update({ is_banned: true }).eq("id", r.user_id);
          if (error) {
            window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
            return;
          }
          window.APP.toast(window.I18N.t("adminMemberBannedToast"), "success");
          this.render();
        });
        btnsWrap.appendChild(banBtn);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-sm btn-danger";
      delBtn.textContent = window.I18N.t("deleteBtn");
      delBtn.addEventListener("click", async () => {
        if (!confirm(window.I18N.t("confirmDelete"))) return;
        const { error } = await window.AUTH.client.from(table).delete().eq("id", r.id);
        if (error) {
          window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
          return;
        }
        window.APP.toast(window.I18N.t("chatDeleted"), "success");
        this.render();
      });
      btnsWrap.appendChild(delBtn);

      head.append(who, btnsWrap);
      const text = document.createElement("p");
      text.className = "msg-content";
      text.textContent = r.content || "";
      item.append(head, text);
      list.appendChild(item);
    }
    container.appendChild(list);
  },

  renderSettingsTab(container) {
    const s = window.APP.settings || {};
    const cfg = window.SITE_CONFIG || {};
    const form = document.createElement("form");

    const row1 = this.grid2(form);
    const fNameAr = this.addInput(row1, window.I18N.t("adminSettingsNameAr"), "text", s.site_name_ar || cfg.siteNameAr || "", true);
    const fNameEn = this.addInput(row1, window.I18N.t("adminSettingsNameEn"), "text", s.site_name_en || cfg.siteNameEn || "", true);

    // Logo Upload & URL Manager
    const isAr = window.I18N.lang === "ar";
    const logoBox = document.createElement("div");
    logoBox.className = "form-group";
    logoBox.style.background = "var(--bg-input)";
    logoBox.style.border = "1px solid var(--border)";
    logoBox.style.borderRadius = "14px";
    logoBox.style.padding = "0.95rem 1rem";
    logoBox.style.marginBottom = "1rem";

    const logoTitle = document.createElement("h4");
    logoTitle.style.margin = "0 0 0.65rem";
    logoTitle.textContent = isAr ? "🖼️ شعار الموقع وأيقونة المتصفح (Logo & Favicon)" : "🖼️ Site Logo & Favicon";
    logoBox.appendChild(logoTitle);

    const previewRow = document.createElement("div");
    previewRow.style.display = "flex";
    previewRow.style.alignItems = "center";
    previewRow.style.gap = "0.9rem";
    previewRow.style.flexWrap = "wrap";
    previewRow.style.marginBottom = "0.75rem";

    const previewImg = document.createElement("img");
    previewImg.style.width = "64px";
    previewImg.style.height = "64px";
    previewImg.style.borderRadius = "14px";
    previewImg.style.objectFit = "cover";
    previewImg.style.border = "1px solid var(--border)";
    previewImg.alt = "Logo preview";
    const initialLogo = (s.logo_url || "").trim();
    previewImg.src = initialLogo && window.APP.isValidDownloadUrl(initialLogo) ? initialLogo : "images/logo.jpg";
    previewImg.onerror = () => { previewImg.src = "images/logo.jpg"; };

    const previewMeta = document.createElement("div");
    previewMeta.className = "muted";
    previewMeta.style.fontSize = "0.82rem";
    previewMeta.textContent = isAr
      ? "يمكنك رفع صورة مباشرة (PNG / JPG / WEBP بحد أقصى 2MB) إلى Supabase Storage (site-assets) أو لصق رابط مباشر."
      : "Upload an image directly (PNG / JPG / WEBP, max 2MB) to Supabase Storage (site-assets) or paste a direct URL.";
    previewRow.append(previewImg, previewMeta);
    logoBox.appendChild(previewRow);

    const fLogoUrl = this.addInput(
      logoBox,
      isAr ? "رابط الشعار (logo_url)" : "Logo URL (logo_url)",
      "url",
      initialLogo,
      false
    );
    fLogoUrl.placeholder = "https://.../logo.jpg";
    fLogoUrl.addEventListener("input", () => {
      const val = fLogoUrl.value.trim();
      previewImg.src = val && window.APP.isValidDownloadUrl(val) ? val : "images/logo.jpg";
    });

    const uploadRow = document.createElement("div");
    uploadRow.style.display = "flex";
    uploadRow.style.gap = "0.55rem";
    uploadRow.style.flexWrap = "wrap";
    uploadRow.style.alignItems = "center";

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/png,image/jpeg,image/webp";
    fileInput.className = "hidden";

    const uploadBtn = document.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.className = "btn btn-sm btn-cyan";
    uploadBtn.textContent = isAr ? "📤 رفع صورة من الجهاز" : "📤 Upload from Device";
    uploadBtn.addEventListener("click", () => fileInput.click());

    const resetLogoBtn = document.createElement("button");
    resetLogoBtn.type = "button";
    resetLogoBtn.className = "btn btn-sm btn-outline";
    resetLogoBtn.textContent = isAr ? "العودة للشعار الافتراضي" : "Reset to Default Logo";
    resetLogoBtn.addEventListener("click", () => {
      fLogoUrl.value = "";
      previewImg.src = "images/logo.jpg";
      window.APP.toast(isAr ? "اضغط حفظ لتطبيق الشعار الافتراضي" : "Click Save to apply default logo", "info");
    });

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const allowed = ["image/png", "image/jpeg", "image/webp"];
      if (!allowed.includes(file.type)) {
        window.APP.toast(isAr ? "يُسمح فقط بـ PNG / JPG / WEBP" : "Only PNG / JPG / WEBP allowed", "error");
        fileInput.value = "";
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        window.APP.toast(isAr ? "الحد الأقصى لحجم الشعار هو 2MB" : "Max logo size is 2MB", "error");
        fileInput.value = "";
        return;
      }
      uploadBtn.disabled = true;
      uploadBtn.textContent = isAr ? "جارٍ الرفع..." : "Uploading...";
      try {
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = `logo-${Date.now()}.${ext}`;
        const { error: upErr } = await window.AUTH.client.storage
          .from("site-assets")
          .upload(path, file, { cacheControl: "3600", upsert: true, contentType: file.type });
        if (upErr) throw upErr;
        const { data: pubData } = window.AUTH.client.storage.from("site-assets").getPublicUrl(path);
        const url = pubData && pubData.publicUrl ? pubData.publicUrl : "";
        if (!url) throw new Error("Failed to get public URL");
        fLogoUrl.value = url;
        previewImg.src = url;
        window.APP.toast(isAr ? "تم رفع الشعار! اضغط «حفظ جميع الإعدادات» لتطبيقه." : "Logo uploaded! Click Save to apply.", "success");
      } catch (err) {
        window.APP.toast(
          isAr
            ? `تعذّر الرفع: ${err.message || err}. تأكد من تشغيل supabase_migration_v3.sql.`
            : `Upload failed: ${err.message || err}`,
          "error"
        );
      } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = isAr ? "📤 رفع صورة من الجهاز" : "📤 Upload from Device";
        fileInput.value = "";
      }
    });

    uploadRow.append(fileInput, uploadBtn, resetLogoBtn);
    logoBox.appendChild(uploadRow);
    form.appendChild(logoBox);

    const row2 = this.grid2(form);
    const fBadgeAr = this.addInput(row2, window.I18N.t("adminSettingsHeroBadgeAr"), "text", s.hero_badge_ar || window.I18N_MESSAGES.ar.heroBadge, false);
    const fBadgeEn = this.addInput(row2, window.I18N.t("adminSettingsHeroBadgeEn"), "text", s.hero_badge_en || window.I18N_MESSAGES.en.heroBadge, false);

    const fHeroAr = this.addInput(form, window.I18N.t("adminSettingsHeroTitleAr"), "text", s.hero_title_ar || window.I18N_MESSAGES.ar.heroTitle, false);
    const fHeroEn = this.addInput(form, window.I18N.t("adminSettingsHeroTitleEn"), "text", s.hero_title_en || window.I18N_MESSAGES.en.heroTitle, false);
    const fSubAr = this.addTextarea(form, window.I18N.t("adminSettingsHeroSubAr"), s.hero_subtitle_ar || window.I18N_MESSAGES.ar.heroSubtitle);
    const fSubEn = this.addTextarea(form, window.I18N.t("adminSettingsHeroSubEn"), s.hero_subtitle_en || window.I18N_MESSAGES.en.heroSubtitle);

    const row3 = this.grid2(form);
    const fWa = this.addInput(row3, window.I18N.t("adminSettingsWhatsapp"), "url", s.whatsapp_url || cfg.whatsappUrl || "", false);
    const fSup = this.addInput(row3, window.I18N.t("adminSettingsSupport"), "url", s.support_url || cfg.supportUrl || "", false);

    const row4 = this.grid2(form);
    const fDisc = this.addInput(row4, window.I18N.t("adminSettingsDiscord"), "url", s.discord_url || cfg.discordUrl || "", false);
    const fGh = this.addInput(row4, window.I18N.t("adminSettingsGithub"), "url", s.github_url || cfg.githubUrl || "", false);

    const adHead = document.createElement("h4");
    adHead.textContent = window.I18N.t("adminSettingsAdsTitle");
    form.appendChild(adHead);

    const adWrap = document.createElement("label");
    adWrap.style.display = "inline-flex";
    adWrap.style.alignItems = "center";
    adWrap.style.gap = "0.5rem";
    adWrap.style.marginBottom = "0.85rem";
    const fAdsEnabled = document.createElement("input");
    fAdsEnabled.type = "checkbox";
    fAdsEnabled.checked = s.ads_enabled === true;
    adWrap.append(fAdsEnabled, document.createTextNode(window.I18N.t("adminSettingsAdsEnabled")));
    form.appendChild(adWrap);

    const row5 = this.grid2(form);
    const fAdImg = this.addInput(row5, window.I18N.t("adminSettingsAdBannerImg"), "url", s.ad_banner_image || "", false);
    const fAdUrl = this.addInput(row5, window.I18N.t("adminSettingsAdBannerUrl"), "url", s.ad_banner_url || "", false);
    const fAdCode = this.addTextarea(form, window.I18N.t("adminSettingsAdCode"), s.ad_code || "");

    const btn = document.createElement("button");
    btn.type = "submit";
    btn.className = "btn btn-primary";
    btn.textContent = window.I18N.t("adminSaveSettings");
    form.appendChild(btn);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        id: 1,
        site_name_ar: fNameAr.value.trim(),
        site_name_en: fNameEn.value.trim(),
        logo_url: fLogoUrl.value.trim(),
        hero_badge_ar: fBadgeAr.value.trim(),
        hero_badge_en: fBadgeEn.value.trim(),
        hero_title_ar: fHeroAr.value.trim(),
        hero_title_en: fHeroEn.value.trim(),
        hero_subtitle_ar: fSubAr.value.trim(),
        hero_subtitle_en: fSubEn.value.trim(),
        whatsapp_url: fWa.value.trim(),
        support_url: fSup.value.trim(),
        discord_url: fDisc.value.trim(),
        github_url: fGh.value.trim(),
        ads_enabled: fAdsEnabled.checked,
        ad_banner_image: fAdImg.value.trim(),
        ad_banner_url: fAdUrl.value.trim(),
        ad_code: fAdCode.value.trim(),
        updated_at: new Date().toISOString()
      };
      const { error } = await window.AUTH.client.from("site_settings").upsert(payload, { onConflict: "id" });
      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }
      window.APP.settings = { ...(window.APP.settings || {}), ...payload };
      cfg.siteNameAr = payload.site_name_ar;
      cfg.siteNameEn = payload.site_name_en;
      cfg.whatsappUrl = payload.whatsapp_url;
      cfg.supportUrl = payload.support_url;
      cfg.discordUrl = payload.discord_url;
      cfg.githubUrl = payload.github_url;
      window.APP.applySiteConfig();
      window.APP.toast(window.I18N.t("adminSavedToast"), "success");
    });

    container.appendChild(form);
  },

  async callAdminAi(message, contextText = "") {
    const { data: sessionData } = await window.AUTH.client.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) throw new Error("No active session");
    const res = await fetch("/api/ai/admin", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        message,
        context: contextText,
        lang: window.I18N.lang === "ar" ? "ar" : "en"
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = window.I18N.lang === "ar"
        ? (data.message_ar || data.error || `HTTP ${res.status}`)
        : (data.message_en || data.error || `HTTP ${res.status}`);
      throw new Error(msg);
    }
    return data;
  },

  async executeProposal(prop) {
    const d = prop.data || {};
    if (prop.type === "upsert_game_draft") {
      const payload = {
        ...d,
        id: String(d.id || d.title || `game-${Date.now()}`).toLowerCase().replace(/[^a-z0-9\-]+/g, "-"),
        published: false,
        updated_at: new Date().toISOString()
      };
      const { error } = await window.AUTH.client.from("games").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      await window.APP.loadGames();
      window.APP.renderGames();
      return;
    }
    if (prop.type === "upsert_cheat_draft") {
      const payload = {
        game_title: String(d.game_title || ""),
        platform: d.platform === "PS5" ? "PS5" : "PS4",
        cusa: String(d.cusa || "").toUpperCase(),
        game_version: String(d.game_version || "01.00"),
        cheat_type: ["fps", "cheat", "performance"].includes(d.cheat_type) ? d.cheat_type : "cheat",
        title_ar: String(d.title_ar || d.game_title || "Cheat Draft"),
        title_en: String(d.title_en || ""),
        description_ar: String(d.description_ar || ""),
        description_en: String(d.description_en || ""),
        code: String(d.code || ""),
        file_url: String(d.file_url || ""),
        published: false,
        updated_at: new Date().toISOString()
      };
      const { error } = await window.AUTH.client.from("game_cheats").insert(payload);
      if (error) throw error;
      return;
    }
    if (prop.type === "update_story") {
      if (!d.id) throw new Error("Missing game id");
      const { error } = await window.AUTH.client
        .from("games")
        .update({
          story_ar: String(d.story_ar || ""),
          story_en: String(d.story_en || ""),
          updated_at: new Date().toISOString()
        })
        .eq("id", String(d.id));
      if (error) throw error;
      await window.APP.loadGames();
      return;
    }
    if (prop.type === "update_settings") {
      const allowed = {};
      for (const k of ["site_name_ar", "site_name_en", "hero_badge_ar", "hero_badge_en", "hero_title_ar", "hero_title_en", "hero_subtitle_ar", "hero_subtitle_en"]) {
        if (typeof d[k] === "string") allowed[k] = d[k].trim();
      }
      if (!Object.keys(allowed).length) throw new Error("No valid settings fields");
      const { error } = await window.AUTH.client
        .from("site_settings")
        .upsert({ id: 1, ...allowed, updated_at: new Date().toISOString() }, { onConflict: "id" });
      if (error) throw error;
      await window.APP.loadSiteSettings();
      return;
    }
    throw new Error("Unsupported proposal type");
  },

  maskApiKey(k) {
    const str = String(k || "").trim();
    if (str.length <= 10) return "••••";
    return `${str.slice(0, 4)}••••${str.slice(-4)}`;
  },

  async renderAiKeysManager(container) {
    const isAr = window.I18N.lang === "ar";
    const box = document.createElement("div");
    box.style.background = "var(--bg-input)";
    box.style.border = "1px solid var(--border)";
    box.style.borderRadius = "14px";
    box.style.padding = "1rem";
    box.style.marginBottom = "1.35rem";

    const h = document.createElement("h4");
    h.style.margin = "0 0 0.35rem";
    h.textContent = isAr
      ? "🔑 إدارة مفاتيح الذكاء الاصطناعي والتبديل التلقائي (Auto-Failover)"
      : "🔑 AI API Key Manager & Auto-Failover";
    box.appendChild(h);

    const hint = document.createElement("p");
    hint.className = "muted";
    hint.style.fontSize = "0.82rem";
    hint.style.margin = "0 0 0.9rem";
    hint.textContent = isAr
      ? "يبدّل الخادم تلقائياً إلى المفتاح التالي عند خطأ 429 أو 401/403. ملاحظة: شريط الحصة المتبقية هو «نسبة تقديرية» لأن API جوجل لا يُرجع النسبة الرسمية. تُحفظ المفاتيح في جدول محمي بـ RLS للمشرف فقط."
      : "The Worker auto-fails over to the next key on HTTP 429 or 401/403. Note: the quota bar is an estimated ratio because Google's API does not return official remaining quota.";
    box.appendChild(hint);

    // Add New Key Form
    const addForm = document.createElement("form");
    addForm.style.marginBottom = "1rem";
    const r1 = this.grid2(addForm);
    const fLabel = this.addInput(r1, isAr ? "الاسم (مثال: Gemini الرئيسي)" : "Label", "text", "", true);
    const fProv = this.addSelect(r1, isAr ? "المزوّد" : "Provider", ["gemini", "groq", "openrouter"], "gemini");
    const r2 = this.grid2(addForm);
    const fPrio = this.addInput(r2, isAr ? "الأولوية (1 = الأول)" : "Priority (1 = first)", "number", "1", true);
    fPrio.min = "1";
    const fLimit = this.addInput(r2, isAr ? "الحد اليومي التقديري" : "Est. Daily Limit", "number", "200", true);
    fLimit.min = "1";
    const fKey = this.addInput(addForm, isAr ? "مفتاح API (يُعرض مقنّعاً فقط بعد الحفظ)" : "API Key (masked after save)", "password", "", true);

    const addBtn = document.createElement("button");
    addBtn.type = "submit";
    addBtn.className = "btn btn-sm btn-primary";
    addBtn.textContent = isAr ? "+ إضافة مفتاح" : "+ Add Key";
    addForm.appendChild(addBtn);

    const listWrap = document.createElement("div");
    listWrap.className = "messages-list";
    listWrap.style.marginBottom = "0";

    const loadAndDrawKeys = async () => {
      listWrap.textContent = "";
      const { data, error } = await window.AUTH.client
        .from("ai_api_keys")
        .select("*")
        .order("priority", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) {
        const msg = document.createElement("p");
        msg.className = "muted";
        msg.textContent = isAr
          ? `تعذّر تحميل المفاتيح (${error.message}). شغّل supabase_migration_v3.sql في Supabase أولاً.`
          : `Could not load keys (${error.message}). Run supabase_migration_v3.sql first.`;
        listWrap.appendChild(msg);
        return;
      }

      const rows = Array.isArray(data) ? data : [];
      if (!rows.length) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = isAr
          ? "لا توجد مفاتيح في الجدول بعد (سيُستخدم GEMINI_API_KEY من Cloudflare Secrets كاحتياط إن وُجد)."
          : "No keys added yet (falls back to GEMINI_API_KEY secret if configured).";
        listWrap.appendChild(p);
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      for (const k of rows) {
        const item = document.createElement("div");
        item.className = "msg-item";

        const head = document.createElement("div");
        head.className = "msg-head";

        const left = document.createElement("div");
        left.className = "msg-author";

        const prBadge = document.createElement("span");
        prBadge.className = "badge mono";
        prBadge.textContent = `#${k.priority}`;

        const lbl = document.createElement("strong");
        lbl.textContent = k.label;

        const provB = document.createElement("span");
        provB.className = "badge badge-ps5";
        provB.textContent = String(k.provider || "gemini").toUpperCase();

        const maskB = document.createElement("span");
        maskB.className = "muted mono";
        maskB.style.fontSize = "0.78rem";
        maskB.textContent = this.maskApiKey(k.api_key);

        const stB = document.createElement("span");
        if (k.status === "active") {
          stB.className = "badge badge-completed";
          stB.textContent = isAr ? "نشط ✓" : "Active ✓";
        } else if (k.status === "rate_limited") {
          stB.className = "badge badge-wip";
          let cdTxt = "";
          if (k.cooldown_until) {
            const dt = new Date(k.cooldown_until);
            if (!Number.isNaN(dt.getTime())) {
              cdTxt = ` • ${dt.toLocaleTimeString(isAr ? "ar-EG" : "en-US", { hour: "2-digit", minute: "2-digit" })}`;
            }
          }
          stB.textContent = (isAr ? "نفدت الحصة مؤقتاً (429)" : "Rate Limited (429)") + cdTxt;
        } else if (k.status === "invalid") {
          stB.className = "badge badge-banned";
          stB.textContent = isAr ? "غير صالح" : "Invalid";
        } else {
          stB.className = "badge";
          stB.textContent = isAr ? "معطّل" : "Disabled";
        }

        left.append(prBadge, lbl, provB, maskB, stB);

        const actions = document.createElement("div");
        actions.style.display = "inline-flex";
        actions.style.gap = "0.35rem";
        actions.style.flexWrap = "wrap";

        const upBtn = document.createElement("button");
        upBtn.type = "button";
        upBtn.className = "btn btn-sm btn-outline";
        upBtn.textContent = "↑";
        upBtn.title = isAr ? "رفع الأولوية" : "Move up";
        upBtn.addEventListener("click", async () => {
          const nextPrio = Math.max(1, Number(k.priority || 1) - 1);
          await window.AUTH.client.from("ai_api_keys").update({ priority: nextPrio }).eq("id", k.id);
          loadAndDrawKeys();
        });

        const downBtn = document.createElement("button");
        downBtn.type = "button";
        downBtn.className = "btn btn-sm btn-outline";
        downBtn.textContent = "↓";
        downBtn.title = isAr ? "خفض الأولوية" : "Move down";
        downBtn.addEventListener("click", async () => {
          const nextPrio = Number(k.priority || 1) + 1;
          await window.AUTH.client.from("ai_api_keys").update({ priority: nextPrio }).eq("id", k.id);
          loadAndDrawKeys();
        });

        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.className = "btn btn-sm btn-cyan";
        testBtn.textContent = isAr ? "اختبار" : "Test";
        testBtn.addEventListener("click", async () => {
          testBtn.disabled = true;
          try {
            const { data: sess } = await window.AUTH.client.auth.getSession();
            const token = sess?.session?.access_token;
            const res = await fetch("/api/ai/test-key", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ key_id: k.id })
            });
            const j = await res.json().catch(() => ({}));
            window.APP.toast(isAr ? (j.message_ar || "تم الاختبار") : (j.message_en || "Tested"), j.ok ? "success" : "error");
          } catch (err) {
            window.APP.toast(err.message || String(err), "error");
          } finally {
            testBtn.disabled = false;
            loadAndDrawKeys();
          }
        });

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "btn btn-sm " + (k.status === "disabled" ? "btn-success" : "btn-warning");
        toggleBtn.textContent = k.status === "disabled" ? (isAr ? "تفعيل" : "Enable") : (isAr ? "تعطيل" : "Disable");
        toggleBtn.addEventListener("click", async () => {
          const nextSt = k.status === "disabled" ? "active" : "disabled";
          await window.AUTH.client.from("ai_api_keys").update({ status: nextSt, cooldown_until: null }).eq("id", k.id);
          loadAndDrawKeys();
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-sm btn-danger";
        delBtn.textContent = isAr ? "حذف" : "Delete";
        delBtn.addEventListener("click", async () => {
          if (!confirm(window.I18N.t("confirmDelete"))) return;
          await window.AUTH.client.from("ai_api_keys").delete().eq("id", k.id);
          window.APP.toast(window.I18N.t("adminDeletedToast"), "success");
          loadAndDrawKeys();
        });

        actions.append(upBtn, downBtn, testBtn, toggleBtn, delBtn);
        head.append(left, actions);
        item.appendChild(head);

        // Estimated quota progress bar
        const used = k.last_reset_date === today ? Number(k.requests_today || 0) : 0;
        const limit = Math.max(1, Number(k.daily_limit || 200));
        const pctLeft = Math.max(0, Math.min(100, Math.round(((limit - used) / limit) * 100)));

        const qWrap = document.createElement("div");
        qWrap.className = "progress-wrap";
        qWrap.style.marginTop = "0.45rem";
        const qLbl = document.createElement("div");
        qLbl.className = "progress-label";
        const qL = document.createElement("span");
        qL.textContent = isAr ? `الحصة المتبقية (نسبة تقديرية): ${used}/${limit}` : `Est. Quota Used: ${used}/${limit}`;
        const qR = document.createElement("span");
        qR.textContent = `${pctLeft}%`;
        qLbl.append(qL, qR);
        const bar = document.createElement("div");
        bar.className = "progress-bar";
        const fill = document.createElement("div");
        fill.className = "progress-fill";
        fill.style.width = `${pctLeft}%`;
        bar.appendChild(fill);
        qWrap.append(qLbl, bar);
        item.appendChild(qWrap);

        if (k.last_error) {
          const er = document.createElement("div");
          er.className = "muted";
          er.style.fontSize = "0.75rem";
          er.style.marginTop = "0.3rem";
          er.textContent = `${isAr ? "آخر خطأ" : "Last error"}: ${k.last_error}`;
          item.appendChild(er);
        }

        listWrap.appendChild(item);
      }
    };

    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      addBtn.disabled = true;
      try {
        const { error } = await window.AUTH.client.from("ai_api_keys").insert({
          label: fLabel.value.trim(),
          provider: fProv.value,
          api_key: fKey.value.trim(),
          priority: Math.max(1, Number(fPrio.value) || 1),
          daily_limit: Math.max(1, Number(fLimit.value) || 200),
          status: "active"
        });
        if (error) throw error;
        fLabel.value = "";
        fKey.value = "";
        window.APP.toast(isAr ? "تمت إضافة المفتاح بنجاح" : "API key added", "success");
        await loadAndDrawKeys();
      } catch (err) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: err.message || String(err) }), "error");
      } finally {
        addBtn.disabled = false;
      }
    });

    box.append(addForm, listWrap);
    container.appendChild(box);
    loadAndDrawKeys();
  },

  async renderAiLogsPanel(container) {
    const isAr = window.I18N.lang === "ar";
    const h = document.createElement("h4");
    h.style.margin = "0 0 0.55rem";
    h.textContent = isAr ? "🗂️ سجل محادثات الزوار (ai_chat_logs)" : "🗂️ Visitor AI Chat Logs (ai_chat_logs)";
    container.appendChild(h);

    const bar = document.createElement("div");
    bar.style.display = "flex";
    bar.style.gap = "0.6rem";
    bar.style.flexWrap = "wrap";
    bar.style.marginBottom = "0.85rem";

    const search = document.createElement("input");
    search.type = "search";
    search.className = "input";
    search.style.flex = "1";
    search.style.minWidth = "200px";
    search.placeholder = isAr ? "ابحث في أسئلة الزوار أو الردود..." : "Search visitor questions or replies...";
    search.value = this.aiLogsSearch || "";

    const purgeBtn = document.createElement("button");
    purgeBtn.type = "button";
    purgeBtn.className = "btn btn-sm btn-warning";
    purgeBtn.textContent = isAr ? "🧹 حذف السجلات الأقدم من 30 يوماً" : "🧹 Delete Logs Older Than 30 Days";

    bar.append(search, purgeBtn);
    container.appendChild(bar);

    const list = document.createElement("div");
    list.className = "messages-list";
    container.appendChild(list);

    const loadLogs = async () => {
      list.textContent = "";
      const { data, error } = await window.AUTH.client
        .from("ai_chat_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(120);

      if (error) {
        const n = document.createElement("div");
        n.className = "notice";
        n.textContent = isAr
          ? `تعذّر تحميل السجل (${error.message}). شغّل supabase_migration_v5.sql في Supabase أولاً.`
          : `Could not load logs (${error.message}). Run supabase_migration_v5.sql first.`;
        list.appendChild(n);
        return;
      }

      const allRows = Array.isArray(data) ? data : [];
      const draw = () => {
        list.textContent = "";
        const q = (search.value || "").trim().toLowerCase();
        this.aiLogsSearch = search.value;
        const rows = allRows.filter((r) => !q || `${r.visitor_message || ""} ${r.assistant_reply || ""} ${r.session_id || ""}`.toLowerCase().includes(q));

        if (!rows.length) {
          const p = document.createElement("p");
          p.className = "muted";
          p.textContent = isAr ? "لا توجد محادثات مسجّلة حالياً." : "No logged conversations yet.";
          list.appendChild(p);
          return;
        }

        for (const r of rows) {
          const item = document.createElement("div");
          item.className = "msg-item";

          const head = document.createElement("div");
          head.className = "msg-head";

          const left = document.createElement("div");
          left.className = "msg-author";
          const langB = document.createElement("span");
          langB.className = "badge";
          langB.textContent = String(r.lang || "ar").toUpperCase();
          const dt = document.createElement("span");
          dt.className = "msg-time";
          dt.textContent = r.created_at && !isNaN(Date.parse(r.created_at)) ? new Date(r.created_at).toLocaleString(isAr ? "ar-EG" : "en-US") : "";
          left.append(langB, dt);

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn-sm btn-danger";
          delBtn.textContent = window.I18N.t("deleteBtn");
          delBtn.addEventListener("click", async () => {
            if (!confirm(window.I18N.t("confirmDelete"))) return;
            const { error: dErr } = await window.AUTH.client.from("ai_chat_logs").delete().eq("id", r.id);
            if (dErr) {
              window.APP.toast(dErr.message, "error");
              return;
            }
            window.APP.toast(window.I18N.t("adminDeletedToast"), "success");
            loadLogs();
          });

          head.append(left, delBtn);
          item.appendChild(head);

          const qEl = document.createElement("p");
          qEl.className = "msg-content";
          qEl.style.fontWeight = "700";
          qEl.style.marginBottom = "0.3rem";
          qEl.textContent = `👤 ${r.visitor_message || ""}`;

          const aEl = document.createElement("p");
          aEl.className = "msg-content muted";
          aEl.textContent = `🤖 ${r.assistant_reply || ""}`;

          item.append(qEl, aEl);
          list.appendChild(item);
        }
      };

      search.oninput = draw;
      draw();
    };

    purgeBtn.addEventListener("click", async () => {
      if (!confirm(isAr ? "حذف جميع المحادثات الأقدم من 30 يوماً؟" : "Delete all logs older than 30 days?")) return;
      purgeBtn.disabled = true;
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const { error } = await window.AUTH.client.from("ai_chat_logs").delete().lt("created_at", cutoff);
      purgeBtn.disabled = false;
      if (error) {
        window.APP.toast(error.message, "error");
        return;
      }
      window.APP.toast(isAr ? "تم تنظيف السجلات القديمة بنجاح!" : "Old logs cleaned up!", "success");
      loadLogs();
    });

    await loadLogs();
  },

  renderAiCopilotTab(container) {
    const isAr = window.I18N.lang === "ar";
    const subTabs = document.createElement("div");
    subTabs.className = "sub-tabs";
    for (const [id, lbl] of [
      ["copilot", isAr ? "🤖 شات المساعد الإداري" : "🤖 Admin Copilot"],
      ["keys", isAr ? "🔑 إدارة مفاتيح API" : "🔑 API Key Manager"],
      ["logs", isAr ? "🗂️ سجل محادثات الزوار" : "🗂️ Visitor Chat Logs"]
    ]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab-btn" + (this.aiSubTab === id ? " active" : "");
      b.textContent = lbl;
      b.addEventListener("click", () => {
        this.aiSubTab = id;
        this.render();
      });
      subTabs.appendChild(b);
    }
    container.appendChild(subTabs);

    if (this.aiSubTab === "keys") {
      this.renderAiKeysManager(container);
      return;
    }
    if (this.aiSubTab === "logs") {
      this.renderAiLogsPanel(container);
      return;
    }

    const h = document.createElement("h3");
    h.style.marginTop = "0";
    h.textContent = isAr ? "🤖 المساعد الذكي للإدارة (AI Copilot)" : "🤖 Admin AI Copilot";
    container.appendChild(h);

    const note = document.createElement("div");
    note.className = "notice";
    note.textContent = isAr
      ? "قاعدة أمان: لا ينفذ المساعد أي إضافة أو تعديل تلقائياً — يعرض معاينة المقترح كمسودة ولا يُحفظ شيء في Supabase إلا بعد ضغطك على «موافقة وتنفيذ»."
      : "Safety rule: The copilot never writes automatically — it displays a draft preview card and only saves to Supabase after you click Approve & Execute.";
    container.appendChild(note);

    const chips = document.createElement("div");
    chips.className = "ai-chips";
    chips.style.borderRadius = "10px";
    chips.style.marginBottom = "0.75rem";
    const prompts = isAr
      ? [
          "جهّز مسودة تعريب للعبة God of War (CUSA07412) PS4 مع قصة مشوّقة",
          "اقترح عبارات تحفيزية جديدة لقسم الهيرو بالعربية والإنجليزية",
          "جهّز مسودة باتش 60FPS للعبة Bloodborne (CUSA00207) v01.09"
        ]
      : [
          "Draft an Arabic localization entry for God of War (CUSA07412) PS4 with story",
          "Suggest fresh motivational hero copy in Arabic and English",
          "Draft a 60FPS patch entry for Bloodborne (CUSA00207) v01.09"
        ];
    for (const pText of prompts) {
      const cb = document.createElement("button");
      cb.type = "button";
      cb.className = "ai-chip";
      cb.textContent = pText;
      cb.addEventListener("click", () => sendAdminPrompt(pText));
      chips.appendChild(cb);
    }
    container.appendChild(chips);

    const feed = document.createElement("div");
    feed.className = "messages-list";
    feed.style.minHeight = "220px";
    container.appendChild(feed);

    const renderFeed = () => {
      feed.textContent = "";
      if (!this.aiMessages.length) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = isAr ? "اكتب طلباً للمساعد الإداري أو اختر أحد المقترحات أعلاه." : "Ask the copilot a task or pick a starter prompt above.";
        feed.appendChild(p);
        return;
      }
      for (const m of this.aiMessages) {
        const item = document.createElement("div");
        item.className = "msg-item";
        const who = document.createElement("div");
        who.style.fontWeight = "800";
        who.style.fontSize = "0.82rem";
        who.style.marginBottom = "0.3rem";
        who.textContent = m.role === "user" ? (isAr ? "أنت (المشرف)" : "You (Admin)") : (isAr ? "🤖 المساعد الإداري" : "🤖 Copilot");
        const txt = document.createElement("p");
        txt.className = "msg-content";
        txt.textContent = m.text;
        item.append(who, txt);

        if (Array.isArray(m.proposals)) {
          for (const prop of m.proposals) {
            if (prop._dismissed) continue;
            const pc = document.createElement("div");
            pc.className = "ai-proposal-card";

            const pt = document.createElement("strong");
            pt.textContent = `📋 ${prop.title || prop.type}`;
            const pre = document.createElement("pre");
            pre.className = "ai-proposal-pre";
            pre.textContent = JSON.stringify(prop.data || {}, null, 2);

            const actRow = document.createElement("div");
            actRow.style.display = "flex";
            actRow.style.gap = "0.5rem";
            actRow.style.marginTop = "0.55rem";

            if (prop._applied) {
              const done = document.createElement("span");
              done.className = "badge badge-completed";
              done.textContent = isAr ? "✅ تم التنفيذ وحفظ المسودة" : "✅ Applied & Saved";
              actRow.appendChild(done);
            } else {
              const okBtn = document.createElement("button");
              okBtn.type = "button";
              okBtn.className = "btn btn-sm btn-success";
              okBtn.textContent = isAr ? "موافقة وتنفيذ" : "Approve & Execute";
              okBtn.addEventListener("click", async () => {
                okBtn.disabled = true;
                try {
                  await this.executeProposal(prop);
                  prop._applied = true;
                  window.APP.toast(isAr ? "تم تنفيذ المقترح وحفظه كمسودة" : "Proposal executed safely", "success");
                  renderFeed();
                } catch (err) {
                  okBtn.disabled = false;
                  window.APP.toast(err.message || String(err), "error");
                }
              });

              const cancelBtn = document.createElement("button");
              cancelBtn.type = "button";
              cancelBtn.className = "btn btn-sm btn-outline";
              cancelBtn.textContent = isAr ? "إلغاء" : "Cancel";
              cancelBtn.addEventListener("click", () => {
                prop._dismissed = true;
                renderFeed();
              });
              actRow.append(okBtn, cancelBtn);
            }
            pc.append(pt, pre, actRow);
            item.appendChild(pc);
          }
        }
        feed.appendChild(item);
      }
      feed.scrollTop = feed.scrollHeight;
    };

    const form = document.createElement("form");
    form.className = "chat-form";
    const ta = document.createElement("textarea");
    ta.className = "textarea";
    ta.placeholder = isAr ? "مثال: اكتب وصفاً وقصة مشوّقة للعبة..." : "e.g., Draft a game entry or improve a story...";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "btn btn-primary";
    submit.textContent = isAr ? "إرسال للمساعد الإداري" : "Ask Copilot";
    form.append(ta, submit);

    const sendAdminPrompt = async (raw) => {
      const msg = String(raw || "").trim();
      if (!msg || this.aiBusy) return;
      ta.value = "";
      this.aiBusy = true;
      submit.disabled = true;
      this.aiMessages.push({ role: "user", text: msg });
      this.aiMessages.push({ role: "bot", text: isAr ? "جارٍ المعالجة..." : "Working..." });
      renderFeed();
      try {
        const res = await this.callAdminAi(msg);
        this.aiMessages.pop();
        this.aiMessages.push({
          role: "bot",
          text: res.reply || (isAr ? "تم تجهيز المقترح:" : "Proposal ready:"),
          proposals: Array.isArray(res.proposals) ? res.proposals : []
        });
      } catch (err) {
        this.aiMessages.pop();
        this.aiMessages.push({ role: "bot", text: `⚠️ ${err.message || String(err)}` });
      } finally {
        this.aiBusy = false;
        submit.disabled = false;
        renderFeed();
      }
    };

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      sendAdminPrompt(ta.value);
    });

    container.appendChild(form);
    renderFeed();
  },

  grid2(parent) {
    const d = document.createElement("div");
    d.className = "form-grid-2";
    parent.appendChild(d);
    return d;
  },

  addInput(parent, label, type, value, required) {
    const grp = document.createElement("div");
    grp.className = "form-group";
    const lbl = document.createElement("label");
    lbl.textContent = label;
    const input = document.createElement("input");
    input.type = type;
    input.className = "input";
    input.value = value;
    input.required = required;
    grp.append(lbl, input);
    parent.appendChild(grp);
    return input;
  },

  addTextarea(parent, label, value) {
    const grp = document.createElement("div");
    grp.className = "form-group";
    const lbl = document.createElement("label");
    lbl.textContent = label;
    const ta = document.createElement("textarea");
    ta.className = "textarea";
    ta.value = value;
    grp.append(lbl, ta);
    parent.appendChild(grp);
    return ta;
  },

  addSelect(parent, label, options, value) {
    const grp = document.createElement("div");
    grp.className = "form-group";
    const lbl = document.createElement("label");
    lbl.textContent = label;
    const sel = document.createElement("select");
    sel.className = "select";
    for (const o of options) {
      const opt = document.createElement("option");
      opt.value = o;
      opt.textContent = o;
      if (o === value) opt.selected = true;
      sel.appendChild(opt);
    }
    grp.append(lbl, sel);
    parent.appendChild(grp);
    return sel;
  }
};
