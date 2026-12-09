  // ---- Trackers on the home screen: your teams and events, Live now, the lottery ---------------------------------------
  // One set of rows, drawn in the style chosen in Settings > Home screen > Trackers style:
  //   rows    (default) thin lines straight on the photo: yours and the lottery on the left, Live now on the right
  //   widgets frosted cards like the clock panel, one per section
  //   panel   one frosted panel with the sections stacked
  //   pills   one small capsule per thing (no ball rows)
  // Nothing takes turns except Live now, which works like NFL RedZone: one game at a time, the one that matters most
  // right now (a score in the last two minutes, a team in the red zone, overtime, a close game late, runners in scoring
  // position late), else each live game in turn (Settings > Sports & lottery > Live now switches). Lists are ranked
  // (live, then soonest) and capped; what doesn't fit is a quiet "+3 more" line.
  var SPOT = { id: "", at: 0, i: 0 }, spotTimer = 0;
  // How tight the home screen is (fitHome, 24a): 0 everything; 1 two rows per list ("+2 more" says the rest).
  // Text shrinks only after that.
  var TRK_TIGHT = 0, trkTrying = false;
  var TRACK_CAP = { rows: 4, widgets: 3, panel: 3, pills: 4 };

  // How much a live game matters right now (0 = an ordinary moment), and why.
  function moment(g) {
    var now = Date.now(), p = g.league.path || "", a = +g.away.score || 0, h = +g.home.score || 0, gap = Math.abs(a - h), per = g.period || 0;
    var foot = /football/.test(p), bask = /basketball/.test(p), base = g.league.src === "mlb", hock = g.league.src === "nhl", socc = /soccer/.test(p);
    var college = /college/.test(p), ot = /OT|overtime|extra/i.test(g.detail || "") || (foot && per > 4) || (bask && per > (college ? 2 : 4)) || (hock && per > 3) || (base && per > 9);
    var late = foot ? per >= 4 : bask ? per >= (college ? 2 : 4) : hock ? per >= 3 : base ? per >= 7 : socc ? per >= 2 : false;
    var close = foot ? gap <= 8 : bask ? gap <= 6 : base ? gap <= 2 : gap <= 1;
    var m = { pr: 0, why: "" };
    if (g.scoredAt && now - g.scoredAt < 120000 && !bask) m = { pr: 100, why: socc || hock ? "Goal" : base ? "Run scores" : "Score" };   // baskets: too many
    else if (g.sit && g.sit.rz) m = { pr: 80, why: "Red zone" };
    else if (ot) m = { pr: 70, why: "Overtime" };
    else if (base && late && g.sit && g.sit.risp && close) m = { pr: 60, why: "Runners on" };
    else if (late && close) m = { pr: 50, why: "Close game" };
    if (m.pr && g.fav) m.pr += 30;                       // your team's big moment first
    return m;
  }
  // The game Live now shows: a big moment holds the spot at least 20 s; with none, each game in turn.
  function spotlight(live) {
    if (!live.length) return null;
    var now = Date.now(), ranked = live.map(function (g) { return { g: g, m: moment(g) }; });
    var big = ranked.filter(function (x) { return x.m.pr >= 50; }).sort(function (a, b) { return b.m.pr - a.m.pr; });
    var cur = ranked.filter(function (x) { return x.g.id === SPOT.id; })[0], hold = now - SPOT.at < (big.length ? 20000 : (+PREFS.liveCycle || 15) * 1000 - 1000);   // the chosen "switches games" time
    var pick;
    if (big.length) pick = cur && cur.m.pr >= big[0].m.pr && (hold || big.length === 1) ? cur
      : big.filter(function (x) { return x.m.pr === big[0].m.pr; })[(SPOT.i++) % big.filter(function (x) { return x.m.pr === big[0].m.pr; }).length];
    else if (cur && (hold || !+PREFS.liveCycle)) pick = cur;
    else pick = ranked[(SPOT.i++) % ranked.length];
    if (pick.g.id !== SPOT.id) { SPOT.id = pick.g.id; SPOT.at = now; }
    return pick;
  }

  // ---- The rows ------------------------------------------------------------------------------------------------------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function logo(src) { var i = el("img"); i.src = src; i.alt = ""; return i; }
  function leagueMark(l) { var m = el("span", "lg"); if (l && l.logo) m.appendChild(logo(l.logo)); else m.textContent = (l && (l.short || l.name)) || ""; return m; }
  // A team: "★ [logo] PIT  7-4 · 2nd in AFC North  · Tonight 8:20 PM vs HOU" (live: the score and clock).
  // Every row of a list has the same five cells, so a section lines up in columns (a table in the Rows and Panel
  // styles): league mark | logo | name | detail | when. Your eye runs down each column instead of zig-zagging.
  function cells(r, mark, pic, name, detail, when, live) {
    r.appendChild(mark);
    var lo = el("span", "lo"); if (pic) lo.appendChild(logo(pic)); r.appendChild(lo);
    var t = name.nodeType ? name : el("b", "t", name);
    if (live) t.insertBefore(el("span", "dot"), t.firstChild);
    r.appendChild(t);
    r.appendChild(detail && detail.nodeType ? detail : el("span", "d", detail || ""));
    r.appendChild(el("span", "i", when || ""));
    return r;
  }
  // A team: "[NFL] [logo] PIT  8-4 · 1st in AFC North  Mon 8:15 PM @ JAX" (live: the score and clock).
  function teamRow(c) {
    var far = !c.live && (!c.next || c.next.date - Date.now() > 30 * 86400000);
    var rec = [c.record, far ? T("Offseason") : c.standing].filter(Boolean).join(" · "), info;
    if (c.live) info = c.live.away.abbr + " " + c.live.away.score + "–" + c.live.home.score + " " + c.live.home.abbr + " · " + whenText(c.live);
    else {
      var recent = c.last && Date.now() - c.last.date < 20 * 3600000 ? resultText(c.last, c.id) : "";
      info = [recent, c.next ? whenText(c.next) + " " + oppText(c.next, c.id) : c.known ? T("Season over") : T("Checking the schedule…")].filter(Boolean).join(" · ");
    }
    return cells(el("div", "tr" + (c.live ? " on" : "")), leagueMark(c.league), c.logo, c.abbr, el("span", "d rec", rec), info, !!c.live);
  }
  // A fight card: "[UFC]  UFC 335  Oliveira vs. Lopes  Sat 8:00 PM · PPV".
  function cardRow(g) {
    var live = g.state === "in";
    return cells(el("div", "tr" + (live ? " on" : "")), leagueMark(g.league), "", el("b", "t k", g.tag), el("span", "d hi", g.main),
      (live ? T("Live now") : whenText(g)) + (g.ppv ? " · PPV" : ""), live);
  }
  // A game with no favourite in it (no teams picked): "[logo] DET 7–10 ATL [logo] · 3rd 1:32" or "· Today 4:25 PM".
  function gameRow(g) {
    var r = el("div", "tr" + (g.state === "in" ? " on" : ""));
    if (g.state === "in") r.appendChild(el("span", "dot"));
    if (g.away.logo) r.appendChild(logo(g.away.logo));
    r.appendChild(el("b", "t", g.state === "pre" ? g.away.abbr + " @ " + g.home.abbr : g.away.abbr + " " + g.away.score + "–" + g.home.score + " " + g.home.abbr));
    if (g.home.logo) r.appendChild(logo(g.home.logo));
    r.appendChild(el("span", "i", whenText(g)));
    return r;
  }
  // Live now: the spotlight game, then what makes it matter ("RED ZONE · 1st & Goal at CIN 6").
  function spotRows(s) {
    var g = s.g, r = el("div", "tr on spot");
    r.appendChild(el("span", "dot"));
    if (g.away.logo) r.appendChild(logo(g.away.logo));
    var sc = el("b", "t");
    sc.appendChild(document.createTextNode(g.away.abbr + " " + g.away.score));
    sc.appendChild(el("span", "dash", "–"));
    sc.appendChild(document.createTextNode(g.home.score + " " + g.home.abbr));
    r.appendChild(sc);
    if (g.home.logo) r.appendChild(logo(g.home.logo));
    r.appendChild(el("span", "i", whenText(g)));
    var sub = el("div", "tr sub");
    if (s.m.why) sub.appendChild(el("span", "badge" + (s.m.pr >= 80 ? " hot" : ""), T(s.m.why)));
    var said = g.sit && g.sit.dd ? g.sit.dd : (g.league.short || g.league.name);
    sub.appendChild(el("span", "d", said));
    return [r, sub];
  }
  // A lottery game: "Powerball  (3)(8)(36)(38)(44)(7) 2x  $110M Mon".
  function lottoRow(x) {
    var r = el("div", "tr lot");
    r.appendChild(el("span", "t n", x.name));
    var b = el("span", "balls");
    x.white.forEach(function (n) { b.appendChild(el("i", "ball", n)); });
    if (x.special != null) b.appendChild(el("i", "ball " + x.ball, x.special));
    if (x.mult) b.appendChild(el("small", "", x.mult + "x"));
    r.appendChild(b);
    r.appendChild(el("span", "i", x.tail + (x.note ? " · " + x.note : "")));
    return r;
  }
  function section(id, title, rows, more) {
    var s = el("div", "sec " + id);
    s.appendChild(el("div", "sh", title));
    rows.forEach(function (r) { s.appendChild(r); });
    if (more > 0) s.appendChild(el("div", "tr more", "+" + more + " " + T("more")));
    return s;
  }

  function renderScores() {
    var off = PREFS.sports === "off", style = TRACK_CAP[PREFS.trackStyle] ? PREFS.trackStyle : "rows", cap = TRACK_CAP[style];
    if (TRK_TIGHT >= 1) cap = Math.min(cap, 2);
    var now = Date.now();
    // Yours: teams and fight cards, most pressing first (live, then soonest; the offseason last).
    var soon = function (y) { var g = y.team ? y.team.live || y.team.next : y; return (y.team ? y.team.live : y.state === "in") ? 0 : g ? Math.max(1, g.date - now) : 9e15; };
    var order = function (c) { return PREFS.teams.indexOf(c.league.id + ":" + c.id); };
    var mine = off ? [] : teamCards().sort(function (a, b) { return order(a) - order(b); }).map(function (c) { return { team: c }; })
      .concat(cards().sort(function (a, b) { return soon(a) - soon(b); }));          // your teams as you saved them, then fight cards
    var evs = eventItems().sort(function (a, b) { return a.date - b.date; });       // your events (14d), under the lottery
    // Live now: other live games (Settings > Sports scores > On + all live games), or every live game with no teams
    // picked; your own team's live game is in your list already. With no teams picked, the day's games fill in.
    var noFav = !myTeams().length;
    var live = off ? [] : GAMES.filter(function (g) { return g.kind !== "card" && g.state === "in" && (noFav || (PREFS.sports === "all" && !g.fav)); });
    var today = off || !noFav ? [] : pickGames().filter(function (g) { return g.state !== "in"; });
    var lot = lottoRows();
    clearTimeout(spotTimer);
    var spot = spotlight(live);
    if (live.length > 1) spotTimer = setTimeout(renderScores, (+PREFS.liveCycle || 15) * 1000);

    var realEl = document.getElementById("scores"), realMirror = document.getElementById("mScores");
    var box = el("div", "trk st-" + style), colA = el("div", "col a"), colB = el("div", "col b"), mirror = el("div");
    if (mine.length) {
      colA.appendChild(section("mine", T(myTeams().length ? "Your teams" : "Coming up"), [].concat.apply([], mine.slice(0, cap).map(function (y) { return y.team ? [teamRow(y.team)] : y.event ? eventRows(y) : [cardRow(y)]; })), mine.length - cap));
      mirror.appendChild(el("div", "mh", T("Your teams")));
      mine.slice(0, cap).forEach(function (y) {
        var t = y.team ? [y.team.abbr, y.team.record, y.team.live ? whenText(y.team.live) : y.team.next ? whenText(y.team.next) + " " + oppText(y.team.next, y.team.id) : ""].filter(Boolean).join(" · ")
                       : y.tag + ": " + y.main + " · " + (y.state === "in" ? T("Live now") : whenText(y));
        mirror.appendChild(el("div", "msc", t));
      });
    }
    if (today.length) colA.appendChild(section("mine", T("Today"), today.slice(0, cap).map(gameRow), today.length - cap));
    if (lot.length) {
      colA.appendChild(section("lotto", T("Lottery"), lot.slice(0, cap).map(lottoRow), lot.length - cap));
      mirror.appendChild(el("div", "mh", T("Lottery")));
      lot.slice(0, cap).forEach(function (x) { mirror.appendChild(el("div", "msc", x.text)); });
    }
    if (evs.length) {
      colA.appendChild(section("events", T("Events"), [].concat.apply([], evs.slice(0, cap).map(eventRows)), evs.length - cap));
      mirror.appendChild(el("div", "mh", T("Events")));
      evs.slice(0, cap).forEach(function (x) { mirror.appendChild(el("div", "msc", eventText(x))); });
    }
    if (spot) {
      var leagues = {}; live.forEach(function (g) { leagues[g.league.short || g.league.name] = 1; });
      var title = T("Live now") + " · " + live.length + " " + (live.length === 1 ? T("game") : T("games")) + (Object.keys(leagues).length === 1 ? " · " + Object.keys(leagues)[0] : "");
      colB.insertBefore(section("live", title, spotRows(spot), 0), colB.firstChild);   // Live now first in its column
      mirror.appendChild(el("div", "mh", T("Live now")));
      mirror.appendChild(el("div", "msc", spot.g.away.abbr + " " + spot.g.away.score + " – " + spot.g.home.score + " " + spot.g.home.abbr + " · " + whenText(spot.g) + (spot.m.why ? " · " + T(spot.m.why) : "")));
    }
    if (!colA.children.length && !colB.children.length && !off) {   // sports is on: say why nothing is showing instead of hiding
      colA.appendChild(section("mine", T("Sports"), [el("div", "tr", scoresFailed ? T("Scores unavailable right now") : !PREFS.leagues.length ? T("Choose leagues in Settings")
        : myTeams().length ? T("Looking up your teams…") : T("No games in the next 7 days"))], 0));
    }
    if (colA.children.length) box.appendChild(colA);
    if (colB.children.length) box.appendChild(colB);
    var on = box.children.length > 0;
    var same = realEl.classList.contains("on") === on && realEl.firstChild && box.outerHTML === realEl.firstChild.outerHTML && mirror.innerHTML === realMirror.innerHTML;
    if (same) return;
    var oldSpot = realEl.querySelector(".sec.live .spot"), changedSpot = spot && !(oldSpot && oldSpot.outerHTML === colB.querySelector(".spot").outerHTML);
    if (changedSpot && !trkTrying && colB.querySelector(".sec.live")) colB.querySelector(".sec.live").classList.add("fresh");   // fades in a new game
    realEl.innerHTML = ""; realEl.appendChild(box);
    realMirror.innerHTML = mirror.innerHTML;
    realEl.classList.toggle("on", on);
    if (trkTrying) { fitTrackers(); return; }        // fitHome is trying sizes: it fits the rest itself
    applyTop();
    fitTrackers();
  }
  // The trackers span the room beside the clock panel, so Live now sits against it (rows and widgets).
  function fitTrackers() {
    var s = document.getElementById("scores");
    if (!s.offsetWidth || typeof onStage !== "function") return;
    var clock = document.querySelector("#ui .clock"), cb = PREFS.homeClock !== "hide" && clock && clock.offsetWidth ? onStage(clock) : null;
    var rb = onStage(s), right = document.body.classList.contains("info-right");
    var avail = right ? rb.r - (cb && cb.r < 1000 ? cb.r + 60 : 100) : (cb && cb.l > 900 ? cb.l - 60 : 1820) - rb.l;
    var k = onStage(s).h / (s.offsetHeight || 1) || 1;
    s.style.width = Math.max(300, Math.round(avail / k)) + "px";
  }
