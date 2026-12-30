// المساعد الذكي العائم للزوار (Read-Only) — متوافق مع RTL/LTR، محمي ضد XSS، يخفي الزر عند الفتح، ويدعم زر الرجوع في الجوال
window.AI_VISITOR = {
  open: false,
  busy: false,
  messages: [],

  getSessionId() {
    try {
      let sid = localStorage.getItem("arabpatch_ai_sid");
      if (!sid) {
        sid = (crypto && crypto.randomUUID)
          ? crypto.randomUUID()
          : `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem("arabpatch_ai_sid", sid);
      }
      return sid;
    } catch (_) {
      return "anon";
    }
  },

  init() {
    if (document.getElementById("ai-visitor-fab")) return;
    this.buildDom();
    this.applyLang();
    this.renderMessages();

    const heroBtn = document.getElementById("hero-ai-btn");
    if (heroBtn) {
      heroBtn.addEventListener("click", () => this.toggle(true));
    }

    document.addEventListener("i18n:changed", () => {
      this.applyLang();
      this.renderMessages();
    });
  },

  isAr() {
    return (window.I18N && window.I18N.lang === "ar");
  },

  buildDom() {
    const fab = document.createElement("button");
    fab.id = "ai-visitor-fab";
    fab.type = "button";
    fab.className = "ai-fab";
    fab.addEventListener("click", () => this.toggle());

    const drawer = document.createElement("aside");
    drawer.id = "ai-visitor-drawer";
    drawer.className = "ai-drawer hidden";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "false");

    const head = document.createElement("div");
    head.className = "ai-drawer-head";

    const titleWrap = document.createElement("div");
    const title = document.createElement("div");
    title.id = "ai-v-title";
    title.style.fontWeight = "800";
    title.style.fontSize = "0.95rem";
    const sub = document.createElement("div");
    sub.id = "ai-v-sub";
    sub.className = "muted";
    sub.style.fontSize = "0.74rem";
    titleWrap.append(title, sub);

    const closeBtn = document.createElement("button");
    closeBtn.id = "ai-v-close";
    closeBtn.type = "button";
    closeBtn.className = "btn btn-sm btn-outline";
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => this.toggle(false));
    head.append(titleWrap, closeBtn);

    const privacy = document.createElement("div");
    privacy.id = "ai-v-privacy";
    privacy.className = "ai-privacy-note";

    const msgList = document.createElement("div");
    msgList.id = "ai-v-messages";
    msgList.className = "ai-drawer-messages";

    const chips = document.createElement("div");
    chips.id = "ai-v-chips";
    chips.className = "ai-chips";

    const form = document.createElement("form");
    form.className = "ai-drawer-form";
    const input = document.createElement("input");
    input.id = "ai-v-input";
    input.type = "text";
    input.maxLength = 400;
    input.className = "input";
    input.style.padding = "0.5rem 0.75rem";
    const sendBtn = document.createElement("button");
    sendBtn.id = "ai-v-send";
    sendBtn.type = "submit";
    sendBtn.className = "btn btn-primary btn-sm";
    form.append(input, sendBtn);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.send(input.value);
    });

    drawer.append(head, privacy, msgList, chips, form);
    document.body.append(fab, drawer);
  },

  applyLang() {
    const ar = this.isAr();
    const fab = document.getElementById("ai-visitor-fab");
    if (fab) {
      fab.textContent = "";
      const iconSpan = document.createElement("span");
      iconSpan.className = "ai-fab-icon";
      iconSpan.textContent = "🤖";
      const labelSpan = document.createElement("span");
      labelSpan.className = "ai-fab-label";
      labelSpan.textContent = ar ? "مساعد عرب باتش" : "ArabPatch AI";
      fab.append(iconSpan, labelSpan);
      fab.setAttribute("aria-label", ar ? "مساعد عرب باتش الذكي" : "ArabPatch AI Assistant");
    }

    const title = document.getElementById("ai-v-title");
    if (title) title.textContent = ar ? "🤖 المساعد الذكي" : "🤖 AI Assistant";

    const sub = document.getElementById("ai-v-sub");
    if (sub) sub.textContent = ar ? "يجيب من بيانات الموقع فقط (للقراءة فقط)" : "Answers from verified site data (read-only)";

    const privacy = document.getElementById("ai-v-privacy");
    if (privacy) {
      privacy.innerHTML = ar
        ? '🔒 قد تُحفظ الأسئلة لتحسين الموقع — لا تشارك كلمات مرور أو بيانات شخصية. <a href="/privacy">سياسة الخصوصية</a>'
        : '🔒 Questions may be saved to improve the site — do not share passwords or personal data. <a href="/privacy">Privacy Policy</a>';
    }

    const input = document.getElementById("ai-v-input");
    if (input) {
      input.placeholder = ar ? "اسأل عن لعبة، CUSA، أو طريقة التركيب..." : "Ask about a game, CUSA, or install guide...";
      input.dir = ar ? "rtl" : "ltr";
      input.setAttribute("aria-label", ar ? "سؤال للمساعد الذكي" : "Question for the AI assistant");
    }

    const sendBtn = document.getElementById("ai-v-send");
    if (sendBtn) sendBtn.textContent = ar ? "إرسال" : "Send";

    const chips = document.getElementById("ai-v-chips");
    if (chips) {
      chips.textContent = "";
      const list = ar
        ? ["كيف أركّب باتش pkg؟", "ما ألعاب PS5 المعرّبة؟", "كيف أفعّل باتش 60FPS؟"]
        : ["How to install .pkg patch?", "Which PS5 games are localized?", "How to enable 60FPS patch?"];
      for (const txt of list) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ai-chip";
        b.textContent = txt;
        b.addEventListener("click", () => this.send(txt));
        chips.appendChild(b);
      }
    }
  },

  toggle(force) {
    const next = typeof force === "boolean" ? force : !this.open;
    const drawer = document.getElementById("ai-visitor-drawer");
    const fab = document.getElementById("ai-visitor-fab");
    if (!drawer) return;
    this.open = next;
    drawer.classList.toggle("hidden", !next);
    if (fab) fab.classList.toggle("hidden", next);
    if (next) {
      if (window.APP && typeof window.APP.pushModal === "function") {
        window.APP.pushModal("ai-visitor-drawer", () => this.toggle(false));
      }
      const input = document.getElementById("ai-v-input");
      if (input) setTimeout(() => input.focus(), 60);
    } else {
      if (window.APP && typeof window.APP.popModal === "function") {
        window.APP.popModal("ai-visitor-drawer");
      }
    }
  },

  renderMessages() {
    const list = document.getElementById("ai-v-messages");
    if (!list) return;
    list.textContent = "";
    const ar = this.isAr();

    if (!this.messages.length) {
      const welcome = document.createElement("div");
      welcome.className = "ai-bubble ai-bubble-bot";
      welcome.textContent = ar
        ? "أهلاً بك! اسألني عن أي لعبة معرّبة أو رمز CUSA/PPSA أو طريقة تركيب باتشات .pkg أو شفرات 60FPS المتوفرة في الموقع."
        : "Welcome! Ask me about any localized game, CUSA/PPSA ID, .pkg installation steps, or 60FPS patches available on the site.";
      list.appendChild(welcome);
      return;
    }

    for (const m of this.messages) {
      const b = document.createElement("div");
      b.className = "ai-bubble " + (m.role === "user" ? "ai-bubble-user" : "ai-bubble-bot");
      const cleanText = String(m.text || "").replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "");
      b.textContent = cleanText;
      list.appendChild(b);
    }
    list.scrollTop = list.scrollHeight;
  },

  async send(rawText) {
    const text = String(rawText || "").trim();
    if (!text || this.busy) return;
    const ar = this.isAr();
    const input = document.getElementById("ai-v-input");
    const sendBtn = document.getElementById("ai-v-send");
    if (input) input.value = "";

    this.messages.push({ role: "user", text });
    this.messages.push({ role: "bot", text: ar ? "جارٍ التفكير..." : "Thinking..." });
    this.renderMessages();
    this.busy = true;
    if (sendBtn) sendBtn.disabled = true;

    try {
      const res = await fetch("/api/ai/visitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text.slice(0, 400),
          lang: ar ? "ar" : "en",
          session_id: this.getSessionId()
        })
      });
      const data = await res.json().catch(() => ({}));
      this.messages.pop();
      if (!res.ok) {
        const msg = ar
          ? (data.message_ar || "المساعد الذكي غير متاح حالياً.")
          : (data.message_en || "AI assistant is unavailable right now.");
        this.messages.push({ role: "bot", text: msg });
      } else {
        this.messages.push({ role: "bot", text: String(data.reply || "—") });
      }
    } catch (_) {
      this.messages.pop();
      this.messages.push({
        role: "bot",
        text: ar ? "تعذر الاتصال بالمساعد الذكي. تحقق من الإنترنت." : "Could not reach the AI assistant."
      });
    } finally {
      this.busy = false;
      if (sendBtn) sendBtn.disabled = false;
      this.renderMessages();
    }
  }
};

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => window.AI_VISITOR.init()); else window.AI_VISITOR.init();
