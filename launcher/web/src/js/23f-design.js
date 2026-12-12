  // ---- Your own placement on the home screen, and "Design on your phone" ---------------------------------------
  // PREFS.homeMod = { clock: { dx, dy }, info: {...}, hero, tiles, bar, hint }: how far each home item is moved from
  // where the layout puts it, in screen pixels (1920 × 1080). fitHome fits the layout first (homeModClear), then the
  // moves go on top (homeModApply), with the CSS translate property so the items' own transforms (focus, the shelf)
  // still work. Only items that moved are kept.
  var HOME_ITEMS = [
    { id: "clock", name: "Clock & weather", sel: "#ui .clock, #alert", size: "homeClockSize", hide: ["homeClock", "hide"] },
    { id: "info", name: "Beach & scores", sel: ".toprow", size: "homeInfoSize", hide: ["beach", "hide"] },
    { id: "hero", name: "App name", sel: ".hero", hide: ["homeHero", "hide"] },
    { id: "tiles", name: "Apps", sel: "#tiles" },
    { id: "bar", name: "Bottom bar", sel: "#bar" },
    { id: "hint", name: "Remote help", sel: ".hint", hide: ["homeHint", "hide"] }
  ];
  function homeModNorm(m) {
    var out = {};
    HOME_ITEMS.forEach(function (it) {
      var t = (m || {})[it.id] || {}, dx = Math.round(+t.dx || 0), dy = Math.round(+t.dy || 0);
      if (dx || dy) out[it.id] = { dx: Math.max(-1600, Math.min(1600, dx)), dy: Math.max(-900, Math.min(900, dy)) };
    });
    return out;
  }
  function homeModEls(it) { return [].slice.call(document.querySelectorAll(it.sel)); }
  function homeModClear() { HOME_ITEMS.forEach(function (it) { homeModEls(it).forEach(function (e) { e.style.translate = ""; }); }); }
  function homeModApply() {
    var m = PREFS.homeMod || {};
    HOME_ITEMS.forEach(function (it) {
      var els = homeModEls(it), t = m[it.id];
      els.forEach(function (e) { e.style.translate = ""; });
      if (!t) return;
      t = dzClamp(els, { dx: 0, dy: 0 }, t.dx, t.dy);      // still on the screen after a size, font or layout change
      els.forEach(function (e) {                           // screen pixels: a zoomed item's own pixels are larger
        var z = parseFloat(e.style.zoom) || 1;
        e.style.translate = t.dx || t.dy ? t.dx / z + "px " + t.dy / z + "px" : "";
      });
    });
  }

  // ---- Design on your phone (Settings › Home screen, or Screensaver › Design on your phone) ----
  // The TV starts a small designer (Home.Bridge.designStart → DesignLink.java) and shows its address and code in a card
  // while the whole screen shows. The phone draws the TV from designPush's picture (where each item really is), and
  // sends one change at a time (guestDesign). Every change is checked here against what Settings allows, applied live
  // and kept at once (like layouts and backgrounds); "Put it back" on the phone restores how it was when this opened.
  var DZ = { tab: "home", from: "homeDesign", on: false, link: null, paired: false, start: null, timer: 0 };
  var DZ_STYLE = { home: ["theme", "accent", "font", "glass", "tint", "focusStyle", "tileShape", "homeClockStyle", "homeBar", "edges"],
                   saver: ["ssStyle", "ssSize", "theme", "font"] };
  function dzKeys() {                                      // everything the designer may change, kept together
    var k = LAY_HOME_KEYS.concat(HL_EXTRA, LAY_SAVER_KEYS, DZ_STYLE.home, DZ_STYLE.saver);
    return k.filter(function (x, i) { return k.indexOf(x) === i; });
  }
  function designShow() {
    var on = custOpen && custMode === "design";
    if (on && !DZ.on) {
      DZ.on = true; DZ.paired = false; DZ.saves = 0; DZ.pre = {};
      DZ.start = {}; dzKeys().forEach(function (k) { DZ.start[k] = PREFS[k] == null ? null : JSON.parse(JSON.stringify(PREFS[k])); });
      try { DZ.link = app && app.designStart ? JSON.parse(app.designStart()) : { url: "http://(TV address):8687", code: "0000" }; } catch (e) { DZ.link = {}; }
      document.body.classList.add("designing");
      dzTab(DZ.tab);
    } else if (!on && DZ.on) {
      DZ.on = false;
      if (app && app.designStop) app.designStop();
      document.body.classList.remove("designing", "dz-saver", "dz-paired");
      layoutPreview();
      fitSoon();
    }
    if (DZ.on) designCard();
  }
  function designCard() {
    var l = DZ.link || {}, el = document.getElementById("designCard");
    el.innerHTML = '<div class="dz-k">Design on your phone</div>' +
      (DZ.paired ? '<div class="dz-big">Phone connected</div><div class="dz-line">Changes show here as you make them. They\'re kept as you go.</div>'
        : '<div class="dz-line">On a phone on this Wi-Fi, open</div><div class="dz-url">' + esc(l.url || "…") + '</div>' +
          '<div class="dz-line">and enter the code</div><div class="dz-code">' + esc(String(l.code || "").split("").join(" ")) + "</div>") +
      '<div class="dz-foot">' + footKeys("Back when you're done") + "</div>";
  }
  function dzTab(tab) {
    DZ.tab = tab === "saver" ? "saver" : "home";
    document.body.classList.toggle("dz-saver", DZ.tab === "saver");
    layoutPreview();                                       // the screensaver shows for its tab
    if (DZ.tab === "home") fitSoon(); else fitSaverSoon();
    designPushSoon();
  }
  window.guestDesignCode = function (code) { if (DZ.on && DZ.link) { DZ.link.code = String(code).replace(/\D/g, "").slice(0, 4); designCard(); } };
  window.guestDesignPaired = function () { if (!DZ.on) return; DZ.paired = true; document.body.classList.add("dz-paired"); designCard(); designPushSoon(); };
  window.guestDesignEnded = function () {
    if (!DZ.on) return;
    toast("Design on your phone has ended. Open it again to carry on.");
    if (custMode === "design") { if (SU.away && SU.awayMode === "design") { suReturn(); return; } backTo(DZ.from); renderCustom(); }
  };

  // The picture for the phone: each item's box on the 1920 × 1080 screen, plus the values it may change.
  // Where a set of elements sits on the 1920 × 1080 screen (null when none of them shows).
  function dzBox(els) {
    var r = null;
    els.forEach(function (e) { if (!e || !e.offsetHeight) return; var b = onStage(e); r = r ? { l: Math.min(r.l, b.l), t: Math.min(r.t, b.t), r: Math.max(r.r, b.r), b: Math.max(r.b, b.b) } : b; });
    return r;
  }
  // A move keeps the item on the screen: its box (where it sits now, less the move it already has) may go up to the edge.
  function dzClamp(els, cur, dx, dy) {
    var b = dzBox(els);
    if (!b) return { dx: dx, dy: dy };
    var l = b.l - cur.dx, t = b.t - cur.dy, w = b.r - b.l, h = b.b - b.t;
    return { dx: Math.round(Math.max(-l, Math.min(1920 - w - l, dx))), dy: Math.round(Math.max(-t, Math.min(1080 - h - t, dy))) };
  }
  // The sizes an item can have: the same named steps as its row in Settings, smallest first.
  function dzSizes(it) {
    var o = it ? (rowOf(it.size) || {}).opts : SIZES;
    return (o || []).slice().sort(function (a, b) { return a[0] - b[0]; });
  }
  function dzModZoom(id) {                                 // the item's size × how much its corner was shrunk to fit
    var el = document.querySelector('.mod[data-m="' + id + '"]'), zone = el && el.parentElement;
    return modTune(id).size * (zone && parseFloat(zone.style.zoom) || 1);
  }
  function designPushSoon() { clearTimeout(DZ.timer); DZ.timer = setTimeout(designPush, 250); }
  function designPush() {
    if (!DZ.on || !app || !app.designState) return;
    var items = [], box = function (els) {
      var r = dzBox(els);
      return r ? { x: Math.round(r.l), y: Math.round(r.t), w: Math.round(r.r - r.l), h: Math.round(r.b - r.t) } : null;
    };
    if (DZ.tab === "home") HOME_ITEMS.forEach(function (it) {
      var t = (PREFS.homeMod || {})[it.id] || {}, b = box(homeModEls(it));
      items.push({ id: it.id, name: it.name, box: b, dx: t.dx || 0, dy: t.dy || 0, size: it.size ? +PREFS[it.size] || 1 : null, sizes: it.size ? dzSizes(it) : null,
                   hidden: it.hide ? PREFS[it.hide[0]] === it.hide[1] : false, canHide: !!it.hide });
    });
    else MODULES.forEach(function (m) {
      var t = modTune(m[0]), el = document.querySelector('.mod[data-m="' + m[0] + '"]');
      items.push({ id: m[0], name: m[1], box: el ? box([el]) : null, dx: Math.round(t.dx * dzModZoom(m[0])), dy: Math.round(t.dy * dzModZoom(m[0])), size: t.size, sizes: dzSizes(null), place: placeOf(m[0]), hidden: placeOf(m[0]) === "off", canHide: true });
    });
    var opts = {}, values = {};
    DZ_STYLE[DZ.tab].forEach(function (k) { var r = rowOf(k); if (r && r.opts) { opts[k] = { label: r.label, opts: r.opts }; values[k] = PREFS[k]; } });
    var lay = layItems(DZ.tab).filter(function (x) { return !x.act; });
    app.designState(JSON.stringify({ tab: DZ.tab, items: items, style: opts, values: values, places: DZ.tab === "saver" ? PLACES : null,
      layouts: lay.map(function (x) { return { name: x.name, mine: x.mine != null }; }), current: layName(DZ.tab), t: Date.now() }));
  }

  // One change from the phone. Anything not listed here, or out of range, is ignored.
  window.guestDesign = function (json) {
    if (!DZ.on) return;
    var c; try { c = JSON.parse(json); } catch (e) { return; }
    if (!c || typeof c !== "object") return;
    var num = function (v, lo, hi) { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; };
    var home = DZ.tab === "home", it = home ? HOME_ITEMS.filter(function (x) { return x.id === c.id; })[0] : null;
    var mod = !home && MOD_ORDER.indexOf(c.id) >= 0 ? c.id : null, keys = [];
    if (c.op === "tab" && (c.tab === "home" || c.tab === "saver")) { dzTab(c.tab); return; }
    else if (c.op === "move" && (it || mod)) {
      var dx = num(c.dx, -1600, 1600), dy = num(c.dy, -900, 900);
      if (dx == null || dy == null) return;
      if (it) {
        var hm = JSON.parse(JSON.stringify(PREFS.homeMod || {})), at = dzClamp(homeModEls(it), hm[it.id] || { dx: 0, dy: 0 }, dx, dy);
        hm[it.id] = at; PREFS.homeMod = homeModNorm(hm); keys = ["homeMod"]; homeModApply();
      } else {
        var t = modTune(mod), zf = dzModZoom(mod), at2 = dzClamp([document.querySelector('.mod[data-m="' + mod + '"]')], { dx: t.dx * zf, dy: t.dy * zf }, dx, dy);
        t.dx = Math.round(at2.dx / zf); t.dy = Math.round(at2.dy / zf); setTune(mod, t); keys = ["ssMod"];
      }
    }
    else if (c.op === "size" && (it && it.size || mod)) {
      var sz = dzSizes(it).filter(function (o) { return String(o[0]) === String(c.size); })[0];
      if (!sz) return;
      sz = sz[0];
      if (it) { PREFS[it.size] = sz; applyPrefs(it.size); keys = [it.size]; }
      else { var t2 = modTune(mod); t2.size = sz; setTune(mod, t2); keys = ["ssMod"]; }
    }
    else if (c.op === "hide" && (it && it.hide || mod)) {
      if (it) {
        var k = it.hide[0], was = DZ.pre["h:" + k];
        if (c.on && PREFS[k] !== it.hide[1]) DZ.pre["h:" + k] = PREFS[k];          // remembered for showing it again
        var back = was != null && was !== it.hide[1] ? was : DZ.start[k] != null && DZ.start[k] !== it.hide[1] ? DZ.start[k] : PREF_DEFAULTS[k];
        PREFS[k] = c.on ? it.hide[1] : back; applyPrefs(k); keys = [k];
      } else {
        var pl = Object.assign({}, LAYOUTS[0][2], PREFS.ssPlace || {}), wasPl = DZ.pre["s:" + mod];
        if (c.on && pl[mod] !== "off") DZ.pre["s:" + mod] = pl[mod];
        pl[mod] = c.on ? "off" : wasPl && wasPl !== "off" ? wasPl : LAYOUTS[0][2][mod] !== "off" ? LAYOUTS[0][2][mod] : "c";
        PREFS.ssPlace = pl; applyPrefs("ssPlace"); keys = ["ssPlace"];
      }
    }
    else if (c.op === "place" && mod && PLACES.some(function (p) { return p[0] === c.place; })) {
      var pl2 = Object.assign({}, LAYOUTS[0][2], PREFS.ssPlace || {}); pl2[mod] = c.place; PREFS.ssPlace = pl2; applyPrefs("ssPlace"); keys = ["ssPlace"];
    }
    else if (c.op === "set" && DZ_STYLE[DZ.tab].indexOf(c.key) >= 0) {
      var r = rowOf(c.key);
      if (!r || !r.opts || !r.opts.some(function (o) { return String(o[0]) === String(c.value); })) return;
      PREFS[c.key] = r.opts.filter(function (o) { return String(o[0]) === String(c.value); })[0][0]; applyPrefs(c.key); keys = [c.key];
    }
    else if (c.op === "layout" && typeof c.name === "string") {
      var hit = layItems(DZ.tab).filter(function (x) { return !x.act && x.name === c.name; })[0];
      if (!hit) return;
      HP.kind = DZ.tab; HP.extra = {}; HL_EXTRA.forEach(function (k2) { HP.extra[k2] = DZ.start[k2]; });   // as it was when this opened
      layApply(DZ.tab, hit.v, hit.extra); keys = LAY[DZ.tab].keys.concat(DZ.tab === "home" ? HL_EXTRA : []);
    }
    else if (c.op === "save" && typeof c.name === "string") {
      var name = c.name.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 30), list = myLayouts(DZ.tab);
      if (!name) return;
      if (list.length >= 12) { toast("You have 12 layouts: delete one first"); return; }
      if ((DZ.saves = (DZ.saves || 0) + 1) > 5) { toast("Saved enough for now: open Design on your phone again to save more"); return; }
      list.push({ name: name, v: laySnap(DZ.tab) }); saveMyLayouts(DZ.tab, list);
      toast("Saved “" + name + "”");
    }
    else if (c.op === "reset") {                           // how it was when Design on your phone opened
      Object.keys(DZ.start).forEach(function (k3) { if (DZ.start[k3] == null) delete PREFS[k3]; else PREFS[k3] = JSON.parse(JSON.stringify(DZ.start[k3])); });
      applyPrefs(null); applyPrefs("ssPlace"); HL_EXTRA.forEach(function (k4) { applyPrefs(k4); }); keys = dzKeys();
      toast("Put back how it was");
    }
    else return;
    keys.forEach(liveSave);                                // kept as you go
    custDirty = prefsChanged();
    if (home) fitSoon(); else fitSaverSoon();
    designPushSoon();
    setTimeout(designPushSoon, 600);                       // and again once things have settled (fit, fonts)
  };
