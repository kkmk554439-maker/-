// لوحة الإدارة — محمية بتسجيل الدخول وصلاحية admin عبر Supabase Auth (بدون أي كلمة مرور في JS)
window.ADMIN = {
  activeTab: "games",
  editingId: null,
  allGames: [],

  init() {
    this.bindEvents();
    document.addEventListener("auth:changed", () => this.render());
    document.addEventListener("i18n:changed", () => this.render());
    this.render();
  },

  bindEvents() {
    const openBtn = document.getElementById("admin-nav-link");
    if (openBtn) {
      openBtn.addEventListener("click", (e) => {
        e.preventDefault();
        const sec = document.getElementById("admin");
        if (sec) sec.scrollIntoView({ behavior: "smooth" });
        this.render();
      });
    }
  },

  async loadAllGames() {
    if (!window.AUTH.configured || !window.AUTH.isAdmin()) return [];
    const { data, error } = await window.AUTH.client
      .from("games")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
      return [];
    }
    this.allGames = data || [];
    return this.allGames;
  },

  async render() {
    const container = document.getElementById("admin-content");
    if (!container) return;
    container.textContent = "";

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
      box.className = "notice";
      box.textContent = window.I18N.t("adminNotAllowed");
      container.appendChild(box);
      return;
    }

    // Tabs
    const tabs = document.createElement("div");
    tabs.className = "tabs";
    for (const [id, key] of [["games", "adminTabGames"], ["settings", "adminTabSettings"]]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab-btn" + (this.activeTab === id ? " active" : "");
      b.textContent = window.I18N.t(key);
      b.addEventListener("click", () => {
        this.activeTab = id;
        this.render();
      });
      tabs.appendChild(b);
    }
    container.appendChild(tabs);

    if (this.activeTab === "settings") {
      this.renderSettingsTab(container);
    } else {
      await this.loadAllGames();
      this.renderGamesTab(container);
    }
  },

  renderGamesTab(container) {
    const editing = this.editingId ? this.allGames.find((x) => x.id === this.editingId) : null;
    const formTitle = document.createElement("h3");
    formTitle.style.marginTop = "0";
    formTitle.textContent = editing ? window.I18N.t("adminEditGame") : window.I18N.t("adminAddGame");
    container.appendChild(formTitle);

    const form = document.createElement("form");
    form.style.marginBottom = "1.5rem";

    const fId = this.addInput(form, window.I18N.t("adminFieldId"), "text", editing?.id || "", true);
    if (editing) fId.readOnly = true;
    const fTitle = this.addInput(form, window.I18N.t("adminFieldTitle"), "text", editing?.title || "", true);
    const fCusa = this.addInput(form, window.I18N.t("adminFieldCusa"), "text", editing?.cusa || "", true);
    const fRegion = this.addSelect(form, window.I18N.t("adminFieldRegion"), ["USA", "EUR", "JPN", "ALL"], editing?.region || "USA");
    const fGameVer = this.addInput(form, window.I18N.t("adminFieldGameVer"), "text", editing?.game_version || "01.00", false);
    const fPatchVer = this.addInput(form, window.I18N.t("adminFieldPatchVer"), "text", editing?.patch_version || "v1.0", false);
    const fSize = this.addInput(form, window.I18N.t("adminFieldSize"), "text", editing?.file_size || "", false);
    const fSha = this.addInput(form, window.I18N.t("adminFieldSha256"), "text", editing?.sha256 || "", false);
    const fProg = this.addInput(form, window.I18N.t("adminFieldProgress"), "number", String(editing?.progress ?? 100), false);
    fProg.min = "0"; fProg.max = "100";
    const fStatus = this.addSelect(form, window.I18N.t("adminFieldStatus"), ["completed", "wip"], editing?.status || "completed");
    const fCover = this.addInput(form, window.I18N.t("adminFieldCover"), "text", editing?.cover || "", false);
    const fDownload = this.addInput(form, window.I18N.t("adminFieldDownload"), "url", editing?.download_url || "", false);
    const fSupport = this.addInput(form, window.I18N.t("adminFieldSupport"), "url", editing?.support_url || "", false);
    const fDescAr = this.addTextarea(form, window.I18N.t("adminFieldDescAr"), editing?.description_ar || "");
    const fDescEn = this.addTextarea(form, window.I18N.t("adminFieldDescEn"), editing?.description_en || "");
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
      const payload = {
        id: fId.value.trim().toLowerCase().replace(/\s+/g, "-"),
        title: fTitle.value.trim(),
        platform: "PS4",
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
        download_url: fDownload.value.trim(),
        support_url: fSupport.value.trim(),
        description_ar: fDescAr.value.trim(),
        description_en: fDescEn.value.trim(),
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

    // List existing games
    const list = document.createElement("div");
    list.className = "messages-list";
    for (const g of this.allGames) {
      const row = document.createElement("div");
      row.className = "msg-item";
      const head = document.createElement("div");
      head.className = "msg-head";

      const info = document.createElement("div");
      info.className = "msg-author";
      const t = document.createElement("span");
      t.textContent = `${g.title} (${g.cusa})`;
      const st = document.createElement("span");
      st.className = "badge " + (g.published ? "badge-completed" : "badge-wip");
      st.textContent = g.published ? window.I18N.t("adminPublished") : window.I18N.t("adminDraft");
      info.append(t, st);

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

      btns.append(editBtn, delBtn);
      head.append(info, btns);
      row.appendChild(head);
      list.appendChild(row);
    }
    container.appendChild(list);
  },

  renderSettingsTab(container) {
    const cfg = window.SITE_CONFIG || {};
    const form = document.createElement("form");
    const fNameAr = this.addInput(form, window.I18N.t("adminSettingsNameAr"), "text", cfg.siteNameAr || "", true);
    const fNameEn = this.addInput(form, window.I18N.t("adminSettingsNameEn"), "text", cfg.siteNameEn || "", true);
    const fSup = this.addInput(form, window.I18N.t("adminSettingsSupport"), "url", cfg.supportUrl || "", false);
    const fDisc = this.addInput(form, window.I18N.t("adminSettingsDiscord"), "url", cfg.discordUrl || "", false);
    const fGh = this.addInput(form, window.I18N.t("adminSettingsGithub"), "url", cfg.githubUrl || "", false);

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
        support_url: fSup.value.trim(),
        discord_url: fDisc.value.trim(),
        github_url: fGh.value.trim(),
        updated_at: new Date().toISOString()
      };
      const { error } = await window.AUTH.client.from("site_settings").upsert(payload, { onConflict: "id" });
      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }
      cfg.siteNameAr = payload.site_name_ar;
      cfg.siteNameEn = payload.site_name_en;
      cfg.supportUrl = payload.support_url;
      cfg.discordUrl = payload.discord_url;
      cfg.githubUrl = payload.github_url;
      window.APP.applySiteConfig();
      window.APP.toast(window.I18N.t("adminSavedToast"), "success");
    });

    container.appendChild(form);
  },

  addInput(form, label, type, value, required) {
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
    form.appendChild(grp);
    return input;
  },

  addTextarea(form, label, value) {
    const grp = document.createElement("div");
    grp.className = "form-group";
    const lbl = document.createElement("label");
    lbl.textContent = label;
    const ta = document.createElement("textarea");
    ta.className = "textarea";
    ta.value = value;
    grp.append(lbl, ta);
    form.appendChild(grp);
    return ta;
  },

  addSelect(form, label, options, value) {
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
    form.appendChild(grp);
    return sel;
  }
};
