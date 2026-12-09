  // ---- Lottery (Settings > Sports & lottery > Lottery games) --------------------------------------------------------
  // Powerball, Mega Millions and this TV's state lottery games, each on or off (PREFS.lottoGames: "pb", "mm", "PA:cash5"…).
  // The state comes from the TV's location (Settings > This TV > Location, by ZIP code).
  // Sources, all official:
  //  - A state with a lottery feed (STATE_LOTTO): that feed has every game, Powerball and Mega Millions included, with
  //    numbers and next jackpots (Pennsylvania: the PA Lottery's winning numbers feed, published through FeedBlitz).
  //  - Elsewhere: Mega Millions from megamillions.com's draw data (JSON in an XML wrapper); Powerball from
  //    powerball.com's home page, which its servers often send brotli-compressed (Android can't read that), so when it
  //    can't be read, the numbers come from the New York Lottery's open data (data.ny.gov) without the jackpot.
  // Shown in the scores row under your teams, or in its place when sports is off (renderScores); more than three take
  // turns like live games. A notice when new numbers come in. Powerball and Mega Millions aren't sold in AL, AK, HI,
  // NV or UT: their cards say so there. Refresh: hourly, every 15 min once a drawing is due.
  var LOTTO = {}, lottoTimer = 0, lottoAt = 0;
  var LOTTO_NOT_SOLD = ["AL", "AK", "HI", "NV", "UT"];
  // Draw days (0 = Sunday) and Eastern times for working out the next drawing when a source doesn't say.
  var LOTTO_MAIN = [
    { id: "pb", name: "Powerball", count: 5, tag: "PB", ball: "pb", days: [1, 3, 6], h: 22, m: 59 },
    { id: "mm", name: "Mega Millions", count: 5, tag: "MB", ball: "mm", days: [2, 5], h: 23, m: 0 }
  ];
  // State lotteries with an official feed. Games: feed title, how many numbers, the extra ball's tag, draw time (ET).
  var STATE_LOTTO = {
    PA: { name: "PA Lottery", url: "https://feeds.feedblitz.com/PennsylvaniaLottery-WinningNumbers", games: [
      { id: "cash5", name: "Cash 5", title: "Cash 5", count: 5, h: 18, m: 59 },
      { id: "match6", name: "Match 6", title: "Match 6", count: 6, h: 18, m: 59 },
      { id: "th", name: "Treasure Hunt", title: "Treasure Hunt", count: 5, h: 13, m: 35 },
      { id: "mfl", name: "Millionaire for Life", title: "Millionaire for Life", count: 5, tag: "Mill Ball", h: 23, m: 15, days: [0, 1, 2, 3, 4, 5, 6] },
      { id: "pick2", name: "Pick 2", title: "PICK 2", count: 2, tag: "WB", pick: true },
      { id: "pick3", name: "Pick 3", title: "PICK 3", count: 3, tag: "WB", pick: true },
      { id: "pick4", name: "Pick 4", title: "PICK 4", count: 4, tag: "WB", pick: true },
      { id: "pick5", name: "Pick 5", title: "PICK 5", count: 5, tag: "WB", pick: true }
    ] }
  };
  function lottoState() { var m = /,\s*([A-Z]{2})$/.exec((LOC && !LOC.unsupported && LOC.name) || ""); return m ? m[1] : ""; }
  // Every game this TV can show, in list order: Powerball, Mega Millions, then the state's own.
  function lottoAll() {
    var st = lottoState(), s = STATE_LOTTO[st];
    return LOTTO_MAIN.concat(s ? s.games.map(function (g) { return Object.assign({ state: st, key: st + ":" + g.id, ball: "st" }, g); }) : []);
  }
  function lottoKey(g) { return g.key || g.id; }
  function lottoGames() {
    if (PREFS.lotto && PREFS.lotto !== "off" && !(PREFS.lottoGames || []).length)          // a test build's older setting
      PREFS.lottoGames = PREFS.lotto === "both" ? ["pb", "mm"] : [PREFS.lotto];
    var on = PREFS.lottoGames || [];
    return lottoAll().filter(function (g) { return on.indexOf(lottoKey(g)) >= 0; });
  }

  // A time of day in Eastern time on a date: Eastern is UTC-5 in winter, UTC-4 in summer (the TV's time zone data says which).
  function lottoEt(y, m, d, h, min) {
    var noon = new Date(Date.UTC(y, m - 1, d, 12)), etHour = +noon.toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false });
    return Date.UTC(y, m - 1, d, h + (12 - etHour), min);
  }
  function lottoYmd(t) {                               // a time -> its Eastern date [y, m, d] and weekday
    var p = new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric", weekday: "short" });
    var a = /(\w+), (\d+)\/(\d+)\/(\d+)/.exec(p);
    return { y: +a[4], m: +a[2], d: +a[3], wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(a[1]) };
  }
  function lottoNextDraw(g, after) {                   // the first drawing after a time, from the game's draw days
    for (var i = 1; i <= 8; i++) {
      var e = lottoYmd(after + i * 86400000 - 43200000), t = lottoEt(e.y, e.m, e.d, g.h, g.m);
      if (g.days.indexOf(e.wd) >= 0 && t > after + 3600000) return t;
    }
    return 0;
  }
  var LT_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function lottoPbDate(s, g) {                         // "Sat, Dec 5, 2026" -> that day's drawing
    var m = /([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})/.exec(s || "");
    return m && LT_MONTHS[m[1].toLowerCase()] ? lottoEt(+m[3], LT_MONTHS[m[1].toLowerCase()], +m[2], g.h, g.m) : 0;
  }
  function lottoUsDate(s, h, m) { var a = /(\d\d)\/(\d\d)\/(\d{4})/.exec(s || ""); return a ? lottoEt(+a[3], +a[1], +a[2], h || 0, m || 0) : 0; }
  // "$110 Million" / "$110,000,000" / 781000000 -> "$110M" / "$781M"; "$46.3 Million" -> "$46.3M"; "$1.25 Billion" ->
  // "$1.25B"; under a million in full: "$150,000".
  function lottoMoney(v) {
    if (typeof v === "string") {
      var m = /\$?\s*([\d.,]+)\s*(Million|Billion)?/i.exec(v);
      if (!m) return "";
      v = parseFloat(m[1].replace(/,/g, "")) * (!m[2] ? 1 : /^b/i.test(m[2]) ? 1e9 : 1e6);
    }
    if (!(v > 0)) return "";
    if (v >= 1e9) return "$" + (Math.round(v / 1e7) / 100) + "B";
    if (v >= 1e6) return "$" + (v < 1e8 ? Math.round(v / 1e5) / 10 : Math.round(v / 1e6)) + "M";
    return "$" + Math.round(v).toLocaleString("en-US");
  }
  function lottoPlain(s) { return String(s).replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(); }

  // powerball.com: the "Winning Numbers" card (date, five white balls, the Powerball, Power Play) and the "Next Drawing"
  // card (date, estimated jackpot, cash value).
  function parsePowerball(html, g) {
    var win = html.indexOf("Winning Numbers"), next = html.indexOf("Next Drawing");
    if (win < 0 || next < 0) throw new Error("powerball.com: unreadable (" + html.length + " characters)");
    var part = html.slice(win, next), ballsAt = /white-balls[^>]*>\s*<div>\s*(\d+)\s*</g, b, white = [];
    while ((b = ballsAt.exec(part)) && white.length < 5) white.push(+b[1]);
    var red = /class="(?:[^"]*\s)?powerball(?:\s[^"]*)?"[^>]*>\s*<div>\s*(\d+)\s*</.exec(part);
    var date = /title-date[^>]*>([^<]+)</.exec(part), pp = /class="multiplier"[^>]*>\s*(\d+)\s*x/i.exec(part);
    var rest = html.slice(next), ndate = /title-date[^>]*>([^<]+)</.exec(rest);
    var jack = /Estimated Jackpot\s*<\/span>\s*<span[^>]*>([^<]+)</.exec(rest), cash = /Cash Value\s*<\/span>\s*<span[^>]*>([^<]+)</.exec(rest);
    if (white.length !== 5 || !red || !date) throw new Error("powerball.com: numbers not found");
    return { drawn: lottoPbDate(date[1], g), white: white, special: +red[1], mult: pp ? +pp[1] : 0,
             next: ndate ? lottoPbDate(ndate[1], g) : 0, jackpot: jack ? lottoMoney(lottoPlain(jack[1])) : "", cash: cash ? lottoMoney(lottoPlain(cash[1])) : "" };
  }
  // New York Lottery open data: the latest Powerball numbers ("03 08 36 38 44 07", Power Play "2"), no jackpot.
  function nyPowerball(g) {
    return getJson("https://data.ny.gov/resource/d6yy-54nr.json?$order=draw_date%20DESC&$limit=1").then(function (j) {
      var r = j[0], n = (r.winning_numbers || "").trim().split(/\s+/).map(Number), a = /^(\d{4})-(\d\d)-(\d\d)/.exec(r.draw_date || "");
      if (n.length < 6 || !a) throw new Error("data.ny.gov: no numbers");
      var drawn = lottoEt(+a[1], +a[2], +a[3], g.h, g.m);
      return { drawn: drawn, white: n.slice(0, 5), special: n[5], mult: +r.multiplier || 0, next: lottoNextDraw(g, drawn), jackpot: "", cash: "" };
    });
  }
  // megamillions.com: <string xmlns="http://tempuri.org/">{"Drawing":{...},"Jackpot":{...},"NextDrawingDate":"..."}</string>
  function parseMegaMillions(text, g) {
    var m = /<string[^>]*>([\s\S]*)<\/string>/.exec(text), j = JSON.parse(m ? m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&") : text);
    var d = j.Drawing || {}, jp = j.Jackpot || {};
    var day = function (s) { var a = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ""); return a ? lottoEt(+a[1], +a[2], +a[3], g.h, g.m) : 0; };
    if (!d.N5 || !d.MBall) throw new Error("megamillions.com: numbers not found");
    return { drawn: day(d.PlayDate), white: [d.N1, d.N2, d.N3, d.N4, d.N5], special: d.MBall, mult: d.Megaplier > 0 ? d.Megaplier : 0,
             next: day(j.NextDrawingDate), jackpot: lottoMoney(jp.NextPrizePool), cash: lottoMoney(jp.NextCashValue), won: jp.Winners > 0 };
  }
  // A state feed (RSS): one item per drawing, newest first. Title "Cash 5 - 12/05/2026" (Pick games: "PICK 3 (DAY) - …"
  // for the midday drawing), description "Winning Numbers: 9 11 18 27 42 [PB: 7 PP: 2]<br />Cash 5 jackpot for
  // 12/06/2026 is $150,000" (Powerball and Mega Millions: "Est. Annuity for … is …", "Est. Cash for … is …").
  function parseStateFeed(xml, games) {
    var out = {}, items = xml.split(/<item[\s>]/).slice(1);
    items.forEach(function (it) {
      var title = lottoPlain((/<title>([\s\S]*?)<\/title>/.exec(it) || [])[1] || "").replace(/^<!\[CDATA\[|\]\]>$/g, "");
      var desc = (/<description>([\s\S]*?)<\/description>/.exec(it) || [])[1] || "";
      desc = desc.replace(/^\s*<!\[CDATA\[/, "").split(/<div|<\?xml/)[0];
      var name = title.split(" - ")[0].trim(), day = /\(DAY\)/i.test(name), base = name.replace(/\s*\(DAY\)\s*/i, "").trim();
      games.forEach(function (g) {
        if (base.toLowerCase() !== (g.title || g.name).toLowerCase()) return;
        var k = lottoKey(g), when = lottoUsDate(title, g.pick ? (day ? 13 : 18) : g.h, g.pick ? (day ? 35 : 59) : g.m);
        if (out[k] && out[k].drawn >= when) return;                          // newest only
        var text = lottoPlain(desc.replace(/<br\s*\/?>/gi, " | ")), nums = /Winning Numbers:\s*([^|]*)/.exec(text);
        if (!nums) return;
        var all = nums[1].trim(), firstTag = all.search(/[A-Za-z]/), plain = (firstTag < 0 ? all : all.slice(0, firstTag)).trim().split(/\s+/).map(Number);
        var tagVal = function (t) { var x = new RegExp(t.replace(/ /g, "\\s*") + ":\\s*(\\d+)", "i").exec(all); return x ? +x[1] : null; };
        var jack = /(?:jackpot|Est\. Annuity) for (\d\d\/\d\d\/\d{4}) is (\$[\d,]+)/i.exec(text), cash = /Est\. Cash for \d\d\/\d\d\/\d{4} is (\$[\d,]+)/i.exec(text);
        var top = /Top Prize is (\$[\d,]+)( A Year For Life)?/i.exec(text);         // Millionaire for Life: a fixed top prize
        out[k] = { drawn: when, white: plain.slice(0, g.count), special: g.tag ? tagVal(g.tag) : null, mult: tagVal("PP") || 0, day: g.pick ? day : null,
                   next: jack ? lottoUsDate(jack[1], g.h, g.m) : g.days ? lottoNextDraw(g, when) : 0,
                   jackpot: jack ? lottoMoney(jack[2]) : top ? lottoMoney(top[1]) + (top[2] ? " " + T("a year for life") : "") : "", cash: cash ? lottoMoney(cash[1]) : "", won: /\b[1-9][\d,]* PA winners?\b/.test(text) && /jackpot/i.test(text) && !/rolls/i.test(text) };
      });
    });
    return out;
  }

  function lottery() {
    clearTimeout(lottoTimer);
    var games = lottoGames(), st = lottoState(), feed = STATE_LOTTO[st];
    if (!games.length) { renderScores(); return; }
    // A state feed covers every game it lists, Powerball and Mega Millions included; the rest come from their own sites.
    var fromFeed = feed ? games.filter(function (g) { return g.state === st || (g.id === "pb" || g.id === "mm"); }) : [];
    var looks = [];
    if (fromFeed.length) {
      var feedGames = fromFeed.map(function (g) { return g.state ? g : Object.assign({}, g, { title: g.name }); });
      looks.push(getText(feed.url).then(function (xml) {
        var got = parseStateFeed(xml, feedGames);
        fromFeed.forEach(function (g) { if (got[lottoKey(g)]) lottoGot(g, got[lottoKey(g)]); else console.info("lottery: " + g.name + " not in the " + feed.name + " feed"); });
      }).catch(function (e) { console.info("lottery: " + feed.name + " feed: " + (e && e.message || e)); }));
    }
    games.filter(function (g) { return fromFeed.indexOf(g) < 0 && !g.state; }).forEach(function (g) {
      var p = g.id === "pb" ? getText("https://www.powerball.com/").then(function (t) { return parsePowerball(t, g); })
          .catch(function (e) { console.info("lottery: " + e.message + "; numbers from data.ny.gov"); return nyPowerball(g); })
        : getText("https://www.megamillions.com/cmspages/utilservice.asmx/GetLatestDrawData").then(function (t) { return parseMegaMillions(t, g); });
      looks.push(p.then(function (r) { lottoGot(g, r); }).catch(function (e) { console.info("lottery: " + g.name + " " + (e && e.message || e)); }));
    });
    Promise.all(looks).then(function () {
      lottoAt = Date.now();
      renderScores();
      console.info("lottery: " + (st || "no state") + ", " + games.map(function (g) { var r = LOTTO[lottoKey(g)]; return g.name + (r ? " " + r.white.join("-") + (r.special != null ? "+" + r.special : "") + (r.jackpot ? " " + r.jackpot : "") : " unavailable"); }).join(", "));
      // A drawing that has happened without its numbers here yet: look every 15 min (they're usually up within the
      // hour); otherwise hourly (state games draw every day; jackpot estimates change).
      var due = games.some(function (g) { var r = LOTTO[lottoKey(g)]; return !r || (r.next && Date.now() > r.next + 10 * 60000); });
      lottoTimer = setTimeout(lottery, due ? 15 * 60000 : 3600000);
    });
  }
  function lottoGot(g, r) { var k = lottoKey(g), was = LOTTO[k]; r.at = Date.now(); LOTTO[k] = r; lottoNotice(g, r, was); }
  // New numbers: a notice (Notifications > Lottery drawings), once per drawing, remembered across restarts so the
  // same drawing isn't announced twice. Not for the numbers found when Offshore starts or a game is turned on.
  function lottoNotice(g, r, was) {
    var key = "lotto:" + lottoKey(g), seen = load(key);
    save(key, r.drawn);
    if (!was || seen == null || r.drawn <= seen || PREFS.lottoNotices === "off") return;
    var next = r.next && !g.pick ? T("Next") + " " + dayText(new Date(r.next), { weekday: "short" }) + (r.jackpot ? " " + r.jackpot : "") : "";
    guestNotice({ title: g.name + (g.pick ? " " + T(r.day ? "Day" : "Evening") : "") + ": " + r.white.join(" ") + (r.special != null ? "  ·  " + r.special : "") + (r.mult ? "  ·  " + r.mult + "x" : ""),
                  message: [r.won ? T("Jackpot won") : "", next, T("Check your ticket with the lottery")].filter(Boolean).join(" · "),
                  level: "info", source: g.state ? STATE_LOTTO[g.state].name : g.name });
  }
  // Back on the home screen after an app: numbers older than an hour are looked up again now.
  function lottoShown() { if (lottoGames().length && Date.now() - lottoAt > 3600000) lottery(); }

  // The lottery's rows for the trackers (14c): name, balls, then "$110M Mon" / "Tonight 6:59 PM" / "Evening Dec 5".
  function lottoRows() {
    var st = lottoState(), notSold = LOTTO_NOT_SOLD.indexOf(st) >= 0, now = Date.now();
    return lottoGames().map(function (g) {
      var r = LOTTO[lottoKey(g)];
      if (!r) return null;
      // "$110M · Mon 10:59 PM": the next jackpot and when it's drawn (this TV's time), so it reads at a glance.
      var pending = r.next && now > r.next, nextDay = r.next ? (lottoYmd(r.next).d === lottoYmd(now).d && r.next - now < 86400000 ? T("Tonight") : dayText(new Date(r.next), { weekday: "short" })) + " " + hm(r.next) : "";
      var tail = pending ? T("Drawing now · numbers soon")
        : g.pick ? T(r.day ? "Day" : "Evening") + " " + dayText(new Date(r.drawn), { month: "short", day: "numeric" }) + (nextDay ? " · " + T("next") + " " + nextDay : "")
        : [r.jackpot, nextDay].filter(Boolean).join(" · ");
      return { key: lottoKey(g), name: g.name, white: r.white, special: r.special, ball: g.ball, mult: r.mult, tail: tail,
               note: notSold && !g.state ? T("Not sold in") + " " + st : "", text: g.name + ": " + r.white.join(" ") + (r.special != null ? " · " + r.special : "") + (r.jackpot && !pending ? "  ·  " + T("Next") + " " + r.jackpot : "") };
    }).filter(Boolean);
  }
