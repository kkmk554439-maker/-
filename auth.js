// نظام الحسابات والملف الشخصي باستخدام Supabase Auth (الباقة المجانية)
window.AUTH = {
  client: null,
  configured: false,
  user: null,
  profile: null,

  init() {
    const cfg = window.SITE_CONFIG || {};
    const url = (cfg.SUPABASE_URL || "").trim();
    const key = (cfg.SUPABASE_ANON_KEY || "").trim();

    if (url && key && window.supabase && typeof window.supabase.createClient === "function") {
      try {
        this.client = window.supabase.createClient(url, key);
        this.configured = true;
      } catch (err) {
        console.warn("Supabase init skipped:", err);
        this.configured = false;
      }
    }

    this.bindEvents();
    this.updateAuthButton();

    if (this.configured) {
      this.client.auth.getSession().then(async ({ data }) => {
        if (data && data.session && data.session.user) {
          this.user = data.session.user;
          await this.loadProfile();
        }
        this.updateAuthButton();
        document.dispatchEvent(new CustomEvent("auth:changed"));
      });

      this.client.auth.onAuthStateChange(async (_event, session) => {
        this.user = session ? session.user : null;
        this.profile = this.user ? await this.loadProfile() : null;
        this.updateAuthButton();
        this.renderModalContent();
        document.dispatchEvent(new CustomEvent("auth:changed"));
      });
    }
  },

  async loadProfile() {
    if (!this.configured || !this.user) return null;
    const { data, error } = await this.client
      .from("profiles")
      .select("id, display_name, role, created_at")
      .eq("id", this.user.id)
      .maybeSingle();

    if (!error && data) {
      this.profile = data;
      return data;
    }

    // fallback إذا لم يعمل trigger بعد
    const fallbackName = (this.user.user_metadata && this.user.user_metadata.display_name)
      || (this.user.email || "Member").split("@")[0];
    this.profile = {
      id: this.user.id,
      display_name: fallbackName,
      role: "member",
      created_at: this.user.created_at || new Date().toISOString()
    };
    return this.profile;
  },

  isAdmin() {
    return Boolean(this.profile && this.profile.role === "admin");
  },

  avatarColor(name) {
    const colors = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6"];
    let hash = 0;
    const str = String(name || "A");
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
    return colors[Math.abs(hash) % colors.length];
  },

  updateAuthButton() {
    const btn = document.getElementById("auth-open-btn");
    if (!btn) return;
    if (this.user && this.profile) {
      btn.textContent = this.profile.display_name || window.I18N.t("accountBtn");
    } else {
      btn.textContent = window.I18N.t("loginBtn");
    }
  },

  openModal(defaultTab = "login") {
    const modal = document.getElementById("auth-modal");
    if (!modal) return;
    modal.classList.remove("hidden");
    this.activeTab = defaultTab;
    this.renderModalContent();
  },

  closeModal() {
    const modal = document.getElementById("auth-modal");
    if (modal) modal.classList.add("hidden");
  },

  bindEvents() {
    const openBtn = document.getElementById("auth-open-btn");
    if (openBtn) openBtn.addEventListener("click", () => this.openModal("login"));

    const closeBtn = document.getElementById("auth-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", () => this.closeModal());

    const modal = document.getElementById("auth-modal");
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) this.closeModal();
      });
    }

    document.addEventListener("i18n:changed", () => {
      this.updateAuthButton();
      if (modal && !modal.classList.contains("hidden")) this.renderModalContent();
    });
  },

  renderModalContent() {
    const body = document.getElementById("auth-modal-body");
    const title = document.getElementById("auth-modal-title");
    if (!body || !title) return;
    body.textContent = "";
    title.textContent = window.I18N.t("authTitle");

    if (!this.configured) {
      const box = document.createElement("div");
      box.className = "notice";
      const strong = document.createElement("strong");
      strong.textContent = window.I18N.t("supabaseNotConfiguredTitle");
      const p = document.createElement("p");
      p.style.margin = "0";
      p.textContent = window.I18N.t("supabaseNotConfiguredBody");
      box.append(strong, p);
      body.appendChild(box);
      return;
    }

    if (this.user && this.profile) {
      this.renderProfileView(body);
      return;
    }

    const tabs = document.createElement("div");
    tabs.className = "tabs";
    const tabDefs = [
      ["login", window.I18N.t("tabLogin")],
      ["register", window.I18N.t("tabRegister")],
      ["reset", window.I18N.t("tabReset")]
    ];
    const current = this.activeTab || "login";
    for (const [id, label] of tabDefs) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab-btn" + (current === id ? " active" : "");
      b.textContent = label;
      b.addEventListener("click", () => {
        this.activeTab = id;
        this.renderModalContent();
      });
      tabs.appendChild(b);
    }
    body.appendChild(tabs);

    const form = document.createElement("form");

    let nameInput = null;
    if (current === "register") {
      nameInput = this.createField(form, "auth-name", window.I18N.t("displayNameLabel"), "text", true);
    }
    const emailInput = this.createField(form, "auth-email", window.I18N.t("emailLabel"), "email", true);
    let passInput = null;
    if (current !== "reset") {
      passInput = this.createField(form, "auth-pass", window.I18N.t("passwordLabel"), "password", true);
      passInput.minLength = 6;
    }

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "btn btn-primary";
    submit.style.width = "100%";
    submit.textContent = current === "login"
      ? window.I18N.t("loginSubmit")
      : current === "register"
        ? window.I18N.t("registerSubmit")
        : window.I18N.t("resetSubmit");
    form.appendChild(submit);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      submit.disabled = true;
      try {
        if (current === "login") {
          const { error } = await this.client.auth.signInWithPassword({
            email: emailInput.value.trim(),
            password: passInput.value
          });
          if (error) throw error;
          window.APP.toast(window.I18N.t("loginSuccess"), "success");
          this.closeModal();
        } else if (current === "register") {
          const displayName = nameInput.value.trim();
          const { error } = await this.client.auth.signUp({
            email: emailInput.value.trim(),
            password: passInput.value,
            options: { data: { display_name: displayName } }
          });
          if (error) throw error;
          window.APP.toast(window.I18N.t("registerSuccess"), "success");
          this.closeModal();
        } else {
          const { error } = await this.client.auth.resetPasswordForEmail(emailInput.value.trim());
          if (error) throw error;
          window.APP.toast(window.I18N.t("resetSuccess"), "success");
        }
      } catch (err) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: err.message || String(err) }), "error");
      } finally {
        submit.disabled = false;
      }
    });

    body.appendChild(form);
  },

  renderProfileView(body) {
    const p = this.profile;
    const card = document.createElement("div");
    card.className = "profile-card";

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.style.background = this.avatarColor(p.display_name);
    avatar.textContent = (p.display_name || "?").trim().charAt(0).toUpperCase();

    const info = document.createElement("div");
    const nameEl = document.createElement("div");
    nameEl.style.fontWeight = "800";
    nameEl.style.fontSize = "1.1rem";
    nameEl.textContent = p.display_name;

    const badge = document.createElement("span");
    badge.className = "badge " + (p.role === "admin" ? "badge-admin" : "");
    badge.textContent = p.role === "admin" ? window.I18N.t("roleAdmin") : window.I18N.t("roleMember");

    const joined = document.createElement("div");
    joined.className = "muted";
    joined.style.fontSize = "0.82rem";
    const dt = p.created_at ? new Date(p.created_at).toLocaleDateString(window.I18N.lang === "ar" ? "ar-EG" : "en-US") : "";
    joined.textContent = `${window.I18N.t("joinedLabel")}: ${dt}`;

    info.append(nameEl, badge, joined);
    card.append(avatar, info);
    body.appendChild(card);

    const form = document.createElement("form");
    const nameInput = this.createField(form, "profile-name", window.I18N.t("displayNameLabel"), "text", true);
    nameInput.value = p.display_name || "";
    nameInput.maxLength = 40;

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.gap = "0.6rem";
    row.style.flexWrap = "wrap";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = window.I18N.t("saveNameBtn");

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn btn-danger";
    logoutBtn.textContent = window.I18N.t("logoutBtn");
    logoutBtn.addEventListener("click", async () => {
      await this.client.auth.signOut();
      window.APP.toast(window.I18N.t("logoutSuccess"), "success");
      this.closeModal();
    });

    row.append(saveBtn, logoutBtn);
    form.appendChild(row);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newName = nameInput.value.trim();
      if (newName.length < 2) return;
      saveBtn.disabled = true;
      try {
        const { error } = await this.client
          .from("profiles")
          .update({ display_name: newName })
          .eq("id", this.user.id);
        if (error) throw error;
        this.profile.display_name = newName;
        this.updateAuthButton();
        this.renderModalContent();
        window.APP.toast(window.I18N.t("profileUpdated"), "success");
      } catch (err) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: err.message || String(err) }), "error");
      } finally {
        saveBtn.disabled = false;
      }
    });

    body.appendChild(form);
  },

  createField(form, id, labelText, type, required) {
    const grp = document.createElement("div");
    grp.className = "form-group";
    const lbl = document.createElement("label");
    lbl.setAttribute("for", id);
    lbl.textContent = labelText;
    const input = document.createElement("input");
    input.id = id;
    input.type = type;
    input.className = "input";
    input.required = required;
    grp.append(lbl, input);
    form.appendChild(grp);
    return input;
  }
};
