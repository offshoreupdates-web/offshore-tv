  // ---- Settings › Screensaver › Edit on screen ---------------------------------------------------------------------
  // The screensaver fills the screen and is edited where it is, like a phone's lock screen. ▲ ▼ ◀ ▶ move a soft
  // highlight from item to item (the nearest one that way), OK opens a small menu beside it (Move, Size, Hide), and Move
  // picks it up: the arrows carry it up and down its corner's stack, across to the next corner or the centre, OK or Back
  // set it down. A bar along the bottom adds a hidden item back, changes the text size, starts over or finishes.
  // Every change is kept at once (like layouts); Start over puts back how it was when the editor opened.
  // custMode "ssLayout" (Settings › Screensaver › Edit on screen links to it).
  var SE = { on: false, focus: "", pop: null, moving: false, bar: -1, add: null, snap: null, timer: 0 };

  function seShow() {
    var on = custOpen && custMode === "ssLayout";
    if (on && !SE.on) {
      SE.on = true; SE.pop = null; SE.moving = false; SE.bar = -1; SE.add = null;
      SE.snap = {}; LAY_SAVER_KEYS.forEach(function (k) { SE.snap[k] = PREFS[k] == null ? null : JSON.parse(JSON.stringify(PREFS[k])); });
      SE.focus = "";
      document.body.classList.add("ss-editing");
      clearInterval(SE.timer); SE.timer = setInterval(seDraw, 1000);   // news and markets change size: the rings follow
    } else if (!on && SE.on) {
      SE.on = false; clearInterval(SE.timer);
      document.body.classList.remove("ss-editing");
      document.getElementById("seRings").innerHTML = ""; SE.html = "";
      document.getElementById("sePop").classList.remove("on");
    }
    if (SE.on) seDrawSoon();
  }
  // Kept at once, and not counted as unsaved in Settings (like the layout chooser).
  function seKeep(k) { liveSave(k); custDirty = prefsChanged(); }
  function seDrawSoon() { setTimeout(seDraw, 140); }        // after the screensaver's own fit (fitSaver: 80 ms)

  // The items showing, each with its box on the screen.
  function seItems() {
    return orderOf().filter(function (id) { return placeOf(id) !== "off"; }).map(function (id) {
      var el = document.querySelector('.mod[data-m="' + id + '"]'), b = el && el.offsetHeight ? onStage(el) : null;
      return b && b.r - b.l > 4 ? { id: id, b: b } : null;
    }).filter(Boolean);
  }
  function seName(id) { return (MODULES.filter(function (m) { return m[0] === id; })[0] || [id, id])[1]; }
  function seSizeName(v) { return (SIZES.filter(function (s) { return s[0] === v; })[0] || [v, "Custom"])[1]; }
  function seHidden() { return MOD_ORDER.filter(function (id) { return placeOf(id) === "off"; }); }
  function seBarItems() {
    var b = [];
    if (seHidden().length) b.push({ id: "add", label: "+ Add an item" });
    b.push({ id: "size", label: "Text size: " + (PREFS.ssSize === "large" ? "Large" : "Comfortable") });
    b.push({ id: "over", label: "Start over" });
    b.push({ id: "done", label: "Done" });
    return b;
  }
  function sePopRows(id) {
    if (PREFS.ssStyle === "photo") return [{ id: "hide", label: "Hide" }, { id: "note", label: "Moving and sizing need the Smart mirror style", note: true }];
    var t = modTune(id), rows = [{ id: "move", label: "Move" }, { id: "size", label: "Size", value: seSizeName(t.size), adj: true }, { id: "hide", label: "Hide" }];
    if (t.size !== 1 || t.dx || t.dy) rows.push({ id: "reset", label: "Normal size and spot" });
    return rows;
  }

  function seDraw() {
    if (!SE.on) return;
    var items = seItems(), rings = document.getElementById("seRings"), pop = document.getElementById("sePop"), bar = document.getElementById("seBar");
    if (!items.some(function (x) { return x.id === SE.focus; }) && !SE.moving) SE.focus = (items[0] || {}).id || "";
    if (!SE.focus && SE.bar < 0) SE.bar = 0;
    var focusOn = SE.bar < 0 && !SE.add;
    var html = items.map(function (x) {
      var f = x.id === SE.focus && focusOn, pad = 14;
      return '<div class="se-ring' + (f ? " on" : "") + (f && SE.moving ? " moving" : "") + '" style="left:' + Math.round(x.b.l - pad) + "px;top:" + Math.round(x.b.t - pad) +
        "px;width:" + Math.round(x.b.r - x.b.l + pad * 2) + "px;height:" + Math.round(x.b.b - x.b.t + pad * 2) + 'px">' +
        (f ? '<span class="se-tag">' + esc(seName(x.id)) + (SE.moving ? " · moving" : "") + "</span>" : "") + "</div>";
    }).join("");
    if (html !== SE.html) { SE.html = html; rings.innerHTML = html; }
    // The menu beside the item (or the list of hidden items above the bar).
    var me = items.filter(function (x) { return x.id === SE.focus; })[0];
    var list = SE.add ? seHidden().map(function (id) { return { id: id, label: seName(id) }; }) : SE.pop ? sePopRows(SE.focus) : null;
    pop.classList.toggle("on", !!list);
    if (list) {
      var sel = SE.add ? SE.add.i : SE.pop.i;
      pop.innerHTML = '<div class="se-pk">' + (SE.add ? "Add an item" : esc(seName(SE.focus))) + "</div>" + list.map(function (r, i) {
        return '<div class="se-pr' + (r.note ? " note" : i === sel ? " on" : "") + '"><span>' + esc(r.label) + "</span>" +
          (r.value ? '<span class="se-pv">' + (r.adj && i === sel ? "‹ " + esc(r.value) + " ›" : esc(r.value)) + "</span>" : "") + "</div>";
      }).join("");
      var pw = 420, ph = pop.offsetHeight || 260, x, y;
      if (SE.add || !me) { x = 960 - pw / 2; y = 1080 - 170 - ph; }
      else {
        x = me.b.r + 34 + pw < 1860 ? me.b.r + 34 : me.b.l - 34 - pw;
        x = Math.max(60, Math.min(1860 - pw, x)); y = Math.max(60, Math.min(1080 - 170 - ph, me.b.t - 14));
      }
      pop.style.left = Math.round(x) + "px"; pop.style.top = Math.round(y) + "px";
    }
    var bi = seBarItems();
    if (SE.bar >= bi.length) SE.bar = bi.length - 1;
    var hint = SE.moving ? footKeys("▲▼◀▶ move it · OK set it down") : list ? footKeys("▲▼ choose · OK select · Back close")
      : SE.bar >= 0 ? footKeys("◀▶ choose · OK select · ▲ items · Back done") : footKeys("▲▼◀▶ choose an item · OK edit it · Back done");
    bar.innerHTML = '<div class="se-chips">' + bi.map(function (c, i) { return '<span class="se-chip' + (i === SE.bar && !SE.add ? " on" : "") + '">' + esc(c.label) + "</span>"; }).join("") +
      '</div><div class="se-hint">' + hint + "</div>";
  }

  // The nearest item that way: mostly in that direction, a little to the side.
  function seNearest(dir) {
    var items = seItems(), me = items.filter(function (x) { return x.id === SE.focus; })[0];
    if (!me) return null;
    var cx = function (b) { return (b.l + b.r) / 2; }, cy = function (b) { return (b.t + b.b) / 2; }, best = null, bd = 1e9;
    items.forEach(function (x) {
      if (x.id === me.id) return;
      var dx = cx(x.b) - cx(me.b), dy = cy(x.b) - cy(me.b), along = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
      var side = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
      if (along <= 10) return;
      var d = along + side * 2;
      if (d < bd) { bd = d; best = x.id; }
    });
    return best;
  }

  // Move: up and down its corner's stack, then on to the corner above or below; across to the next corner or the centre.
  function seMove(id, dir) {
    var place = Object.assign({}, LAYOUTS[0][2], PREFS.ssPlace || {}), order = orderOf(), z = place[id];
    var mates = order.filter(function (x) { return place[x] === z; }), at = mates.indexOf(id), to = null, atStart = false;
    if (dir === "up" || dir === "down") {
      var j = at + (dir === "up" ? -1 : 1);
      if (j >= 0 && j < mates.length) {                      // a step within the corner
        order.splice(order.indexOf(id), 1);
        var other = order.indexOf(mates[j]);
        order.splice(dir === "up" ? other : other + 1, 0, id);
        PREFS.ssOrder = order; applyPrefs("ssOrder"); seKeep("ssOrder"); return true;
      }
      to = dir === "up" ? { bl: "tl", br: "tr" }[z] : { tl: "bl", tr: "br" }[z];
      atStart = dir === "down";                              // arriving from above: first in the new corner
    } else {
      var row = z === "tl" || z === "tr" ? ["tl", "c", "tr"] : z === "c" ? null : ["bl", "c", "br"];
      if (!row) to = dir === "left" ? "tl" : "tr";
      else { var k = row.indexOf(z) + (dir === "left" ? -1 : 1); to = row[k] || null; }
    }
    if (!to) return false;
    place[id] = to;
    order.splice(order.indexOf(id), 1);
    var there = order.filter(function (x) { return place[x] === to; });
    if (!there.length) order.push(id);
    else if (atStart) order.splice(order.indexOf(there[0]), 0, id);
    else order.splice(order.indexOf(there[there.length - 1]) + 1, 0, id);
    PREFS.ssPlace = place; PREFS.ssOrder = order;
    applyPrefs("ssPlace"); seKeep("ssPlace"); seKeep("ssOrder");
    return true;
  }

  function seNav(action) {
    var arrow = action === "up" || action === "down" || action === "left" || action === "right";
    if (SE.moving) {
      if (arrow) { if (!seMove(SE.focus, action)) toast("It can't go further that way"); }
      else if (action === "ok" || action === "back") SE.moving = false;
      seDrawSoon(); return;
    }
    if (SE.add) {
      var hid = seHidden();
      if (action === "up" || action === "down") SE.add.i = Math.max(0, Math.min(hid.length - 1, SE.add.i + (action === "up" ? -1 : 1)));
      else if (action === "back") SE.add = null;
      else if (action === "ok" && hid[SE.add.i]) {
        var id = hid[SE.add.i], place = Object.assign({}, LAYOUTS[0][2], PREFS.ssPlace || {});
        place[id] = LAYOUTS[0][2][id] !== "off" ? LAYOUTS[0][2][id] : "c";
        PREFS.ssPlace = place; applyPrefs("ssPlace"); seKeep("ssPlace");
        SE.add = null; SE.bar = -1; SE.focus = id;
        setTimeout(function () { if (SE.on && !seItems().some(function (x) { return x.id === id; })) toast(seName(id) + " is on · it shows once it has something to show"); }, 400);
      }
      seDrawSoon(); return;
    }
    if (SE.pop) {
      var rows = sePopRows(SE.focus), r = rows[SE.pop.i], t = modTune(SE.focus);
      var last = rows.filter(function (x) { return !x.note; }).length - 1;
      if (action === "up" || action === "down") SE.pop.i = Math.max(0, Math.min(last, SE.pop.i + (action === "up" ? -1 : 1)));
      else if (action === "back") SE.pop = null;
      else if (r.id === "size" && (action === "left" || action === "right" || action === "ok")) {
        var s = SIZES.map(function (x) { return x[0]; }).indexOf(t.size);
        if (s < 0) s = 1;
        t.size = SIZES[action === "ok" ? (s + 1) % SIZES.length : Math.max(0, Math.min(SIZES.length - 1, s + (action === "left" ? -1 : 1)))][0];
        setTune(SE.focus, t); seKeep("ssMod");
      } else if (action === "ok" && r.id === "move") { SE.pop = null; SE.moving = true; }
      else if (action === "ok" && r.id === "hide") {
        var pl = Object.assign({}, LAYOUTS[0][2], PREFS.ssPlace || {}), next = seNearest("down") || seNearest("right") || seNearest("up") || seNearest("left");
        pl[SE.focus] = "off"; PREFS.ssPlace = pl; applyPrefs("ssPlace"); seKeep("ssPlace");
        toast(seName(SE.focus) + " is hidden · + Add an item brings it back");
        SE.pop = null; SE.focus = next || ""; if (!next) SE.bar = 0;
      } else if (action === "ok" && r.id === "reset") { setTune(SE.focus, { size: 1, dx: 0, dy: 0 }); seKeep("ssMod"); SE.pop = null; }
      if (SE.pop) SE.pop.i = Math.min(SE.pop.i, sePopRows(SE.focus).length - 1);
      seDrawSoon(); return;
    }
    if (SE.bar >= 0) {
      var bi = seBarItems(), c = bi[SE.bar];
      if (action === "left" || action === "right") SE.bar = Math.max(0, Math.min(bi.length - 1, SE.bar + (action === "left" ? -1 : 1)));
      else if (action === "up") { if (seItems().length) SE.bar = -1; }
      else if (action === "back" || action === "ok" && c.id === "done") { seLeave(); return; }
      else if (action === "ok" && c.id === "add") SE.add = { i: 0 };
      else if (action === "ok" && c.id === "size") { PREFS.ssSize = PREFS.ssSize === "large" ? "normal" : "large"; applyPrefs("ssSize"); seKeep("ssSize"); }
      else if (action === "ok" && c.id === "over") {
        Object.keys(SE.snap).forEach(function (k) { if (SE.snap[k] == null) delete PREFS[k]; else PREFS[k] = JSON.parse(JSON.stringify(SE.snap[k])); });
        applyPrefs("ssPlace"); applyPrefs("ssSize");
        Object.keys(SE.snap).forEach(seKeep); toast("Back to how it was");
      }
      seDrawSoon(); return;
    }
    if (arrow) {
      var n = seNearest(action);
      if (n) SE.focus = n; else if (action === "down") SE.bar = 0;
    } else if (action === "ok" && SE.focus) SE.pop = { i: 0 };
    else if (action === "back") { seLeave(); return; }
    seDrawSoon();
  }
  function seLeave() { backTo("ssLayout"); renderCustom(); }
