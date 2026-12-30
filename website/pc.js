// قسم تعريبات ألعاب PC — يعرض اللقطة المحلية pc_games.json فوراً ثم يحدّث من /api/pc-catalog
// (الـWorker يجلب arabpatch.com من جهة الخادم لأن المتصفح محجوب بـ CSP وغياب CORS).
window.PC = {
  games: [],
  source: "",
  fetchedAt: "",

  isAr() { return !window.I18N || window.I18N.lang === "ar"; },
  matches(hay, q) {
    if (window.APP && window.APP.matchesSearch) return window.APP.matchesSearch(hay, q);
    return String(hay || "").toLowerCase().includes(String(q || "").toLowerCase());
  },

  async init() {
    if (!document.getElementById("pc-grid")) return;
    this.bindControls();
    document.addEventListener("i18n:changed", () => { this.applyLang(); this.render(); });
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) document.getElementById("pc-search").value = q;
    this.applyLang();
    await this.loadLocal();
    this.render();
    this.loadRemote();
  },

  applyLang() {
    const ar = this.isAr();
    const set = (id, a, e) => { const el = document.getElementById(id); if (el) el.textContent = ar ? a : e; };
    set("pc-intro", "قسم تعريبات ألعاب الكمبيوتر (PC) بالعربية، مجمّع هنا من موقع عرب باتش الأساسي. اضغط أي لعبة لفتح صفحتها الكاملة وطريقة التركيب والتنزيل هناك.",
      "Arabic PC game patches collected here from the main ArabPatch site. Open any game for its full page, install steps and download there.");
    set("pc-heading", "🖥️ تعريبات ألعاب PC بالعربية", "🖥️ Arabic PC Game Patches");
    set("pc-subtitle", "كل تعريبات الكمبيوتر في مكان واحد — ابحث بالاسم العربي أو الإنجليزي.",
      "All PC Arabic patches in one place — search by Arabic or English name.");
    set("pc-note-title", "ℹ️ ملاحظة", "ℹ️ Note");
    set("pc-note-body", "البطاقة تفتح صفحة التعريب في موقع عرب باتش الأساسي (arabpatch.com) حيث تجد التنزيل وخطوات التركيب والإزالة وتوافق إصدار اللعبة.",
      "Each card opens the patch page on the main ArabPatch site (arabpatch.com) with the download, install/remove steps and game-version compatibility.");
    set("pc-opt-source", "الترتيب: الأصلي", "Sort: Original");
    set("pc-opt-updated", "الأحدث تحديثاً", "Recently updated");
    set("pc-opt-downloads", "الأكثر تحميلاً", "Most downloaded");
    set("pc-opt-name", "الاسم A-Z", "Name A-Z");
    const search = document.getElementById("pc-search");
    if (search) search.placeholder = ar ? "ابحث بالاسم العربي أو الإنجليزي…" : "Search Arabic or English name…";
    set("pc-empty", "لا توجد نتائج مطابقة لبحثك.", "No results match your search.");
  },

  bindControls() {
    const search = document.getElementById("pc-search");
    if (search) search.addEventListener("input", () => this.render());
    const sort = document.getElementById("pc-sort");
    if (sort) sort.addEventListener("change", () => this.render());
  },

  async fetchJson(url, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { cache: "default", signal: ctrl.signal, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  },

  normalize(data) {
    const arr = Array.isArray(data) ? data : (data && Array.isArray(data.games) ? data.games : []);
    return arr.filter((g) => g && g.slug && g.title_en && /^https:\/\/arabpatch\.com\/games\/[a-z0-9-]+\/$/.test(g.url || ""));
  },

  async loadLocal() {
    try {
      const data = await this.fetchJson("pc_games.json", 6000);
      this.games = this.normalize(data);
      this.source = "local";
      this.fetchedAt = (data && data.fetched_at) || "";
    } catch (err) {
      console.warn("pc_games.json failed:", err);
      this.games = [];
    }
  },

  async loadRemote() {
    try {
      const data = await this.fetchJson("/api/pc-catalog", 15000);
      const remote = this.normalize(data);
      if (!remote.length) return;
      const localBySlug = new Map(this.games.map((g) => [g.slug, g]));
      // العنوان العربي المنقّح محلياً يبقى، وبقية الحقول تُحدَّث من المصدر الحي
      this.games = remote.map((g) => {
        const local = localBySlug.get(g.slug);
        return local && local.title_ar ? { ...g, title_ar: local.title_ar } : g;
      });
      this.source = "live";
      this.fetchedAt = data.fetched_at || "";
      this.render();
    } catch (err) {
      console.warn("pc-catalog failed, keeping local snapshot:", err);
      if (!this.games.length) this.renderError();
    }
  },

  filtered() {
    const q = (document.getElementById("pc-search")?.value || "").trim();
    const sort = document.getElementById("pc-sort")?.value || "source";
    let list = this.games.filter((g) => !q || this.matches(
      `${g.title_en} ${g.title_ar || ""} ${g.slug} ${g.search || ""}`, q));
    if (sort === "updated") list = [...list].sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));
    else if (sort === "downloads") list = [...list].sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    else if (sort === "name") list = [...list].sort((a, b) => String(a.title_en).localeCompare(String(b.title_en)));
    return list;
  },

  fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T00:00:00");
    if (isNaN(d)) return iso;
    try { return d.toLocaleDateString(this.isAr() ? "ar-SA-u-ca-gregory" : "en-GB", { day: "numeric", month: "short", year: "numeric" }); }
    catch (_) { return iso; }
  },

  renderError() {
    const ar = this.isAr();
    const status = document.getElementById("pc-status");
    if (status) status.textContent = ar
      ? "تعذّر تحميل تعريبات PC حالياً — حدّث الصفحة للمحاولة مرة أخرى."
      : "Could not load PC patches right now — refresh the page to retry.";
    const count = document.getElementById("pc-count");
    if (count) count.textContent = "";
  },

  render() {
    const grid = document.getElementById("pc-grid");
    if (!grid) return;
    const ar = this.isAr();
    if (!this.games.length) { this.renderError(); grid.replaceChildren(); return; }
    const list = this.filtered();

    const count = document.getElementById("pc-count");
    if (count) count.textContent = list.length === this.games.length
      ? (ar ? `${this.games.length} تعريب PC` : `${this.games.length} PC patches`)
      : (ar ? `عرض ${list.length} من ${this.games.length}` : `Showing ${list.length} of ${this.games.length}`);

    const status = document.getElementById("pc-status");
    if (status) {
      status.textContent = this.source === "live"
        ? (ar ? "✓ محدّث مباشرة من arabpatch.com" : "✓ Updated live from arabpatch.com")
        : (ar ? "يعرض اللقطة المحفوظة، ويُحدَّث تلقائياً من arabpatch.com…" : "Showing saved snapshot, updating from arabpatch.com…");
    }
    document.getElementById("pc-empty")?.classList.toggle("hidden", list.length > 0);

    const frag = document.createDocumentFragment();
    list.forEach((g, idx) => {
      const card = document.createElement("a");
      card.className = "pg-card pc-card";
      card.href = g.url;
      card.target = "_blank";
      card.rel = "noopener noreferrer";

      const wrap = document.createElement("div");
      wrap.className = "pg-poster-wrap";
      if (g.cover && /^https:\/\/arabpatch\.com\//.test(g.cover)) {
        const img = document.createElement("img");
        img.className = "pg-poster";
        img.src = g.cover;
        img.alt = (ar ? "غلاف " : "Cover of ") + g.title_en;
        img.loading = idx < 6 ? "eager" : "lazy";
        img.addEventListener("error", () => img.remove());
        img.width = 640; img.height = 853;
        wrap.appendChild(img);
      }
      const grad = document.createElement("div");
      grad.className = "pg-poster-grad";
      const pcBadge = document.createElement("span");
      pcBadge.className = "pg-top-badge pg-top-upd";
      pcBadge.textContent = "PC";
      wrap.append(grad, pcBadge);
      if (g.badge) {
        const b = document.createElement("span");
        b.className = "pg-bottom-badge";
        b.textContent = g.badge;
        wrap.appendChild(b);
      }

      const title = document.createElement("h3");
      title.className = "pg-title";
      title.dir = "auto";
      title.textContent = g.title_en;

      card.append(wrap, title);
      if (g.title_ar) {
        const tAr = document.createElement("p");
        tAr.className = "pc-title-ar";
        tAr.textContent = g.title_ar;
        card.appendChild(tAr);
      }
      const meta = document.createElement("p");
      meta.className = "pc-meta";
      const parts = [];
      if (g.downloads) parts.push(`⬇ ${Number(g.downloads).toLocaleString(ar ? "ar-SA-u-nu-latn" : "en-US")}`);
      if (g.updated_at) parts.push((ar ? "آخر تحديث: " : "Updated: ") + this.fmtDate(g.updated_at));
      meta.textContent = parts.join(" • ");
      const open = document.createElement("span");
      open.className = "pc-open";
      open.textContent = ar ? "فتح صفحة التعريب ←" : "Open patch page →";
      card.append(meta, open);
      frag.appendChild(card);
    });
    grid.replaceChildren(frag);
  }
};

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => window.PC.init());
else window.PC.init();
