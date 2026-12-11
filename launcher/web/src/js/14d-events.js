  // ---- Events: countdowns to things you go to (Settings > Sports, lottery & events > Events) -------------------------
  // Added from a phone (Home.eventPhoneStart): a name and the event's website. Twice a day the TV reads the page
  // (Home.fetchEvent, words only) for its dates, "May 7 & 8, 2027", "June 12–14, 2027" or "Saturday, July 4, 2027",
  // and counts down to the first one not over yet, so next year's date appears once the page has it. If the page links
  // to a 50/50 raffle (Fanthem's 5050raffle.org, used by fire companies and charities), its jackpot and drawing show too.
  // Kept on this TV only (localStorage "events", in the TV's backup like calendars).
  var EVENT_INFO = {}, eventsTimer = 0, EVPHONE = null;
  var EV_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function eventList() { var l = load("events"); return Array.isArray(l) ? l : []; }
  function viaEvent(url) {
    return new Promise(function (res, rej) {
      if (!app || !app.fetchEvent) { rej(new Error("app only")); return; }
      var id = "f" + (++fetchSeq);
      pendingFetch[id] = [res, rej];
      setTimeout(function () { if (pendingFetch[id]) { delete pendingFetch[id]; rej(new Error("timeout")); } }, 90000);
      app.fetchEvent(id, url);
    });
  }
  // Every date range on the page, as {start, end} (local midnight to the end of the last day).
  function eventDates(text) {
    var out = [], re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:&|-|–|—|and|through|to)\s*(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(\d{1,2})(?:st|nd|rd|th)?)?,?\s+(20\d\d)\b/gi, m;
    while ((m = re.exec(text))) {
      var mo = EV_MONTHS.indexOf(m[1].toLowerCase()), mo2 = m[3] ? EV_MONTHS.indexOf(m[3].toLowerCase()) : mo, y = +m[5];
      var s = new Date(y, mo, +m[2]), e = new Date(y, mo2, m[4] ? +m[4] : +m[2], 23, 59);
      if (s.getDate() !== +m[2] || e < s || e - s > 21 * 86400000) continue;      // not a real date, or not one event
      out.push({ start: s.getTime(), end: e.getTime() });
    }
    return out;
  }
  // A 50/50's own page, not one charity's page inside it (those show the charity's sales, often $0): the pot is the
  // whole raffle's.
  function raffleMain(url) { return url.replace(/\/charities\/.*$/, "").replace(/[?#].*$/, ""); }
  function raffleRead(info) {
    return viaEvent(info.raffleUrl).then(function (r) {
      var x = JSON.parse(r), jackpot = +x.raised || +x.total + +x.seed || +x.guarantee || 0;   // the pot as shown, else sales + seed
      info.raffle = jackpot ? { name: x.name || "50/50", jackpot: jackpot, end: x.end ? new Date(x.end).getTime() : 0, at: Date.now() } : null;
    }).catch(function () {});
  }
  // The pot grows all day: every 15 minutes while a raffle is on (the event pages themselves, twice a day).
  var raffleTimer = 0;
  function refreshRaffles() {
    clearTimeout(raffleTimer);
    var infos = eventList().map(function (ev) { return EVENT_INFO[ev.id]; }).filter(function (i) { return i && i.raffleUrl; });
    if (!infos.length) return;
    Promise.all(infos.map(raffleRead)).then(function () {
      var keep = load("eventcache") || {};
      eventList().forEach(function (ev) { if (EVENT_INFO[ev.id]) keep[ev.id] = EVENT_INFO[ev.id]; });
      save("eventcache", keep);
      renderScores();
    });
    raffleTimer = setTimeout(refreshRaffles, 15 * 60000);
  }
  function refreshEvents() {
    clearTimeout(eventsTimer);
    var list = eventList(), now = Date.now();
    if (!list.length) { renderScores(); return; }
    var cache = load("eventcache") || {};
    list.forEach(function (ev) { if (cache[ev.id] && !EVENT_INFO[ev.id]) EVENT_INFO[ev.id] = cache[ev.id]; });
    Promise.all(list.map(function (ev) {
      return viaEvent(ev.url).then(function (t) {
        var o = JSON.parse(t), dates = eventDates(o.text || "").filter(function (d) { return d.end > now; }).sort(function (a, b) { return a.start - b.start; });
        var info = EVENT_INFO[ev.id] || {};
        if (dates.length) { info.start = dates[0].start; info.end = dates[0].end; }
        else if (info.end && info.end < now) { info.start = info.end = 0; }        // over; next year's date isn't out yet
        info.raffleUrl = raffleMain(String(ev.raffle || o.raffle || ""));   // a raffle set for this event wins over one the page links to
        info.at = now;
        EVENT_INFO[ev.id] = info;
        return info.raffleUrl ? raffleRead(info) : (info.raffle = null);
      }).catch(function () {                                // one bad page (or one that isn't JSON) doesn't lose the others;
        if (!ev.raffle) return;                             // a raffle set for the event is still read without it
        var info = EVENT_INFO[ev.id] = EVENT_INFO[ev.id] || {};
        info.raffleUrl = raffleMain(String(ev.raffle));
        return raffleRead(info);
      });
    })).then(function () {
      var keep = {};
      list.forEach(function (ev) { if (EVENT_INFO[ev.id]) keep[ev.id] = EVENT_INFO[ev.id]; });
      save("eventcache", keep);
      renderScores();
      clearTimeout(raffleTimer); raffleTimer = setTimeout(refreshRaffles, 15 * 60000);
    });
    eventsTimer = setTimeout(refreshEvents, 6 * 3600000);
  }
  // "152 days" · "Tomorrow" · "In 5 hours" · "Today" · "On now".
  function untilText(start, end) {
    var now = Date.now();
    if (now >= start && now <= end) return T("On now");
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var days = Math.round((new Date(start).setHours(0, 0, 0, 0) - d0) / 86400000);
    return days <= 0 ? T("Today") : days === 1 ? T("Tomorrow") : days + " " + T("days");
  }
  function rangeText(s, e) {
    var a = new Date(s), b = new Date(e), mo = { month: "short" };
    if (a.toDateString() === b.toDateString()) return dayText(s, { month: "short", day: "numeric" });
    return a.getMonth() === b.getMonth() ? dayText(s, mo) + " " + a.getDate() + "–" + b.getDate() : dayText(s, { month: "short", day: "numeric" }) + " – " + dayText(e, { month: "short", day: "numeric" });
  }
  // The rows for Your teams (14c): the countdown, then its 50/50 under it.
  function eventItems() {
    return eventList().map(function (ev) {
      var i = EVENT_INFO[ev.id] || {};
      return { event: ev, info: i, date: i.start || 9e15 };
    });
  }
  var EV_ICON = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  function eventRows(x) {
    var i = x.info, now = Date.now(), rows = [], on = i.start && now >= i.start && now <= i.end;
    var mark = el("span", "lg ico"); mark.innerHTML = EV_ICON;                        // a fixed drawing, no outside text
    rows.push(cells(el("div", "tr ev" + (on ? " on" : "")), mark, "", x.event.name,
      el("span", "d hi", i.start ? untilText(i.start, i.end) : ""),
      i.start ? rangeText(i.start, i.end) : i.at ? T("Next date not out yet") : T("Checking the date…"), on));
    if (i.raffle && (!i.raffle.end || i.raffle.end > now - 3600000)) {
      rows.push(cells(el("div", "tr ev sub"), el("span", "lg"), "", el("b", "t k", "50/50"),
        el("span", "d money", "$" + Math.round(i.raffle.jackpot).toLocaleString("en-US")),
        i.raffle.end ? T("Drawing") + " " + dayText(i.raffle.end, { weekday: "short", month: "short", day: "numeric" }) + " " + hm(i.raffle.end) : ""));
    }
    return rows;
  }
  function eventText(x) {
    var i = x.info;
    return x.event.name + ": " + (i.start ? untilText(i.start, i.end) + " · " + rangeText(i.start, i.end) : T("date not out yet")) + (i.raffle ? " · 50/50 $" + Math.round(i.raffle.jackpot).toLocaleString("en-US") : "");
  }
  // From the phone form.
  window.guestEventAdd = function (name, url) {
    var list = eventList();
    list.push({ id: "e" + Date.now().toString(36), name: name, url: url });
    save("events", list);
    if (custOpen && custMode === "evphone") { if (app && app.calPhoneStop) app.calPhoneStop(); EVPHONE = null; custMode = "events"; custRow = 0; renderCustom(); }
    toast(T("Added") + " " + name);
    refreshEvents();
  };
  function eventRowsSettings() {
    var rows = [{ label: "Add an event from your phone", value: "›", act: true, id: "phone" }];
    eventList().forEach(function (ev) {
      var i = EVENT_INFO[ev.id] || {};
      rows.push({ label: ev.name, value: (i.start ? rangeText(i.start, i.end) : i.at ? "No date found yet" : "Checking…") + (i.raffle ? " · 50/50" : "") + " · ◀ removes", act: true, ev: ev.id });
    });
    rows.push({ label: "Paste the event's website on your phone. The TV finds the date on that page, and next year's when it's posted. A 50/50 raffle the page links to shows its jackpot.", act: true, none: true });
    return rows;
  }
  function eventPhoneRows() {
    if (!EVPHONE || !EVPHONE.url) return [{ label: app ? "Couldn't find this TV's address. Check that it's on Wi-Fi or Ethernet." : "Adding from a phone works on the TV", act: true, none: true }];
    return [{ label: "On your phone or computer (same Wi-Fi), open:", act: true, none: true },
            { label: EVPHONE.url.replace(/^http:\/\//, ""), value: "", act: true, id: "addr" },
            { label: "Code", value: EVPHONE.code, act: true, id: "code" },
            { label: "This stays open for 10 minutes, or until an event is added. Back closes it.", act: true, none: true }];
  }
  function eventNav(action, rows) {
    var r = rows[custRow];
    if (!r) return;
    if (r.id === "phone" && action === "ok") {
      try { EVPHONE = app && app.eventPhoneStart ? JSON.parse(app.eventPhoneStart()) : null; } catch (e) { EVPHONE = null; }
      custMode = "evphone"; custRow = 1;
    } else if (r.ev && action === "left") {
      var ev = eventList().filter(function (x) { return x.id === r.ev; })[0];
      save("events", eventList().filter(function (x) { return x.id !== r.ev; }));
      delete EVENT_INFO[r.ev];
      toast(T("Removed") + " " + (ev ? ev.name : ""));
      renderScores();
    } else if (r.ev && action === "ok") { toast(T("Checking…")); refreshEvents(); }
  }
