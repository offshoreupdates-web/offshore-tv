  // ---- Sports scores (Settings > Sports scores, Leagues, Favorite teams) ---------------------------------
  // Sources: the leagues' own official feeds where they exist (MLB Stats API, NHL API); ESPN's public scoreboard, a
  // league broadcast partner, for NFL, NBA, college and soccer (labelled as ESPN in Settings > Leagues). Today's games
  // come from each scoreboard; your teams' next games from their schedules (looked up every 30 min). Your teams first:
  // live, then upcoming (7 days), then finals from the last 20 h; "My teams + live games" adds other live games. Up to
  // three, in a row under the beach conditions (or at the top when those are off). Notices when your team's game
  // starts and ends. Refresh: 1 min while anything is live, else 10 min.
  // A to Z. UFC is an event (fight card), not teams: its cards show whenever it's on; numbered events are PPV.
  var LEAGUES = [
    { id: "cbb", logo: "https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png", name: "College Basketball", short: "NCAAB", src: "espn", path: "basketball/mens-college-basketball", q: "?groups=50" },
    { id: "cfb", logo: "https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png", name: "College Football", short: "NCAAF", src: "espn", path: "football/college-football", q: "?groups=80" },
    { id: "mlb", logo: "https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png", name: "MLB", src: "mlb" },
    { id: "mls", logo: "https://a.espncdn.com/i/teamlogos/leagues/500/mls.png", name: "MLS", src: "espn", path: "soccer/usa.1" },
    { id: "nba", logo: "https://a.espncdn.com/i/teamlogos/leagues/500/nba.png", name: "NBA", src: "espn", path: "basketball/nba" },
    { id: "nfl", logo: "https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png", name: "NFL", src: "espn", path: "football/nfl" },
    { id: "nhl", logo: "https://a.espncdn.com/i/teamlogos/leagues/500/nhl.png", name: "NHL", src: "nhl" },
    { id: "epl", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/23.png", name: "Premier League", short: "EPL", src: "espn", path: "soccer/eng.1" },
    { id: "ufc", logo: "https://a.espncdn.com/i/teamlogos/leagues/500/ufc.png", name: "UFC (incl. PPV)", short: "UFC", src: "espn", path: "mma/ufc", event: true }
  ];
  // League logos (ESPN's images; the NCAA's for college) lead each row in Your teams.
  var SRC_NAME = { espn: "ESPN", mlb: "MLB official", nhl: "NHL official" };
  var TEAMS = {}, GAMES = [], gameState = {}, scoresTimer = 0, scoresFirst = true, favNext = {}, favNextAt = 0, favNextKey = "", scoresFailed = false;
  // favKnown: favourite teams whose schedule was read (only then can a card say "Season over"). scoresBusy: a refresh is
  // under way (so coming back to the home screen doesn't start a second one); scoresAt: when the last one finished.
  var favKnown = {}, scoresBusy = 0, scoresAt = 0, scoresGen = 0;
  function leagueOf(id) { for (var i = 0; i < LEAGUES.length; i++) if (LEAGUES[i].id === id) return LEAGUES[i]; return null; }
  function isFav(lg, teamId) { return PREFS.teams.indexOf(lg + ":" + teamId) >= 0; }
  function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }

  // Team lists for the picker, cached on the TV for 30 days. ESPN's list comes through the app (not page-readable).
  function loadTeams() {
    PREFS.leagues.forEach(function (lg) {
      if (TEAMS[lg] || (leagueOf(lg) || {}).event) return;
      var c = load("teams2:" + lg);                      // "teams2": lists from before 2.16 may use other ids
      if (c && Date.now() - c.t < 30 * 86400000 && c.list.length) { TEAMS[lg] = c.list; return; }
      if (lg === "mlb") {
        fetch("https://statsapi.mlb.com/api/v1/teams?sportId=1").then(function (r) { return r.json(); }).then(function (j) {
          guestTeams(lg, j.teams.map(function (t) { return { id: String(t.id), abbr: t.abbreviation, name: t.name, logo: "https://www.mlbstatic.com/team-logos/" + t.id + ".svg" }; }));
        }).catch(function () { guestTeams(lg, []); });
      } else if (lg === "nhl") {
        getJson("https://api-web.nhle.com/v1/standings/now").then(function (j) {
          guestTeams(lg, j.standings.map(function (t) { return { id: t.teamAbbrev.default, abbr: t.teamAbbrev.default, name: t.teamName.default, logo: t.teamLogo }; }));
        }).catch(function () { guestTeams(lg, []); });
      } else if (app && app.fetchTeams) app.fetchTeams(lg);
      else teamsFromScoreboard(lg);                      // computer preview: teams in the current scoreboard
    });
  }
  window.guestTeams = function (lg, list) {
    list.sort(function (a, b) { return a.name.localeCompare(b.name); });
    TEAMS[lg] = list;
    if (list.length) save("teams2:" + lg,{ t: Date.now(), list: list });
    if (custOpen) renderCustom();
    renderScores();
  };
  function teamsFromScoreboard(lg) {
    var l = leagueOf(lg);
    fetch("https://site.api.espn.com/apis/site/v2/sports/" + l.path + "/scoreboard" + (l.q || "")).then(function (r) { return r.json(); }).then(function (j) {
      var seen = {}, list = [];
      (j.events || []).forEach(function (e) { e.competitions[0].competitors.forEach(function (c) {
        if (!seen[c.team.id]) { seen[c.team.id] = 1; list.push({ id: c.team.id, abbr: c.team.abbreviation, name: c.team.displayName, logo: c.team.logo }); }
      }); });
      guestTeams(lg, list);
    }).catch(function () { guestTeams(lg, []); });
  }

  function scores() {
    clearTimeout(scoresTimer);
    if (PREFS.sports === "off" || !PREFS.leagues.length) { GAMES = []; renderScores(); scoresTimer = setTimeout(scores, 600000); return; }
    var leagues = PREFS.leagues.map(leagueOf).filter(function (l) { return l; });
    if (PREFS.teams.length) loadTeams();                  // names and logos for the team cards (cached 30 days)
    var favKey = PREFS.leagues.join() + "|" + PREFS.teams.join();     // new teams: look them up now, not in 30 min
    var refreshFav = Date.now() - favNextAt > 30 * 60000 || favKey !== favNextKey;
    favNextKey = favKey;
    scoresBusy = Date.now();
    var gen = ++scoresGen;                                // a newer check (a team just starred) wins over a slower older one
    Promise.all(leagues.map(function (l) {
      return Promise.all([todaysGames(l).catch(function () { return null; }), refreshFav ? nextGames(l).catch(function () { return []; }) : null]);
    })).then(function (res) {
      if (gen !== scoresGen) return;
      scoresBusy = 0; scoresAt = Date.now();
      if (res.every(function (r) { return r[0] === null; })) {                     // offline: keep old
        console.info("sports: couldn't reach the score sources");
        scoresFailed = true; renderScores();
        scoresTimer = setTimeout(scores, 120000);
        if (app && app.sportsWatch) app.sportsWatch(PREFS.scoreAlerts === "watching" && myTeams().length ? 120000 : 0);
        return;
      }
      scoresFailed = false;
      // A team whose schedule couldn't be read this time keeps the games found last time (and is tried again in 5 min),
      // so one failed lookup can't blank its card.
      if (refreshFav) {
        var old = favNext, missed = false;
        favNext = {}; favNextAt = Date.now();
        res.forEach(function (r, i) { (r[1] || []).forEach(function (t) {
          var key = leagues[i].id + ":" + t.team;
          if (t.games) { favKnown[key] = true; t.games.forEach(function (g) { favNext[g.id] = g; }); return; }
          missed = true;
          Object.keys(old).forEach(function (id) {
            var g = old[id];
            if (g.league.id === leagues[i].id && (g.away.id === t.team || g.home.id === t.team)) favNext[id] = g;
          });
        }); });
        if (missed) favNextAt = Date.now() - 25 * 60000;
      }
      var byId = {};
      Object.keys(favNext).forEach(function (id) { byId[id] = favNext[id]; });
      res.forEach(function (r) { (r[0] || []).forEach(function (g) { byId[g.id] = g; }); });   // today's scoreboard wins (fresher)
      GAMES = Object.keys(byId).map(function (id) { return byId[id]; });
      markScores();
      gameNotices();
      renderScores();
      console.info("sports: " + PREFS.sports + ", leagues " + PREFS.leagues.join("/") + ", teams " + PREFS.teams.length +
        ", games found " + GAMES.length + ", shown " + shownCount());   // appears in the TV's log (tag Offshore)
      var live = GAMES.some(function (g) { return g.state === "in"; });
      scoresTimer = setTimeout(scores, live ? 30000 : 600000);      // live: every 30 s, for the spotlight
      sportsWatchNext();
    }).catch(function (e) {                               // a drawing error mustn't stop the scores for good
      if (gen !== scoresGen) return;
      scoresBusy = 0; console.warn("sports:", e); clearTimeout(scoresTimer); scoresTimer = setTimeout(scores, 120000);
      if (app && app.sportsWatch) app.sportsWatch(PREFS.scoreAlerts === "watching" ? 120000 : 0);
    });
  }
  function game(l, id, state, detail, date, away, home) {
    away.fav = isFav(l.id, away.id); home.fav = isFav(l.id, home.id);
    return { id: l.id + ":" + id, league: l, state: state, detail: detail, date: date, away: away, home: home, fav: away.fav || home.fav };
  }
  function todaysGames(l) {
    if (l.src === "mlb") {
      return fetch("https://statsapi.mlb.com/api/v1/schedule?sportId=1&hydrate=team,linescore&date=" + ymd(new Date()))
        .then(function (r) { return r.json(); }).then(function (j) { return [].concat.apply([], (j.dates || []).map(function (d) { return d.games.map(function (g) { return mlbGame(l, g); }); })); });
    }
    if (l.src === "nhl") {
      return getJson("https://api-web.nhle.com/v1/score/now").then(function (j) { return (j.games || []).map(function (g) { return nhlGame(l, g); }); });
    }
    if (l.event) {                                       // UFC: this week's card plus the next card from the calendar
      return fetch("https://site.api.espn.com/apis/site/v2/sports/" + l.path + "/scoreboard").then(function (r) { return r.json(); }).then(function (j) {
        var cards = (j.events || []).map(function (e) { return fightCard(l, e.id, e.name, e.status.type.state, e.status.type.shortDetail, new Date(e.date).getTime()); });
        var cal = ((j.leagues || [])[0] || {}).calendar || [];
        cal.filter(function (c) { return new Date(c.startDate).getTime() > Date.now() && !cards.some(function (k) { return k.title === c.label; }); })
          .slice(0, 1).forEach(function (c) { cards.push(fightCard(l, "cal" + c.startDate, c.label, "pre", "", new Date(c.startDate).getTime())); });
        return cards;
      });
    }
    return fetch("https://site.api.espn.com/apis/site/v2/sports/" + l.path + "/scoreboard" + (l.q || ""))
      .then(function (r) { return r.json(); }).then(function (j) { return (j.events || []).map(function (e) { return espnGame(l, e); }); });
  }
  // "UFC 334: Gane vs. Hokit" -> tag "UFC 334" (numbered = pay-per-view), main event "Gane vs. Hokit".
  function fightCard(l, id, name, state, detail, date) {
    var m = /^([^:]+):\s*(.+)$/.exec(name || "");
    var tag = m ? m[1].trim() : "UFC", main = m ? m[2].trim() : name;
    return { id: l.id + ":" + id, league: l, kind: "card", tag: tag, main: main, title: name, ppv: /^UFC \d+$/.test(tag),
             state: state, detail: detail, date: date, fav: true };
  }
  // Each favourite team's season schedule, trimmed to what its card shows: a game in progress, the last result and the
  // next game. Also the team's record and standing (TEAMINFO), from the same official / ESPN sources.
  var TEAMINFO = {};
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"); }
  function nextGames(l) {
    var mine = PREFS.teams.filter(function (t) { return t.indexOf(l.id + ":") === 0; }).map(function (t) { return t.slice(l.id.length + 1); });
    if (!mine.length || l.event) return Promise.resolve([]);
    var trim = function (list) {
      var post = list.filter(function (g) { return g.state === "post"; }).sort(function (a, b) { return b.date - a.date; }).slice(0, 1);
      var pre = list.filter(function (g) { return g.state === "pre" && g.date > Date.now() - 3 * 3600000; }).sort(function (a, b) { return a.date - b.date; }).slice(0, 1);
      return list.filter(function (g) { return g.state === "in"; }).concat(post, pre);
    };
    var standings = l.src === "mlb" ? mlbStandings() : l.src !== "nhl" ? Promise.resolve() : getJson("https://api-web.nhle.com/v1/standings/now").then(function (j) {
      j.standings.forEach(function (t) {
        TEAMINFO["nhl:" + t.teamAbbrev.default] = { record: t.wins + "-" + t.losses + "-" + t.otLosses, standing: ordinal(t.divisionSequence) + " in " + t.divisionName };
      });
    }).catch(function () {});
    return standings.then(function () { return Promise.all(mine.map(function (team) { return teamGames(team).then(function (games) { return { team: team, games: games }; },
      function () { return { team: team, games: null }; }); })); });   // games null: couldn't be read this time
    function teamGames(team) {
      if (l.src === "mlb") return mlbTeam(l, team, trim);
      if (l.src === "nhl") {
        return getJson("https://api-web.nhle.com/v1/club-schedule-season/" + team + "/now").then(function (j) { return trim((j.games || []).map(function (g) { return nhlGame(l, g); })); });
      }
      return getJson("https://site.api.espn.com/apis/site/v2/sports/" + l.path + "/teams/" + team + "/schedule").then(function (j) {
        var t = j.team || {};
        TEAMINFO[l.id + ":" + team] = { abbr: t.abbreviation, name: t.displayName, logo: t.logo, record: t.recordSummary || "", standing: t.standingSummary || "" };
        return trim((j.events || []).map(function (e) { return espnGame(l, e); }));
      });
    }
  }
  // MLB (official Stats API). The last 10 days and next 30 in one look (the feed is heavy in season). Out of season,
  // when that finds nothing: the last game of the season just played and the first one of the next (spring training
  // included), each a small separate look. Record and division place come from the standings (mlbStandings).
  var MLB_DIV = { 200: "AL West", 201: "AL East", 202: "AL Central", 203: "NL West", 204: "NL East", 205: "NL Central" };
  var MLB_FIELDS = "&fields=dates,games,gamePk,gameDate,status,abstractGameState,detailedState,teams,away,home,team,id,abbreviation,score,linescore,currentInningOrdinal,inningState";
  function mlbSchedule(q) {
    return fetch("https://statsapi.mlb.com/api/v1/schedule?sportId=1&hydrate=team,linescore" + q + MLB_FIELDS).then(function (r) { return r.json(); })
      .then(function (j) { return [].concat.apply([], (j.dates || []).map(function (d) { return d.games; })); });
  }
  function mlbTeam(l, team, trim) {
    var from = new Date(), end = new Date(); from.setDate(from.getDate() - 10); end.setDate(end.getDate() + 30);
    return mlbSchedule("&teamId=" + team + "&startDate=" + ymd(from) + "&endDate=" + ymd(end)).then(function (raw) {
      var games = raw.map(function (g) { return mlbGame(l, g); }), extra = [];
      if (!games.some(function (g) { return g.state === "post"; })) {         // offseason: the last game of the season
        var y = new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0);
        extra.push(mlbSchedule("&teamId=" + team + "&season=" + y + "&gameType=R,F,D,L,W").then(function (all) {
          var done = all.filter(function (g) { return g.status.abstractGameState === "Final"; }).pop();
          return done ? [mlbGame(l, done)] : [];
        }));
      }
      if (!games.some(function (g) { return g.state === "pre"; })) {          // and the first game of the next one
        var later = new Date(); later.setDate(later.getDate() + 160);
        extra.push(mlbSchedule("&teamId=" + team + "&gameType=S,R&startDate=" + ymd(new Date()) + "&endDate=" + ymd(later)).then(function (all) {
          return all.slice(0, 1).map(function (g) { return mlbGame(l, g); });
        }));
      }
      return Promise.all(extra).then(function (more) { return trim(games.concat.apply(games, more)); });
    });
  }
  // Records and division places for every team, once per look: this year's standings, or last year's before a
  // new season has started (every team still 0-0).
  function mlbStandings() {
    var get = function (y) {
      return fetch("https://statsapi.mlb.com/api/v1/standings?leagueId=103,104&standingsTypes=regularSeason&season=" + y +
        "&fields=records,division,id,teamRecords,team,wins,losses,divisionRank").then(function (r) { return r.json(); });
    };
    var put = function (j) {
      var any = false;
      (j.records || []).forEach(function (r) { (r.teamRecords || []).forEach(function (t) {
        if (t.wins + t.losses > 0) any = true;
        TEAMINFO["mlb:" + t.team.id] = { record: t.wins + "-" + t.losses, standing: MLB_DIV[(r.division || {}).id] ? ordinal(+t.divisionRank) + " in " + MLB_DIV[r.division.id] : "" };
      }); });
      return any;
    };
    var y = new Date().getFullYear();
    return get(y).then(function (j) { if (!put(j)) return get(y - 1).then(put); }).catch(function () {});
  }
  function espnGame(l, e) {                            // scoreboard events and team-schedule events differ slightly
    var c = e.competitions[0], st = (e.status || c.status).type;
    var side = function (ha) {
      var t = c.competitors.filter(function (x) { return x.homeAway === ha; })[0] || c.competitors[ha === "home" ? 0 : 1];
      var score = t.score && typeof t.score === "object" ? t.score.displayValue : t.score;
      return { id: String(t.team.id), abbr: t.team.abbreviation, logo: t.team.logo || (t.team.logos && t.team.logos[0] && t.team.logos[0].href), score: score,
               short: t.team.shortDisplayName || t.team.name || "", color: /^[0-9a-f]{6}$/i.test(t.team.color || "") ? t.team.color : "" };
    };
    var g = game(l, e.id, st.state, st.shortDetail, new Date(e.date).getTime(), side("away"), side("home"));
    var s = c.situation || {};
    g.period = (e.status || c.status || {}).period || 0;
    // Football's live situation (RedZone-style spotlight, 14c): red zone, down and distance, who has the ball.
    if (st.state === "in") g.sit = { rz: !!s.isRedZone, dd: s.downDistanceText || "", poss: s.possession ? String(s.possession) : "" };
    return g;
  }
  function mlbGame(l, g) {
    var s = g.status.abstractGameState, ls = g.linescore || {};
    var state = s === "Live" ? "in" : s === "Final" ? "post" : "pre";
    var detail = state === "in" ? (ls.inningState || "") + " " + (ls.currentInningOrdinal || "") : g.status.detailedState;
    var side = function (t) { return { id: String(t.team.id), abbr: t.team.abbreviation, logo: "https://www.mlbstatic.com/team-logos/" + t.team.id + ".svg", score: t.score, short: t.team.teamName || "" }; };
    var out = game(l, g.gamePk, state, detail.trim(), new Date(g.gameDate).getTime(), side(g.teams.away), side(g.teams.home)), off = ls.offense || {};
    out.period = ls.currentInning || 0;
    if (state === "in") out.sit = { risp: !!(off.second || off.third), outs: ls.outs };   // runners in scoring position
    return out;
  }
  function nhlGame(l, g) {
    var s = g.gameState, state = s === "LIVE" || s === "CRIT" ? "in" : s === "FINAL" || s === "OFF" ? "post" : "pre";
    var pd = g.periodDescriptor || {}, clock = g.clock || {};
    var per = pd.periodType === "OT" ? "OT" : pd.periodType === "SO" ? "SO" : "P" + (pd.number || "");
    var detail = state === "in" ? (clock.inIntermission ? "Int " : "") + per + " " + (clock.timeRemaining || "") : "";
    var side = function (t) { return { id: t.abbrev, abbr: t.abbrev, logo: t.logo, score: t.score, short: (t.commonName || t.name || {}).default || "" }; };
    var out = game(l, g.id, state, detail.trim(), new Date(g.startTimeUTC).getTime(), side(g.awayTeam), side(g.homeTeam));
    out.period = pd.periodType === "OT" || pd.periodType === "SO" ? 4 : pd.number || 0;
    return out;
  }
  // One card per favourite team: record and standing, then the
  // live score during a game, otherwise the last result and the next game, whenever it is. Live teams first.
  function myTeams() {
    return PREFS.teams.filter(function (k) {
      var lg = k.split(":")[0], l = leagueOf(lg), id = k.slice(lg.length + 1);
      if (!l || l.event || PREFS.leagues.indexOf(lg) < 0) return false;
      // A team saved from an older team list (another id scheme) isn't in today's list: leave it out.
      return !(TEAMS[lg] && TEAMS[lg].length) || TEAMS[lg].some(function (t) { return t.id === id; });
    });
  }
  function teamCards() {
    var now = Date.now();
    return myTeams().map(function (key) {
      var lg = key.split(":")[0], id = key.slice(lg.length + 1);
      var mine = GAMES.filter(function (g) { return g.league.id === lg && g.kind !== "card" && (g.away.id === id || g.home.id === id); });
      var pick = function (st, newest) {
        return mine.filter(function (g) { return g.state === st && (st !== "pre" || g.date > now - 3 * 3600000); })
          .sort(function (a, b) { return newest ? b.date - a.date : a.date - b.date; })[0];
      };
      var info = TEAMINFO[key] || {}, listed = (TEAMS[lg] || []).filter(function (t) { return t.id === id; })[0] || {};
      var side = mine.length ? (mine[0].away.id === id ? mine[0].away : mine[0].home) : {};
      return { league: leagueOf(lg), id: id, abbr: info.abbr || listed.abbr || side.abbr || id, logo: info.logo || listed.logo || side.logo,
               record: info.record || "", standing: info.standing || "", known: !!favKnown[key], live: pick("in"), last: pick("post", true), next: pick("pre") };
    }).sort(function (a, b) {
      return (a.live ? 0 : 1) - (b.live ? 0 : 1) || ((a.next || {}).date || 9e15) - ((b.next || {}).date || 9e15);
    });
  }
  function cards() { return GAMES.filter(function (g) { return g.kind === "card" && g.state !== "post" && g.date - Date.now() < 14 * 86400000; }); }
  // No favourite teams in the chosen leagues: those leagues' games instead (live, soonest, latest finals).
  function pickGames() {
    var now = Date.now(), rank = { "in": 0, pre: 1, post: 2 };
    var all = GAMES.filter(function (g) {
      return g.kind !== "card" && (g.state === "in" || (g.state === "pre" && g.date - now < 7 * 86400000) || (g.state === "post" && now - g.date < 20 * 3600000));
    }).sort(function (a, b) { return rank[a.state] - rank[b.state] || (a.state === "post" ? b.date - a.date : a.date - b.date); });
    var live = all.filter(function (g) { return g.state === "in"; });   // every live game (they take turns), then the soonest and latest
    return live.concat(all.slice(live.length, live.length + Math.max(0, 3 - live.length)));
  }
  function whenText(g) {
    if (g.state === "in") return g.detail;
    if (g.state === "post") return "Final";
    var d = new Date(g.date), today = new Date().toDateString() === d.toDateString(), far = g.date - Date.now() > 6 * 86400000;
    return (today ? T("Today") : dayText(d, far ? { month: "short", day: "numeric" } : { weekday: "short" })) + " " + hm(g.date);
  }
  // "W 27–20 vs ATL" / "L 3–5 @ NYY", from the favourite team's side.
  function resultText(g, id) {
    var us = g.away.id === id ? g.away : g.home, them = us === g.away ? g.home : g.away, a = +us.score, b = +them.score;
    var tie = /^soccer/.test(g.league.path || "") ? "D " : "T ";
    return (a > b ? "W " : a < b ? "L " : tie) + a + "–" + b + " " + oppText(g, id);
  }
  function oppText(g, id) { return g.home.id === id ? "vs " + g.away.abbr : "@ " + g.home.abbr; }
  function shownCount() { return PREFS.sports === "off" ? 0 : myTeams().length ? Math.min(3, teamCards().length + cards().length) : Math.min(3, pickGames().length + cards().length); }
  // Back on the home screen after an app: scores older than 2 minutes are refreshed now, not at the next turn of the
  // timer (which was frozen while the app was on screen, Home.java), so a card never sits on old news.
  function sportsShown() {
    if (PREFS.sports === "off" || Date.now() - scoresAt < 120000 || (scoresBusy && Date.now() - scoresBusy < 90000)) return;
    scores();
  }
  // When a live game's score changes, the game remembers when and who scored (the spotlight shows it first, 14c).
  var lastScore = {};
  function markScores() {
    var now = Date.now(), seen = {};
    GAMES.forEach(function (g) {
      if (g.kind === "card" || g.state !== "in") return;
      var a = +g.away.score || 0, h = +g.home.score || 0, was = lastScore[g.id];
      seen[g.id] = true;
      var hoops = /^basketball\//.test(g.league.path || "");
      if (was && hoops && (g.period || 0) > (was.p || 0) && was.p) {   // basketball: the score at the end of each quarter or half
        was.p = g.period;
        if (g.away.fav || g.home.fav) scoreAlert(g, "", "period");
      }
      if (was && (a > was.a || h > was.h)) {
        var upA = a > (was.ma || was.a), upH = h > (was.mh || was.h);   // above the most seen: a correction back up isn't news
        var leadWas = was.a - was.h;
        lastScore[g.id] = { a: a, h: h, at: now, by: a > was.a ? "away" : "home", ma: Math.max(a, was.ma || was.a), mh: Math.max(h, was.mh || was.h), p: g.period || was.p || 0 };
        if (hoops) {                                     // basketball scores every minute: only when your team takes the lead
          if (upA && g.away.fav && a > h && leadWas <= 0) scoreAlert(g, "away", "lead");
          else if (upH && g.home.fav && h > a && leadWas >= 0) scoreAlert(g, "home", "lead");
        } else if (upA && g.away.fav) scoreAlert(g, "away", "score");
        else if (upH && g.home.fav) scoreAlert(g, "home", "score");
      }
      else if (!was) lastScore[g.id] = { a: a, h: h, at: 0, p: g.period || 0 };
      else { was.a = a; was.h = h; }
      g.scoredAt = lastScore[g.id].at; g.scoredBy = lastScore[g.id].by;
    });
    Object.keys(lastScore).forEach(function (id) { if (!seen[id]) delete lastScore[id]; });
  }
  // Your team's moments: it scores, its game starts, its game ends. On the home screen (or screensaver) as a quiet notice;
  // while an app is on screen, as a small card in a corner that never takes the remote and makes no sound (Home.scoreCard,
  // GuestService.showScore). Settings > Notifications > When your team scores / Game start and final.
  function scoreAlert(g, by, kind) {
    if (scoresFirst || PREFS.scoreAlerts === "off") return;
    sportAlert(g, kind || "score", by || null);
  }
  // A logo the TV can draw over an app: MLB's and the NHL's own are SVG, so their teams use ESPN's pictures (the same
  // logos); ESPN writes a few teams' letters differently.
  var ESPN_ABBR = { "mlb:AZ": "ari", "nhl:TBL": "tb", "nhl:SJS": "sj", "nhl:LAK": "la" };
  function pngLogo(g, t) {
    if (!/\.svg(\?|$)/i.test(t.logo || "")) return t.logo || "";
    var lg = g.league.id;
    if (lg !== "mlb" && lg !== "nhl") return "";
    return "https://a.espncdn.com/i/teamlogos/" + lg + "/500/" + (ESPN_ABBR[lg + ":" + t.abbr] || String(t.abbr).toLowerCase()) + ".png";
  }
  function sportAlert(g, kind, by) {
    var me = by ? g[by] : g.away.fav ? g.away : g.home, lg = g.league.short || g.league.name;
    if (g.kind === "card") return cardAlert(g, kind);
    var line = g.away.abbr + " " + (+g.away.score || 0) + "  –  " + (+g.home.score || 0) + " " + g.home.abbr;
    var kick = kind === "score" ? (me.short || me.abbr) + " " + T("score") : kind === "lead" ? (me.short || me.abbr) + " " + T("take the lead")
      : kind === "period" ? T("Score update") : kind === "start" ? T("Game on") : T("Final");
    var detail = kind === "final" || kind === "start" ? "" : g.detail || "";
    var side = function (t) { return { abbr: t.abbr, score: +t.score || 0, logo: t.logo || "", color: t.color || "" }; };
    var card = { kind: kind, kick: kick, away: g.away.abbr, home: g.home.abbr, as: +g.away.score || 0, hs: +g.home.score || 0,
                 by: by || "", league: lg, detail: detail, logo: me.logo || "", abbr: me.abbr, color: me.color || "",
                 al: pngLogo(g, g.away), hl: pngLogo(g, g.home), ac: g.away.color || "", hc: g.home.color || "" };
    card.logo = pngLogo(g, me);
    var watching = !homeVisible && PREFS.scoreAlerts === "watching" && app && app.scoreCard && app.scoreCard(JSON.stringify(card)) === true;
    guestNotice({ title: kick + (kind === "start" ? ": " + g.away.abbr + " @ " + g.home.abbr : ""), message: kind === "start" ? "" : line + (detail ? "  ·  " + detail : ""),
                  level: "info", source: lg, quiet: true, banner: !watching, logo: me.logo || "", color: me.color || "", abbr: me.abbr,
                  game: { kind: kind, away: side(g.away), home: side(g.home), by: by || "", kick: kick, foot: lg + (detail ? "  ·  " + detail : "") } });
  }
  // While an app is on screen the page sleeps; the app wakes it for a moment to check the scores (Home.sportsTick), every
  // 45 s while one of your teams is playing, and once at the next game's start. Told after every check.
  // A fight card (UFC) starting or ending: one line, the card's name.
  function cardAlert(g, kind) {
    var kick = kind === "start" ? T("Live now") : T("Final"), lg = g.league.short || g.league.name;
    var card = { kind: kind, kick: kick, title: g.title, league: lg + (g.ppv && kind === "start" ? "  ·  " + T("Pay-per-view") : "") };
    var watching = !homeVisible && PREFS.scoreAlerts === "watching" && app && app.scoreCard && app.scoreCard(JSON.stringify(card)) === true;
    guestNotice({ title: kick + ": " + g.title, message: g.ppv && kind === "start" ? T("Pay-per-view event") : "", level: "info", source: lg, quiet: true, banner: !watching });
  }
  function sportsWatchNext() {
    if (!app || !app.sportsWatch) return;
    if (PREFS.sports === "off" || PREFS.scoreAlerts !== "watching" || !myTeams().length) { app.sportsWatch(0); return; }
    var now = Date.now(), mine = GAMES.filter(function (g) { return g.fav; });
    if (mine.some(function (g) { return g.state === "in" && g.kind !== "card"; })) { app.sportsWatch(45000); return; }
    if (mine.some(function (g) { return g.state === "in"; })) { app.sportsWatch(300000); return; }   // a fight card: its end, every 5 min
    var next = mine.filter(function (g) { return g.state === "pre" && g.date > now - 3600000; }).map(function (g) { return g.date; }).sort()[0];
    app.sportsWatch(next ? Math.max(60000, next - now) : 0);
  }
  window.guestScoresTick = function () { scores(); };
  // Game on / Final notices for your teams (not on the first load).
  function gameNotices() {
    GAMES.forEach(function (g) {
      var was = gameState[g.id];
      gameState[g.id] = g.state;
      if (scoresFirst || !g.fav || was === g.state || PREFS.gameNotices === "off") return;   // Notifications > Game start and final
      if (g.kind === "card") {
        if (was === "pre" && g.state === "in") cardAlert(g, "start");
        if (was === "in" && g.state === "post") cardAlert(g, "final");
        return;
      }
      if (was === "pre" && g.state === "in") sportAlert(g, "start", null);
      if (was === "in" && g.state === "post") sportAlert(g, "final", null);
    });
    scoresFirst = false;
    if (Object.keys(gameState).length > 400) {         // keep only today's games once a season's worth has built up
      var keep = {}; GAMES.forEach(function (g) { keep[g.id] = gameState[g.id]; }); gameState = keep;
    }
  }
  // Beach conditions stay at the top; scores sit in a row under them, or move up when beach conditions are off.
  function applyTop() {
    var b = document.getElementById("beach"), s = document.getElementById("scores");
    var hasB = b.classList.contains("on") && PREFS.beach !== "hide";
    b.classList.remove("off");
    s.classList.remove("off");
    s.classList.toggle("below", hasB);
    fitSoon(); fitSaverSoon();                       // new scores or beach items change the rows' sizes
  }

