/* =========================================================================
   애기어때 클라우드 브리지 — 가족 공간(6자리 초대 코드) · 실시간 동기화 · AI 코치 API
   - board.js(미니앱 이식 런타임)의 localStorage 변화를 감지해 Supabase/API로 동기화합니다.
   - Supabase 환경변수가 없으면 서버 메모리 데모 저장소로 동일하게 동작합니다.
   ========================================================================= */
(function () {
  "use strict";

  if (window.SsukssukiCloud) return;

  var CLOUD_KEY = "_sss_cloud_v1";
  var SYNCED_KEY = "_sss_synced_v1";
  var CHILD_MAP_KEY = "_sss_childmap_v1";
  var IDMAP_KEY = "_sss_idmap_v1";
  var LASTIDS_KEY = "_sss_lastids_v1";
  var POLL_MS = 10000;
  var ROLES = ["엄마", "아빠", "친정엄마", "시댁엄마", "할머니", "할아버지", "이모", "삼촌", "기타"];
  var STAGE_DAYS = { newborn: 42, solids: 180, toddler: 407 };
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /* ---------- state ---------- */
  var saved = lsJson(CLOUD_KEY, {});
  var state = {
    family: saved.family || null,
    member: saved.member || null,
    members: Array.isArray(saved.members) ? saved.members : [],
    storage: saved.storage || null,
    memberKey: saved.memberKey || "",
    lastSyncAt: saved.lastSyncAt || 0,
    lastError: "",
  };
  if (!state.memberKey) state.memberKey = "mk_" + randomStr(10);
  var synced = lsJson(SYNCED_KEY, { logs: [], vax: [], photos: [], children: [], posts: [], comments: [] });
  ["logs", "vax", "photos", "children", "posts", "comments"].forEach(function (k) {
    if (!Array.isArray(synced[k])) synced[k] = [];
  });
  var idMap = lsJson(IDMAP_KEY, {});
  var lastIds = lsJson(LASTIDS_KEY, {});
  var hydrating = false;
  var boardReady = !!window.__sssBoardReady;
  var syncing = false;
  var pendingSync = false;
  var lastVersion = "";
  var queue = Promise.resolve();
  var pollTimer = null;
  var syncSoonTimer = null;
  var modalMessage = null; // { type: 'ok'|'err', text }
  var modalBusy = false;
  var leaveArmed = false;
  var pushedComments = {};
  var pushedPosts = {};

  /* ---------- tiny helpers ---------- */
  function randomStr(n) {
    var s = "";
    var chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (var i = 0; i < n; i += 1) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }
  function lsRaw(k) {
    try { return window.localStorage.getItem(k); } catch (e) { return null; }
  }
  function lsJson(k, fallback) {
    try {
      var raw = window.localStorage.getItem(k);
      if (!raw) return fallback;
      var o = JSON.parse(raw);
      return o == null ? fallback : o;
    } catch (e) { return fallback; }
  }
  function lsSetRaw(k, v) {
    try { window.localStorage.setItem(k, String(v)); return true; } catch (e) { return false; }
  }
  function lsRemoveRaw(k) {
    try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function splitSuffix(rest) {
    var at = rest.lastIndexOf("@");
    if (at < 0) return { base: rest, childId: "main" };
    return { base: rest.slice(0, at), childId: rest.slice(at + 1) || "main" };
  }
  function suffixFor(childId) { return !childId || childId === "main" ? "" : "@" + childId; }
  function catOf(type) {
    if (type === "formula" || type === "breast") return "feed";
    if (type === "sleep") return "sleep";
    if (type === "diaper_pee" || type === "diaper_poop") return "diaper";
    return "feed";
  }
  function typeFromCategory(cat) {
    if (cat === "sleep") return "sleep";
    if (cat === "diaper") return "diaper_pee";
    return "formula";
  }
  function stageOfDays(days) {
    if (days >= 365) return "toddler";
    if (days >= 180) return "solids";
    return "newborn";
  }
  function dateFromDays(days) {
    var d = new Date(Date.now() - Math.max(0, days) * 86400000);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function nowIso() { return new Date().toISOString(); }
  function saveState() {
    lsSetRaw(CLOUD_KEY, JSON.stringify({
      family: state.family, member: state.member, members: state.members,
      storage: state.storage, memberKey: state.memberKey, lastSyncAt: state.lastSyncAt,
    }));
  }
  function saveSynced() {
    ["logs", "vax", "photos", "posts", "comments"].forEach(function (k) {
      if (synced[k].length > 900) synced[k] = synced[k].slice(-900);
    });
    lsSetRaw(SYNCED_KEY, JSON.stringify(synced));
  }
  function saveIdMap() { lsSetRaw(IDMAP_KEY, JSON.stringify(idMap)); }
  function saveLastIds() { lsSetRaw(LASTIDS_KEY, JSON.stringify(lastIds)); }
  function markSynced(kind, id) {
    if (!id) return;
    if (synced[kind].indexOf(id) < 0) synced[kind].push(id);
    if (synced[kind].length > 900) synced[kind] = synced[kind].slice(-900);
    saveSynced();
  }
  function unmarkSynced(kind, id) {
    var i = synced[kind].indexOf(id);
    if (i >= 0) { synced[kind].splice(i, 1); saveSynced(); }
  }
  function toast(msg) {
    if (window.__sssToast) {
      try { window.__sssToast(msg); return; } catch (e) { /* ignore */ }
    }
  }
  function api(path, opts) {
    var o = opts || {};
    var init = {
      method: o.method || (o.body ? "POST" : "GET"),
      headers: Object.assign({ Accept: "application/json" }, o.body ? { "Content-Type": "application/json" } : {}, o.headers || {}),
      cache: "no-store",
    };
    if (o.body) init.body = JSON.stringify(o.body);
    return fetch(path, init).then(function (res) {
      return res.json().catch(function () { return { ok: false, error: "서버 응답을 읽지 못했어요." }; }).then(function (data) {
        if (!res.ok || data.ok === false) {
          var err = new Error((data && data.error) || "요청을 처리하지 못했어요.");
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }
  function enqueue(label, fn) {
    queue = queue.then(function () {
      return Promise.resolve().then(fn).catch(function (e) {
        console.warn("[애기어때 클라우드] " + label + " 실패:", e && e.message ? e.message : e);
        state.lastError = (e && e.message) || "동기화 오류";
        saveState();
      });
    });
    return queue;
  }

  /* ---------- family helpers ---------- */
  function memberName() {
    return (state.member && state.member.display_name) || "가족";
  }
  function currentChildName() {
    try {
      var list = lsJson("bh_children", null);
      var active = lsRaw("bh_active_child");
      if (Array.isArray(list) && list.length) {
        var cur = list.find(function (c) { return c.id === active; }) || list[0];
        if (cur && cur.name) return cur.name;
      }
    } catch (e) { /* ignore */ }
    return (lsRaw("bh_name") || "").trim() || "신생아";
  }
  function fmtMembers() {
    return (state.members || []).map(function (m) {
      return {
        id: m.id,
        key: m.member_key,
        name: m.display_name || m.role || "가족",
        short: String(m.display_name || m.role || "가").slice(0, 1),
        role: m.role || "가족",
        me: m.member_key === state.memberKey,
        created_at: m.created_at,
      };
    });
  }
  function getFamily() { return state.family; }
  function getShareMembers() { return fmtMembers(); }
  function getOtherMembers() { return fmtMembers().filter(function (m) { return !m.me; }); }
  function getInviteText() {
    if (!state.family) return "";
    var name = currentChildName();
    var origin = (window.location && window.location.origin && window.location.origin !== "null") ? window.location.origin : "";
    return "[애기어때] " + name + " 가족 공간 초대\n" +
      (state.member ? state.member.display_name + "님이 " : "") +
      name + "의 수유·수면·기저귀·예방접종·성장컷 기록을 가족과 함께 남길 수 있어요.\n" +
      "같이 기록하면 실시간으로 동기화돼요. 6자리 초대 코드를 입력해 주세요.\n" +
      "초대 코드: " + state.family.invite_code +
      (origin ? "\n앱 열기: " + origin : "");
  }

  /* ---------- family modal rendering ---------- */
  function syncLineText() {
    var when = "동기화 준비 중";
    if (state.lastSyncAt) {
      var diff = Math.max(0, Math.round((Date.now() - state.lastSyncAt) / 1000));
      when = diff < 12 ? "방금 동기화됨" : diff + "초 전 동기화";
    }
    var store = state.storage === "memory" ? "데모 저장소" : (state.storage === "supabase" ? "Supabase 실시간 DB" : "가족 공간");
    return when + " · " + store + " · 10초마다 자동 갱신";
  }
  function roleOptions(selected) {
    return ROLES.map(function (r) {
      return '<option value="' + esc(r) + '"' + (r === selected ? " selected" : "") + ">" + esc(r) + "</option>";
    }).join("");
  }
  function renderFamilyModalHtml() {
    var msg = modalMessage
      ? '<p class="' + (modalMessage.type === "err" ? "cp-error" : "cp-ok") + '" role="status">' + esc(modalMessage.text) + "</p>"
      : "";
    if (state.family) {
      var members = fmtMembers();
      var rows = members.map(function (m, i) {
        var joined = "";
        try { if (m.created_at) { var d = new Date(m.created_at); joined = (d.getMonth() + 1) + "월 " + d.getDate() + "일 합류"; } } catch (e) { /* ignore */ }
        return '<div class="cp-member">' +
            '<div class="cp-m-head">' +
              '<span class="cp-av cp-av-' + (i % 2 === 0 ? "dad" : "gma") + '" aria-hidden="true">' + esc(m.short) + "</span>" +
              '<span class="cp-m-txt"><b>' + esc(m.name) + (m.me ? '<span class="cp-me-badge">나</span>' : "") + "</b><span>" + esc(m.role + (joined ? " · " + joined : "")) + "</span></span>" +
              '<span class="cp-member-role">' + esc(m.role) + "</span>" +
            "</div>" +
          "</div>";
      }).join("");
      var invite = getInviteText();
      return '<div class="cp-sync"><span class="cp-sync-dot" aria-hidden="true"></span><span><b>' + members.length + '명</b> 연결됨 · ' + esc(syncLineText()) + (state.storage === "memory" ? ' <span class="cp-demo-badge">데모</span>' : "") + "</span></div>" +
        (state.lastError && modalMessage && modalMessage.type === "err" ? "" : "") +
        '<div class="cp-code-card">' +
          '<span class="cp-code-label">우리 가족 초대 코드</span>' +
          '<b class="cp-code" id="cpInviteCode">' + esc(state.family.invite_code) + "</b>" +
          '<span class="cp-code-sub">' + esc(state.family.name || "우리 가족") + " · 가족이 이 6자리 코드를 입력하면 합류해요</span>" +
          '<div class="cp-code-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-cloud-act="copy-invite"><svg class="ic" aria-hidden="true"><use href="#i-copy"></use></svg>초대 문구 복사</button>' +
            '<button type="button" class="btn btn-soft btn-sm" data-cloud-act="copy-code">코드만 복사</button>' +
          "</div>" +
        "</div>" +
        msg +
        '<div class="cp-members">' + rows + "</div>" +
        '<div class="cp-kakao">' +
          '<div class="cp-kakao-head"><span class="cp-kakao-badge">TALK</span>카카오톡 초대 미리보기</div>' +
          '<div class="cp-bubble">' +
            "<b>[애기어때] " + esc(currentChildName()) + " 가족 공간 초대</b>" +
            '<p class="cp-bubble-text">' + esc(invite.replace("[애기어때] " + currentChildName() + " 가족 공간 초대\n", "")) + "</p>" +
          "</div>" +
          '<p class="cf-hint">복사한 초대 문구를 카카오톡 대화방에 붙여넣어 주세요. 가족이 6자리 코드로 합류하면 같은 기록·예방접종·성장컷·커뮤니티가 10초마다 자동으로 맞춰져요.</p>' +
        "</div>" +
        '<div class="cp-leave-row"><button type="button" class="btn btn-sm btn-ghost" data-cloud-act="leave-family">' +
          (leaveArmed ? "한 번 더 누르면 이 기기에서 연결 해제돼요" : "이 기기에서 가족 연결 해제") +
        "</button></div>";
    }
    // no family yet
    var myName = (state.member && state.member.display_name) || "";
    var myRole = (state.member && state.member.role) || "엄마";
    return '<div class="cp-sync"><span class="cp-sync-dot" aria-hidden="true"></span><span><b>가족 공간</b> · 6자리 초대 코드로 아빠·친정엄마와 실시간 동기화</span></div>' +
      '<div class="cp-family-setup">' +
        '<div class="cp-card">' +
          "<b>내 이름과 역할</b>" +
          '<div class="cp-label-row">' +
            '<label class="cf-field"><span class="cf-label">역할</span><select id="cfMyRole" class="cf-input cp-select">' + roleOptions(myRole) + "</select></label>" +
            '<label class="cf-field"><span class="cf-label">표시 이름</span><input id="cfMyName" class="cf-input" type="text" maxlength="16" autocomplete="name" placeholder="예: 예원" value="' + esc(myName) + '"></label>' +
          "</div>" +
        "</div>" +
        '<div class="cp-card">' +
          "<b>새 가족 공간 만들기</b>" +
          '<span class="cp-card-sub">지금 이 기기의 아이·기록·예방접종을 그대로 가져가서 6자리 초대 코드를 만들어요.</span>' +
          '<label class="cf-field"><span class="cf-label">가족 공간 이름</span><input id="cfFamilyName" class="cf-input" type="text" maxlength="30" autocomplete="off" placeholder="예: 우리 가족" value="' + esc(currentChildName() + "네 가족") + '"></label>' +
          '<button type="button" class="btn btn-primary btn-block" data-cloud-act="create-family"' + (modalBusy ? " disabled" : "") + '><svg class="ic" aria-hidden="true"><use href="#i-users"></use></svg>' + (modalBusy ? "만드는 중…" : "가족 공간 만들고 6자리 코드 받기") + "</button>" +
        "</div>" +
        '<div class="cp-card">' +
          "<b>초대 코드로 합류</b>" +
          '<span class="cp-card-sub">가족이 보내 준 6자리 숫자를 입력하면 같은 가족 공간에 바로 들어가요.</span>' +
          '<label class="cf-field"><span class="cf-label">6자리 초대 코드</span><input id="cfJoinCode" class="cf-input cp-code-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="000000"></label>' +
          '<button type="button" class="btn btn-soft btn-block" data-cloud-act="join-family"' + (modalBusy ? " disabled" : "") + '><svg class="ic" aria-hidden="true"><use href="#i-arrow-right"></use></svg>' + (modalBusy ? "합류하는 중…" : "이 가족 공간에 합류") + "</button>" +
        "</div>" +
        msg +
        '<p class="cf-hint">회원가입 없이 6자리 코드만으로 가족과 연결돼요. 코드를 아는 가족만 들어올 수 있으니 캡처 공유는 조심해 주세요.</p>' +
      "</div>";
  }
  function rerenderModal() {
    if (window.__sssRefreshCoparentModal) {
      try { window.__sssRefreshCoparentModal(); return; } catch (e) { /* ignore */ }
    }
    var body = document.getElementById("coparentBody");
    if (body) body.innerHTML = renderFamilyModalHtml();
  }
  function setModalMessage(type, text) {
    modalMessage = text ? { type: type, text: text } : null;
    rerenderModal();
  }

  /* ---------- local bundle for family creation ---------- */
  function defaultLocalChildren() {
    var legacyName = ((lsRaw("bh_name") || "").trim().slice(0, 10)) || "신생아";
    var rawStage = lsRaw("bh_stage");
    var legacyStage = (rawStage === "newborn" || rawStage === "solids" || rawStage === "toddler") ? rawStage : "newborn";
    var fresh = !((lsRaw("bh_name") || "").trim()) && !rawStage;
    return [
      { id: "main", name: legacyName, stage: legacyStage, emoji: "🌙", color: "#5B6E58", birthDate: fresh ? dateFromDays(21) : "" },
      { id: "sib1", name: "돌쟁이", stage: "toddler", emoji: "🌿", color: "#D96B4B", birthDate: fresh ? dateFromDays(395) : "" },
    ];
  }
  function localChildrenList() {
    var list = lsJson("bh_children", null);
    if (Array.isArray(list) && list.length) {
      return list.filter(function (c) { return c && c.id && c.name; }).map(function (c) {
        return {
          id: String(c.id), name: String(c.name).slice(0, 10), stage: (c.stage === "solids" || c.stage === "toddler") ? c.stage : "newborn",
          emoji: c.emoji || "🌙", color: c.color || "#5B6E58",
          birthDate: (typeof c.birthDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.birthDate)) ? c.birthDate : "",
          gender: c.gender || "", feeding: c.feeding || "", photo: c.photo || "",
        };
      });
    }
    return defaultLocalChildren();
  }
  function parseVaxKey(key) {
    var rest = key.slice("bh_vax_".length);
    var parts = splitSuffix(rest);
    return { doseId: parts.base, childId: parts.childId };
  }
  function parseVaxValue(raw) {
    if (raw == null || raw === "") return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { date: raw, at: 0 };
    try {
      var o = JSON.parse(raw);
      if (o && typeof o === "object") {
        var date = (typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) ? o.date : "";
        return date ? { date: date, at: Number(o.at) || 0 } : null;
      }
    } catch (e) { /* ignore */ }
    var n = Number(raw);
    if (isFinite(n) && n > 0) {
      var d = new Date(n);
      return { date: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), at: n };
    }
    return null;
  }
  function gatherBundle(displayName) {
    var kids = localChildrenList();
    var children = kids.map(function (c) {
      var days = STAGE_DAYS[c.stage] || 42;
      return { clientId: c.id, name: c.name, stage: c.stage, stageDays: days, birthDate: c.birthDate || dateFromDays(days), emoji: c.emoji, color: c.color };
    });
    var logs = [];
    var vaccinations = [];
    var keys = [];
    try { keys = Object.keys(window.localStorage); } catch (e) { keys = []; }
    keys.forEach(function (k) {
      var raw = lsRaw(k);
      if (raw == null) return;
      if (k.indexOf("bh_log_") === 0) {
        var rest = k.slice("bh_log_".length);
        var parts = splitSuffix(rest);
        try {
          var rec = JSON.parse(raw);
          if (!rec || !rec.type || typeof rec.at !== "number" || rec.base) return;
          logs.push({
            localId: "log:" + (rec.id || parts.base),
            childClientId: parts.childId,
            category: catOf(rec.type),
            payload: rec,
            recordedBy: displayName,
            createdAt: new Date(rec.at).toISOString(),
          });
        } catch (e) { /* ignore */ }
      } else if (k.indexOf("bh_meal_") === 0) {
        // 이유식 수기 기록 — care_logs(category 'food', payload.type 'meal') 로 동기화
        var msp = splitSuffix(k.slice("bh_meal_".length));
        try {
          var mrec = JSON.parse(raw);
          if (!mrec || typeof mrec !== "object" || !mrec.id) return;
          var mat = Number(mrec.at);
          if (!isFinite(mat) || mat <= 0) mat = Date.now();
          logs.push({
            localId: "meal:" + mrec.id,
            childClientId: msp.childId,
            category: "food",
            payload: mrec,
            recordedBy: displayName,
            createdAt: new Date(mat).toISOString(),
          });
        } catch (e) { /* ignore */ }
      } else if (k.indexOf("bh_food_") === 0) {
        var fp = splitSuffix(k.slice("bh_food_".length));
        var at = Number(raw);
        if (!fp.base || !isFinite(at) || at <= 0) return;
        logs.push({
          localId: "food:" + fp.childId + ":" + fp.base,
          childClientId: fp.childId,
          category: "food",
          payload: { type: "food", foodId: fp.base, at: at },
          recordedBy: displayName,
          createdAt: new Date(at).toISOString(),
        });
      } else if (k.indexOf("bh_temp_last") === 0) {
        var tp = splitSuffix(k.slice("bh_temp_last".length));
        try {
          var to = JSON.parse(raw);
          if (!to || typeof to.value !== "number") return;
          var tat = Number(to.at) || Date.now();
          logs.push({
            localId: "temp:" + tp.childId + ":" + tat,
            childClientId: tp.childId,
            category: "temp",
            payload: { type: "temp", value: to.value, at: tat, voice: !!to.voice },
            recordedBy: displayName,
            createdAt: new Date(tat).toISOString(),
          });
        } catch (e) { /* ignore */ }
      } else if (k.indexOf("bh_med_at") === 0) {
        var mp = splitSuffix(k.slice("bh_med_at".length));
        var mat = Number(raw);
        if (!isFinite(mat) || mat <= 0) return;
        logs.push({
          localId: "med:" + mp.childId + ":" + mat,
          childClientId: mp.childId,
          category: "hospital",
          payload: { type: "med", at: mat },
          recordedBy: displayName,
          createdAt: new Date(mat).toISOString(),
        });
      } else if (k.indexOf("bh_vax_") === 0) {
        var vk = parseVaxKey(k);
        var vv = parseVaxValue(raw);
        if (vk.doseId && vv && vv.date) {
          vaccinations.push({ childClientId: vk.childId, doseId: vk.doseId, vaccinatedDate: vv.date });
        }
      }
    });
    return { children: children, logs: logs.slice(-400), vaccinations: vaccinations.slice(-400) };
  }

  /* ---------- snapshot -> localStorage hydration ---------- */
  function localIdForKey(k) {
    if (k.indexOf("bh_log_") === 0) {
      var parts = splitSuffix(k.slice("bh_log_".length));
      return "log:" + parts.base;
    }
    if (k.indexOf("bh_meal_") === 0) {
      var mp0 = splitSuffix(k.slice("bh_meal_".length));
      return "meal:" + mp0.base;
    }
    if (k.indexOf("bh_food_") === 0) {
      var fp = splitSuffix(k.slice("bh_food_".length));
      return "food:" + fp.childId + ":" + fp.base;
    }
    return null;
  }
  function applySnapshot(snap, opts) {
    if (!snap) return;
    opts = opts || {};
    var versionChanged = snap.version !== lastVersion;
    if (!versionChanged && !opts.force) {
      // 버전 해시는 '내가 방금 쓴 기록을 다른 기기가 지워' 이전 상태로 되돌아갈 수 있다.
      // 서버 기록 ID 목록과 이 기기의 synced.logs 가 어긋나면 버전이 같아도 다시 반영한다.
      var serverIdList = (snap.logs || []).map(function (l) { return String(l.local_id || l.id || ""); }).filter(Boolean);
      var drift = serverIdList.length !== synced.logs.length || serverIdList.some(function (id) { return synced.logs.indexOf(id) < 0; });
      if (!drift) {
        // even if unchanged, keep lastSyncAt fresh
        return;
      }
    }
    hydrating = true;
    window.__sssHydrating = true;
    try {
      // ---- children ----
      var serverChildren = snap.children || [];
      if (serverChildren.length) {
        // 기기에만 있는 설정(성별·수유 방식·사진)은 같은 아이 id로 이어서 보존한다.
        var localBefore = {};
        try {
          (lsJson("bh_children", []) || []).forEach(function (c) { if (c && c.id) localBefore[String(c.id)] = c; });
        } catch (e) { localBefore = {}; }
        var localChildren = serverChildren.map(function (c) {
          var stage = (c.stage === "solids" || c.stage === "toddler") ? c.stage : "newborn";
          var cid = c.client_id || c.id;
          var prev = localBefore[String(cid)] || {};
          var bd = (typeof c.birth_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.birth_date.slice(0, 10))) ? c.birth_date.slice(0, 10) : "";
          return {
            id: cid,
            name: c.name,
            stage: stage,
            emoji: c.avatar_emoji || "🌙",
            color: c.color || "#5B6E58",
            birthDate: bd || prev.birthDate || "",
            gender: prev.gender || "",
            feeding: prev.feeding || "",
            photo: prev.photo || "",
          };
        });
        lsSetRaw("bh_children", JSON.stringify(localChildren));
        var active = lsRaw("bh_active_child");
        if (active && !localChildren.some(function (c) { return c.id === active; })) {
          lsSetRaw("bh_active_child", localChildren[0].id);
        }
        var childMap = {};
        serverChildren.forEach(function (c) {
          var cid = c.client_id || c.id;
          var bd = (typeof c.birth_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.birth_date.slice(0, 10))) ? c.birth_date.slice(0, 10) : "";
          childMap[cid] = JSON.stringify([c.name, c.stage, c.avatar_emoji || "🌙", c.color || "#5B6E58", bd]);
        });
        lsSetRaw(CHILD_MAP_KEY, JSON.stringify(childMap));
      }

      // ---- care logs ----
      var serverLogKeys = {};
      var serverLogIds = [];
      var latestTemp = {};
      var latestMed = {};
      (snap.logs || []).forEach(function (l) {
        var child = l.child_client_id || "main";
        var suffix = suffixFor(child);
        var payload = l.payload || {};
        if (l.category === "temp") {
          var tat = Number(payload.at) || Date.parse(l.created_at) || Date.now();
          var tkey = "bh_temp_last" + suffix;
          if (!latestTemp[tkey] || tat > latestTemp[tkey].at) latestTemp[tkey] = { value: Number(payload.value), at: tat };
          serverLogIds.push(l.local_id || ("temp:" + child + ":" + tat));
          return;
        }
        if (l.category === "hospital" && payload.type === "med") {
          var mat = Number(payload.at) || Date.parse(l.created_at) || Date.now();
          var mkey = "bh_med_at" + suffix;
          if (!latestMed[mkey] || mat > latestMed[mkey]) latestMed[mkey] = mat;
          serverLogIds.push(l.local_id || ("med:" + child + ":" + mat));
          return;
        }
        if (l.category === "food" && payload.type === "meal" && payload.id) {
          var mfkey = "bh_meal_" + payload.id + suffix;
          lsSetRaw(mfkey, JSON.stringify(payload));
          serverLogKeys[mfkey] = true;
          serverLogIds.push(l.local_id || ("meal:" + payload.id));
          return;
        }
        if (l.category === "food" && payload.foodId) {
          var fat = Number(payload.at) || Date.parse(l.created_at) || Date.now();
          var fkey = "bh_food_" + payload.foodId + suffix;
          lsSetRaw(fkey, String(fat));
          serverLogKeys[fkey] = true;
          serverLogIds.push(l.local_id || ("food:" + child + ":" + payload.foodId));
          return;
        }
        var rec = {
          id: payload.id || String(l.local_id || l.id).replace(/^log:/, ""),
          type: payload.type || typeFromCategory(l.category),
          at: Number(payload.at) || Date.parse(l.created_at) || Date.now(),
        };
        ["amount", "mins", "end", "note", "voice"].forEach(function (k) {
          if (payload[k] != null) rec[k] = payload[k];
        });
        var lkey = "bh_log_" + rec.id + suffix;
        lsSetRaw(lkey, JSON.stringify(rec));
        serverLogKeys[lkey] = true;
        serverLogIds.push(l.local_id || ("log:" + rec.id));
      });
      Object.keys(latestTemp).forEach(function (k) { lsSetRaw(k, JSON.stringify(latestTemp[k])); });
      Object.keys(latestMed).forEach(function (k) { lsSetRaw(k, String(latestMed[k])); });
      // remove logs/food that were synced before but deleted on another device
      var localKeys = [];
      try { localKeys = Object.keys(window.localStorage); } catch (e) { localKeys = []; }
      localKeys.forEach(function (k) {
        if (k.indexOf("bh_log_") !== 0 && k.indexOf("bh_food_") !== 0 && k.indexOf("bh_meal_") !== 0) return;
        if (serverLogKeys[k]) return;
        var lid = localIdForKey(k);
        if (lid && synced.logs.indexOf(lid) >= 0) lsRemoveRaw(k);
      });
      synced.logs = serverLogIds;

      // ---- vaccinations ----
      var serverVaxKeys = {};
      var serverVaxIds = [];
      (snap.vaccinations || []).forEach(function (v) {
        var child = v.child_client_id || "main";
        var key = "bh_vax_" + v.dose_id + suffixFor(child);
        var at = Date.parse(v.vaccinated_date + "T12:00:00") || Date.now();
        lsSetRaw(key, JSON.stringify({ date: v.vaccinated_date, at: at }));
        serverVaxKeys[key] = true;
        serverVaxIds.push(child + ":" + v.dose_id);
      });
      localKeys = [];
      try { localKeys = Object.keys(window.localStorage); } catch (e) { localKeys = []; }
      localKeys.forEach(function (k) {
        if (k.indexOf("bh_vax_") !== 0) return;
        if (serverVaxKeys[k]) return;
        var vk = parseVaxKey(k);
        var lid = vk.childId + ":" + vk.doseId;
        if (synced.vax.indexOf(lid) >= 0) lsRemoveRaw(k);
      });
      synced.vax = serverVaxIds;

      // ---- growth photos ----
      var serverPhotoKeys = {};
      var serverPhotoIds = [];
      (snap.photos || []).forEach(function (p) {
        var child = p.child_client_id || "main";
        var id = p.local_id || p.id;
        var key = "bh_photo_" + id + suffixFor(child);
        var existing = lsJson(key, null);
        var keepLocal = existing && typeof existing.data === "string" && existing.data.indexOf("data:") === 0;
        var rec = {
          id: id,
          data: keepLocal ? existing.data : (p.url || (existing && existing.data) || ""),
          tag: p.tag || "smile",
          at: Date.parse(p.created_at) || Date.now(),
          caption: p.memo || "방금 올린 사진",
        };
        if (existing && typeof existing.date === "string") rec.date = existing.date;
        if (existing && typeof existing.memo === "string") rec.memo = existing.memo;
        if (existing && existing.deco) rec.deco = existing.deco;
        if (rec.data) lsSetRaw(key, JSON.stringify(rec));
        serverPhotoKeys[key] = true;
        serverPhotoIds.push(id);
      });
      localKeys = [];
      try { localKeys = Object.keys(window.localStorage); } catch (e) { localKeys = []; }
      localKeys.forEach(function (k) {
        if (k.indexOf("bh_photo_") !== 0) return;
        if (serverPhotoKeys[k]) return;
        var pp = splitSuffix(k.slice("bh_photo_".length));
        if (synced.photos.indexOf(pp.base) >= 0) lsRemoveRaw(k);
      });
      synced.photos = serverPhotoIds;

      // ---- community ----
      var posts = (snap.community && snap.community.posts) || [];
      var comments = (snap.community && snap.community.comments) || [];
      var pendingPosts = [];
      var curPosts = lsJson("bh_comm_posts", []);
      if (Array.isArray(curPosts)) {
        pendingPosts = curPosts.filter(function (p) { return p && p.id && synced.posts.indexOf(p.id) < 0; });
      }
      var formattedPosts = posts.map(function (p) {
        return {
          id: p.id, cat: p.category, author: p.author_name, init: p.author_init, tone: p.author_tone,
          meta: p.meta, text: p.text, at: Date.parse(p.created_at) || Date.now(), likes: p.likes || 0, comments: [],
        };
      });
      var allPosts = formattedPosts.concat(pendingPosts).sort(function (a, b) { return b.at - a.at; });
      lsSetRaw("bh_comm_posts", JSON.stringify(allPosts));
      var byPost = {};
      comments.forEach(function (c) {
        if (!byPost[c.post_id]) byPost[c.post_id] = [];
        byPost[c.post_id].push({
          author: c.author_name, init: c.author_init, tone: c.author_tone, text: c.text,
          at: Date.parse(c.created_at) || Date.now(),
        });
      });
      Object.keys(byPost).forEach(function (pid) {
        lsSetRaw("bh_comm_cmt_" + pid, JSON.stringify(byPost[pid]));
      });
      posts.forEach(function (p) {
        var likeKey = "bh_comm_like_" + p.id;
        if ((p.liked_by || []).indexOf(state.memberKey) >= 0) lsSetRaw(likeKey, "1");
        else lsRemoveRaw(likeKey);
      });
      synced.posts = posts.map(function (p) { return p.id; });
      saveSynced();

      lastVersion = snap.version || "";
      if (boardReady) refreshBoard(opts.refreshModal !== true);
    } catch (e) {
      console.warn("[애기어때 클라우드] 스냅샷 반영 오류:", e);
    } finally {
      hydrating = false;
      window.__sssHydrating = false;
    }
  }

  function refreshBoard(skipModal) {
    var ae = document.activeElement;
    var snap = null;
    if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.id) {
      snap = { id: ae.id, value: ae.value, start: null, end: null };
      try { snap.start = ae.selectionStart; snap.end = ae.selectionEnd; } catch (e) { /* ignore */ }
    }
    try { if (window.__sssRefresh) window.__sssRefresh(); } catch (e) { console.warn(e); }
    if (!skipModal) {
      try { if (window.__sssRefreshCoparentModal) window.__sssRefreshCoparentModal(); } catch (e) { /* ignore */ }
    }
    if (snap) {
      var el = document.getElementById(snap.id);
      if (el) {
        el.value = snap.value;
        try {
          el.focus({ preventScroll: true });
          if (snap.start != null && el.setSelectionRange) el.setSelectionRange(snap.start, snap.end);
        } catch (e) { /* ignore */ }
      }
    }
  }

  /* ---------- syncing ---------- */
  function updateStateFromSnapshot(snap) {
    if (!snap) return;
    if (snap.family) state.family = snap.family;
    if (Array.isArray(snap.members)) state.members = snap.members;
    // keep member object matched
    var mine = state.members.find(function (m) { return m.member_key === state.memberKey; });
    if (mine) state.member = mine;
  }
  function fetchSnapshot(reason, opts) {
    opts = opts || {};
    if (!state.family) return Promise.resolve();
    if (syncing) { pendingSync = true; return Promise.resolve(); }
    syncing = true;
    var code = state.family.invite_code;
    return api("/api/family?code=" + encodeURIComponent(code) + "&t=" + Date.now())
      .then(function (res) {
        var snap = res.snapshot;
        state.storage = res.storage || state.storage;
        state.lastSyncAt = Date.now();
        state.lastError = "";
        updateStateFromSnapshot(snap);
        saveState();
        applySnapshot(snap, { force: !!opts.force, refreshModal: opts.refreshModal === true || reason === "action" });
      })
      .catch(function (e) {
        state.lastError = (e && e.message) || "동기화 오류";
        saveState();
        console.warn("[애기어때 클라우드] 동기화 실패:", state.lastError);
      })
      .then(function () {
        syncing = false;
        if (pendingSync) {
          pendingSync = false;
          setTimeout(function () { fetchSnapshot("queued"); }, 50);
        }
      });
  }
  function scheduleSyncSoon(delay) {
    if (syncSoonTimer) return;
    syncSoonTimer = setTimeout(function () {
      syncSoonTimer = null;
      queue.then(function () { fetchSnapshot("action"); });
    }, delay == null ? 350 : delay);
  }
  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(function () {
      if (document.visibilityState === "hidden") return;
      if (!state.family) return;
      fetchSnapshot("poll");
    }, POLL_MS);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && state.family) fetchSnapshot("visible");
    });
  }

  /* ---------- create / join / leave ---------- */
  function readMyProfile() {
    var roleEl = document.getElementById("cfMyRole");
    var nameEl = document.getElementById("cfMyName");
    var role = roleEl && roleEl.value ? roleEl.value : "엄마";
    var name = ((nameEl && nameEl.value) || "").trim().slice(0, 16) || role;
    return { role: role, displayName: name };
  }
  function createFamilyFromModal() {
    if (modalBusy) return;
    var prof = readMyProfile();
    var nameEl = document.getElementById("cfFamilyName");
    var familyName = ((nameEl && nameEl.value) || "").trim().slice(0, 30) || (currentChildName() + "네 가족");
    modalBusy = true;
    modalMessage = null;
    rerenderModal();
    var bundle = gatherBundle(prof.displayName);
    api("/api/family", {
      method: "POST",
      body: Object.assign({
        action: "create", name: familyName, role: prof.role, displayName: prof.displayName,
        memberKey: state.memberKey,
      }, bundle),
    }).then(function (res) {
      state.family = res.family;
      state.member = res.member;
      state.storage = res.storage;
      state.members = res.snapshot.members || [res.member];
      state.lastSyncAt = Date.now();
      state.lastError = "";
      saveState();
      lastVersion = "";
      applySnapshot(res.snapshot, { force: true, refreshModal: true });
      modalBusy = false;
      modalMessage = { type: "ok", text: "가족 공간이 열렸어요! 6자리 초대 코드 " + res.family.invite_code + " 을 가족에게 보내 보세요." };
      rerenderModal();
      if (window.__sssRefresh) { try { window.__sssRefresh(); } catch (e) { /* ignore */ } }
      toast("가족 공간이 열렸어요 · 초대 코드 " + res.family.invite_code);
      uploadAllLocalPhotos();
      startPolling();
    }).catch(function (e) {
      modalBusy = false;
      modalMessage = { type: "err", text: (e && e.message) || "가족 공간을 만들지 못했어요." };
      rerenderModal();
    });
  }
  function joinFamilyFromModal() {
    if (modalBusy) return;
    var prof = readMyProfile();
    var codeEl = document.getElementById("cfJoinCode");
    var code = String((codeEl && codeEl.value) || "").replace(/[^0-9]/g, "").slice(0, 6);
    if (code.length !== 6) {
      modalMessage = { type: "err", text: "6자리 초대 코드를 입력해 주세요." };
      rerenderModal();
      return;
    }
    modalBusy = true;
    modalMessage = null;
    rerenderModal();
    api("/api/family", {
      method: "POST",
      body: { action: "join", code: code, role: prof.role, displayName: prof.displayName, memberKey: state.memberKey },
    }).then(function (res) {
      // 합류 시 이 기기의 옛 데모 기록은 비우고 가족 공간 데이터로 맞춘다 (사진은 이어서 업로드)
      clearLocalCareDataForJoin();
      state.family = res.family;
      state.member = res.member;
      state.storage = res.storage;
      state.members = res.snapshot.members || [];
      state.lastSyncAt = Date.now();
      state.lastError = "";
      saveState();
      synced = { logs: [], vax: [], photos: synced.photos.slice(), children: [], posts: [], comments: [] };
      saveSynced();
      idMap = {};
      saveIdMap();
      lastVersion = "";
      applySnapshot(res.snapshot, { force: true, refreshModal: true });
      modalBusy = false;
      modalMessage = { type: "ok", text: (res.family.name || "가족 공간") + "에 합류했어요! 이제 같은 기록이 가족 모두에게 10초마다 자동으로 맞춰져요." };
      rerenderModal();
      if (window.__sssRefresh) { try { window.__sssRefresh(); } catch (e) { /* ignore */ } }
      toast("가족 공간에 합류했어요 · " + (res.family.name || "우리 가족"));
      if (!res.snapshot.children || !res.snapshot.children.length) {
        syncChildren(localChildrenList());
      }
      uploadAllLocalPhotos();
      startPolling();
    }).catch(function (e) {
      modalBusy = false;
      modalMessage = { type: "err", text: (e && e.message) || "가족 공간에 합류하지 못했어요. 초대 코드를 확인해 주세요." };
      rerenderModal();
    });
  }
  function clearLocalCareDataForJoin() {
    var keys = [];
    try { keys = Object.keys(window.localStorage); } catch (e) { return; }
    keys.forEach(function (k) {
      if (k.indexOf("bh_log_") === 0 || k.indexOf("bh_food_") === 0 || k.indexOf("bh_meal_") === 0 || k.indexOf("bh_vax_") === 0 ||
          k.indexOf("bh_temp_last") === 0 || k.indexOf("bh_med_at") === 0) {
        lsRemoveRaw(k);
      }
    });
  }
  function leaveFamily() {
    if (!leaveArmed) {
      leaveArmed = true;
      modalMessage = null;
      rerenderModal();
      return;
    }
    leaveArmed = false;
    state.family = null;
    state.member = null;
    state.members = [];
    state.storage = null;
    state.lastSyncAt = 0;
    state.lastError = "";
    saveState();
    synced = { logs: [], vax: [], photos: [], children: [], posts: [], comments: [] };
    saveSynced();
    lsRemoveRaw(CHILD_MAP_KEY);
    modalMessage = { type: "ok", text: "이 기기에서 가족 연결을 해제했어요. 기기에 남은 기록은 그대로예요." };
    rerenderModal();
    if (window.__sssRefresh) { try { window.__sssRefresh(); } catch (e) { /* ignore */ } }
    toast("가족 연결을 해제했어요 · 기록은 이 기기에 남아 있어요");
  }

  /* ---------- change hooks (from board.js lsSet/lsRemove) ---------- */
  function onSet(key, value) {
    if (hydrating || !state.family) return;
    if (key.indexOf("_sss_") === 0) return;
    var code = state.family.invite_code;

    if (key.indexOf("bh_log_") === 0) {
      var lp = splitSuffix(key.slice("bh_log_".length));
      var rec = null;
      try { rec = JSON.parse(value); } catch (e) { return; }
      if (!rec || !rec.id || !rec.type || rec.base) return;
      var localId = "log:" + rec.id;
      var payload = Object.assign({}, rec);
      enqueue("log", function () {
        return api("/api/logs", {
          method: "POST",
          body: { action: "upsert", code: code, log: {
            localId: localId, childClientId: lp.childId, category: catOf(rec.type), payload: payload,
            recordedBy: memberName(), createdAt: new Date(rec.at || Date.now()).toISOString(),
          } },
        }).then(function () { markSynced("logs", localId); });
      });
      return;
    }
    if (key.indexOf("bh_temp_last") === 0) {
      var tp = splitSuffix(key.slice("bh_temp_last".length));
      var to = null;
      try { to = JSON.parse(value); } catch (e) { return; }
      if (!to || typeof to.value !== "number") return;
      var tat = Number(to.at) || Date.now();
      var tLid = "temp:" + tp.childId + ":" + tat;
      enqueue("temp", function () {
        return api("/api/logs", {
          method: "POST",
          body: { action: "upsert", code: code, log: {
            localId: tLid, childClientId: tp.childId, category: "temp",
            payload: { type: "temp", value: to.value, at: tat, voice: !!to.voice },
            recordedBy: memberName(), createdAt: new Date(tat).toISOString(),
          } },
        }).then(function () { markSynced("logs", tLid); });
      });
      return;
    }
    if (key.indexOf("bh_med_at") === 0) {
      var mp = splitSuffix(key.slice("bh_med_at".length));
      var mat = Number(value);
      if (!isFinite(mat) || mat <= 0) return;
      var mLid = "med:" + mp.childId + ":" + mat;
      lastIds[key] = mLid;
      saveLastIds();
      enqueue("med", function () {
        return api("/api/logs", {
          method: "POST",
          body: { action: "upsert", code: code, log: {
            localId: mLid, childClientId: mp.childId, category: "hospital",
            payload: { type: "med", at: mat },
            recordedBy: memberName(), createdAt: new Date(mat).toISOString(),
          } },
        }).then(function () { markSynced("logs", mLid); });
      });
      return;
    }
    if (key.indexOf("bh_meal_") === 0) {
      var mp1 = splitSuffix(key.slice("bh_meal_".length));
      var mval = null;
      try { mval = JSON.parse(value); } catch (e) { return; }
      if (!mval || typeof mval !== "object" || !mval.id) return;
      var mAt = Number(mval.at) || Date.now();
      var mLid = "meal:" + mval.id;
      enqueue("meal", function () {
        return api("/api/logs", {
          method: "POST",
          body: { action: "upsert", code: code, log: {
            localId: mLid, childClientId: mp1.childId, category: "food", payload: mval,
            recordedBy: memberName(), createdAt: new Date(mAt).toISOString(),
          } },
        }).then(function () { markSynced("logs", mLid); });
      });
      return;
    }
    if (key.indexOf("bh_food_") === 0) {
      var fp = splitSuffix(key.slice("bh_food_".length));
      var fat = Number(value) || Date.now();
      if (!fp.base) return;
      var fLid = "food:" + fp.childId + ":" + fp.base;
      enqueue("food", function () {
        return api("/api/logs", {
          method: "POST",
          body: { action: "upsert", code: code, log: {
            localId: fLid, childClientId: fp.childId, category: "food",
            payload: { type: "food", foodId: fp.base, at: fat },
            recordedBy: memberName(), createdAt: new Date(fat).toISOString(),
          } },
        }).then(function () { markSynced("logs", fLid); });
      });
      return;
    }
    if (key.indexOf("bh_vax_") === 0) {
      var vk = parseVaxKey(key);
      var vv = parseVaxValue(value);
      if (!vk.doseId || !vv || !vv.date) return;
      var vLid = vk.childId + ":" + vk.doseId;
      enqueue("vax", function () {
        return api("/api/vaccinations", {
          method: "POST",
          body: { action: "upsert", code: code, childClientId: vk.childId, doseId: vk.doseId, vaccinatedDate: vv.date },
        }).then(function () { markSynced("vax", vLid); });
      });
      return;
    }
    if (key.indexOf("bh_photo_") === 0) {
      var pp = splitSuffix(key.slice("bh_photo_".length));
      var pRec = null;
      try { pRec = JSON.parse(value); } catch (e) { return; }
      if (!pRec || typeof pRec.data !== "string" || pRec.data.indexOf("data:") !== 0) return;
      uploadPhoto(pp.base, pp.childId, pRec);
      return;
    }
    if (key === "bh_children") {
      var list = null;
      try { list = JSON.parse(value); } catch (e) { return; }
      if (Array.isArray(list)) syncChildren(list);
      return;
    }
    if (key === "bh_comm_posts") {
      var posts = null;
      try { posts = JSON.parse(value); } catch (e) { return; }
      if (Array.isArray(posts)) pushNewPosts(posts);
      return;
    }
    if (key.indexOf("bh_comm_cmt_") === 0) {
      var postId = key.slice("bh_comm_cmt_".length);
      var cmts = null;
      try { cmts = JSON.parse(value); } catch (e) { return; }
      if (Array.isArray(cmts) && cmts.length) pushNewComment(postId, cmts);
      return;
    }
    if (key.indexOf("bh_comm_like_") === 0) {
      toggleLike(key.slice("bh_comm_like_".length), true);
      return;
    }
  }

  function onRemove(key) {
    if (hydrating || !state.family) return;
    if (key.indexOf("_sss_") === 0) return;
    var code = state.family.invite_code;
    if (key.indexOf("bh_log_") === 0) {
      var lp = splitSuffix(key.slice("bh_log_".length));
      var lid = "log:" + lp.base;
      enqueue("log-del", function () {
        return api("/api/logs", { method: "POST", body: { action: "delete", code: code, localId: lid } })
          .then(function () { unmarkSynced("logs", lid); });
      });
      return;
    }
    if (key.indexOf("bh_meal_") === 0) {
      var mp2 = splitSuffix(key.slice("bh_meal_".length));
      var mLid2 = "meal:" + mp2.base;
      enqueue("meal-del", function () {
        return api("/api/logs", { method: "POST", body: { action: "delete", code: code, localId: mLid2 } })
          .then(function () { unmarkSynced("logs", mLid2); });
      });
      return;
    }
    if (key.indexOf("bh_food_") === 0) {
      var fp = splitSuffix(key.slice("bh_food_".length));
      var fLid = "food:" + fp.childId + ":" + fp.base;
      enqueue("food-del", function () {
        return api("/api/logs", { method: "POST", body: { action: "delete", code: code, localId: fLid } })
          .then(function () { unmarkSynced("logs", fLid); });
      });
      return;
    }
    if (key.indexOf("bh_med_at") === 0) {
      var mLid = lastIds[key];
      if (!mLid) return;
      enqueue("med-del", function () {
        return api("/api/logs", { method: "POST", body: { action: "delete", code: code, localId: mLid } })
          .then(function () { unmarkSynced("logs", mLid); delete lastIds[key]; saveLastIds(); });
      });
      return;
    }
    if (key.indexOf("bh_vax_") === 0) {
      var vk = parseVaxKey(key);
      if (!vk.doseId) return;
      var vLid = vk.childId + ":" + vk.doseId;
      enqueue("vax-del", function () {
        return api("/api/vaccinations", {
          method: "POST",
          body: { action: "delete", code: code, childClientId: vk.childId, doseId: vk.doseId },
        }).then(function () { unmarkSynced("vax", vLid); });
      });
      return;
    }
    if (key.indexOf("bh_photo_") === 0) {
      var pp = splitSuffix(key.slice("bh_photo_".length));
      enqueue("photo-del", function () {
        return api("/api/photos", { method: "POST", body: { action: "delete", code: code, localId: pp.base } })
          .then(function () { unmarkSynced("photos", pp.base); });
      });
      return;
    }
    if (key.indexOf("bh_comm_like_") === 0) {
      toggleLike(key.slice("bh_comm_like_".length), false);
    }
  }

  function uploadPhoto(localId, childId, rec) {
    var code = state.family.invite_code;
    enqueue("photo", function () {
      return api("/api/photos", {
        method: "POST",
        body: {
          action: "upload", code: code, childClientId: childId, localId: localId,
          tag: rec.tag || "smile", memo: rec.caption || "방금 올린 사진",
          uploadedBy: memberName(), dataUrl: rec.data,
        },
      }).then(function () { markSynced("photos", localId); });
    });
  }
  function uploadAllLocalPhotos() {
    if (!state.family) return;
    var keys = [];
    try { keys = Object.keys(window.localStorage); } catch (e) { return; }
    keys.forEach(function (k) {
      if (k.indexOf("bh_photo_") !== 0) return;
      if (synced.photos.indexOf(splitSuffix(k.slice("bh_photo_".length)).base) >= 0) return;
      var rec = lsJson(k, null);
      if (!rec || typeof rec.data !== "string" || rec.data.indexOf("data:") !== 0) return;
      var pp = splitSuffix(k.slice("bh_photo_".length));
      uploadPhoto(pp.base, pp.childId, rec);
    });
  }

  function childSig(c) {
    return JSON.stringify([c.name, c.stage, c.emoji || "🌙", c.color || "#5B6E58", c.birthDate || ""]);
  }
  function syncChildren(list) {
    if (!state.family) return;
    var code = state.family.invite_code;
    var known = lsJson(CHILD_MAP_KEY, {});
    var seen = {};
    list.forEach(function (c) {
      if (!c || !c.id || !c.name) return;
      seen[c.id] = true;
      var sig = childSig(c);
      if (known[c.id] === sig) return;
      var days = STAGE_DAYS[c.stage] || 42;
      enqueue("child", function () {
        return api("/api/children", {
          method: "POST",
          body: {
            action: "upsert", code: code,
            child: { clientId: c.id, name: c.name, stage: c.stage, stageDays: days, birthDate: c.birthDate || dateFromDays(days), emoji: c.emoji || "🌙", color: c.color || "#5B6E58" },
          },
        }).then(function () {
          var cur = lsJson(CHILD_MAP_KEY, {});
          cur[c.id] = sig;
          lsSetRaw(CHILD_MAP_KEY, JSON.stringify(cur));
        });
      });
    });
    Object.keys(known).forEach(function (id) {
      if (seen[id]) return;
      enqueue("child-del", function () {
        return api("/api/children", { method: "POST", body: { action: "delete", code: code, clientId: id } })
          .then(function () {
            var cur = lsJson(CHILD_MAP_KEY, {});
            delete cur[id];
            lsSetRaw(CHILD_MAP_KEY, JSON.stringify(cur));
          });
      });
    });
  }

  function pushNewPosts(list) {
    if (!state.family) return;
    var code = state.family.invite_code;
    list.forEach(function (p) {
      if (!p || !p.id || !p.text) return;
      if (synced.posts.indexOf(p.id) >= 0) return;
      if (pushedPosts[p.id]) return;
      pushedPosts[p.id] = true;
      enqueue("post", function () {
        return api("/api/community", {
          method: "POST",
          body: {
            action: "post", code: code, category: p.cat || "talk",
            authorName: p.author || (currentChildName() + "맘"), authorInit: p.init || "쑥",
            authorTone: p.tone || "sage", meta: p.meta || "", text: p.text,
          },
        }).then(function (res) {
          if (res.post && res.post.id) {
            idMap[p.id] = res.post.id;
            saveIdMap();
            markSynced("posts", p.id);
            markSynced("posts", res.post.id);
            scheduleSyncSoon(300);
          }
        }).catch(function (e) {
          delete pushedPosts[p.id];
          throw e;
        });
      });
    });
  }
  function serverPostIdFor(postId) {
    if (idMap[postId]) return idMap[postId];
    if (UUID_RE.test(postId)) return postId;
    return null;
  }
  function pushNewComment(postId, cmts, attempt) {
    if (!state.family) return;
    var c = cmts[cmts.length - 1];
    if (!c || !c.text) return;
    var ckey = postId + "|" + (c.at || 0) + "|" + c.text;
    if (pushedComments[ckey]) return;
    if (/^sp\d+$/.test(postId)) return; // 샘플 글 댓글은 기기에만 저장
    var serverId = serverPostIdFor(postId);
    if (!serverId) {
      if ((attempt || 0) < 6) {
        setTimeout(function () { pushNewComment(postId, cmts, (attempt || 0) + 1); }, 600);
      }
      return;
    }
    pushedComments[ckey] = true;
    var code = state.family.invite_code;
    enqueue("comment", function () {
      return api("/api/community", {
        method: "POST",
        body: {
          action: "comment", code: code, postId: serverId,
          authorName: c.author || (currentChildName() + "맘"), authorInit: c.init || "쑥",
          authorTone: c.tone || "sage", text: c.text,
        },
      }).then(function () { scheduleSyncSoon(300); });
    });
  }
  function toggleLike(postId, liked) {
    if (!state.family) return;
    if (/^sp\d+$/.test(postId)) return; // 샘플 글 공감은 기기에만
    var serverId = serverPostIdFor(postId);
    if (!serverId) return;
    var code = state.family.invite_code;
    enqueue("like", function () {
      return api("/api/community", {
        method: "POST",
        body: { action: "like", code: code, postId: serverId, memberKey: state.memberKey, liked: liked },
      });
    });
  }

  function askCoach(ctx) {
    return api("/api/coach", { method: "POST", body: ctx });
  }

  /* ---------- clipboard ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  /* ---------- click delegation for family modal ---------- */
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-cloud-act]") : null;
    if (!el) return;
    var act = el.getAttribute("data-cloud-act");
    if (!act) return;
    e.preventDefault();
    if (act === "create-family") { createFamilyFromModal(); return; }
    if (act === "join-family") { joinFamilyFromModal(); return; }
    if (act === "copy-invite") {
      copyText(getInviteText()).then(function (ok) {
        toast(ok ? "초대 문구를 복사했어요 · 가족에게 보내 보세요" : "복사가 안 됐어요 · 코드를 길게 눌러 복사해 주세요");
        setModalMessage(ok ? "ok" : "err", ok ? "초대 문구를 복사했어요. 카카오톡 대화방에 붙여넣어 보내 보세요." : "복사가 안 됐어요. 초대 코드를 직접 적어 보내 주세요.");
      });
      return;
    }
    if (act === "copy-code") {
      var code = state.family ? state.family.invite_code : "";
      copyText(code).then(function (ok) {
        toast(ok ? "초대 코드 " + code + " 를 복사했어요" : "복사가 안 됐어요 · 코드를 길게 눌러 복사해 주세요");
        setModalMessage(ok ? "ok" : "err", ok ? "초대 코드 " + code + " 를 복사했어요." : "복사가 안 됐어요. 코드를 길게 눌러 복사해 주세요.");
      });
      return;
    }
    if (act === "leave-family") { leaveFamily(); return; }
  });
  // 모달 밖을 닫을 때 armed 상태 초기화
  document.addEventListener("click", function (e) {
    if (e.target && e.target.id === "coparentModal") {
      leaveArmed = false;
      modalMessage = null;
    }
  });

  /* ---------- 🧹 내 아이로 재설정 — 가족 공간(서버)에 동기화된 기록도 모두 비운다 ---------- */
  function resetFamilyRecords() {
    synced = { logs: [], vax: [], photos: [], children: synced.children.slice(), posts: synced.posts.slice(), comments: synced.comments.slice() };
    lastIds = {};
    if (!state.family) {
      /* 가족 공간에 연결되어 있지 않으면 동기화 장부 키도 남기지 않는다 */
      lsRemoveRaw(SYNCED_KEY);
      lsRemoveRaw(LASTIDS_KEY);
      return Promise.resolve({ ok: true, local: true });
    }
    saveSynced();
    saveLastIds();
    var code = state.family.invite_code;
    return enqueue("reset-records", function () {
      return api("/api/family", { method: "POST", body: { action: "reset-records", code: code } })
        .then(function () {
          lastVersion = "";
          return fetchSnapshot("reset-records", { force: true, refreshModal: false });
        })
        .then(function () { toast("가족 공간에 동기화된 기록도 모두 0으로 비웠어요"); })
        .catch(function (e) {
          console.warn("[애기어때 클라우드] 기록 초기화 실패:", e && e.message ? e.message : e);
          toast("가족 공간 기록을 비우지 못했어요 · 잠시 후 다시 시도해 주세요");
        });
    });
  }

  /* ---------- boot ---------- */
  function onBoardReady() {
    boardReady = true;
    // 보드 첫 렌더가 가족 상태를 반영하도록 한 번 새로고침
    refreshBoard(true);
    if (state.family) {
      fetchSnapshot("boot", { force: true, refreshModal: false });
      startPolling();
    }
  }
  window.addEventListener("sss-board-ready", onBoardReady);
  if (boardReady) setTimeout(onBoardReady, 0);

  window.SsukssukiCloud = {
    getFamily: getFamily,
    getMembers: getShareMembers,
    getShareMembers: getShareMembers,
    getOtherMembers: getOtherMembers,
    getInviteText: getInviteText,
    renderFamilyModalHtml: renderFamilyModalHtml,
    onSet: onSet,
    onRemove: onRemove,
    askCoach: askCoach,
    refresh: function () { return fetchSnapshot("manual", { force: true }); },
    getState: function () { return { family: state.family, member: state.member, storage: state.storage, lastSyncAt: state.lastSyncAt }; },
    resetRecords: resetFamilyRecords,
  };
})();
