/* ============================================================
   ابن فارس — سلوك الصفحات المستقلة
   الإعدادات / القسائم / الاشتراك / الحساب / المهارات
   كل صفحة تعمل بذاتها بلا طبقات فوق المحادثة.
   ============================================================ */
(function () {
  "use strict";

  var CONFIG = window.IBNAFARIS_CONFIG || {};
  var SUPABASE_URL = String(CONFIG.supabaseUrl || "").replace(/\/+$/, "");
  var ANON_KEY = String(CONFIG.supabaseAnonKey || "");
  var REST = SUPABASE_URL ? SUPABASE_URL + "/rest/v1" : "";
  var ENDPOINT = SUPABASE_URL
    ? SUPABASE_URL + "/functions/v1/" + String(CONFIG.functionName || "ibn-faris-chat")
    : "";
  var AUTH = window.RawafidAuth || null;
  var page = document.body.getAttribute("data-page") || "";

  var ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  var PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  var NAME_MAX = 40;
  var NAME_STORAGE_KEY = "rawafed-ibn-faris-name";

  function token() {
    return AUTH && typeof AUTH.getAccessToken === "function"
      ? AUTH.getAccessToken()
      : null;
  }

  function currentUser() {
    return AUTH && typeof AUTH.getUser === "function" ? AUTH.getUser() : null;
  }

  function chatHeaders() {
    return {
      "Content-Type": "application/json",
      apikey: ANON_KEY,
      Authorization: "Bearer " + token(),
    };
  }

  function restGet(path) {
    var t = token();
    if (!t || !REST) return Promise.resolve([]);
    return fetch(REST + path, {
      headers: {
        apikey: ANON_KEY,
        Authorization: "Bearer " + t,
      },
      cache: "no-store",
    })
      .then(function (response) {
        return response.ok ? response.json() : [];
      })
      .catch(function () {
        return [];
      });
  }

  // ----------------------------------------------------------
  // صفة «مشترك» من الخادم
  // ----------------------------------------------------------
  function loadQuota() {
    var t = token();
    if (!ENDPOINT || !ANON_KEY || !t) return Promise.resolve(null);
    return fetch(ENDPOINT, {
      method: "POST",
      headers: chatHeaders(),
      body: JSON.stringify({ action: "quota" }),
    })
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        return data && data.quota ? data.quota : null;
      })
      .catch(function () {
        return null;
      });
  }

  function renderSubscriber(subscribed) {
    var ids = ["ifs-subscriber-badge", "ifu-subscriber"];
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = !subscribed;
    });
  }

  // ----------------------------------------------------------
  // الإعدادات
  // ----------------------------------------------------------
  function initSettings() {
    var soon = document.querySelector("[data-ifs-soon]");
    var note = document.getElementById("ifs-note");
    if (!soon || !note) return;
    soon.addEventListener("click", function () {
      note.textContent = "سيتوفر «" + (soon.getAttribute("data-ifs-soon") || "") + "» قريباً.";
      note.classList.add("is-active");
      window.clearTimeout(note._timer);
      note._timer = window.setTimeout(function () {
        note.textContent = "";
        note.classList.remove("is-active");
      }, 4200);
    });
    function refreshBadge() {
      loadQuota().then(function (quota) {
        if (quota) renderSubscriber(quota.subscriber === true);
      });
    }
    refreshBadge();
    document.addEventListener("rawafid:auth", refreshBadge);
  }

  // ----------------------------------------------------------
  // القسائم
  // ----------------------------------------------------------
  function initVoucher() {
    var root = document.querySelector(".ifs-voucher");
    var form = document.getElementById("ifv-form");
    if (!root || !form) return;
    var inputs = Array.prototype.slice.call(root.querySelectorAll("[data-ifv-digit]"));
    var submit = document.getElementById("ifv-submit");
    var status = document.getElementById("ifv-status");
    var success = document.getElementById("ifv-success");
    var busy = false;

    function normalizeDigits(value) {
      return String(value || "")
        .replace(/[٠-٩]/g, function (d) { return String(ARABIC_DIGITS.indexOf(d)); })
        .replace(/[۰-۹]/g, function (d) { return String(PERSIAN_DIGITS.indexOf(d)); })
        .replace(/[^0-9]/g, "");
    }

    function code() {
      return inputs.map(function (i) { return i.value; }).join("");
    }

    function sync() {
      var count = normalizeDigits(code()).length;
      if (submit) submit.disabled = busy || count < 6;
    }

    function setStatus(text, kind) {
      if (!status) return;
      status.textContent = text || "";
      status.classList.toggle("is-error", kind === "error");
      status.classList.toggle("is-success", kind === "success");
    }

    function setLoading(loading) {
      busy = loading;
      if (submit) {
        submit.classList.toggle("is-loading", loading);
        submit.disabled = loading || normalizeDigits(code()).length < 6;
      }
      inputs.forEach(function (i) { i.disabled = loading; });
      var label = root.querySelector(".ifv-submit-label");
      if (label) label.textContent = loading ? "جارٍ التحقق…" : "تأكيد الرمز";
    }

    function clearInvalid() {
      inputs.forEach(function (i) { i.classList.remove("is-invalid"); });
      var box = document.getElementById("ifv-inputs");
      if (box) box.classList.remove("is-invalid");
    }

    function focusInput(input) {
      if (!input) return;
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      input.select();
    }

    function fill(start) {
      inputs.forEach(function (input, i) {
        input.value = code().charAt(i) || "";
      });
      var next = Math.min(start, inputs.length - 1);
      focusInput(inputs[next]);
      sync();
    }

    function reset() {
      root.classList.remove("is-success");
      if (success) success.hidden = true;
      form.hidden = false;
      inputs.forEach(function (i) { i.value = ""; i.disabled = false; });
      setLoading(false);
      clearInvalid();
      setStatus("", "");
      sync();
      focusInput(inputs[0]);
    }

    inputs.forEach(function (input, index) {
      input.addEventListener("input", function () {
        var digits = normalizeDigits(input.value);
        input.value = digits ? digits.charAt(digits.length - 1) : "";
        focusInput(digits ? inputs[Math.min(index + 1, inputs.length - 1)] : input);
        sync();
      });
      input.addEventListener("keydown", function (event) {
        if (event.key === "Backspace" && !input.value && index > 0) {
          event.preventDefault();
          focusInput(inputs[index - 1]);
        } else if (event.key === "ArrowLeft" && index > 0) {
          event.preventDefault();
          focusInput(inputs[index - 1]);
        } else if (event.key === "ArrowRight" && index < inputs.length - 1) {
          event.preventDefault();
          focusInput(inputs[index + 1]);
        }
      });
      input.addEventListener("paste", function (event) {
        event.preventDefault();
        var digits = normalizeDigits((event.clipboardData && event.clipboardData.getData("text")) || "");
        if (!digits) return;
        for (var i = 0; i < inputs.length; i += 1) {
          inputs[i].value = digits.charAt(i) || "";
        }
        focusInput(inputs[Math.min(digits.length, inputs.length - 1)]);
        sync();
      });
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;
      var value = normalizeDigits(code());
      if (value.length < 6) {
        focusInput(inputs[value.length] || inputs[0]);
        sync();
        return;
      }
      if (!ENDPOINT || !ANON_KEY) {
        setStatus("خدمة القسائم غير متاحة حاليًا. حاول لاحقًا.", "error");
        return;
      }
      if (!token()) {
        setStatus("سجّل الدخول بحساب Google أولاً لاستبدال القسيمة.", "error");
        return;
      }
      clearInvalid();
      setStatus("جارٍ التحقق من الرمز…", "");
      setLoading(true);

      fetch(ENDPOINT, {
        method: "POST",
        headers: chatHeaders(),
        body: JSON.stringify({ action: "redeem-voucher", code: value }),
      })
        .then(function (response) {
          return response.json().catch(function () { return null; }).then(function (data) {
            return { ok: response.ok, data: data };
          });
        })
        .then(function (result) {
          setLoading(false);
          var data = result && result.data;
          if (result && result.ok && data && data.ok) {
            root.classList.add("is-success");
            if (success) success.hidden = false;
            form.hidden = true;
            setStatus("", "");
            return;
          }
          var reason = data && data.reason;
          var messages = {
            already_used: "هذه القسيمة استُخدمت من قبل. كل قسيمة تُستخدم مرة واحدة فقط.",
            expired: "انتهت صلاحية هذه القسيمة.",
            rate_limited: "محاولات كثيرة في وقت قصير. حاول مرة أخرى غداً.",
            invalid_code: "الرمز غير صحيح. تحقّق من الخانات الست وحاول مرة أخرى."
          };
          setStatus(
            (data && typeof data.error === "string" && data.error) ||
              messages[reason] ||
              "تعذّر تفعيل القسيمة. حاول مرة أخرى.",
            "error"
          );
        })
        .catch(function () {
          setLoading(false);
          setStatus("تعذّر الاتصال بخدمة القسائم. تحقّق من الشبكة وحاول مرة أخرى.", "error");
        });
    });

    var again = root.querySelector("[data-ifv-again]");
    if (again) again.addEventListener("click", reset);

    setTimeout(function () { focusInput(inputs[0]); }, 80);
  }

  // ----------------------------------------------------------
  // الحساب
  // ----------------------------------------------------------
  var ARABIC_LETTER = /[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FC\u06FF\u0750-\u077F\u08A0-\u08C9\uFB50-\uFDFF\uFE70-\uFEFC]/;
  var ARABIC_MARK = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08E1\u08E3-\u08FF]/;
  var EMOJI_CHAR = /[\u200D\u20E3\uFE0F\u{1F000}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{25A0}-\u{27BF}\u{2900}-\u{297F}\u{2B00}-\u{2BFF}\u{3030}\u{303D}\u{3297}\u{3299}]/u;

  function graphemeList(value) {
    var text = String(value == null ? "" : value);
    if (!text) return [];
    if (window.Intl && typeof window.Intl.Segmenter === "function") {
      try {
        var segments = [];
        var iter = new window.Intl.Segmenter("ar", { granularity: "grapheme" }).segment(text);
        for (var part of iter) segments.push(part.segment);
        return segments;
      } catch (e) { /* fall through */ }
    }
    return Array.from(text);
  }

  function isAllowedChar(ch) {
    return ARABIC_LETTER.test(ch) || ARABIC_MARK.test(ch) || EMOJI_CHAR.test(ch);
  }

  function validateName(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return { valid: false, reason: "empty", value: "" };
    var tokens = graphemeList(trimmed);
    for (var i = 0; i < tokens.length; i += 1) {
      if (!Array.from(tokens[i]).every(isAllowedChar)) {
        return { valid: false, reason: "chars", value: trimmed };
      }
    }
    if (tokens.length > NAME_MAX) return { valid: false, reason: "long", value: trimmed };
    return { valid: true, value: trimmed };
  }

  function readSavedName() {
    try { return window.localStorage.getItem(NAME_STORAGE_KEY) || ""; } catch (e) { return ""; }
  }

  function writeSavedName(name) {
    try { window.localStorage.setItem(NAME_STORAGE_KEY, name); } catch (e) { /* ignore */ }
  }

  function initAccount() {
    var view = document.querySelector(".ifs-account");
    if (!view) return;
    var input = document.getElementById("ifu-name");
    var submit = document.getElementById("ifu-submit");
    var status = document.getElementById("ifu-status");
    var signout = document.getElementById("ifu-signout");
    var gate = document.getElementById("ifu-gate");
    var hero = document.getElementById("ifu-hero");
    var form = document.getElementById("ifu-form");
    var timer = null;

    function setStatus(text, kind) {
      if (!status) return;
      status.textContent = text || "";
      status.classList.toggle("is-error", kind === "error");
      status.classList.toggle("is-success", kind === "success");
    }

    function sync() {
      if (!input) return;
      var value = input.value;
      var trimmed = value.trim();
      var initial = graphemeList(trimmed)[0] || "";
      if (initial && !Array.from(initial).every(isAllowedChar)) initial = "";
      var result = validateName(value);
      var initialEl = document.getElementById("ifu-initial");
      var glyph = document.getElementById("ifu-avatar-glyph");
      var count = document.getElementById("ifu-count");
      if (initialEl) { initialEl.textContent = initial; initialEl.hidden = !initial; }
      if (glyph) glyph.hidden = !!initial;
      if (count) count.textContent = graphemeList(value).length + " / " + NAME_MAX;
      input.classList.toggle("is-invalid", !!trimmed && !result.valid);
      if (!trimmed) setStatus("", "");
      else if (!result.valid) {
        setStatus(
          result.reason === "long"
            ? "الاسم أطول من " + NAME_MAX + " حرفاً."
            : "استخدم الحروف العربية والتشكيل والإيموجي فقط.",
          "error"
        );
      } else setStatus("", "");
      if (submit) submit.disabled = !result.valid;
    }

    function renderIdentity() {
      var user = currentUser();
      var signedIn = Boolean(user && token());
      if (gate && hero && form) {
        gate.hidden = signedIn;
        hero.hidden = !signedIn;
        form.hidden = !signedIn;
      }
      if (signout) signout.hidden = !signedIn;
      if (!signedIn) return;

      var meta = user.user_metadata || {};
      var avatar = String(meta.avatar_url || meta.picture || "");
      var displayName = String(meta.full_name || meta.name || "");
      var photo = document.getElementById("ifu-photo");
      var avatarBox = document.getElementById("ifu-avatar");
      var email = document.getElementById("ifu-email");
      if (photo) {
        if (avatar) {
          if (photo.getAttribute("src") !== avatar) photo.src = avatar;
          photo.alt = displayName ? "صورة " + displayName : "";
          photo.hidden = false;
          if (avatarBox) avatarBox.classList.add("has-photo");
          photo.onerror = function () {
            photo.hidden = true;
            if (avatarBox) avatarBox.classList.remove("has-photo");
          };
        } else {
          photo.hidden = true;
        }
      }
      if (email) {
        email.textContent = user.email ? String(user.email) : "";
        email.hidden = !user.email;
      }
      loadQuota().then(function (quota) {
        if (quota) renderSubscriber(quota.subscriber === true);
      });
    }

    if (input) {
      input.value = readSavedName();
      input.addEventListener("input", function () {
        var parts = graphemeList(input.value);
        if (parts.length > NAME_MAX) {
          input.value = parts.slice(0, NAME_MAX).join("");
        }
        var avatar = document.getElementById("ifu-avatar");
        if (avatar) avatar.classList.remove("is-saved");
        sync();
      });
    }

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (!input) return;
        var result = validateName(input.value);
        if (!result.valid) return sync();
        submit.classList.add("is-loading");
        submit.disabled = true;
        var label = submit.querySelector(".ifu-submit-label");
        if (label) label.textContent = "جارٍ الحفظ…";
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          submit.classList.remove("is-loading");
          if (label) label.textContent = "حفظ الاسم";
          input.value = result.value;
          writeSavedName(result.value);
          sync();
          setStatus("تم حفظ الاسم بنجاح.", "success");
          var avatar = document.getElementById("ifu-avatar");
          if (avatar) avatar.classList.add("is-saved");
        }, 700);
      });
    }

    if (signout) {
      signout.addEventListener("click", function () {
        if (!AUTH) return;
        signout.disabled = true;
        var label = signout.querySelector("span");
        if (label) label.textContent = "جارٍ تسجيل الخروج…";
        AUTH.signOut()
          .then(function () { window.location.href = "/chat/"; })
          .catch(function () {
            signout.disabled = false;
            if (label) label.textContent = "تسجيل الخروج من حساب Google";
            setStatus("تعذّر تسجيل الخروج. حاول مرة أخرى.", "error");
          });
      });
    }

    sync();
    renderIdentity();
    document.addEventListener("rawafid:auth", function () {
      sync();
      renderIdentity();
    });
  }

  // ----------------------------------------------------------
  // المهارات
  // ----------------------------------------------------------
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

  function initSkills() {
    var list = document.getElementById("ifk-list");
    var status = document.getElementById("ifk-status");
    if (!list) return;

    function render(custom) {
      list.innerHTML = "";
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
        var title = document.createElement("h2");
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

        var link = document.createElement("a");
        link.className = "ifk-use";
        link.href = "/chat/?prompt=" + encodeURIComponent(skill.example || "");
        link.textContent = "ابدأ بهذه المهارة";
        card.appendChild(link);
        list.appendChild(card);
      });
      if (status) status.textContent = "";
    }

    var user = currentUser();
    if (user && user.id && token() && REST) {
      restGet(
        "/user_skills?select=id,title,description,icon,tags,placeholder,example" +
          "&user_id=eq." + encodeURIComponent(user.id) +
          "&order=updated_at.desc&limit=30"
      ).then(function (rows) {
        render(Array.isArray(rows) ? rows : []);
      });
    } else {
      render([]);
    }
    document.addEventListener("rawafid:auth", function () {
      var u = currentUser();
      if (u && u.id && token()) {
        restGet(
          "/user_skills?select=id,title,description,icon,tags,placeholder,example" +
            "&user_id=eq." + encodeURIComponent(u.id) +
            "&order=updated_at.desc&limit=30"
        ).then(function (rows) {
          render(Array.isArray(rows) ? rows : []);
        });
      }
    });
  }

  function start() {
    if (page === "settings") initSettings();
    else if (page === "voucher") initVoucher();
    else if (page === "account") initAccount();
    else if (page === "skills") initSkills();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
