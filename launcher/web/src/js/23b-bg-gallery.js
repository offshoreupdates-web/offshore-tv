  // ---- Settings › Backgrounds: its own screen, laid out like the Live TV guide ------------------------------------
  //   Left: the groups (Yours, Featured, Beach photos, the Live video themes, the Photo themes, More).
  //   Right: the highlighted one's name and details with a preview window (a clip plays there, muted, in the TV's own
  //   player; a photo shows in it), and below, the group's collections. OK on a collection lists its clips or photos:
  //   "Change through all" first (it moves on by itself: a fade through black between clips, a cross-fade between
  //   photos), then each one; OK on one keeps that one as your background. Saved at once. Back steps out a level.
  // Nothing is downloaded in bulk: clips stream, and a collection's photos show from their source.
  var BGP = { side: "groups", gi: 0, li: 0, set: null, items: null, ii: 0, wait: 0, rows: null, from: "", pv: { key: "", seq: 0, st: "", timer: 0, tries: 0, start: null } };
  // A picture for each built-in collection (Wikimedia Commons, 480 px): "v:<id>" live, "p:<id>" photos.
  var BG_THUMBS = {};
  // A spread of the best collections, live and still.
  var BG_FEATURED = ["vid:waves", "vid:fire", "vid:aurora", "vid:world", "vid:reef", "vid:snowfall", "cat:space", "vid:seasonal", "time", "cat:aurora"];

  function bgpSized(u, px) { return /^https:\/\/upload\.wikimedia\.org\/.*\/\d+px-/.test(u) ? u.replace(/\/\d+px-/, "/" + px + "px-") : u; }
  function bgpClipThumb(v) {
    if (!v) return "";
    if (v.yt) return "https://i.ytimg.com/vi/" + encodeURIComponent(v.yt) + "/mqdefault.jpg";
    var m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/transcoded\/([0-9a-f])\/([0-9a-f]{2})\/([^\/]+)\//.exec(v.u || "");
    return m ? "https://upload.wikimedia.org/wikipedia/commons/thumb/" + m[1] + "/" + m[2] + "/" + m[3] + "/480px--" + m[3] + ".jpg" : "";
  }
  function bgpThumb(card) {
    var key = (card.kind === "vid" ? "v:" : "p:") + (card.c ? card.c.id : card.bg);
    if (BG_THUMBS[key]) return BG_THUMBS[key];
    if (card.kind === "vid" && card.c) { var l = vidList(card.c.auto ? autoTopic(card.c) : card.c.id); return bgpClipThumb(l && l[0]); }
    if (card.kind === "photo" && !card.nas) {
      var ps = card.c ? catPhotos(card.c.id) : photoList(card.bg === "time" ? period() : card.bg);
      if (ps && ps[0]) return bgpSized(ps[0].u, 480);
    }
    return "";
  }

  function bgpCardVid(c) { return { kind: "vid", c: c, bg: "vid:" + c.id, name: c.name, sub: c.auto ? "Live video · changes by itself" : "Live video" }; }
  function bgpCardCat(c) { return { kind: "photo", c: c, bg: "cat:" + c.id, name: c.name, sub: "Photos" + (c.src && c.src !== "all" ? " · " + srcName({ s: c.src }) : "") }; }
  function bgpCardSet(o) {
    return { kind: "photo", bg: o[0], name: o[0] === "time" ? "Beach · time of day" : "Beach · " + o[1],
             sub: o[0] === "time" ? "Photos · sunrise, day, sunset and night" : "Photos · built in" };
  }
  function bgpCard(bg) {                                  // "vid:x", "cat:x", "nas" or a beach set
    if (bg.indexOf("vid:") === 0) { var vc = vidCatOf(bg.slice(4)); return vc ? bgpCardVid(vc) : null; }
    if (bg.indexOf("cat:") === 0) { var cc = catOf(bg.slice(4)); return cc ? bgpCardCat(cc) : null; }
    if (bg === "nas") return nasReady() && nasInfo().host ? { kind: "photo", nas: true, bg: "nas", name: "Network folder", sub: "Photos · your NAS" } : null;
    var o = PREF_ROWS.filter(function (r) { return r.key === "bg"; })[0].opts.filter(function (x) { return x[0] === bg; })[0];
    return o ? bgpCardSet(o) : null;
  }

  // The groups down the left: [{ name, icon, cards }] with section headings ({ head }) between.
  var BG_ICONS = { "Beaches & tropical": "🏝", "Underwater & sea life": "🐠", "Wildlife & animals": "🦁", "Nature": "🌲", "Weather": "⛅", "Sky & space": "🌌",
    "Cities": "🌃", "Aerial world tour": "🌍", "National parks & wonders": "🏞", "Scenic drives & trains": "🚆", "Sports": "🏟", "Cozy": "🔥",
    "Abstract & art": "🎨", "Holidays & seasons": "🎄", "Beach & ocean": "🌊", "Cities & landmarks": "🏛", "Art & museums": "🖼", "Around 1900 in colour": "📷",
    "Cars & boats": "⛵" };
  function bgpBuild() {
    var out = [], seen = {};
    var add = function (name, icon, cards) { cards = cards.filter(function (c) { return c; }); if (cards.length) out.push({ name: name, icon: icon, cards: cards }); };
    var mine = [bgpCard(PREFS.bg)];                      // what's on now, then what you've made or been sent
    allCats().filter(function (c) { return !c.group; }).forEach(function (c) { mine.push(bgpCardCat(c)); });
    vidCats().filter(function (c) { return vidGroupOf(c) === "Your videos"; }).forEach(function (c) { mine.push(bgpCardVid(c)); });
    if (nasReady() && nasInfo().host) mine.push(bgpCard("nas"));
    mine = mine.filter(function (c) { if (!c || seen[c.bg]) return false; seen[c.bg] = true; return true; });
    add("Yours", "★", mine);
    add("Featured", "✦", BG_FEATURED.map(bgpCard));
    add("Beach photos", "🏖", PREF_ROWS.filter(function (r) { return r.key === "bg"; })[0].opts.map(bgpCardSet));
    out.push({ head: "Live video" });
    VID_GROUPS.forEach(function (g) { add(g, BG_ICONS[g] || "▶", VID_TOPICS.filter(function (c) { return c.group === g; }).map(bgpCardVid)); });
    out.push({ head: "Photos" });
    BG_GROUPS.forEach(function (g) { add(g, BG_ICONS[g] || "▣", BG_TOPICS.filter(function (c) { return c.group === g; }).map(bgpCardCat)); });
    out.push({ head: "More" });
    add("Search & options", "⋯", [{ kind: "more", act: "search", name: "Search photos", sub: "Every free source" },
                 { kind: "more", act: "vidsearch", name: "Search videos", sub: "Wikimedia and NASA" },
                 { kind: "more", act: "ytsearch", name: "YouTube", sub: "Search, or paste a link" },
                 { kind: "more", act: "nas", name: "Network folder", sub: nasReady() ? "Photos from your NAS" : "On the TV" },
                 { kind: "more", act: "options", name: "More options", sub: "How often it changes, quality, sound, storage" }]);
    return out;
  }
  function bgpGroup() { return BGP.rows[BGP.gi] || {}; }
  function bgpRebuild(name) {                             // the groups again (Yours changes), staying on the same group
    BGP.rows = bgpBuild();
    var at = -1;
    BGP.rows.forEach(function (g, i) { if (at < 0 && name != null && g.name === name) at = i; });
    if (at < 0) { at = 0; BGP.li = 0; }
    while (BGP.rows[at] && BGP.rows[at].head) at++;
    BGP.gi = at;
    BGP.li = Math.min(BGP.li, Math.max(0, (bgpGroup().cards || []).length - 1));
  }

  // ---- A collection's own list: "Change through all", then each clip or photo.
  function bgpSetId(set) { return set.kind === "vid" ? (set.c.auto ? autoTopic(set.c) : set.c.id) : set.bg; }
  function bgpOpen(set) {
    BGP.set = set; BGP.items = null; BGP.ii = 0;
    clearInterval(BGP.wait);
    var done = function (list) {
      if (BGP.set !== set || BGP.items) return;           // a later open, or already answered
      BGP.items = list || [];
      if (set.bg === PREFS.bg) {                           // on the one that's on now
        var pin = set.kind === "vid" ? pinnedClip(bgpSetId(set)) : pinnedPhoto(set.bg);
        BGP.ii = pin >= 0 ? Math.min(pin + 1, bgpItems().length - 1) : 0;
      }
      bgGalDraw();
    };
    if (set.kind === "vid") {
      var id = bgpSetId(set), vc = vidCatOf(id);
      if (vidList(id)) done(vidList(id));
      else {
        if (vc && !vc.local) downloadVid(vc, true);        // just the list of clips, to stream
        var until = Date.now() + 30000;
        BGP.wait = setInterval(function () { if (vidList(id) || !vidJobs[id] || Date.now() > until) { clearInterval(BGP.wait); done(vidList(id)); } }, 600);
      }
    } else if (set.nas) done(NASLIST.length ? photoList("nas") : []);
    else if (set.c) catList(set.c).then(done, function () { done([]); });
    else done(photoList(set.bg === "time" ? period() : set.bg));
    bgGalDraw();
  }
  function bgpItems() {
    var set = BGP.set, out = [];
    if (!set || !BGP.items) return out;
    var vid = set.kind === "vid", every = vid ? liveEveryText() : photoEveryText();
    var pin = set.bg === PREFS.bg ? (vid ? pinnedClip(bgpSetId(set)) : pinnedPhoto(set.bg)) : -2;
    if (BGP.items.length > 1 || set.bg === "time") out.push({ all: true, on: pin === -1, it: BGP.items[0],
      name: set.bg === "time" ? "Follow the time of day" : "Change through all " + BGP.items.length,
      sub: set.bg === "time" ? "Sunrise, day, sunset and night photos" : (vid ? "A new clip every " : "A new photo every ") + every + (vid ? ", fading through black" : ", cross-fading") });
    if (set.bg === "time") return out;                    // its photos follow the clock; a beach set keeps one photo
    BGP.items.forEach(function (it, i) {
      out.push({ i: i, it: it, on: pin === i, name: vid ? clipName(it, i) : photoName(it, i),
                 sub: (vid ? "Stays on this clip, looping" : "Stays on this photo") + (it.a ? " · " + it.a : "") });
    });
    return out;
  }

  // ---- The preview window: a clip plays in the TV's player over the box; a photo is shown in it.
  function bgpPvUrl(x) {                                  // what the box shows for a highlighted row: [kind, address]
    if (!x) return null;
    if (BGP.set) {
      var it = x.it; if (!it) return null;
      if (BGP.set.kind === "vid") return ["vid", it.u || "", bgpClipThumb(it)];
      return ["pic", String(it.u).indexOf("nas:") === 0 ? "" : bgpSized(it.u, 960)];
    }
    if (x.kind === "vid") { var l = vidList(x.c.auto ? autoTopic(x.c) : x.c.id), pc = x.bg === PREFS.bg ? Math.max(0, pinnedClip(bgpSetId(x))) : 0;
      return l && l[pc] ? ["vid", l[pc].u || "", bgpClipThumb(l[pc])] : ["pic", bgpThumb(x)]; }
    if (x.kind === "photo") { var th = bgpThumb(x); return ["pic", bgpSized(BG_THUMBS["p:" + (x.c ? x.c.id : "")] || th, 960)]; }
    return null;
  }
  function bgpPvStop() {
    clearTimeout(BGP.pv.timer);
    if (BGP.pv.seq && app && app.liveTvPreviewStop) app.liveTvPreviewStop();
    BGP.pv.seq = 0; BGP.pv.st = "";
  }
  function bgpPvSet(x) {
    var p = bgpPvUrl(x), key = p ? p.join("|") : "";
    if (key === BGP.pv.key) return;
    bgpPvStop(); BGP.pv.key = key; BGP.pv.tries = 0;
    var el = document.getElementById("bgPv");
    if (!p) { el.style.backgroundImage = ""; el.innerHTML = ""; return; }
    var still = p[0] === "vid" ? p[2] : p[1];
    el.style.backgroundImage = still ? "url(" + JSON.stringify(safeImg(still)) + ")" : "";
    el.innerHTML = p[0] === "vid" ? '<i class="lt-pvlive">LIVE</i>' : "";
    // A clip plays after a short pause on it (scrolling past doesn't start the player).
    BGP.pv.start = null;
    if (p[0] === "vid" && p[1] && app && app.bgPreview) {
      BGP.pv.start = function () {
        if (BGP.pv.key !== key || !document.body.classList.contains("bggal")) return;
        var box = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
        var r = String(app.bgPreview(p[1], (box.left - sr.left) / sr.width, (box.top - sr.top) / sr.height, box.width / sr.width, box.height / sr.height) || "");
        if (r.indexOf("ok:") === 0) { BGP.pv.seq = +r.slice(3); BGP.pv.st = "loading"; }
      };
      BGP.pv.timer = setTimeout(BGP.pv.start, 700);
    }
  }
  window.guestBgPreview = function (seq, st) {
    if (seq !== BGP.pv.seq) return;
    BGP.pv.st = st;
    if (st !== "error") return;
    BGP.pv.seq = 0;                                       // the still stays; try again a couple of times
    if (BGP.pv.start && BGP.pv.tries++ < 2) { clearTimeout(BGP.pv.timer); BGP.pv.timer = setTimeout(BGP.pv.start, 4000); }
  };
  function bgpShown() {                                   // back from another app: the app stopped the preview
    if (!document.body.classList.contains("bggal")) return;
    BGP.pv.seq = 0; BGP.pv.key = "-"; bgGalDraw();
  }

  // ---- Showing, drawing and keys.
  function bgGalShow() {
    var on = custOpen && custMode === "bggal", was = document.body.classList.contains("bggal");
    if (on && !was) {
      var back = BGP.rows ? (BGP.rows[BGP.gi] || {}).name : null;   // back from a list it opened: the same place
      endPreview();                                       // that list's full-screen preview: back to what's set
      bgpRebuild(back);
      if (back == null) { BGP.li = 0; BGP.side = "list"; BGP.set = null; }
      document.body.classList.add("bggal");
      document.getElementById("bgpanel").classList.add("open");
      BGP.pv.key = "-";
      bgGalDraw();
    } else if (!on && was) {
      clearInterval(BGP.wait); bgpPvStop(); BGP.pv.key = "";
      if (!custOpen) { BGP.rows = null; BGP.from = ""; BGP.set = null; }   // Settings closed: next time starts fresh
      document.body.classList.remove("bggal");
      document.getElementById("bgpanel").classList.remove("open");
    }
  }

  function bgpNowText() {
    var c = bgpCard(PREFS.bg);
    if (!c) return "";
    var pin = PREFS.bg.indexOf("vid:") === 0 ? pinnedClip(liveTopic()) : pinnedPhoto(PREFS.bg);
    return "Now: <b>" + esc(c.name) + "</b>" + (pin >= 0 ? " · one " + (c.kind === "vid" ? "clip" : "photo") : PREFS.bg === "time" ? "" : " · changing");
  }

  function bgGalDraw() {
    if (!BGP.rows) return;
    document.getElementById("bgSum").innerHTML = bgpNowText();
    // The groups, scrolled so the highlighted one stays in view.
    var gStart = Math.max(0, Math.min(BGP.gi - 5, BGP.rows.length - 12));
    document.getElementById("bgGroups").innerHTML = BGP.rows.slice(gStart, gStart + 12).map(function (g, k) {
      var i = gStart + k;
      if (g.head) return '<div class="lt-h">' + esc(g.head) + "</div>";
      return '<div class="fm-pl' + (BGP.side === "groups" && i === BGP.gi ? " focus" : i === BGP.gi ? " on" : "") + '"><span class="lt-gi">' + esc(g.icon || "") +
             '</span><span class="tx"><span class="t">' + esc(g.name) + "</span><small>" + g.cards.length + "</small></span></div>";
    }).join("");
    var g = bgpGroup(), rows, cur, html = "";
    if (BGP.set) {                                        // a collection's clips or photos
      rows = bgpItems(); cur = rows[BGP.ii];
      document.getElementById("bgPath").innerHTML = '<span class="lt-hn">' + esc(g.name + "  ›  " + BGP.set.name) + "</span>";
      if (!BGP.items) html = '<div class="fm-empty">' + (BGP.set.kind === "vid" ? "Finding clips…" : "Finding photos…") + "</div>";
      else if (!rows.length) html = '<div class="fm-empty">Nothing found just now. Back, and try another collection.</div>';
      else {
        var s = Math.max(0, Math.min(BGP.ii - 3, rows.length - 6));
        html = rows.slice(s, s + 6).map(function (x, k) {
          var th = x.all ? "" : BGP.set.kind === "vid" ? bgpClipThumb(x.it) : String(x.it.u).indexOf("nas:") === 0 ? "" : bgpSized(x.it.u, 240);
          return bgpRowHtml(x, BGP.side === "list" && s + k === BGP.ii, th, x.all ? "↻" : "");
        }).join("");
      }
    } else {                                              // the group's collections
      rows = g.cards || []; cur = rows[BGP.li];
      document.getElementById("bgPath").innerHTML = '<span class="lt-hn">' + esc((g.icon ? g.icon + "  " : "") + (g.name || "")) + "</span>";
      var s2 = Math.max(0, Math.min(BGP.li - 3, rows.length - 6));
      html = rows.slice(s2, s2 + 6).map(function (x, k) {
        x.on = x.bg && x.bg === PREFS.bg;
        return bgpRowHtml(x, BGP.side === "list" && s2 + k === BGP.li, x.kind === "more" ? "" : bgpThumb(x), x.kind === "more" ? "⋯" : "");
      }).join("");
    }
    document.getElementById("bgList").innerHTML = html;
    // The highlighted one, large, beside the preview.
    var info = document.getElementById("bgInfo"), focus = BGP.side === "list" ? cur : null;
    if (focus) info.innerHTML = "<b>" + esc(focus.name) + '</b><span class="lt-time">' + esc(focus.sub || "") + "</span>" +
      (focus.on ? '<span class="bgp-on">✓ Your background</span>' : "") +
      '<span class="lt-desc">' + esc(BGP.set ? (focus.all ? "OK lets it change by itself." : "OK keeps this one as your background.")
        : focus.kind === "more" ? "OK opens." : "OK shows its " + (focus.kind === "vid" ? "clips" : "photos") + ": keep one, or let them change.") + "</span>";
    else info.innerHTML = "<b>" + esc(g.name || "") + '</b><span class="lt-desc">▶ or OK to look through ' + (g.cards ? g.cards.length : 0) + (g.cards && g.cards[0] && g.cards[0].kind === "more" ? " options." : " collections.") + "</span>";
    bgpPvSet(focus && focus.kind !== "more" ? focus : BGP.side === "groups" && g.cards ? g.cards[0] : null);
    document.getElementById("bgFoot").innerHTML = BGP.side === "groups" ? "▲ ▼ choose · ▶ or OK into the list · Back closes"
      : BGP.set ? "▲ ▼ choose · OK sets it · ◀ or Back to the collections" : "▲ ▼ choose · OK opens · ◀ to the groups · Back closes";
  }
  function bgpRowHtml(x, foc, th, glyph) {
    return '<div class="bg-r' + (foc ? " focus" : "") + (x.on ? " on" : "") + '"><span class="bg-th"' +
           (th ? ' style="background-image:url(' + esc(JSON.stringify(safeImg(th))) + ')"' : "") + ">" + (glyph ? "<b>" + esc(glyph) + "</b>" : "") +
           (x.kind === "vid" || (BGP.set && BGP.set.kind === "vid" && !x.all) ? '<i>LIVE</i>' : "") + '</span><span class="bg-tx"><span class="bg-n">' + esc(x.name) +
           '</span><small>' + esc(x.sub || "") + "</small></span>" + (x.on ? '<span class="bg-ok">✓</span>' : "") + "</div>";
  }

  function bgpChoose(x) {
    var set = BGP.set, vid = set.kind === "vid", it = x.all ? null : BGP.items[x.i];
    PREFS.bg = set.bg;
    if (vid) PREFS.vidClip = it ? bgpSetId(set) + "|" + clipKey(it, x.i) : "";
    else PREFS.bgPhoto = it ? photoKey(set.bg, it) : "";
    applyPrefs("bg"); keepBg();
    if (!vid && set.c && !set.c.local && !catSaved(set.c.id) && !bgJobs[set.c.id]) downloadCat(set.c);   // kept on the TV, for when the internet is down
    var gname = bgpGroup().name, li = BGP.li;
    bgpRebuild(gname); if (gname !== "Yours") BGP.li = li;
    toast(x.all ? (set.bg === "time" ? "Follows the time of day" : set.name + ": changes every " + (vid ? liveEveryText() : photoEveryText()))
                : "Your background: " + x.name);
  }

  function bgGalBack() {                                  // to the Settings folder that holds Backgrounds
    var g = groupOf("bg");
    BGP.rows = null; BGP.from = ""; BGP.set = null;
    if (g) { custMode = "g:" + g.id; custRow = Math.max(0, g.keys.indexOf("bg")); }
    else { custMode = "main"; custRow = 0; }
    renderCustom();
  }

  function bgGalNav(action) {
    if (!BGP.rows) { bgGalBack(); return; }
    var g = bgpGroup();
    if (BGP.side === "groups") {
      if (action === "up" || action === "down") {
        var to = BGP.gi, st = action === "up" ? -1 : 1;
        do { to += st; } while (BGP.rows[to] && BGP.rows[to].head);
        if (BGP.rows[to]) { BGP.gi = to; BGP.li = 0; BGP.set = null; }
      }
      else if (action === "right" || action === "ok") BGP.side = "list";
      else if (action === "back") { bgGalBack(); return; }
      bgGalDraw(); return;
    }
    if (BGP.set) {                                        // a collection's clips or photos
      var n = bgpItems().length;
      if (action === "up" && BGP.ii > 0) BGP.ii--;
      else if (action === "down" && BGP.ii < n - 1) BGP.ii++;
      else if (action === "left" || action === "back") { BGP.set = null; clearInterval(BGP.wait); }
      else if (action === "ok") { var x = bgpItems()[BGP.ii]; if (x) bgpChoose(x); }
      bgGalDraw(); return;
    }
    var cards = g.cards || [];
    if (action === "up" && BGP.li > 0) BGP.li--;
    else if (action === "down" && BGP.li < cards.length - 1) BGP.li++;
    else if (action === "left") BGP.side = "groups";
    else if (action === "back") { bgGalBack(); return; }
    else if (action === "ok" && cards[BGP.li]) {
      var c = cards[BGP.li];
      if (c.kind === "more") {                            // the full lists, for searches and settings
        var go = { search: ["bgphotos", "search"], vidsearch: ["bglive", "vidsearch"], ytsearch: ["bglive", "ytsearch"], nas: ["bgphotos", "nas"], options: ["bg", ""] }[c.act];
        custMode = BGP.from = go[0]; vidGroup = ""; custRow = Math.max(0, custRows().map(function (r) { return r.id; }).indexOf(go[1]));
        renderCustom(); return;
      }
      bgpOpen(c); return;
    }
    bgGalDraw();
  }
