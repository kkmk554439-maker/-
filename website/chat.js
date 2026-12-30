// الشات المباشر للمجتمع + تعليقات كل لعبة (Supabase Realtime) مع حماية XSS والحظر وإيقاف الشات
window.CHAT = {
  lastSentAt: 0,
  chatChannel: null,
  commentsChannel: null,
  activeGameId: null,
  commentCounts: {},
  chatEnabled: true,
  lastChatRows: null,
  lastCommentRows: null,

  maxLen() {
    return (window.SITE_CONFIG && window.SITE_CONFIG.CHAT_MAX_LENGTH) || 500;
  },

  cooldownMs() {
    return ((window.SITE_CONFIG && window.SITE_CONFIG.CHAT_COOLDOWN_SECONDS) || 3) * 1000;
  },

  formatTime(iso) {
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return "";
      return d.toLocaleString(window.I18N.lang === "ar" ? "ar-EG" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
        month: "short",
        day: "numeric"
      });
    } catch (_) {
      return "";
    }
  },

  setChatEnabled(enabled) {
    this.chatEnabled = enabled !== false;
    this.renderChatNotice();
  },

  init() {
    this.renderChatNotice();
    this.bindChatForm();

    document.addEventListener("auth:changed", () => {
      this.renderChatNotice();
      this.loadChat();
      if (this.activeGameId) this.loadGameComments(this.activeGameId);
    });

    document.addEventListener("i18n:changed", () => {
      this.renderChatNotice();
      if (Array.isArray(this.lastChatRows)) {
        this.renderMessages("chat-messages", this.lastChatRows, "chat_messages", "chatEmpty");
      } else {
        this.renderEmpty("chat-messages", "chatEmpty");
      }
      if (this.activeGameId) {
        if (Array.isArray(this.lastCommentRows)) {
          this.renderMessages("game-comments-list", this.lastCommentRows, "game_comments", "noComments");
        } else {
          this.renderEmpty("game-comments-list", "noComments");
        }
      }
    });

    if (window.AUTH.configured) {
      this.loadChat();
      this.loadAllCommentCounts();
      this.subscribeChat();
    } else {
      this.renderEmpty("chat-messages", "chatEmpty");
    }
  },

  renderChatNotice() {
    const notice = document.getElementById("chat-status-notice");
    const input = document.getElementById("chat-input");
    const sendBtn = document.getElementById("chat-send-btn");
    if (!notice) return;
    notice.textContent = "";

    const setDisabled = (val) => {
      if (input) input.disabled = val;
      if (sendBtn) sendBtn.disabled = val;
    };

    if (!window.AUTH.configured) {
      notice.className = "notice";
      const strong = document.createElement("strong");
      strong.textContent = window.I18N.t("supabaseNotConfiguredTitle");
      const p = document.createElement("span");
      p.textContent = window.I18N.t("supabaseNotConfiguredBody");
      notice.append(strong, p);
      setDisabled(true);
      return;
    }

    if (window.AUTH.user && window.AUTH.isBanned()) {
      notice.className = "notice notice-danger";
      notice.textContent = window.I18N.t("chatBannedNotice");
      setDisabled(true);
      return;
    }

    if (!this.chatEnabled && !window.AUTH.isAdmin()) {
      notice.className = "notice";
      notice.textContent = window.I18N.t("chatPausedNotice");
      setDisabled(true);
      return;
    }

    if (!this.chatEnabled && window.AUTH.isAdmin()) {
      notice.className = "notice";
      notice.textContent = window.I18N.t("adminChatDisabledLabel");
      setDisabled(false);
      return;
    }

    if (!window.AUTH.user) {
      notice.className = "notice chat-login-notice";
      const span = document.createElement("span");
      span.className = "chat-login-text";
      span.textContent = window.I18N.t("chatLoginPrompt");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-primary chat-login-btn";
      btn.textContent = window.I18N.t("loginBtn");
      btn.addEventListener("click", () => window.AUTH.openModal("login"));
      notice.append(span, btn);
      setDisabled(true);
      return;
    }

    notice.className = "hidden";
    setDisabled(false);
  },

  renderEmpty(containerId, key) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.textContent = "";
    const p = document.createElement("p");
    p.className = "muted";
    p.style.textAlign = "center";
    p.style.margin = "1rem 0";
    p.textContent = window.I18N.t(key);
    el.appendChild(p);
  },

  bindChatForm() {
    const form = document.getElementById("chat-form");
    const input = document.getElementById("chat-input");
    const counter = document.getElementById("chat-counter");
    if (!form || !input) return;

    input.maxLength = this.maxLen();
    const updateCounter = () => {
      if (counter) counter.textContent = `${input.value.length}/${this.maxLen()}`;
    };
    input.addEventListener("input", updateCounter);
    updateCounter();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!window.AUTH.configured) {
        window.AUTH.openModal("login");
        return;
      }
      if (!window.AUTH.user) {
        window.APP.toast(window.I18N.t("authRequiredTitle"), "error");
        window.AUTH.openModal("login");
        return;
      }
      if (window.AUTH.isBanned()) {
        window.APP.toast(window.I18N.t("chatBannedNotice"), "error");
        return;
      }
      if (!this.chatEnabled && !window.AUTH.isAdmin()) {
        window.APP.toast(window.I18N.t("chatPausedNotice"), "error");
        return;
      }

      const content = input.value.trim();
      if (!content) return;
      if (content.length > this.maxLen()) {
        window.APP.toast(window.I18N.t("chatTooLong", { max: this.maxLen() }), "error");
        return;
      }

      const remain = this.cooldownMs() - (Date.now() - this.lastSentAt);
      if (remain > 0) {
        window.APP.toast(window.I18N.t("chatCooldown", { s: Math.ceil(remain / 1000) }), "error");
        return;
      }

      const { error } = await window.AUTH.client.from("chat_messages").insert({
        user_id: window.AUTH.user.id,
        content
      });

      if (error) {
        window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
        return;
      }

      this.lastSentAt = Date.now();
      input.value = "";
      updateCounter();
      window.APP.toast(window.I18N.t("chatSent"), "success");
    });
  },

  async loadChat() {
    if (!window.AUTH.configured || !document.getElementById("chat-messages")) {
      this.renderEmpty("chat-messages", "chatEmpty");
      return;
    }

    const box = document.getElementById("chat-messages");
    if (box && !box.children.length) box.innerHTML = '<p class="muted" style="text-align:center;padding:1rem;">' + window.I18N.t("loadingText") + '</p>';
    const { data, error } = await window.AUTH.client
      .from("chat_messages")
      .select("id, user_id, content, created_at, profiles(display_name, role)")
      .order("created_at", { ascending: false })
      .limit(80);

    if (error) {
      this.lastChatRows = [];
      this.renderEmpty("chat-messages", "chatEmpty");
      return;
    }
    this.lastChatRows = (data || []).slice().reverse();
    this.renderMessages("chat-messages", this.lastChatRows, "chat_messages", "chatEmpty");
  },

  subscribeChat() {
    if (!window.AUTH.configured || this.chatChannel || !document.getElementById("chat-messages")) return;
    this.chatChannel = window.AUTH.client
      .channel("public:chat_messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => {
        this.loadChat();
      })
      .subscribe();
  },

  async loadAllCommentCounts() {
    if (!window.AUTH.configured) return;
    if (!document.getElementById("trending-rail")) return;
    const { data, error } = await window.AUTH.client.from("game_comments").select("game_id").order("created_at", { ascending: false }).limit(1000);
    if (error || !data) return;
    const counts = {};
    for (const row of data) counts[row.game_id] = (counts[row.game_id] || 0) + 1;
    this.commentCounts = counts;
    document.dispatchEvent(new CustomEvent("comments:counts"));
  },

  async loadGameComments(gameId) {
    this.activeGameId = gameId;
    if (!window.AUTH.configured) {
      this.renderEmpty("game-comments-list", "noComments");
      return;
    }

    const { data, error } = await window.AUTH.client
      .from("game_comments")
      .select("id, game_id, user_id, content, tag, created_at, profiles(display_name, role)")
      .eq("game_id", gameId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      this.lastCommentRows = [];
      this.renderEmpty("game-comments-list", "noComments");
      return;
    }
    this.lastCommentRows = data || [];
    this.commentCounts[gameId] = this.lastCommentRows.length;
    document.dispatchEvent(new CustomEvent("comments:counts"));
    this.renderMessages("game-comments-list", this.lastCommentRows, "game_comments", "noComments");

    if (this.commentsChannel) {
      window.AUTH.client.removeChannel(this.commentsChannel);
      this.commentsChannel = null;
    }
    this.commentsChannel = window.AUTH.client
      .channel(`public:game_comments:${gameId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_comments", filter: `game_id=eq.${gameId}` }, () => {
        this.loadGameComments(gameId);
      })
      .subscribe();
  },

  async postGameComment(gameId, content, tag) {
    if (!window.AUTH.configured) {
      window.AUTH.openModal("login");
      return false;
    }
    if (!window.AUTH.user) {
      window.APP.toast(window.I18N.t("authRequiredTitle"), "error");
      window.AUTH.openModal("login");
      return false;
    }
    if (window.AUTH.isBanned()) {
      window.APP.toast(window.I18N.t("chatBannedNotice"), "error");
      return false;
    }

    const clean = content.trim();
    if (!clean) return false;
    if (clean.length > this.maxLen()) {
      window.APP.toast(window.I18N.t("chatTooLong", { max: this.maxLen() }), "error");
      return false;
    }

    const remain = this.cooldownMs() - (Date.now() - this.lastSentAt);
    if (remain > 0) {
      window.APP.toast(window.I18N.t("chatCooldown", { s: Math.ceil(remain / 1000) }), "error");
      return false;
    }

    const { error } = await window.AUTH.client.from("game_comments").insert({
      game_id: gameId,
      user_id: window.AUTH.user.id,
      content: clean,
      tag: tag === "works" || tag === "issue" ? tag : null
    });

    if (error) {
      window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
      return false;
    }

    this.lastSentAt = Date.now();
    window.APP.toast(window.I18N.t("chatSent"), "success");
    return true;
  },

  renderMessages(containerId, rows, table, emptyKey) {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!rows.length) {
      this.renderEmpty(containerId, emptyKey);
      return;
    }

    container.textContent = "";
    const currentUserId = window.AUTH.user ? window.AUTH.user.id : null;
    const isAdmin = window.AUTH.isAdmin();

    for (const row of rows) {
      const item = document.createElement("div");
      item.className = "msg-item";

      const head = document.createElement("div");
      head.className = "msg-head";

      const authorWrap = document.createElement("div");
      authorWrap.className = "msg-author";

      const prof = row.profiles || {};
      const authorName = document.createElement("span");
      authorName.textContent = prof.display_name || "Member";

      const roleBadge = document.createElement("span");
      const isRowAdmin = prof.role === "admin";
      roleBadge.className = "badge " + (isRowAdmin ? "badge-admin" : "");
      roleBadge.textContent = isRowAdmin ? window.I18N.t("roleAdmin") : window.I18N.t("roleMember");

      authorWrap.append(authorName, roleBadge);

      if (row.tag === "works" || row.tag === "issue") {
        const tagBadge = document.createElement("span");
        tagBadge.className = "badge " + (row.tag === "works" ? "badge-works" : "badge-issue");
        tagBadge.textContent = row.tag === "works" ? window.I18N.t("tagWorks") : window.I18N.t("tagIssue");
        authorWrap.appendChild(tagBadge);
      }

      const right = document.createElement("div");
      right.style.display = "inline-flex";
      right.style.alignItems = "center";
      right.style.gap = "0.45rem";

      const timeEl = document.createElement("span");
      timeEl.className = "msg-time";
      timeEl.textContent = this.formatTime(row.created_at);
      right.appendChild(timeEl);

      if (currentUserId && (currentUserId === row.user_id || isAdmin)) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-sm btn-danger";
        delBtn.textContent = window.I18N.t("deleteBtn");
        delBtn.addEventListener("click", async () => {
          if (!confirm(window.I18N.t("confirmDelete"))) return;
          const { error } = await window.AUTH.client.from(table).delete().eq("id", row.id);
          if (error) {
            window.APP.toast(window.I18N.t("errorGeneric", { msg: error.message }), "error");
          } else {
            window.APP.toast(window.I18N.t("chatDeleted"), "success");
            if (table === "chat_messages") this.loadChat();
            else if (this.activeGameId) this.loadGameComments(this.activeGameId);
          }
        });
        right.appendChild(delBtn);
      }

      head.append(authorWrap, right);

      const textEl = document.createElement("p");
      textEl.className = "msg-content";
      // حماية XSS: استخدام textContent دائماً
      textEl.textContent = row.content || "";

      item.append(head, textEl);
      container.appendChild(item);
    }

    if (table === "chat_messages") {
      container.scrollTop = container.scrollHeight;
    }
  }
};
