/* ============================================================
   ابن فارس — قائمة المحادثات والمهارات
   ============================================================
   • زر القائمة بجانب الشعار يفتح لوحة المحادثات.
   • تُحفظ المحادثات في Supabase (conversations / conversation_messages)
     بحد أقصى 20 محادثة لكل مستخدم، وتُحذف الأقدم تلقائيًا.
   • قسم «المهارات» يعرض المهارة المدمجة ومهارات المستخدم من user_skills.
   • زر «الإعدادات» في أسفل اللوحة يفتح تبويب الإعدادات القائم.
   ============================================================ */
(function () {
  "use strict";

  var CONFIG = window.IBNAFARIS_CONFIG || {};
  var SUPABASE_URL = String(CONFIG.supabaseUrl || "").replace(/\/+$/, "");
  var ANON_KEY = String(CONFIG.supabaseAnonKey || "");
  var REST = SUPABASE_URL ? SUPABASE_URL + "/rest/v1" : "";
  var AUTH = window.RawafidAuth || null;
  var MAX_CONVERSATIONS = 20;
  var TITLE_LENGTH = 48;
  var ACTIVE_KEY = "ibnfaris-active-conversation";

  var BUILTIN_SKILLS = [
    {
      id: "builtin-irab-sentence",
      title: "إعراب الجملة",
      description:
        "أعرب جملة كلمة كلمة وفق قالب ثابت: الموقع الإعرابي، والعلامة، والسبب، ثم القاعدة ومصدرها.",
      tags: ["إعراب", "نحو", "توثيق"],
      placeholder: "اكتب الجملة التي تريد إعرابها...",
      example: "جاء الطالبُ المجتهدُ إلى المدرسةِ",
    },
  ];

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  ready(function () {
    var root = document.getElementById("if-app");
    if (!root) return;
    var chat = root.__ibnFarisApi;
    if (!chat) return;

    var elToggle = document.getElementById("if-menu");
    var elDrawer = document.getElementById("ifm");
    var elList = document.getElementById("ifm-list");
    var elEmpty = document.getElementById("ifm-empty");
    var elCount = document.getElementById("ifm-count");
    var elNew = document.getElementById("ifm-new");
    var elSkillsBtn = document.getElementById("ifm-skills");
    var elSkillsView = document.getElementById("ifk-view");
    var elSkillsList = document.getElementById("ifk-list");
    var elSkillsStatus = document.getElementById("ifk-status");
    var elInput = document.getElementById("if-input");

    if (!elToggle || !elDrawer || !elList) return;

    var state = {
      signedIn: false,
      userId: null,
      items: [],
      activeId: null,
      savedCount: 0,
      queue: Promise.resolve(),
      loadingList: false,
    };

    function token() {
      return AUTH && typeof AUTH.getAccessToken === "function"
        ? AUTH.getAccessToken()
        : null;
    }

    function currentUser() {
      return AUTH && typeof AUTH.getUser === "function" ? AUTH.getUser() : null;
    }

    function headers(extra) {
      var t = token();
      if (!t || !REST) return null;
      var h = {
        apikey: ANON_KEY,
        Authorization: "Bearer " + t,
        "Content-Type": "application/json",
      };
      if (extra) {
        Object.keys(extra).forEach(function (key) {
          h[key] = extra[key];
        });
      }
      return h;
    }

    function request(path, options) {
      var opts = options || {};
      var h = headers(opts.headers);
      if (!h) return Promise.reject(new Error("no_session"));
      return fetch(REST + path, {
        method: opts.method || "GET",
        headers: h,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        cache: "no-store",
      }).then(function (response) {
        if (!response.ok) {
          return response.text().then(function (text) {
            throw new Error("rest_" + response.status + ":" + text.slice(0, 120));
          });
        }
        if (response.status === 204) return null;
        return response.json().catch(function () {
          return null;
        });
      });
    }

    // ----------------------------------------------------------
    // حالة التخزين والتنظيف
    // ----------------------------------------------------------
    function activeStorageKey() {
      return state.userId ? ACTIVE_KEY + ":" + state.userId : ACTIVE_KEY;
    }

    function rememberActive() {
      try {
        if (state.activeId) localStorage.setItem(activeStorageKey(), state.activeId);
        else localStorage.removeItem(activeStorageKey());
      } catch (error) {
        // التخزين قد يكون معطلًا.
      }
    }

    function readActive() {
      try {
        return localStorage.getItem(activeStorageKey());
      } catch (error) {
        return null;
      }
    }

    function makeTitle(messages) {
      var first = null;
      for (var i = 0; i < messages.length; i += 1) {
        if (messages[i].role === "user" && messages[i].content) {
          first = messages[i].content;
          break;
        }
      }
      var text = String(first || "")
        .replace(/\s+/g, " ")
        .trim();
      if (!text) return "محادثة جديدة";
      if (text.length <= TITLE_LENGTH) return text;
      return text.slice(0, TITLE_LENGTH).trim() || "محادثة جديدة";
    }

    // ----------------------------------------------------------
    // قائمة المحادثات
    // ----------------------------------------------------------
    function fetchConversations() {
      if (!state.userId) return Promise.resolve([]);
      var path =
        "/conversations?select=id,title,updated_at,last_message_at,created_at" +
        "&user_id=eq." +
        encodeURIComponent(state.userId) +
        "&order=updated_at.desc&limit=" +
        (MAX_CONVERSATIONS + 10);
      return request(path).then(function (rows) {
        return Array.isArray(rows) ? rows : [];
      });
    }

    function formatDate(value) {
      var date = value ? new Date(value) : null;
      if (!date || isNaN(date.getTime())) return "";
      try {
        return new Intl.DateTimeFormat("ar", {
          day: "numeric",
          month: "short",
        }).format(date);
      } catch (error) {
        return "";
      }
    }

    function renderList() {
      if (!elList) return;
      elList.innerHTML = "";

      var items = state.items.slice(0, MAX_CONVERSATIONS);
      if (elCount) elCount.textContent = items.length + " / " + MAX_CONVERSATIONS;
      if (elEmpty) elEmpty.hidden = items.length > 0;

      items.forEach(function (item) {
        var li = document.createElement("li");
        li.className = "ifm-item";

        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ifm-item-btn";
        if (item.id === state.activeId) {
          btn.classList.add("is-active");
          btn.setAttribute("aria-current", "true");
        }

        var title = document.createElement("span");
        title.className = "ifm-item-title";
        title.textContent = item.title || "محادثة جديدة";

        var meta = document.createElement("span");
        meta.className = "ifm-item-date";
        meta.textContent = formatDate(item.updated_at || item.last_message_at);

        btn.appendChild(title);
        btn.appendChild(meta);
        btn.addEventListener("click", function () {
          selectConversation(item.id);
        });

        li.appendChild(btn);
        elList.appendChild(li);
      });
    }

    function refreshList() {
      if (!state.signedIn || !state.userId) {
        state.items = [];
        renderList();
        return Promise.resolve();
      }
      state.loadingList = true;
      return fetchConversations()
        .then(function (rows) {
          state.items = rows.slice(0, MAX_CONVERSATIONS);
          if (
            state.activeId &&
            !state.items.some(function (item) {
              return item.id === state.activeId;
            })
          ) {
            // المحادثة النشطة قد لا تكون محفوظة بعد (قبل أول رد).
          }
          renderList();
        })
        .catch(function () {
          renderList();
        })
        .finally(function () {
          state.loadingList = false;
        });
    }

    function pruneConversations() {
      if (!state.userId) return Promise.resolve();
      return fetchConversations().then(function (rows) {
        var extra = rows.slice(MAX_CONVERSATIONS);
        if (!extra.length) return;
        var ids = extra
          .map(function (row) {
            return row.id;
          })
          .filter(Boolean);
        if (!ids.length) return;
        return request(
          "/conversations?id=in.(" +
            ids.join(",") +
            ")&user_id=eq." +
            encodeURIComponent(state.userId),
          { method: "DELETE" }
        );
      });
    }

    // ----------------------------------------------------------
    // الحفظ السحابي بعد كل دور
    // ----------------------------------------------------------
    function appendMessages(conversationId, messages) {
      var rows = messages.map(function (message) {
        return {
          conversation_id: conversationId,
          user_id: state.userId,
          role: message.role,
          content: message.content,
          thinking: null,
          sources: message.sources || [],
          tools: message.tools || [],
        };
      });
      return request("/conversation_messages", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: rows,
      });
    }

    function saveCurrentTurn() {
      if (!state.signedIn || !state.userId) return Promise.resolve();

      var messages = chat.getMessages();
      if (!messages.length) return Promise.resolve();

      var conversationId = state.activeId;
      var saved = state.savedCount;
      var now = new Date().toISOString();

      var ensure = conversationId
        ? Promise.resolve({ id: conversationId })
        : request("/conversations", {
            method: "POST",
            headers: { Prefer: "return=representation" },
            body: {
              user_id: state.userId,
              title: makeTitle(messages),
            },
          }).then(function (rows) {
            var row = Array.isArray(rows) ? rows[0] : rows;
            if (!row || !row.id) throw new Error("conversation_create_failed");
            return row;
          });

      return ensure
        .then(function (conversation) {
          var id = conversation.id;
          if (state.activeId !== id) {
            state.activeId = id;
            rememberActive();
          }

          var pending = messages.slice(saved);
          var append = pending.length
            ? appendMessages(id, pending)
            : Promise.resolve();

          return append.then(function () {
            state.savedCount = messages.length;
            return request("/conversations?id=eq." + encodeURIComponent(id), {
              method: "PATCH",
              headers: { Prefer: "return=minimal" },
              body: { last_message_at: now, updated_at: now },
            });
          });
        })
        .then(function () {
          return pruneConversations();
        })
        .then(function () {
          return refreshList();
        })
        .catch(function () {
          // فشل الحفظ السحابي لا يعطل المحادثة المحلية.
        });
    }

    function scheduleSave() {
      state.queue = state.queue.then(saveCurrentTurn, saveCurrentTurn);
    }

    // ----------------------------------------------------------
    // فتح محادثة محفوظة
    // ----------------------------------------------------------
    function normalizeStoredMessage(row) {
      return {
        role: row.role === "assistant" ? "assistant" : "user",
        content: typeof row.content === "string" ? row.content : "",
        sources: Array.isArray(row.sources) ? row.sources : [],
        grounding: typeof row.grounding === "string" ? row.grounding : "",
        tools: Array.isArray(row.tools) ? row.tools : [],
      };
    }

    function selectConversation(id) {
      if (!id || chat.isStreaming && chat.isStreaming()) return;
      closeDrawer();

      var path =
        "/conversation_messages?select=id,role,content,sources,tools,created_at" +
        "&conversation_id=eq." +
        encodeURIComponent(id) +
        "&user_id=eq." +
        encodeURIComponent(state.userId) +
        "&order=created_at.asc,id.asc";

      request(path)
        .then(function (rows) {
          var list = (Array.isArray(rows) ? rows : []).map(normalizeStoredMessage);
          if (!list.length) return;
          chat.loadConversation(list);
          state.activeId = id;
          state.savedCount = list.length;
          rememberActive();
          renderList();
        })
        .catch(function () {
          // تجاهل فشل الجلب؛ تبقى المحادثة الحالية.
        });
    }

    // ----------------------------------------------------------
    // القائمة الجانبية
    // ----------------------------------------------------------
    function openDrawer() {
      elDrawer.hidden = false;
      elToggle.setAttribute("aria-expanded", "true");
      document.body.classList.add("ifm-open");
      refreshList();
      var closeBtn = elDrawer.querySelector(".ifm-close");
      if (closeBtn) {
        try {
          closeBtn.focus({ preventScroll: true });
        } catch (error) {
          closeBtn.focus();
        }
      }
    }

    function closeDrawer() {
      elDrawer.hidden = true;
      elToggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("ifm-open");
    }

    function closeSkills() {
      if (!elSkillsView) return;
      elSkillsView.hidden = true;
      elSkillsView.setAttribute("aria-hidden", "true");
    }

    // ----------------------------------------------------------
    // قسم المهارات
    // ----------------------------------------------------------
    function fetchUserSkills() {
      if (!state.userId) return Promise.resolve([]);
      return request(
        "/user_skills?select=id,title,description,icon,tags,placeholder,example" +
          "&user_id=eq." +
          encodeURIComponent(state.userId) +
          "&order=updated_at.desc&limit=30"
      )
        .then(function (rows) {
          return Array.isArray(rows) ? rows : [];
        })
        .catch(function () {
          return [];
        });
    }

    function renderSkills(custom) {
      if (!elSkillsList) return;
      elSkillsList.innerHTML = "";

      var all = BUILTIN_SKILLS.concat(
        (custom || []).map(function (skill) {
          return {
            id: skill.id,
            title: skill.title || "مهارة",
            description: skill.description || "",
            tags: Array.isArray(skill.tags) ? skill.tags : [],
            placeholder: skill.placeholder || "",
            example: skill.example || "",
          };
        })
      );

      all.forEach(function (skill) {
        var card = document.createElement("article");
        card.className = "ifk-card";

        var head = document.createElement("div");
        head.className = "ifk-card-head";

        var icon = document.createElement("span");
        icon.className = "ifk-card-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"></path><path d="M20 3v4"></path><path d="M22 5h-4"></path></svg>';

        var title = document.createElement("h3");
        title.className = "ifk-card-title";
        title.textContent = skill.title;

        head.appendChild(icon);
        head.appendChild(title);
        card.appendChild(head);

        if (skill.description) {
          var desc = document.createElement("p");
          desc.className = "ifk-card-desc";
          desc.textContent = skill.description;
          card.appendChild(desc);
        }

        if (skill.tags && skill.tags.length) {
          var tags = document.createElement("div");
          tags.className = "ifk-tags";
          skill.tags.slice(0, 4).forEach(function (tag) {
            var chip = document.createElement("span");
            chip.className = "ifk-tag";
            chip.textContent = String(tag);
            tags.appendChild(chip);
          });
          card.appendChild(tags);
        }

        var use = document.createElement("button");
        use.type = "button";
        use.className = "ifk-use";
        use.textContent = "ابدأ بهذه المهارة";
        use.addEventListener("click", function () {
          useSkill(skill);
        });
        card.appendChild(use);

        elSkillsList.appendChild(card);
      });
    }

    function useSkill(skill) {
      closeSkills();
      chat.reset();
      var value = skill.example || "";
      if (elInput && value) {
        elInput.value = value;
        elInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      chat.focus();
    }

    function openSkills() {
      if (!elSkillsView) return;
      closeDrawer();
      elSkillsView.hidden = false;
      elSkillsView.setAttribute("aria-hidden", "false");
      if (elSkillsStatus) elSkillsStatus.textContent = "جارٍ تحميل المهارات…";
      fetchUserSkills().then(function (rows) {
        renderSkills(rows);
        if (elSkillsStatus) elSkillsStatus.textContent = "";
      });
      var back = elSkillsView.querySelector("[data-ifk-close]");
      if (back) {
        try {
          back.focus({ preventScroll: true });
        } catch (error) {
          back.focus();
        }
      }
    }

    // ----------------------------------------------------------
    // أحداث الواجهة
    // ----------------------------------------------------------
    elToggle.addEventListener("click", function () {
      if (elDrawer.hidden) openDrawer();
      else closeDrawer();
    });

    Array.prototype.forEach.call(
      elDrawer.querySelectorAll("[data-ifm-close]"),
      function (node) {
        node.addEventListener("click", closeDrawer);
      }
    );

    if (elNew) {
      elNew.addEventListener("click", function () {
        closeDrawer();
        chat.reset();
      });
    }

    if (elSkillsBtn) {
      elSkillsBtn.addEventListener("click", openSkills);
    }

    if (elSkillsView) {
      Array.prototype.forEach.call(
        elSkillsView.querySelectorAll("[data-ifk-close]"),
        function (node) {
          node.addEventListener("click", closeSkills);
        }
      );
    }

    // زر الإعدادات في أسفل القائمة: يفتح تبويب الإعدادات ويغلق القائمة.
    var settingsBtn = elDrawer.querySelector("[data-ifs-open]");
    if (settingsBtn) {
      settingsBtn.addEventListener("click", closeDrawer);
    }

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" && event.key !== "Esc") return;
      if (!elDrawer.hidden) {
        closeDrawer();
        return;
      }
      if (elSkillsView && !elSkillsView.hidden) closeSkills();
    });

    document.addEventListener("ibnfaris:turn-complete", scheduleSave);
    document.addEventListener("ibnfaris:new-chat", function () {
      state.activeId = null;
      state.savedCount = 0;
      rememberActive();
      renderList();
    });

    // ----------------------------------------------------------
    // المصادقة والتهيئة
    // ----------------------------------------------------------
    function handleAuthChange() {
      var user = currentUser();
      var signedIn = Boolean(user && user.id && token());
      var previousUser = state.userId;
      state.signedIn = signedIn;
      state.userId = signedIn ? user.id : null;

      if (!signedIn) {
        state.items = [];
        state.activeId = null;
        state.savedCount = 0;
        renderList();
        return;
      }

      if (previousUser !== state.userId) {
        state.activeId = readActive();
        state.savedCount = 0;
      }

      refreshList();

      if (state.activeId && chat.getMessages().length === 0) {
        var id = state.activeId;
        var path =
          "/conversation_messages?select=id,role,content,sources,tools,created_at" +
          "&conversation_id=eq." +
          encodeURIComponent(id) +
          "&user_id=eq." +
          encodeURIComponent(state.userId) +
          "&order=created_at.asc,id.asc";
        request(path)
          .then(function (rows) {
            var list = (Array.isArray(rows) ? rows : []).map(normalizeStoredMessage);
            if (!list.length) return;
            chat.loadConversation(list);
            state.savedCount = list.length;
          })
          .catch(function () {});
      } else if (state.activeId) {
        state.savedCount = chat.getMessages().length;
      }
    }

    document.addEventListener("rawafid:auth", handleAuthChange);
    handleAuthChange();

    // إتاحة للاختبار والتشخيص.
    window.IbnFarisMenu = {
      open: openDrawer,
      close: closeDrawer,
      refresh: refreshList,
      state: state,
    };
  });
})();
