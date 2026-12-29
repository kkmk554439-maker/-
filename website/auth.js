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

      this.client.auth.onAuthStateChange(async (event, session) => {
        this.user = session ? session.user : null;
        this.profile = this.user ? await this.loadProfile() : null;
        this.updateAuthButton();
        if (event === "PASSWORD_RECOVERY") {
          this.openModal("recovery");
        } else {
          this.renderModalContent();
        }
        document.dispatchEvent(new CustomEvent("auth:changed"));
      });
    }
  },

  async loadProfile() {
    if (!this.configured || !this.user) return null;
    // Try reading is_banned; gracefully fall back if migration hasn't been run yet
    let res = await this.client
      .from("profiles")
      .select("id, display_name, role, is_banned, created_at")
      .eq("id", this.user.id)
      .maybeSingle();

    if (res.error) {
      res = await this.client
        .from("profiles")
        .select("id, display_name, role, created_at")
        .eq("id", this.user.id)
        .maybeSingle();
    }

    if (!res.error && res.data) {
      this.profile = { ...res.data, is_banned: Boolean(res.data.is_banned) };
      return this.profile;
    }

    const fallbackName = (this.user.user_metadata && this.user.user_metadata.display_name)
      || (this.user.email || "Member").split("@")[0];
    this.profile = {
      id: this.user.id,
      display_name: fallbackName,
      role: "member",
      is_banned: false,
      created_at: this.user.created_at || new Date().toISOString()
    };
    return this.profile;
  },

  isAdmin() {
    return Boolean(this.profile && this.profile.role === "admin");
  },

  isBanned() {
    return Boolean(this.profile && this.profile.is_banned === true);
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
    if (window.APP && typeof window.APP.pushModal === "function") {
      window.APP.pushModal("auth-modal", () => this.closeModal());
    }
  },

  closeModal() {
    const modal = document.getElementById("auth-modal");
    if (modal) modal.classList.add("hidden");
    if (window.APP && typeof window.APP.popModal === "function") {
      window.APP.popModal("auth-modal");
    }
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

    const current = this.activeTab || "login";
    if (current === "recovery") {
      this.renderRecoveryView(body);
      return;
    }

    if (this.user && this.profile) {
      this.renderProfileView(body);
      return;
    }

    const ar = window.I18N.lang === "ar";
    // Google OAuth button with clean official SVG "G" icon
    const googleBtn = document.createElement("button");
    googleBtn.type = "button";
    googleBtn.className = "btn btn-outline";
    googleBtn.style.width = "100%";
    googleBtn.style.marginBottom = "0.85rem";
    const gSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    gSvg.setAttribute("width", "18");
    gSvg.setAttribute("height", "18");
    gSvg.setAttribute("viewBox", "0 0 24 24");
    gSvg.setAttribute("aria-hidden", "true");
    for (const [d, fill] of [
      ["M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z", "#4285F4"],
      ["M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z", "#34A853"],
      ["M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z", "#FBBC05"],
      ["M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z", "#EA4335"]
    ]) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", fill);
      gSvg.appendChild(path);
    }
    const gTxt = document.createElement("span");
    gTxt.textContent = ar ? "تسجيل الدخول عبر Google" : "Continue with Google";
    googleBtn.append(gSvg, gTxt);
    googleBtn.addEventListener("click", async () => {
      googleBtn.disabled = true;
      try {
        const { error } = await this.client.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: window.location.origin }
        });
        if (error) throw error;
      } catch (err) {
        googleBtn.disabled = false;
        const msg = String(err && err.message ? err.message : err);
        const friendly = /provider|enabled|unsupported/i.test(msg)
          ? (ar ? "مزوّد Google غير مفعّل بعد في لوحة Supabase (Authentication > Providers)." : "Google provider is not enabled yet in Supabase (Authentication > Providers).")
          : window.I18N.t("errorGeneric", { msg });
        window.APP.toast(friendly, "error");
      }
    });
    body.appendChild(googleBtn);

    const tabs = document.createElement("div");
    tabs.className = "tabs";
    const tabDefs = [
      ["login", window.I18N.t("tabLogin")],
      ["register", window.I18N.t("tabRegister")],
      ["reset", window.I18N.t("tabReset")]
    ];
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

    if (current === "login") {
      const forgotWrap = document.createElement("div");
      forgotWrap.style.textAlign = "center";
      forgotWrap.style.marginTop = "0.7rem";
      const forgotBtn = document.createElement("button");
      forgotBtn.type = "button";
      forgotBtn.className = "rail-more";
      forgotBtn.textContent = ar ? "نسيت كلمة المرور؟" : "Forgot password?";
      forgotBtn.addEventListener("click", () => {
        this.activeTab = "reset";
        this.renderModalContent();
      });
      forgotWrap.appendChild(forgotBtn);
      form.appendChild(forgotWrap);
    }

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
          const { error } = await this.client.auth.resetPasswordForEmail(emailInput.value.trim(), {
            redirectTo: window.location.origin
          });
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
    const legal = document.createElement("p");
    legal.className = "muted";
    legal.style.textAlign = "center";
    legal.innerHTML = (window.I18N.lang === "ar")
      ? 'باستخدامك الحساب توافق على <a href="/terms">الشروط</a> و<a href="/privacy">سياسة الخصوصية</a>.'
      : 'By using an account you agree to the <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.';
    body.appendChild(legal);
  },

  renderRecoveryView(body) {
    const ar = window.I18N.lang === "ar";
    const info = document.createElement("p");
    info.className = "muted";
    info.style.marginTop = "0";
    info.textContent = ar
      ? "أدخل كلمة المرور الجديدة لحسابك ثم أكدها:"
      : "Enter and confirm your new password:";
    body.appendChild(info);

    const form = document.createElement("form");
    const p1 = this.createField(form, "rec-pass1", ar ? "كلمة المرور الجديدة" : "New password", "password", true);
    p1.minLength = 6;
    const p2 = this.createField(form, "rec-pass2", ar ? "تأكيد كلمة المرور الجديدة" : "Confirm new password", "password", true);
    p2.minLength = 6;

    const btn = document.createElement("button");
    btn.type = "submit";
    btn.className = "btn btn-primary";
    btn.style.width = "100%";
    btn.textContent = ar ? "حفظ كلمة المرور الجديدة" : "Save new password";
    form.appendChild(btn);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (p1.value !== p2.value) {
        window.APP.toast(ar ? "كلمتا المرور غير متطابقتين" : "Passwords do not match", "error");
        return;
      }
      btn.disabled = true;
      try {
        const { error } = await this.client.auth.updateUser({ password: p1.value });
        if (error) throw error;
        window.APP.toast(ar ? "تم تحديث كلمة المرور بنجاح!" : "Password updated successfully!", "success");
        this.activeTab = "login";
        this.closeModal();
      } catch (err) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: err.message || String(err) }), "error");
      } finally {
        btn.disabled = false;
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

    const badgesWrap = document.createElement("div");
    badgesWrap.style.display = "flex";
    badgesWrap.style.gap = "0.35rem";
    badgesWrap.style.flexWrap = "wrap";

    const badge = document.createElement("span");
    badge.className = "badge " + (p.role === "admin" ? "badge-admin" : "");
    badge.textContent = p.role === "admin" ? window.I18N.t("roleAdmin") : window.I18N.t("roleMember");
    badgesWrap.appendChild(badge);

    if (p.is_banned) {
      const banBadge = document.createElement("span");
      banBadge.className = "badge badge-banned";
      banBadge.textContent = window.I18N.t("statusBanned");
      badgesWrap.appendChild(banBadge);
    }

    const joined = document.createElement("div");
    joined.className = "muted";
    joined.style.fontSize = "0.82rem";
    const dt = p.created_at ? new Date(p.created_at).toLocaleDateString(window.I18N.lang === "ar" ? "ar-EG" : "en-US") : "";
    joined.textContent = `${window.I18N.t("joinedLabel")}: ${dt}`;

    info.append(nameEl, badgesWrap, joined);
    card.append(avatar, info);
    body.appendChild(card);

    if (p.is_banned) {
      const bNotice = document.createElement("div");
      bNotice.className = "notice notice-danger";
      bNotice.textContent = window.I18N.t("chatBannedNotice");
      body.appendChild(bNotice);
    }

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

    if (p.role === "admin") {
      const adminLink = document.createElement("a");
      adminLink.href = "admin.html";
      adminLink.className = "btn btn-cyan";
      adminLink.textContent = window.I18N.t("navAdmin");
      row.appendChild(adminLink);
    }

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
