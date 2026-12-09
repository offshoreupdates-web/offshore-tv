  // ---- Live TV: the user's own channels, like a cable box (LiveTv.java) -------------------------------------------
  // Rules: only playlists the user adds themselves (from their phone, after confirming they
  // have the right to watch them); Offshore includes, finds and suggests no channels or providers; player only (VLC
  // plays, nothing is recorded, downloaded or shared). Links and stream addresses stay in the app's private storage:
  // this page only gets channel names and groups, and plays a channel by playlist and position.
  // Light (owner: premium, fast, no bloat): nothing runs until Live TV opens; the panel reuses the Files layout and
  // draws only the rows on screen; channels get a monogram instead of downloading logos from the playlist's servers.
  // Preview: ?livetv=demo (made-up channel names, nothing plays).
  // The guide: Favorites, Recent and All channels, then Countries and Categories worked out from the playlist. The user
  // organizes it from a channel's options (☰ or hold OK): favorite (and reorder favorites), hide a channel, a category
  // or a country; Settings > Live TV > Hidden brings them back. All of that is kept on this TV by channel name (never
  // a link), under livetv* keys, which backups skip like the playlists themselves.
  var LT = { open: false, side: "groups", gi: 0, ci: 0, ch: [], items: [], st: null, pop: null }, LTPHONE = null;
  var ltDemoOn = new URLSearchParams(location.search).get("livetv") === "demo";
  function ltState() {
    if (app && app.liveTvState) { try { return JSON.parse(app.liveTvState()); } catch (e) { return { lists: [] }; } }
    return ltDemoOn ? { lists: [{ id: "demo", name: "My channels", count: 30, at: Date.now() - 3600000, error: "" }], vlc: true } : { lists: [] };
  }
  function liveTvOn() { var s = ltState(); return !!(s.lists && s.lists.length); }
  function ltRaw() {                                     // [[name, group, listId, position, country], ...]
    if (app && app.liveTvChannels) { try { return JSON.parse(app.liveTvChannels()); } catch (e) { return []; } }
    if (!ltDemoOn) return [];
    var demo = [["US | News", "US"], ["US | Sports", ""], ["UK: News", ""], ["UK: Movies", ""], ["|FR| Films", ""], ["Kids", "CA"]], out = [];
    for (var i = 0; i < 30; i++) { var d = demo[i % 6]; out.push([d[0].replace(/^\W*\w+\W+/, "") + " " + (Math.floor(i / 6) + 1), d[0], "demo", i, d[1]]); }
    ["9NEWS KUSA", "Denver7 (KMGH-TV)", "FOX31 KDVR", "CBS Colorado KCNC", "New York 1 News", "KRDO 13 Colorado Springs"].forEach(function (n, k) { out.push([n, "US | Locals", "demo", 30 + k, ""]); });
    ["CNN", "Fox News Channel", "NBC News NOW", "MSNBC"].forEach(function (n, k) { out.push([n, "US | News", "demo", 36 + k, ""]); });
    ["ESPN", "ESPN2", "HBO", "Cinemax", "Disney Channel", "Nickelodeon", "Cartoon Network", "HGTV", "Food Network", "Discovery Channel", "History",
     "MTV", "Univision", "Telemundo", "QVC", "TBS", "USA Network", "BBC One", "Sky Sports Main Event", "TSN 1"].forEach(function (n, k) { out.push([n, "Entertainment", "demo", 40 + k, ""]); });
    return out;
  }
  // Countries: the playlist's tvg-country, else a prefix on the group or name ("US | Sports", "UK: News", "|FR| Films").
  var LT_ALIAS = { UK: "GB", USA: "US", UAE: "AE", KSA: "SA", GER: "DE", GRE: "GR", SUI: "CH", NED: "NL", POR: "PT", ESP: "ES", ITA: "IT", FRA: "FR",
                   CAN: "CA", AUS: "AU", MEX: "MX", BRA: "BR", ARG: "AR", IND: "IN", PAK: "PK", TUR: "TR", POL: "PL", SWE: "SE", NOR: "NO", DEN: "DK", IRL: "IE" };
  var LT_NAMES = { US: "United States", GB: "United Kingdom", CA: "Canada", AU: "Australia", IE: "Ireland", NZ: "New Zealand", FR: "France", DE: "Germany",
                   ES: "Spain", IT: "Italy", PT: "Portugal", NL: "Netherlands", BE: "Belgium", CH: "Switzerland", AT: "Austria", SE: "Sweden", NO: "Norway",
                   DK: "Denmark", FI: "Finland", PL: "Poland", GR: "Greece", TR: "Turkey", MX: "Mexico", BR: "Brazil", AR: "Argentina", IN: "India",
                   PK: "Pakistan", AE: "United Arab Emirates", SA: "Saudi Arabia", JP: "Japan", KR: "South Korea", PH: "Philippines", ZA: "South Africa" };
  var ltRegion = null; try { ltRegion = new Intl.DisplayNames(["en"], { type: "region" }); } catch (e) { ltRegion = null; }
  function ltCode(x) {
    x = String(x || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (own(LT_ALIAS, x)) x = LT_ALIAS[x];
    if (!/^[A-Z]{2}$/.test(x)) return "";
    if (own(LT_NAMES, x)) return x;
    var nm = ""; try { nm = ltRegion ? ltRegion.of(x) : ""; } catch (e) { nm = ""; }
    return nm && nm !== x ? x : "";
  }
  function ltCountryName(c) { if (own(LT_NAMES, c)) return LT_NAMES[c]; try { return ltRegion ? ltRegion.of(c) : c; } catch (e) { return c; } }
  function ltFlag(c) { return c ? String.fromCodePoint(0x1F1E6 + c.charCodeAt(0) - 65, 0x1F1E6 + c.charCodeAt(1) - 65) : ""; }
  var LT_PREFIX = /^\s*[\[|]?([A-Za-z]{2,3})\s*[\]|:\-–»]\s*(.*)$/;   // one \s* run before the code: no slow backtracking
  function ltSplit(group, name, tvg) {                   // -> { c: "US", g: "Sports" }
    var c = ltCode(String(tvg || "").split(/[;,]/)[0]), g = String(group || "").trim(), m = LT_PREFIX.exec(g);
    if (m && ltCode(m[1])) { if (!c) c = ltCode(m[1]); g = m[2].trim(); }
    if (!c) { var mn = LT_PREFIX.exec(String(name || "")); if (mn && ltCode(mn[1])) c = ltCode(mn[1]); }
    return { c: c, g: g || "Other" };
  }
  function ltKey(c) { return c.l + "|" + c.n; }
  // On screen, a channel's name without the playlist's quality tags ("Fox News Channel (1080p)" -> "Fox News Channel"),
  // which come back as a small badge (HD, 4K). The full name stays everywhere else (favorites, VLC's title).
  var LT_QTAG = /\s*(?:[\[(]\s*)?(?:\d{3,4}p|u?hd|fhd|sd|4k|uhd|hevc|h\.?265|50fps|60fps)(?:\s*[\])])?\s*$/i;
  var LT_TAIL = /\s*(?:\[[^\]]{1,40}\]|\((?:united states|usa?|east|west|pacific|us east|us west)\))\s*$/i;   // "[Geo-blocked]", "(United States)"               // trailing notes like "[Geo-blocked]", "[Not 24/7]"
  function ltShowName(n) { var s = String(n), t; for (var i = 0; i < 4 && (t = s.replace(LT_QTAG, "").replace(LT_TAIL, "")) !== s && t; i++) s = t; return s; }
  function ltQuality(n) {
    var q = (String(n).match(/\b(2160p|4k|uhd|1080p|fhd|720p|hd)\b/i) || [])[1];
    return !q ? "" : /2160|4k|uhd/i.test(q) ? "4K" : "HD";
  }
  // News: the user's own channels from
  // the national US news networks, matched by name. Nothing is added: only channels already in the playlist.
  var LT_US_NEWS = /\b(cnn|hln|fox news|fox business|fox weather|livenow|msnbc|ms now|cnbc|bloomberg|newsnation|newsmax|abc news|cbs news|nbc news|c-?span|weather channel|scripps news|court tv|cheddar|newsy|reuters|pbs news)\b/i;
  function ltIsUsNews(c) { return (!c.c || c.c === "US") && LT_US_NEWS.test(c.n); }
  // Your country only: the guide keeps channels from the TV's own country, and
  // ones with no country marked; channels marked as other countries step away, and so does the Countries section.
  // Settings > Live TV > Countries switches to every country. The country comes from the TV's location (Offshore's
  // location is US-only for now), else the TV's language setting.
  function ltHome() {
    var L = typeof LOC !== "undefined" ? LOC : null;
    if (L && L.lat != null && L.lat > 17 && L.lat < 72 && L.lon < -64 && L.lon > -180) return "US";
    var m = /[-_]([A-Za-z]{2})$/.exec(navigator.language || ""); return m ? ltCode(m[1]) : "";
  }
  function ltAllCountries() { return load("livetvRegion") === "all"; }
  function ltPrefs() {
    var h = load("livetvHide") || {};
    return { fav: load("livetvFav") || [], hide: { ch: h.ch || [], cat: h.cat || [], cty: h.cty || [] } };
  }
  function ltSavePrefs(p) { save("livetvFav", p.fav); save("livetvHide", p.hide); }
  function ltRecent() { return load("livetvRecent") || []; }      // ["listId|name", ...], newest first
  // Local: the user's own channels from TV stations near this TV. The FCC's official list of full-power stations
  // within 120 km (call signs like KUSA and their cities; 120, not 80, so a TV between two markets gets both) is
  // fetched once a month or when the TV moves, kept as livetvLocal (stations only, no channels), and matched against
  // channel names: a call sign ("KMGH", "KMGH-TV"), or a station's city ("Denver", but not "York" inside "New York"). US only (the FCC licenses US stations). No channels are
  // added or suggested: Local only gathers ones already in the user's playlist.
  function ltLocalData() {
    var d = load("livetvLocal"), L = typeof LOC !== "undefined" ? LOC : null;
    if (!L || L.lat == null || L.lat < 17 || L.lat > 72 || L.lon > -64 || L.lon < -180) return null;   // US and territories only
    var moved = d && km(d.lat, d.lon, L.lat, L.lon) > 30, old = d && Date.now() - d.t > 30 * 86400000;
    if ((!d || moved || old) && !ltLocalBusy) ltLocalFetch(L.lat, L.lon);
    return d && !moved ? d : null;
  }
  var ltLocalBusy = false;
  function ltLocalFetch(lat, lon) {
    var dms = function (v) { v = Math.abs(v); var d = Math.floor(v), m = Math.floor((v - d) * 60), sx = Math.round(((v - d) * 60 - m) * 60); return [d, m, Math.min(59, sx)]; };
    var a = dms(lat), o = dms(lon);
    var url = "https://transition.fcc.gov/fcc-bin/tvq?list=4&serv=DT&type=3&dist=120&dlat2=" + a[0] + "&mlat2=" + a[1] + "&slat2=" + a[2] + "&NS=" + (lat < 0 ? "S" : "N") +
              "&dlon2=" + o[0] + "&mlon2=" + o[1] + "&slon2=" + o[2] + "&EW=" + (lon < 0 ? "W" : "E") + "&size=9";
    ltLocalBusy = true;
    getText(url).then(function (t) {
      var st = {};
      String(t || "").split("\n").forEach(function (line) {
        var f = line.split("|"); if (f.length < 13) return;
        var call = f[1].trim().toUpperCase().replace(/-(TV|DT|CD|LD|LP|CA)\d*$/, ""), city = f[10].trim();
        if (!/^[KW][A-Z]{2,3}$/.test(call) || !city) return;
        st[call] = city.toLowerCase().replace(/\b[a-z]/g, function (x) { return x.toUpperCase(); });
      });
      save("livetvLocal", { lat: lat, lon: lon, t: Date.now(), st: st });
      ltLocalBusy = false;
      if (LT.open) ltRebuild();
    }, function () { ltLocalBusy = false; });
  }
  // The stations' call-letter patterns and cities, made once per station list (not once per channel: 10,000 channels
  // times 100 stations was a million patterns built on every favorite or hide).
  var ltLocalPre = { t: -1 };
  function ltLocalPrep(d) {
    if (ltLocalPre.t === d.t && ltLocalPre.st === d.st) return ltLocalPre;
    var calls = [], cities = {};
    for (var call in d.st) if (own(d.st, call)) { calls.push([new RegExp("[^A-Z0-9]" + call + "(-?(TV|DT|HD|\\d+))?[^A-Z]"), d.st[call]]); cities[d.st[call]] = 1; }
    ltLocalPre = { t: d.t, st: d.st, calls: calls, cities: Object.keys(cities) };
    return ltLocalPre;
  }
  function ltLocalMatch(c, d) {                          // the station a channel belongs to, or ""
    if (c.c && c.c !== "US") return "";
    var text = " " + c.n + " " + c.g + " ", up = text.toUpperCase(), low = text.toLowerCase(), pre = ltLocalPrep(d);
    for (var ci = 0; ci < pre.calls.length; ci++) if (pre.calls[ci][0].test(up)) return pre.calls[ci][1];
    for (var cx = 0; cx < pre.cities.length; cx++) {
      var city = pre.cities[cx];
      var i = low.indexOf(" " + city.toLowerCase());
      while (i >= 0) {
        var end = low.charAt(i + city.length + 1), before = low.slice(Math.max(0, i - 4), i);
        if (!/[a-z]/.test(end) && before !== " new" && before !== "west" && before !== "east") return city;
        i = low.indexOf(" " + city.toLowerCase(), i + 1);
      }
    }
    return "";
  }
  var LT_GCATS = {};                                      // listId -> {position: the guide's main programme category}
  function ltGuideCats(l) {
    if (!LT_GCATS[l]) { var got = {}; if (app && app.liveTvCategories) { try { got = JSON.parse(app.liveTvCategories(l)); } catch (e) { got = {}; } } LT_GCATS[l] = got; }
    return LT_GCATS[l];
  }
  function ltBuild() {                                    // the lineup and the left column, from the playlist and the user's choices
    var P = ltPrefs(), home = ltHome(), ld = ltLocalData();
    var all = ltRaw().map(function (r) {
      var sp = ltSplit(r[1], r[0], r[4]), c = { n: r[0], g: sp.g, c: sp.c, l: r[2], p: r[3] };
      if (!c.c) c.c = ltForeign(c);                       // BBC One, TSN, Rai ...: not from here, even unmarked
      c.local = ld && (!c.c || c.c === "US") ? ltLocalMatch(c, ld) : "";
      c.k = ltCategorize(c, ltDemoOn && !app ? ltDemoCat(c) : ltGuideCats(c.l)[c.p]);
      return c;
    });
    var by = {}; all.forEach(function (c) { by[ltKey(c)] = c; });
    var shown = all.filter(function (c) { return P.hide.ch.indexOf(ltKey(c)) < 0 && P.hide.cat.indexOf(ltCatOf(c.k).name) < 0 && P.hide.cty.indexOf(c.c) < 0; });
    LT.only = "";
    if (home && !ltAllCountries()) {                     // your country only, unless International channels is on
      // A playlist that marks countries on most channels: unmarked ones stay only when they're plainly from here.
      var marked = all.filter(function (c) { return c.c; }).length / Math.max(1, all.length);
      var mine = shown.filter(function (c) { return c.c ? c.c === home : marked < 0.5 || (home === "US" && ltLooksUs(c)); });
      if (mine.length) { LT.only = mine.length < shown.length ? home : ""; shown = mine; }   // nothing from here: everything
    }
    // Cable numbers: Local from 2, then a block per category, A to Z inside it.
    var groups = {}, biggest = 0, lineup = [];
    LT_CATS.forEach(function (k) { groups[k.id] = []; });
    shown.forEach(function (c) { groups[c.k].push(c); });
    shown.forEach(function (c) {                          // made once here, so a search key press is quick
      c.rank = ltRank(c); c.sn = ltShowName(c.n).toLowerCase();
      c.sw = " " + c.sn.replace(/[^a-z0-9]+/g, " ") + " "; c.sf = c.sn.replace(/[^a-z0-9]/g, "");
    });
    LT_CATS.forEach(function (k) { groups[k.id].sort(function (a, b) { return a.rank - b.rank || (a.sn < b.sn ? -1 : a.sn > b.sn ? 1 : 0); }); biggest = Math.max(biggest, groups[k.id].length); });
    var block = biggest <= 98 ? 100 : biggest <= 998 ? 1000 : 10000;
    all.forEach(function (c) { c.num = 0; c.lu = 0; });
    var LU = ltLineup();
    LT.luCount = 0;
    if (!LU) LT_CATS.forEach(function (k, i) { groups[k.id].forEach(function (c, j) { c.num = (i === 0 ? 2 : i * block) + j; lineup.push(c); }); });
    else {
      // Your cable lineup's numbers (Settings › Live TV): channels it names get its numbers, best match first; the
      // rest follow after its highest number, by category as above. All channels and each category list them in order.
      var m = ltLineupIndex(LU), taken = Object.create(null), base = Math.ceil((m.max + 1) / 1000) * 1000;
      // Best channels claim numbers first (local, then known networks), across every category; a name can have more
      // than one number in a lineup (SD and HD), so a second copy can take the next. Call letters count only as the
      // first word of a station's name ("KTLA (CW)" ~ "KTLA 5 Los Angeles"), never inside other words.
      shown.slice().sort(function (a, b) { return a.rank - b.rank || (a.sn < b.sn ? -1 : a.sn > b.sn ? 1 : 0); }).forEach(function (c) {
        var nums = m.by[ltNameKey(ltShowName(c.n))] || [], first = (c.n.toUpperCase().match(/^\s*([KW][A-Z]{2,3})\b/) || [])[1];
        if (!nums.length && first && (c.local || m.calls[first])) nums = m.calls[first] || [];
        for (var x = 0; x < nums.length; x++) if (!taken[nums[x]]) { taken[nums[x]] = 1; c.lu = c.num = nums[x]; break; }
      });
      var rest = [];
      LT_CATS.forEach(function (k, i) {
        var j = 0;
        groups[k.id].forEach(function (c) { if (!c.lu) { c.num = base + i * block + j++; rest.push(c); } });
        groups[k.id].sort(function (a, b) { return (a.lu ? 0 : 1) - (b.lu ? 0 : 1) || a.num - b.num; });
      });
      lineup = shown.filter(function (c) { return c.lu; }).sort(function (a, b) { return a.num - b.num; }).concat(rest);
      LT.luCount = lineup.length - rest.length;
    }
    // Favorites and Recent keep what the user picked (even from a hidden category), not a hidden channel.
    var pick = function (keys) { return keys.filter(function (k) { return P.hide.ch.indexOf(k) < 0; }).map(function (k) { return by[k]; }).filter(Boolean); };
    var items = [{ id: "search", name: "Search", icon: "⌕", list: ltSearch(LT.q, lineup) },
                 { id: "fav", name: "Favorites", icon: "★", list: pick(P.fav) },
                 { id: "recent", name: "Recent", icon: "↺", list: pick(ltRecent()) },
                 { id: "all", name: "All channels", icon: "≡", list: lineup }, { head: "Categories" }];
    LT_CATS.forEach(function (k) { if (groups[k.id].length) items.push({ id: "k:" + k.id, name: k.name, icon: k.icon, list: groups[k.id], kat: k.id }); });
    if (!LT.only) {                                       // International channels on: countries too
      var cty = {};
      shown.forEach(function (c) { if (c.c) (cty[c.c] = cty[c.c] || []).push(c); });
      var ck = Object.keys(cty).sort(function (a, b) { return cty[b].length - cty[a].length; });
      if (ck.length > 1) { items.push({ head: "Countries" }); ck.forEach(function (k) { items.push({ id: "c:" + k, name: ltCountryName(k), icon: ltFlag(k), list: cty[k], cty: k }); }); }
    }
    LT.ch = all; LT.items = items; LT.fav = P.fav;
  }
  // A cable lineup kept on this TV (never in the app): { name, ch: [[number, "Channel name"], ...] }. Off by a switch.
  function ltLineup() { var L = load("livetvLineup"); return L && L.ch && L.ch.length && load("livetvLineupOff") !== "1" ? L : null; }
  // Names compared loosely: "Nickelodeon HD (East)" = "Nick", "FOX News Channel" = "Fox News", "A&E" = "A & E".
  var LT_NAME_ALIAS = { nick: "nickelodeon", fs1: "foxsports1", fs2: "foxsports2", natgeo: "nationalgeographic", id: "investigationdiscovery",
    weather: "weather", twc: "weather", hallmarkmovies: "hallmarkmoviesandmysteries", hallmarkmystery: "hallmarkmoviesandmysteries", own: "oprahwinfrey",
    tlc: "tlc", e: "e", amc: "amc", cn: "cartoon", cartoonnetwork: "cartoon", toon: "cartoon" };
  function ltNameKey(s) {
    var k = String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/&/g, " and ")
      .replace(/\b(hd2?|sd|uhd|4k|east|west|pacific|channel|network|television|tv|the|us)\b/g, " ").replace(/[^a-z0-9]/g, "");
    return own(LT_NAME_ALIAS, k) ? LT_NAME_ALIAS[k] : k;
  }
  var LT_NOT_CALL = { KIDS: 1, WILD: 1, WWE: 1, WORD: 1, WEST: 1, WOW: 1, KISS: 1, WAR: 1, WEB: 1, KIX: 1 };
  function ltLineupIndex(L) {                             // names and call letters to numbers (about 100: quick each build)
    var by = Object.create(null), calls = Object.create(null), max = 0;
    L.ch.forEach(function (e) {
      var num = Math.floor(+e[0]), nm = String(e[1] || "");
      if (!(num > 0 && num < 100000)) return;
      max = Math.max(max, num);
      var call = (nm.toUpperCase().match(/^\s*([KW][A-Z]{2,3})\b/) || [])[1];
      if (call && !LT_NOT_CALL[call]) (calls[call] = calls[call] || []).push(num);
      else { var k = ltNameKey(nm); if (k) (by[k] = by[k] || []).push(num); }
    });
    return { by: by, calls: calls, max: max };
  }
  // Like cable: your local stations first, then the networks everyone knows (ABC, CNN, ESPN, HGTV ...), then the rest.
  // "ABC News Live 7" and the like (numbered copies, 3 and up) go with the rest, after the main channel.
  function ltRank(c) {
    if (c.local) return 0;
    var n = ltShowName(c.n).toLowerCase();
    if (/\s([3-9]|\d\d+)$/.test(n) && !/^(fox|abc|cbs|nbc|cw|pbs|my|espn|fs|hbo|showtime|starz|cinemax|sky sports|nbc sports|bein sports|tsn|mtv|cmt|vh1)\s?\d+$/.test(n)) return 2;
    return ltFirst(LT_BRANDS, n) ? 1 : 2;
  }
  // Search: every word typed must start a word of the name ("fox new" finds Fox News); best first: the name starting
  // with it, then local and known networks, then by channel number. Only the channels the guide shows.
  function ltSearch(q, lineup) {
    var words = String(q || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var hits = [], joined = words.join("");
    for (var i = 0; i < lineup.length && hits.length < 300; i++) {   // 300 is plenty to scroll; a letter alone stops early
      var c = lineup[i], ok = true;
      for (var j = 0; j < words.length && ok; j++) ok = c.sw.indexOf(" " + words[j]) >= 0 || (words[j].length > 2 && c.sf.indexOf(words[j]) >= 0);
      if (ok) hits.push({ c: c, s: (c.sf.indexOf(joined) === 0 ? 0 : 4) + c.rank });
    }
    hits.sort(function (a, b) { return a.s - b.s || a.c.num - b.c.num; });
    return hits.map(function (h) { return h.c; });
  }
  function ltDemoCat(c) {                                 // preview: made-up guide categories for a few demo channels
    return /^Kids/.test(c.n) ? "children" : /^Films|^Movies/.test(c.n) ? "movie" : "";
  }
  function ltItem() { return LT.items[LT.gi] || { list: [] }; }
  // The programme guide: what's on now and next, asked of the app only for the channels on screen (LiveTv.guide reads
  // the user's provider's XMLTV, kept for 12 hours ahead). Cached here per channel until the next show starts.
  var LT_GUIDE = {}, LT_GUIDE_AT = {};                    // "listId|position" -> [[start min, stop min, title, desc], ...]
  function ltShows(c) {
    var k = c.l + "|" + c.p, have = LT_GUIDE[k], now = Date.now() / 60000;
    if (!have) return null;                               // not asked yet
    var left = have.filter(function (x) { return x[1] > now; });
    // Running low: ask again, but at most every 5 minutes (a guide near its end would otherwise be asked on every key).
    return have.length === 0 || left.length >= Math.min(2, have.length) || now - (LT_GUIDE_AT[k] || 0) < 5 ? left : null;
  }
  function ltFetchGuide(list) {                           // ask once for the rows about to be drawn
    var need = {};
    list.forEach(function (c) { if (!ltShows(c)) (need[c.l] = need[c.l] || []).push(c.p); });
    Object.keys(need).forEach(function (l) {
      var got = {};
      if (app && app.liveTvGuide) { try { got = JSON.parse(app.liveTvGuide(l, need[l].join(","))); } catch (e) { got = {}; } }
      else if (ltDemoOn) need[l].forEach(function (p) { got[p] = ltDemoShows(p); });
      var at = Date.now() / 60000;
      need[l].forEach(function (p) { LT_GUIDE[l + "|" + p] = got[p] || []; LT_GUIDE_AT[l + "|" + p] = at; });
    });
  }
  function ltDemoShows(p) {                               // preview: made-up listings on the half hour
    var t = ["Morning Report", "Live Desk", "The Big Game", "Classic Movie", "Cartoon Hour", "World Tonight", "Weather Watch", "Evening News"];
    var now = Math.floor(Date.now() / 60000), s = now - (now % 30) - (p % 3) * 15, out = [];
    for (var i = 0; i < 3; i++) { var len = (p % 2 ? 60 : 30); out.push([s, s + len, t[(p + i) % t.length], i ? "" : "A calm look at what matters today, with guests and the latest from around the country."]); s += len; }
    return out;
  }
  function ltWhen(m) { return hm(m * 60000); }
  function openLiveTv() {
    if (custOpen) closeCustom();
    LT.st = ltState(); LT.q = "";
    if (!LT.st.lists || !LT.st.lists.length) { openCustom(); custMode = "livetv"; custRow = 0; renderCustom(); return; }
    ltBuild();
    LT.open = true; LT.side = "groups"; LT.ci = 0; LT.pop = null;
    var ids = LT.items.map(function (x) { return x.id; });   // Favorites if there are any, else the whole lineup, like cable
    LT.gi = LT.items[ids.indexOf("fav")].list.length ? ids.indexOf("fav") : ids.indexOf("all");
    LT.ti = 0; LT.ft = 0;
    LT.st.lists.forEach(function (l) {                  // a day old: read it again quietly, for next time
      if (app && app.liveTvRefresh && Date.now() - (l.at || 0) > 86400000) app.liveTvRefresh(l.id);
      else if (app && app.liveTvGuideRefresh && l.guide && Date.now() - (l.guideAt || 0) > 6 * 3600000) app.liveTvGuideRefresh(l.id);
    });
    document.getElementById("livetv").classList.add("open");
    clearInterval(ltTick); ltTick = setInterval(function () { if (LT.open && !LT.pop) renderLiveTv(); }, 60000);
    document.body.classList.add("bigpanel");
    document.getElementById("sysdim").classList.add("open");
    renderLiveTv();
  }
  // The lineup changed underneath (playlist re-read, local stations found): rebuild, keep the same group and a valid row.
  function ltRebuild() {
    var keep = (LT.items[LT.gi] || {}).id;
    ltBuild();
    var gi = LT.items.map(function (x) { return x.id; }).indexOf(keep);
    LT.gi = gi >= 0 ? gi : Math.max(0, LT.items.map(function (x) { return x.id; }).indexOf("all"));
    var n = ltItem().list.length;
    LT.ci = Math.min(LT.ci, Math.max(0, n - 1));
    if (!n) LT.side = "groups";
    renderLiveTv();
  }
  var ltTick = 0;                                         // the guide moves on by itself: the now line, the half hours
  function closeLiveTv() {
    clearInterval(ltTick); ltTick = 0;
    ltPreviewFor(null); LT.away = false;
    LT.open = false; LT.ch = []; LT.items = []; LT.pop = null;
    document.getElementById("livetv").classList.remove("open", "popping");
    if (!FM.open) document.body.classList.remove("bigpanel");
    document.getElementById("ltPop").classList.remove("open");
    if (!sysOpen && !custOpen && !weekOpen && !dockCard && !FM.open) document.getElementById("sysdim").classList.remove("open");
  }
  var LT_VIS = 5;                                        // channel rows on screen (the show and its preview are above)
  var LT_DARK_ON = { "#30d158": 1, "#ff9f0a": 1, "#64d2ff": 1, "#ffd60a": 1 };
  var LT_COLORS = ["#0a84ff", "#30d158", "#ff9f0a", "#bf5af2", "#ff375f", "#64d2ff", "#5e5ce6", "#ffd60a"];
  function ltMono(name) {                                 // a channel's monogram: two letters, a colour from its name
    var w = String(name).replace(/[^\w\s]/g, " ").trim().split(/\s+/), t = (w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : (w[0] || "").charAt(1) || "");
    var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    var col = LT_COLORS[Math.abs(h) % LT_COLORS.length], dark = LT_DARK_ON[col];   // dark letters on the light colours
    return '<i class="fm-ico lt-mono' + (dark ? " dk" : "") + '" style="background:' + col + '">' + esc(t.toUpperCase()) + "</i>";
  }
  function ltWindow(n, at, vis) { return Math.max(0, Math.min(at - Math.floor(vis / 2), n - vis)); }
  function ltIsFav(c) { return LT.fav.indexOf(ltKey(c)) >= 0; }
  // The guide grid: channels down, the next two hours across (from the last half hour), like a cable box.
  var LT_SPAN = 120;
  function ltBlocks(c, t0) {                              // a row's programmes within the grid's two hours
    var sh = ltShows(c) || [], out = [];
    sh.forEach(function (x) { if (x[1] > t0 && x[0] < t0 + LT_SPAN) out.push({ s: x[0], e: x[1], t: x[2], d: x[3] || "" }); });
    if (!out.length) out.push({ s: t0, e: t0 + LT_SPAN, t: "", d: "", none: true });
    return out;
  }
  function renderLiveTv() {
    var st = LT.st || { lists: [] }, allIt = LT.items.filter(function (x) { return x.id === "all"; })[0], all = allIt ? allIt.list.length : 0;
    document.getElementById("ltSum").innerHTML = "<b>" + all.toLocaleString() + "</b> channels" + (LT.only ? " · " + ltFlag(LT.only) + " " + esc(ltCountryName(LT.only)) : "") +
      (st.lists.length > 1 ? " · " + st.lists.length + " playlists" : "");
    var its = LT.items, gStart = ltWindow(its.length, LT.gi, 11);
    document.getElementById("ltGroups").innerHTML = its.slice(gStart, gStart + 11).map(function (g, k) {
      var i = gStart + k;
      if (g.head) return '<div class="lt-h">' + esc(g.head) + "</div>";
      var f = LT.side === "groups" && i === LT.gi;
      return '<div class="fm-pl' + (f ? " focus" : i === LT.gi ? " on" : "") + '">' + '<span class="lt-gi">' + esc(g.icon || "") + "</span>" +
        '<div class="tx"><div class="t">' + esc(g.name) + "</div><small>" + (g.id === "search" ? (LT.q ? esc(LT.q) + " · " + g.list.length : "Find a channel") : g.list.length ? g.list.length.toLocaleString() : g.id === "fav" ? "None yet" : "0") + "</small></div></div>";
    }).join("");
    var g = ltItem(), list = g.list, cStart = ltWindow(list.length, LT.ci, LT_VIS), rows = list.slice(cStart, cStart + LT_VIS);
    if (!(LT.pop && LT.pop.kb)) ltFetchGuide(rows);      // under the keyboard: no guide reads per key press
    var now = Date.now() / 60000, t0 = Math.floor(now / 30) * 30, pc = function (m) { return Math.max(0, Math.min(100, (m - t0) / LT_SPAN * 100)); };
    document.getElementById("ltPath").innerHTML = '<span class="lt-hn">' + esc((g.icon ? g.icon + "  " : "") + (g.name || "")) + '</span><span class="lt-ht">' +
      [0, 30, 60, 90].map(function (m) { return '<span style="left:' + pc(t0 + m) + '%">' + esc(ltWhen(t0 + m)) + "</span>"; }).join("") + "</span>";
    var lEl = document.getElementById("ltList"), focusBlock = null, focusChan = null;
    lEl.innerHTML = list.length ? rows.map(function (c, k) {
      var i = cStart + k, onRow = LT.side === "list" && i === LT.ci, bl = ltBlocks(c, t0);
      if (onRow) { LT.ti = Math.max(0, Math.min(LT.ti, bl.length - 1)); focusBlock = bl[LT.ti]; focusChan = c; }
      return '<div class="lt-g' + (onRow ? " on" : "") + '"><span class="lt-num">' + (c.num || "–") + "</span>" +
        '<span class="lt-cn">' + ltMono(ltShowName(c.n)) + '<span class="lt-nm">' + esc(ltShowName(c.n)) + "</span>" + (ltQuality(c.n) ? '<em class="lt-q">' + ltQuality(c.n) + "</em>" : "") + (g.id !== "fav" && ltIsFav(c) ? '<em class="lt-star">★</em>' : "") + "</span>" +
        '<span class="lt-tl">' + bl.map(function (b, bi) {
          var left = pc(b.s), w = pc(b.e) - left;
          return '<span class="lt-b' + (b.none ? " none" : "") + (onRow && bi === LT.ti ? " focus" : "") + '" style="left:' + left + "%;width:calc(" + w + '% - 6px)">' +
            (b.none ? "<b>" + esc(ltCatOf(c.k).name) + "</b><small>No guide</small>" : "<b>" + esc(b.t) + "</b>" + (w >= 18 ? "<small>" + esc(ltWhen(b.s)) + "</small>" : "")) + "</span>";
        }).join("") + '<i class="lt-nowl" style="left:' + pc(now) + '%"></i></span></div>';
    }).join("") : '<div class="fm-empty">' + (g.id === "search" ? (LT.q ? "No channel matches “" + esc(LT.q) + "”. OK to search again." : "Press OK and type part of a channel's name.") : g.id === "fav" ? "No favorites yet. Highlight a channel and press ☰ (or hold OK) to add it here." :
                                               g.id === "recent" ? "Channels you watch show up here." : "Nothing here.") + "</div>";
    lEl.classList.toggle("fade-top", cStart > 0);
    lEl.classList.toggle("fade-bot", cStart + LT_VIS < list.length);
    // The detail strip: the highlighted programme (or channel), its time and what it's about.
    var info = document.getElementById("ltInfo");
    if (focusBlock && !focusBlock.none) info.innerHTML = "<b>" + esc(focusBlock.t) + '</b><span class="lt-time">' + esc(ltWhen(focusBlock.s)) + " – " + esc(ltWhen(focusBlock.e)) +
      " · " + (focusChan.num || "") + " " + esc(ltShowName(focusChan.n)) + "</span>" + (focusBlock.d ? '<span class="lt-desc">' + esc(focusBlock.d) + "</span>" : "");
    else if (focusChan) info.innerHTML = "<b>" + (focusChan.num || "") + " " + esc(ltShowName(focusChan.n)) + '</b><span class="lt-time">' + esc(ltCatOf(focusChan.k).name) +
      (focusChan.local ? " · " + esc(focusChan.local) + " station" : "") + " · plays in VLC</span>";
    else info.innerHTML = '<span class="lt-time">Your channels, sorted like cable. ▶ into the guide, OK watches, ☰ on a channel adds it to Favorites.</span>';
    ltPreviewFor(LT.side === "list" && !LT.pop && !LT.away && !ambient ? focusChan : null);   // not over the options card
    document.getElementById("ltFoot").innerHTML = footKeys(LT.pop && LT.pop.kb ? "Arrows choose · OK types · ✓ shows the channels · Back closes the keyboard" :
      LT.pop ? "▲ ▼ choose · OK select · Back cancels" :
      LT.side === "list" ? "▲ ▼ channel · ◀ ▶ time · OK watch · ☰ options · Back to groups" : "▲ ▼ browse · ▶ or OK opens the guide · Back closes");
    var box = document.getElementById("ltPop");
    document.getElementById("livetv").classList.toggle("popping", !!LT.pop);
    box.classList.toggle("open", !!LT.pop);
    box.classList.toggle("wide", !!(LT.pop && LT.pop.kb));
    if (LT.pop && LT.pop.kb) {                            // the search keyboard, the same one Files uses for names
      var n = ltItem().list.length;
      box.innerHTML = "<h3>Search channels</h3><p>" + (LT.q ? n.toLocaleString() + (n === 1 ? " channel" : " channels") + (n ? ": " + esc(ltItem().list.slice(0, 3).map(function (c) { return ltShowName(c.n); }).join(", ")) + (n > 3 ? " …" : "") : "") : "Type part of a name: “espn”, “fox news”, “hgtv”") + "</p>" +
        '<div class="kbdisp' + (LT.q ? "" : " empty") + '">' + esc(LT.q || "") + "▏</div>" + '<div class="zipgrid kbgrid">' +
        LT_KB.map(function (k, i) { return '<div class="zipkey glass' + (i === LT.pop.idx ? " focus" : "") + '">' + esc(k) + "</div>"; }).join("") + "</div>";
    } else if (LT.pop) box.innerHTML = "<h3>" + esc(LT.pop.title) + "</h3>" + (LT.pop.sub ? "<p>" + esc(LT.pop.sub) + "</p>" : "") + '<div class="btns">' +
      LT.pop.btns.map(function (b, i) { return '<div class="sbtn glass' + (i === LT.pop.f ? " focus" : "") + '">' + esc(b[1]) + "</div>"; }).join("") + "</div>";
  }
  function ltMenu(c) {                                    // a channel's options
    var g = ltItem(), fav = ltIsFav(c), btns = [["fav", fav ? "Remove from Favorites" : "★  Add to Favorites"]];
    if (g.id === "fav") { var at = g.list.indexOf(c); if (at > 0) btns.push(["up", "Move up"]); if (at >= 0 && at < g.list.length - 1) btns.push(["down", "Move down"]); }
    btns.push(["hide", "Hide this channel"]);
    if (c.k && c.k !== "other" && c.k !== "local") btns.push(["hidecat", "Hide all of " + ltCatOf(c.k).name]);
    if (c.c) btns.push(["hidecty", "Hide all from " + ltCountryName(c.c)]);
    btns.push(["cancel", "Cancel"]);
    LT.pop = { title: (c.num ? c.num + "  " : "") + c.n, sub: ltCatOf(c.k).name + (c.c ? " · " + ltCountryName(c.c) : ""), btns: btns, f: 0, ch: c };
  }
  function ltDo(what, c) {
    var P = ltPrefs(), k = ltKey(c), g = ltItem(), keepId = g.id;
    if (what === "fav") {
      var at = P.fav.indexOf(k);
      if (at >= 0) { P.fav.splice(at, 1); toast("Removed from Favorites"); } else { P.fav.push(k); toast("★ " + c.n + " is in Favorites"); }
    } else if (what === "up" || what === "down") {
      // By what's on screen: a favorite whose channel is gone or hidden isn't shown, so it mustn't take a turn.
      var vis = g.list, vi = vis.indexOf(c), vj = vi + (what === "up" ? -1 : 1);
      if (vi >= 0 && vj >= 0 && vj < vis.length) {
        var i = P.fav.indexOf(k), j = P.fav.indexOf(ltKey(vis[vj]));
        if (i >= 0 && j >= 0) { P.fav[i] = P.fav[j]; P.fav[j] = k; LT.ci = vj; }
      }
    } else if (what === "hide") { P.hide.ch.push(k); toast("Hidden. Settings › Live TV › Hidden brings it back"); }
    else if (what === "hidecat") { P.hide.cat.push(ltCatOf(c.k).name); toast(ltCatOf(c.k).name + " hidden. Settings › Live TV › Hidden brings it back"); }
    else if (what === "hidecty") { P.hide.cty.push(c.c); toast(ltCountryName(c.c) + " hidden. Settings › Live TV › Hidden brings it back"); }
    ltSavePrefs(P);
    ltBuild();
    var gi = LT.items.map(function (x) { return x.id; }).indexOf(keepId);   // stay on the same group if it's still there
    LT.gi = gi >= 0 ? gi : LT.items.map(function (x) { return x.id; }).indexOf("all");
    if (gi < 0) { LT.ci = 0; LT.ti = 0; }               // the group went (hid all of it): start at the top of All channels
    var n = ltItem().list.length;
    if (!n) LT.side = "groups";
    LT.ci = Math.min(LT.ci, Math.max(0, n - 1));
  }
  var LT_KB = "abcdefghijklmnopqrstuvwxyz0123456789".split("").concat(["&", "+", "-", "␣", "⌫", "✓"]);
  function ltKbNav(action) {                              // the search keyboard: ten keys a row
    var p = LT.pop, n = LT_KB.length;
    if (action === "back") { LT.pop = null; return; }
    if (action === "left" && p.idx % 10) p.idx--;
    else if (action === "right" && p.idx % 10 < 9 && p.idx < n - 1) p.idx++;
    else if (action === "up" && p.idx > 9) p.idx -= 10;
    else if (action === "down" && p.idx + 10 < n) p.idx += 10;
    else if (action === "down" && p.idx < n - 2) p.idx = Math.min(n - 1, n - 2 + (p.idx % 10 >= 5 ? 1 : 0));   // ⌫ under the left half, ✓ the right
    else if (action === "ok") {
      var k = LT_KB[p.idx], q = LT.q || "";
      if (k === "✓") { LT.pop = null; if (ltItem().list.length) { LT.side = "list"; LT.ci = 0; LT.ft = 0; LT.ti = ltNowBlock(ltItem().list[0]); } return; }
      q = k === "⌫" ? q.slice(0, -1) : k === "␣" ? (q && q.slice(-1) !== " " ? q + " " : q) : q.length < 30 ? q + k : q;
      LT.q = q;
      var it = LT.items.filter(function (x) { return x.id === "search"; })[0], all = LT.items.filter(function (x) { return x.id === "all"; })[0];
      if (it) it.list = ltSearch(q, all ? all.list : []);
      LT.ci = 0;
    }
  }
  function ltNowBlock(c) {                                // the show on now, in a channel's row
    var bl = ltBlocks(c, Math.floor(Date.now() / 1800000) * 30), now = Date.now() / 60000, ti = 0;
    bl.forEach(function (b, i) { if (b.s <= now) ti = i; });
    return ti;
  }
  function liveTvNav(action) {
    if (LT.pop && LT.pop.kb) { ltKbNav(action); renderLiveTv(); return; }
    if (LT.pop) {                                        // the options card
      var p = LT.pop;
      if (action === "back") LT.pop = null;
      else if (action === "up") p.f = Math.max(0, p.f - 1);
      else if (action === "down") p.f = Math.min(p.btns.length - 1, p.f + 1);
      else if (action === "ok") { var b = p.btns[p.f][0]; LT.pop = null; if (b !== "cancel") ltDo(b, p.ch); }
      renderLiveTv(); return;
    }
    var g = ltItem(), step = function (d) { var i = LT.gi + d; while (LT.items[i] && LT.items[i].head) i += d; if (LT.items[i]) LT.gi = i; };
    var t0 = Math.floor(Date.now() / 1800000) * 30;
    var atTime = function () {                            // keep the same time when moving between channels, like cable
      if (!g.list[LT.ci]) return;
      var bl = ltBlocks(g.list[LT.ci], t0), want = LT.ft || Date.now() / 60000;
      LT.ti = 0; bl.forEach(function (b, i) { if (b.s <= want) LT.ti = i; });
    };
    if (action === "back") { if (LT.side === "list") LT.side = "groups"; else { closeLiveTv(); return; } }
    else if (action === "menu" || action === "hold") { if (LT.side === "list" && g.list[LT.ci]) ltMenu(g.list[LT.ci]); }
    else if (LT.side === "groups") {
      if (action === "up") { step(-1); LT.ci = 0; }
      else if (action === "down") { step(1); LT.ci = 0; }
      else if (g.id === "search" && (action === "ok" || !g.list.length)) { if (action === "ok" || action === "right") LT.pop = { kb: true, idx: 0 }; }
      else if ((action === "right" || action === "ok") && g.list.length) { LT.side = "list"; LT.ci = Math.min(LT.ci, g.list.length - 1); LT.ft = 0; atTime(); }   // back where you were
      else if (action === "ok") toast(g.id === "fav" ? "No favorites yet. ☰ on a channel adds one" : g.id === "recent" ? "Channels you watch show up here" : "Nothing here");
    } else {
      if (action === "up" && LT.ci > 0) { LT.ci--; atTime(); }
      else if (action === "down" && LT.ci < g.list.length - 1) { LT.ci++; atTime(); }
      else if ((action === "right" || action === "left") && g.list[LT.ci]) {
        var bl = ltBlocks(g.list[LT.ci], t0);
        if (action === "left" && LT.ti === 0) LT.side = "groups";
        else { LT.ti = Math.max(0, Math.min(bl.length - 1, LT.ti + (action === "right" ? 1 : -1))); LT.ft = Math.max(bl[LT.ti].s, Date.now() / 60000); }
      }
      else if (action === "ok" && g.list[LT.ci]) ltPlay(g.list[LT.ci]);
    }
    renderLiveTv();
  }
  function ltPlay(c) {
    var r = app && app.liveTvPlay ? app.liveTvPlay(c.l, c.p, c.n) : "preview";
    if (r === "preview") { toast("Would play " + c.n + " in VLC"); }
    else if (r === "novlc") { toast("Live TV plays in VLC. Opening it in the Appstore…"); if (window.Offshore && Offshore.launch) Offshore.launch("getvlc"); return; }
    else if (r === "gone") { toast("That channel changed. Reading your playlist again…"); app.liveTvRefresh(c.l); return; }
    LT.away = true; clearTimeout(ltPvTimer);             // VLC is opening: no preview until we're back (one stream)
    var k = ltKey(c), rec = ltRecent().filter(function (x) { return x !== k; });
    rec.unshift(k); save("livetvRecent", rec.slice(0, 12));
    kwAdd({ k: "tv", id: k, l: c.l, p: c.p, n: c.n });   // Keep watching (24f)
  }
  // The preview, like a cable box's: the highlighted channel plays muted at the top right once you've stopped on it
  // for a moment (scrolling past channels doesn't open each one). The app draws it over the .lt-pv box, which shows
  // the channel, "Loading" or why there's no picture. Off in Settings › Live TV; never in VLC's way (one stream).
  var ltPvTimer = 0;
  function ltPreviewOn() { return load("livetvPreview") !== "off"; }
  function ltPreviewFor(c) {
    var key = c ? ltKey(c) + "|" + c.p : "";
    LT.pvChan = c;
    if (key !== LT.pvKey) {
      clearTimeout(ltPvTimer);
      if (LT.pvSeq && app && app.liveTvPreviewStop) app.liveTvPreviewStop();
      LT.pvKey = key; LT.pvSeq = 0; LT.pvSt = c ? "wait" : ""; LT.pvTry = 0;
      if (c && ltPreviewOn() && app && app.liveTvPreview) ltPvTimer = setTimeout(function () { ltPreviewStart(c, key); }, 900);
    }
    ltPvDraw();
  }
  function ltPreviewStart(c, key) {
    if (!LT.open || LT.pvKey !== key) return;
    // Measured against the stage, which fills the screen: the zoom cancels out, whichever way the WebView reports it.
    var box = document.getElementById("ltPv").getBoundingClientRect(), sr = stage.getBoundingClientRect();
    var r = String(app.liveTvPreview(c.l, c.p, c.n, (box.left - sr.left) / sr.width, (box.top - sr.top) / sr.height, box.width / sr.width, box.height / sr.height) || "");
    if (r === "gone" && app.liveTvRefresh) app.liveTvRefresh(c.l);    // the playlist moved: read it again (the guide rebuilds)
    if (r.indexOf("ok:") === 0) { LT.pvSeq = +r.slice(3); LT.pvSt = "loading"; }
    else LT.pvSt = r === "insecure" ? "insecure" : "error";
    ltPvDraw();
  }
  window.guestLtPreview = function (seq, st) {
    if (seq !== LT.pvSeq || !LT.open) return;
    LT.pvSt = st;
    if (st === "error") {
      LT.pvSeq = 0;
      if (!LT.pvTry && LT.pvChan) {                       // one more try a few seconds later (a slow start, a blip)
        LT.pvTry = 1; var c = LT.pvChan, key = LT.pvKey;
        clearTimeout(ltPvTimer); ltPvTimer = setTimeout(function () { if (LT.pvKey === key) ltPreviewStart(c, key); }, 5000);
      }
    }
    ltPvDraw();
  };
  function ltShown() {                                    // back from VLC or another app: the app stopped the preview
    if (!LT.open) return;
    LT.away = false; LT.pvKey = "-"; LT.pvSeq = 0;       // "-": not a channel, so the one you're on starts again
    renderLiveTv();
  }
  function ltPvDraw() {
    var el = document.getElementById("ltPv"), c = LT.pvChan, st = LT.pvSt, msg;
    if (!el) return;
    if (!c) { el.innerHTML = '<span>' + (ltPreviewOn() ? "Highlight a channel to preview it here" : "Preview is off. Settings › Live TV turns it on") + "</span>"; return; }
    msg = !ltPreviewOn() ? "Preview is off" : !(app && app.liveTvPreview) ? "The preview plays on the TV" :
          st === "insecure" ? "No preview for this channel. OK watches it in VLC" : st === "error" ? "No picture for the preview. OK watches it in VLC" :
          st === "wait" ? "" : "Loading preview…";
    el.innerHTML = ltMono(ltShowName(c.n)) + "<span>" + esc(msg || ltShowName(c.n)) + "</span>";
  }
  // The app read a playlist (after adding, refreshing or a day-old check).
  window.guestLiveTv = function (id, error, count) {
    var l = (ltState().lists || []).filter(function (x) { return x.id === id; })[0], name = l ? l.name : "Your playlist";
    if (custOpen && /^live/.test(custMode)) renderCustom();
    if (error) toast("Live TV: " + error);
    else if (custOpen || !LT.open) toast(name + ": " + count.toLocaleString() + " channels ready");
    if (!error && LT.open) { LT_GCATS = {}; LT_GUIDE = {}; LT.st = ltState(); ltRebuild(); }   // never play from an old lineup
    if (!error && !APPS.some(function (a) { return a.id === LIVETV_ID; })) reloadOnClose = true;   // the Live TV tile appears
  };
  window.guestLiveTvGuide = function (id, error, count) {   // a guide was read: draw the new listings
    LT_GUIDE = {};
    if (LT.open) renderLiveTv();
    if (custOpen && /^live/.test(custMode)) renderCustom();
    if (error && (custOpen || LT.open)) toast("Live TV guide: " + error);
  };
  window.guestLiveTvAdded = function () {
    LTPHONE = null;
    if (custOpen && custMode === "livephone") { custMode = "livetv"; custRow = 0; renderCustom(); }
    toast("Playlist added. Reading your channels…");
  };
  window.guestLiveTvPhoneEnded = function () { if (custOpen && custMode === "livephone") { LTPHONE = null; custMode = "livetv"; custRow = 0; renderCustom(); toast("Phone link closed"); } };

  // Settings > Live TV
  function liveTvRows() {
    var st = ltState(), rows = [{ label: "Watch channels from your own playlist (M3U), like a cable box. Add only playlists you have the right to watch; Offshore doesn't include or suggest any.", act: true, none: true }];
    (st.lists || []).forEach(function (l) {
      rows.push({ label: l.name, act: true, id: "ltlist", lid: l.id,
                  value: l.error ? l.error + " · OK tries again" : l.at ? l.count.toLocaleString() + " channels · read " + ago2(l.at) + "  ↻" : "Reading…",
                  note: "OK reads this playlist again now. It's also read again by itself when Live TV opens and it's a day old." });
    });
    if (st.lists && st.lists.length) rows.push({ label: "Open Live TV", value: "›", act: true, id: "ltopen" });
    rows.push({ label: "Add a playlist from your phone", value: "›", act: true, id: "ltadd", note: "Your phone shows a short form: paste the playlist link your TV provider or service gave you." });
    rows.push({ label: "VLC, which plays the channels", value: !app ? "On the TV" : st.vlc ? "Installed  ✓" : "Get it from the Appstore  ›", act: true, id: "ltvlc",
                note: "VLC is free, from the Amazon Appstore. Offshore hands it the channel; Back in VLC returns to the guide." });
    if (st.lists && st.lists.length) {
      var P = ltPrefs(), nh = P.hide.ch.length + P.hide.cat.length + P.hide.cty.length;
      rows.push({ label: "Favorites", value: P.fav.length ? P.fav.length + (P.fav.length === 1 ? " channel" : " channels") : "None yet", act: true, id: "ltfavinfo",
                  note: "In Live TV, highlight a channel and press ☰ (or hold OK) to add it to Favorites, move it up or down, or hide it." });
      var hc = ltHome();
      if (hc) rows.push({ label: "International channels", value: ltAllCountries() ? "On" : "Off · " + ltCountryName(hc) + " only", adj: true, id: "ltregion",
                          note: ltAllCountries() ? "Channels from every country in your playlist, with a Countries section in the guide. ◀ ▶ turns it off." :
                                "Live TV shows " + ltCountryName(hc) + " channels only, from this TV's location. ◀ ▶ adds channels from other countries." });
      var luAll = load("livetvLineup");
      if (luAll && luAll.ch && luAll.ch.length) rows.push({ label: "Channel numbers", value: ltLineup() ? (luAll.name || "Your cable lineup") + (LT.luCount ? " · " + LT.luCount + " matched" : "") : "Offshore's own", adj: true, id: "ltlineup",
                  note: ltLineup() ? "Channels on your cable lineup have its numbers; the rest come after. ◀ ▶ switches to Offshore's own numbers." : "◀ ▶ uses your cable lineup's numbers again." });
      rows.push({ label: "Preview the highlighted channel", value: ltPreviewOn() ? "On" : "Off", adj: true, id: "ltpreview",
                  note: "A small, silent picture of the channel you stop on, at the top right of the guide. Only for channels on a secure (https) link." });
      rows.push({ label: "Hidden", value: nh ? nh + "  ›" : "Nothing hidden", act: true, id: "lthidden", note: "Channels, categories and countries you hid in Live TV. OK on one shows it again." });
      rows.push({ label: "Remove a playlist", value: "›", act: true, id: "ltdel" });
    }
    rows.push({ label: "Links stay on this TV only, out of its backups. Nothing is recorded or shared.", act: true, none: true });
    return rows;
  }
  function liveTvHiddenRows() {
    var P = ltPrefs(), rows = [];
    P.hide.cty.forEach(function (c) { rows.push({ label: ltFlag(c) + "  " + ltCountryName(c), value: "Country · OK shows it", act: true, hk: "cty", hv: c }); });
    P.hide.cat.forEach(function (c) { rows.push({ label: c, value: "Category · OK shows it", act: true, hk: "cat", hv: c }); });
    P.hide.ch.forEach(function (k) { rows.push({ label: k.slice(k.indexOf("|") + 1), value: "Channel · OK shows it", act: true, hk: "ch", hv: k }); });
    return rows.length ? rows : [{ label: "Nothing hidden", act: true, none: true }];
  }
  function liveTvDelRows() {
    var ls = ltState().lists || [];
    return ls.length ? ls.map(function (l) { return { label: l.name, value: "OK removes it from this TV", act: true, lid: l.id }; })
                     : [{ label: "No playlists on this TV", act: true, none: true }];
  }
  function livePhoneRows() {
    if (!LTPHONE || !LTPHONE.url) return [{ label: app ? "Couldn't find this TV's address. Check that it's on Wi-Fi or Ethernet." : "Adding from a phone works on the TV", act: true, none: true }];
    return [{ label: "On your phone or computer (same Wi-Fi), open:", act: true, none: true },
            { label: LTPHONE.url.replace(/^http:\/\//, ""), value: "", act: true, id: "addr" },
            { label: "Code", value: LTPHONE.code, act: true, id: "code" },
            { label: "Paste your playlist link there, enter the code and confirm you have the right to watch these channels.", act: true, none: true },
            { label: "This stays open for 10 minutes, or until a playlist is added. Back closes it.", act: true, none: true }];
  }
  function liveTvSummary() {
    var ls = ltState().lists || [];
    if (!ls.length) return app || ltDemoOn ? "Add your own channels" : "On the TV";
    var n = ls.reduce(function (s, l) { return s + (l.count || 0); }, 0);
    return n.toLocaleString() + " channels";
  }
  function liveTvSettingsNav(action, rows) {
    var r = rows[custRow];
    if (r && r.id === "ltregion" && (action === "ok" || action === "left" || action === "right")) {
      save("livetvRegion", ltAllCountries() ? "home" : "all");
      toast(ltAllCountries() ? "International channels on" : "International channels off: " + ltCountryName(ltHome()) + " only");
      return;
    }
    if (r && r.id === "ltlineup" && (action === "ok" || action === "left" || action === "right")) {
      save("livetvLineupOff", ltLineup() ? "1" : "0");
      toast(ltLineup() ? "Channel numbers from your cable lineup" : "Offshore's own channel numbers");
      return;
    }
    if (r && r.id === "ltpreview" && (action === "ok" || action === "left" || action === "right")) {
      save("livetvPreview", ltPreviewOn() ? "off" : "on");
      ltPreviewFor(null);
      toast(ltPreviewOn() ? "Channel preview on" : "Channel preview off");
      return;
    }
    if (!r || action !== "ok") return;
    if (custMode === "livehidden") {
      if (!r.hk) return;
      var P = ltPrefs(); P.hide[r.hk] = P.hide[r.hk].filter(function (x) { return x !== r.hv; }); ltSavePrefs(P);
      toast(r.label.trim() + " is back in Live TV");
      var left = liveTvHiddenRows(); if (!left[0].hk) { custMode = "livetv"; custRow = 0; } else custRow = Math.min(custRow, left.length - 1);
      return;
    }
    if (custMode === "livedel") {
      if (!r.lid) return;
      if (app && app.liveTvRemove) app.liveTvRemove(r.lid);
      toast("Removed " + r.label + " from this TV"); reloadOnClose = true;
      if (!liveTvDelRows()[0].lid) { custMode = "livetv"; custRow = 0; }
      return;
    }
    if (r.id === "ltlist") { if (app && app.liveTvRefresh) { app.liveTvRefresh(r.lid); toast("Reading " + r.label + "…"); } else toast("Would read it again"); }
    else if (r.id === "ltopen") { closeCustom(); openLiveTv(); }
    else if (r.id === "ltadd") {
      try { LTPHONE = app && app.liveTvPhoneStart ? JSON.parse(app.liveTvPhoneStart()) : null; } catch (e) { LTPHONE = null; }
      custMode = "livephone"; custRow = 1;
    }
    else if (r.id === "ltvlc") { if (app && !ltState().vlc) { closeCustom(); Offshore.launch("getvlc"); } else if (!app) toast("Opens VLC in the Appstore on the TV"); }
    else if (r.id === "ltdel") { custMode = "livedel"; custRow = 0; }
    else if (r.id === "lthidden") { if (liveTvHiddenRows()[0].hk) { custMode = "livehidden"; custRow = 0; } }
    else if (r.id === "ltfavinfo") toast("In Live TV: ☰ on a channel adds it to Favorites");
  }
