  // ---- Layouts: the home screen's and the screensaver's, one system ---------------------------------------------
  // Settings › Home screen › Layout and Settings › Screensaver › Layout open the same chooser: a strip along the
  // bottom while the real home screen (or the real screensaver) shows above it.
  //   ◀ ▶  tries each layout live: the ready-made ones (Offshore's own first, the default), then yours, then
  //        "Customize" (the settings that make up a layout) and "Save as new" (keeps what's showing, with a name).
  //   OK   keeps the one tried (kept at once, like Backgrounds: no Save settings needed).
  //   ▼    on one of yours: Rename or Delete.
  //   Back puts back what was there.
  // Your layouts are kept on this TV ("mylayouts": { home: [{ name, v }], saver: [...] }), v holding the settings.
  var LAY_HOME_KEYS = HL_KEYS.concat(["homeClockStyle", "homeSun", "homeUv", "trackStyle"]);
  var LAY_SAVER_KEYS = ["ssPlace", "ssOrder", "ssMod", "ssSize"];
  var SS_LINES = { mirror: "The default: clock, weather and your day down the left, the week and markets on the right, news below.",
    minimal: "Just the time, the weather and what's playing, small in a corner.", sports: "Your teams' games front and centre, with the news.",
    markets: "Stocks and crypto up top, the week and the news below.", outdoors: "Beach conditions, a walk-or-run check and the week ahead.",
    family: "The week, what's next on the calendar and a greeting." };
  var LAY = {
    home: { title: "Home screen layout", keys: LAY_HOME_KEYS, edit: function () { custMode = "g:info"; custRow = rowIndex("homeClock"); },
            presets: function () { return HOME_LAYOUTS.map(function (l, i) { return { name: l[1], line: l[2], v: hlValues(i), extra: l[3] }; }); } },
    saver: { title: "Screensaver layout", keys: LAY_SAVER_KEYS, edit: function () { custMode = "ssLayout"; custRow = 0; },
             presets: function () { return LAYOUTS.map(function (l) { return { name: l[1], line: SS_LINES[l[0]] || "", v: { ssPlace: l[2], ssOrder: MOD_ORDER.slice(), ssMod: {}, ssSize: "normal" } }; }); } }
  };
  function myLayouts(kind) { var m = load("mylayouts") || {}; return Array.isArray(m[kind]) ? m[kind] : []; }
  function saveMyLayouts(kind, list) { var m = load("mylayouts") || {}; m[kind] = list; save("mylayouts", m); }
  // Values are always whole: an unset one is its default (so applying, comparing and Back all agree).
  function layNorm(kind, k, x) {
    if (kind === "home" && k === "homeMod") return homeModNorm(x);
    if (kind === "home") return x == null ? (k in HL_BASE ? HL_BASE[k] : PREF_DEFAULTS[k]) : x;
    if (k === "ssPlace") return Object.assign({}, LAYOUTS[0][2], x || {});
    if (k === "ssOrder") { var o = (x || []).filter(function (id) { return MOD_ORDER.indexOf(id) >= 0; }); return o.concat(MOD_ORDER.filter(function (id) { return o.indexOf(id) < 0; })); }
    if (k === "ssMod") {                                   // only items that differ from size 1, no nudge
      var m = {}; Object.keys(x || {}).sort().forEach(function (id) { var t = x[id] || {}; if ((t.size || 1) !== 1 || t.dx || t.dy) m[id] = { size: t.size || 1, dx: t.dx || 0, dy: t.dy || 0 }; });
      return m;
    }
    if (k === "ssSize") return x || "normal";
    return x;
  }
  function laySame(a, b) {                                 // objects by their contents; 1 and "1" alike
    return a && typeof a === "object" || b && typeof b === "object" ? layCanon(a) === layCanon(b) : String(a) === String(b);
  }
  function layCanon(x) {                                   // JSON with keys in order, for comparing
    if (Array.isArray(x)) return "[" + x.map(layCanon).join(",") + "]";
    if (x && typeof x === "object") return "{" + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ":" + layCanon(x[k]); }).join(",") + "}";
    return JSON.stringify(x == null ? null : x);
  }
  function laySnap(kind) { var v = {}; LAY[kind].keys.forEach(function (k) { v[k] = JSON.parse(JSON.stringify(layNorm(kind, k, PREFS[k]))); }); return v; }
  function layFull(kind, v) { return kind === "home" && !("homeMod" in v) ? Object.assign({ homeMod: {} }, v) : v; }   // saved before moves existed: none
  function layIs(kind, v) {                                // is this what's showing? (only the settings the layout has)
    v = layFull(kind, v);
    return Object.keys(v).every(function (k) { return LAY[kind].keys.indexOf(k) < 0 || laySame(layNorm(kind, k, v[k]), layNorm(kind, k, PREFS[k])); });
  }
  // The name for Settings: yours first (it may have started from a ready-made one), then ready-made, else Custom.
  function layName(kind) {
    var mine = myLayouts(kind).filter(function (l) { return layIs(kind, l.v); })[0];
    if (mine) return mine.name;
    if (kind === "home") return homeLayoutName();
    var p = LAY.saver.presets().filter(function (l) { return layIs("saver", l.v); })[0];
    return p ? p.name : "Custom";
  }
  function layApply(kind, v, extra) {
    v = layFull(kind, v);
    Object.keys(v).forEach(function (k) { if (LAY[kind].keys.indexOf(k) >= 0) PREFS[k] = JSON.parse(JSON.stringify(layNorm(kind, k, v[k]))); });
    if (kind === "home") {
      HL_EXTRA.forEach(function (k) { PREFS[k] = extra && k in extra ? extra[k] : HP.extra[k]; });   // Game day's sports go back
      LAY_HOME_KEYS.concat(HL_EXTRA).forEach(function (k) { applyPrefs(k); });
    } else { applyPrefs("ssPlace"); applyPrefs("ssSize"); }
  }

  // ---- The chooser ----
  var HP = { kind: "home", idx: 0, snap: null, items: [], sub: -1 };
  function layModeKind() { return custMode === "homeLayout" ? "home" : custMode === "ssPick" ? "saver" : ""; }
  function layItems(kind) {
    var out = LAY[kind].presets().map(function (p) { return { name: p.name, line: p.line, v: p.v, extra: p.extra, ready: true }; });
    myLayouts(kind).forEach(function (l, i) { out.push({ name: l.name, line: "Yours. ▼ to rename or delete it.", v: l.v, mine: i }); });
    out.push({ act: "edit", name: "Customize…", line: kind === "home" ? "Move and size the clock, weather, beach and scores, the bar and the labels." : "Put each item in a corner or the centre, size it and nudge it." });
    out.push({ act: "new", name: "+ Save as new", line: "Keeps what's showing now as a layout of your own, with a name." });
    return out;
  }
  function homePickShow() {
    var kind = layModeKind(), on = custOpen && !!kind, was = document.body.classList.contains("homepick");
    if (on && !was) {
      if (!HP.hold || HP.kind !== kind) { HP.snap = laySnap(kind); HP.extra = {}; HL_EXTRA.forEach(function (k) { HP.extra[k] = PREFS[k]; }); }
      HP.kind = kind; HP.hold = false;                    // hold: back from naming one, Back still puts back the original
      HP.items = layItems(kind); HP.sub = -1;
      var at = -1;
      if (HP.focusMine != null) HP.items.forEach(function (it, i) { if (it.mine === HP.focusMine) at = i; });   // the one just named
      HP.focusMine = null;
      HP.items.forEach(function (it, i) { if (at < 0 && it.mine != null && layIs(kind, it.v)) at = i; });
      if (at < 0) HP.items.forEach(function (it, i) { if (at < 0 && it.ready && layIs(kind, it.v)) at = i; });
      HP.idx = at < 0 ? 0 : at;
      document.body.classList.add("homepick");
      document.body.classList.toggle("pick-saver", kind === "saver");
      if (kind === "saver") layoutPreview();
      homePickDraw();
    } else if (!on && was) {
      document.body.classList.remove("homepick", "pick-saver");
      layoutPreview();
      render();
    }
  }
  function homePickDraw() {
    var row = document.getElementById("hpRow"), it = HP.items[HP.idx] || {}, html = "", firstMine = true, firstAct = true;
    HP.items.forEach(function (x, i) {
      if (x.mine != null && firstMine) { firstMine = false; html += '<i class="hp-sep"></i>'; }
      if (x.act && firstAct) { firstAct = false; html += '<i class="hp-sep"></i>'; }
      html += '<div class="hp-chip' + (i === HP.idx && HP.sub < 0 ? " focus" : i === HP.idx ? " on" : "") + (x.act ? " act" : "") + '">' + esc(x.name) + "</div>";
    });
    row.innerHTML = html;
    var f = row.querySelector(".hp-chip.focus, .hp-chip.on");   // keep the one in focus in view, centred when it can be
    row.scrollLeft = f ? Math.max(0, f.offsetLeft - (row.clientWidth - f.offsetWidth) / 2) : 0;
    var sub = document.getElementById("hpSub");
    sub.innerHTML = HP.sub >= 0 ? ["Rename", "Delete"].map(function (n, i) { return '<div class="hp-chip' + (i === HP.sub ? " focus" : "") + '">' + n + "</div>"; }).join("") : "";
    document.getElementById("hpK").textContent = LAY[HP.kind].title;
    document.getElementById("hpDesc").textContent = it.line || "";
    document.getElementById("hpFoot").innerHTML = footKeys(HP.sub >= 0 ? "◀ ▶ choose · OK · ▲ or Back cancels"
      : it.act ? "◀ ▶ try · OK " + (it.act === "edit" ? "opens" : "names it") + " · Back undoes"
      : "◀ ▶ try · OK keeps it" + (it.mine != null ? " · ▼ rename or delete" : "") + " · Back undoes");
    render();                                             // the layout's name and line, above the apps (home)
  }
  function layTry(i) {
    HP.idx = (i + HP.items.length) % HP.items.length;
    var it = HP.items[HP.idx];
    if (!it.act) layApply(HP.kind, it.v, it.extra);
    homePickDraw();
  }
  function layKeep() {                                     // kept now, not undone by Discard
    LAY[HP.kind].keys.concat(HP.kind === "home" ? HL_EXTRA : []).forEach(liveSave);
    custDirty = !!custSnapshot && JSON.stringify(PREFS) !== JSON.stringify(custSnapshot);
  }
  function layLeave() {
    if (SU.away && SU.awayMode === "homeLayout") { suReturn(); return; }   // opened from setup: straight back there
    if (HP.kind === "home") { custMode = "g:info"; custRow = rowIndex("homeLayout"); }
    else { custMode = "g:saver"; custRow = rowIndex("ssLayout"); }
    renderCustom();
  }
  function homePickNav(action) {
    var it = HP.items[HP.idx] || {};
    if (HP.sub >= 0) {                                     // Rename · Delete, under one of yours
      if (action === "left" || action === "right") HP.sub = HP.sub ? 0 : 1;
      else if (action === "up" || action === "back") HP.sub = -1;
      else if (action === "ok" && HP.sub === 0) { HP.sub = -1; layName0 = it.mine; kbOpen("layname", it.name); return; }
      else if (action === "ok") {
        var list = myLayouts(HP.kind); list.splice(it.mine, 1); saveMyLayouts(HP.kind, list);
        toast("Deleted “" + it.name + "”"); HP.sub = -1;
        HP.items = layItems(HP.kind);
        var real = HP.items.filter(function (x) { return !x.act; }).length;
        layTry(Math.min(HP.idx, real - 1));                // the layout before it, never an action
        return;
      }
      homePickDraw(); return;
    }
    if (action === "left" || action === "right") { layTry(HP.idx + (action === "left" ? -1 : 1)); return; }
    if (action === "down" && it.mine != null) { HP.sub = 0; homePickDraw(); return; }
    if (action === "back") {                               // what was there before
      layApply(HP.kind, HP.snap, null);
      custDirty = !!custSnapshot && JSON.stringify(PREFS) !== JSON.stringify(custSnapshot);
      layLeave(); return;
    }
    if (action !== "ok") return;
    if (it.act === "new") { layName0 = -1; kbOpen("layname", ""); return; }
    if (it.act === "edit") { layKeep(); LAY[HP.kind].edit(); renderCustom(); return; }
    layKeep();
    toast(LAY[HP.kind].title.replace(" layout", "") + ": " + it.name);
    layLeave();
  }
  // Naming one (Save as new, or Rename): the Settings keyboard, then back to the chooser on that layout.
  var layName0 = -1;                                       // -1: a new one; else which of yours is being renamed
  function kbOpen(field, text) {
    HP.hold = true;
    kbField = field; kbText = text || ""; kbIdx = 0; kbShift = !text;
    custMode = "search"; custRow = 0; renderCustom();
  }
  function layNamed(name) {
    var kind = HP.kind, list = myLayouts(kind);
    name = name.trim().slice(0, 30);
    if (!name) { toast("Type a name first"); return false; }
    if (layName0 >= 0 && list[layName0]) { list[layName0].name = name; HP.focusMine = layName0; }
    else {
      if (list.length >= 12) { toast("You have 12 layouts: delete one first"); return false; }
      list.push({ name: name, v: laySnap(kind) }); HP.focusMine = list.length - 1;
    }
    saveMyLayouts(kind, list);
    layKeep(); HP.hold = false;
    toast((layName0 >= 0 ? "Renamed to “" : "Saved “") + name + "”");
    kbField = ""; kbShift = false;
    custMode = kind === "home" ? "homeLayout" : "ssPick";
    renderCustom();
    return true;
  }
  function layBack() {                                     // Back from the keyboard: the chooser again
    kbField = ""; kbShift = false;
    custMode = HP.kind === "home" ? "homeLayout" : "ssPick";
    renderCustom();
  }
