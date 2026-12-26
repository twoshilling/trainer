/* The Spanish lesson rules, shared by the Spanish app and its Home Screen widget (the widget carries a copy of this file).
   The same as the Punjabi engine, plus levels: solid lines, passed steps, the placement check, new lines from your step, short lessons topped up.
   It decides what is in a lesson, what a mark does, and how two copies of the progress are joined.
   L      the lessons (lessons.json), or null when only marks are needed
   st     the progress: srs, found, beat, beatDay, mt, days, firstDay, sess
   today  () -> the local day as a number         now  () -> the time in ms
   A lesson is plain data: { d: day, i: next card, c: [cards], r: [got, close, missed], a: [ids missed once], t: last change }
   A card is { k: line | new | mistake | swap | daily, id: line, w: swap, q: mistake, p: the wrong line, n, o, a: again, f: from memory, z: the line's usual mistake } */
function Trainer(L, st, today, now) {
  'use strict';
  var T = {}, NEW_PER = 3, REVIEW_MAX = 12, SWAP_PER = 6, SOLID_GAP = 5, MIN_CARDS = 16, NEW_MAX = 6;
  function safe(k) { return k.replace(/[.$#\[\]\/]/g, '_'); }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  ['srs', 'found', 'beat', 'beatDay', 'mt', 'days', 'passed'].forEach(function (k) { if (!st[k]) st[k] = {}; });

  /* ---------- marks ---------- */
  T.seen = function (id) { return !!st.srs[id]; };
  T.idOf = function (c) { return c.k === 'swap' ? 'swap:' + c.w : c.id; };
  T.nextIv = function (id, r, again) {
    var c = st.srs[id], iv = c ? c.iv : 0;
    if (r === 'miss') return 0;
    if (again) return 1;
    if (r === 'close') return iv ? Math.max(1, Math.round(iv * 1.2)) : 1;
    return iv ? Math.max(iv + 1, Math.round(iv * 2.5)) : 2;
  };
  T.dueCount = function (day) { var n = 0; for (var k in st.srs) if (k.indexOf('swap:') !== 0 && st.srs[k].due <= day) n++; return n; };
  /* marks the next card of lesson x. r: got | close | miss | seen (a new line that was only shown). Returns what changed */
  T.rate = function (x, r) {
    var c = x.c[x.i], t = today(), at = now(), id = T.idOf(c), out = { ch: {} }, ch = out.ch;
    function later(card) { x.c.splice(Math.min(x.i + 4, x.c.length), 0, card); }
    function mistake(n) { st.mt[n] = at; ch['m/' + n] = 1; }
    if (r === 'seen') {
      if (!st.srs[id]) { st.srs[id] = { iv: 0, due: t + 1, reps: 0, lapses: 0, last: t, t: at }; ch['s/' + id] = 1; }
      later({ k: 'line', id: c.id, f: 1, z: c.z });
    } else {
      x.r[r === 'got' ? 0 : r === 'close' ? 1 : 2]++;
      if (c.k === 'mistake') {
        if (r === 'got' && st.beatDay[c.q] !== t) { st.beat[c.q] = (st.beat[c.q] || 0) + 1; st.beatDay[c.q] = t; mistake(c.q); if (st.beat[c.q] >= 3) out.beaten = c.q; }
        if (r === 'miss') { st.beat[c.q] = 0; st.beatDay[c.q] = t; mistake(c.q); }
      } else {
        var cur = st.srs[id] ? copy(st.srs[id]) : { iv: 0, due: t, reps: 0, lapses: 0 }, n = T.nextIv(id, r, c.a), gap = cur.last != null ? t - cur.last : cur.iv;
        if (r === 'miss') {
          cur.iv = 0; cur.due = t + 1; cur.lapses++; delete cur.solid;
          if (x.a.indexOf(id) < 0) { x.a.push(id); var b = copy(c); b.a = 1; later(b); }
          if (c.k !== 'swap' && c.z && !st.found[c.z]) { st.found[c.z] = 1; st.beat[c.z] = 0; mistake(c.z); out.found = c.z; }
        } else { cur.iv = n; cur.due = t + n; cur.reps++; if (r === 'got' && gap >= SOLID_GAP) cur.solid = 1; }
        cur.last = t; cur.t = at; st.srs[id] = cur; ch['s/' + id] = 1;
        if (c.k === 'daily') { st.firstDay = t; ch.f = 1; }
      }
    }
    if (!st.days[t]) { st.days[t] = 1; ch['d/' + t] = 1; }
    if (T.checkLevels) { var ups = T.checkLevels(ch); if (ups.length) out.ups = ups; }
    x.i++; x.t = at; ch.x = 1;
    return out;
  };

  /* ---------- the online copy: { s: marks, m: mistakes, d: days, f: day of the last first question, x: the lesson as text } ---------- */
  T.body = function (ch) {
    var out = {};
    Object.keys(ch).forEach(function (k) {
      var key = k.slice(2);
      if (k === 'x') { if (st.sess) out.x = JSON.stringify(st.sess); }
      else if (k === 'f') out.f = st.firstDay || 0;
      else if (k[0] === 's') { var e = st.srs[key]; out['s/' + safe(key)] = e ? { k: key, iv: e.iv, due: e.due, reps: e.reps, lapses: e.lapses, so: e.solid ? 1 : 0, l: e.last == null ? null : e.last, t: e.t || 1 } : { k: key, u: 1, t: ch[k] }; }
      else if (k[0] === 'm') out['m/' + safe(key)] = { k: key, f: st.found[key] ? 1 : 0, b: st.beat[key] || 0, d: st.beatDay[key] || 0, t: st.mt[key] || 1 };
      else if (k[0] === 'd') out['d/d' + key] = st.days[key] ? 1 : null;
      else if (k === 'pl') out.pl = st.placed || 0;
      else if (k[0] === 'p') out['p/' + safe(key)] = { k: key, d: st.passed[key] || 0 };
    });
    return out;
  };
  T.lessonToday = function () { return st.sess && st.sess.d === today() ? st.sess : null; };
  T.open = function () { var x = T.lessonToday(); return x && x.i < x.c.length ? x : null; };
  /* joins the online copy into st: for each line the later mark wins. Returns what is newer here, to send */
  T.merge = function (R) {
    R = R || {};
    var ch = {}, S = {}, M = {}, k, e, t;
    for (k in R.s || {}) S[R.s[k].k] = R.s[k];
    for (k in R.m || {}) M[R.m[k].k] = R.m[k];
    for (k in S) {
      e = S[k]; t = st.srs[k] ? st.srs[k].t || 1 : 0;
      if (e.t > t) { if (e.u) delete st.srs[k]; else { st.srs[k] = { iv: e.iv, due: e.due, reps: e.reps, lapses: e.lapses, t: e.t }; if (e.so) st.srs[k].solid = 1; if (e.l != null) st.srs[k].last = e.l; } }
    }
    for (k in st.srs) if (!S[k] || S[k].t < (st.srs[k].t || 1)) ch['s/' + k] = 1;
    for (k in M) {
      e = M[k]; t = st.found[k] ? st.mt[k] || 1 : 0;
      if (e.t > t) { if (e.f) st.found[k] = 1; else delete st.found[k]; st.beat[k] = e.b; st.beatDay[k] = e.d; st.mt[k] = e.t; }
    }
    for (k in st.found) if (!M[k] || M[k].t < (st.mt[k] || 1)) ch['m/' + k] = 1;
    var P = R.p || {};
    for (k in P) if (P[k] && P[k].d && !st.passed[P[k].k]) st.passed[P[k].k] = P[k].d;
    for (k in st.passed) if (!P[safe(k)]) ch['p/' + k] = 1;
    if ((R.pl || 0) > (st.placed || 0)) st.placed = R.pl; else if ((st.placed || 0) > (R.pl || 0)) ch.pl = 1;
    var D = R.d || {};
    for (k in D) if (D[k]) st.days[k.slice(1)] = 1;
    for (k in st.days) if (st.days[k] && !D['d' + k]) ch['d/' + k] = 1;
    if ((R.f || 0) > (st.firstDay || 0)) st.firstDay = R.f; else if ((st.firstDay || 0) > (R.f || 0)) ch.f = 1;
    var x = null, mine = T.lessonToday();
    try { x = R.x ? JSON.parse(R.x) : null; } catch (err) {}
    if (x && x.d === today() && x.c && (!mine || x.t > mine.t)) st.sess = x;
    else if (mine && mine.t && (!x || x.d !== mine.d || x.t < mine.t)) ch.x = 1;
    return ch;
  };
  if (!L) return T;

  /* ---------- the lines ---------- */
  function mainLine(s) { return s.type === 'pick' ? s.opts.filter(function (o) { return o.k === 'good'; })[0] : s.answer; }
  function traps(s) {
    var out = [];
    (s.opts || []).forEach(function (o) { if (o.k === 'bad') out.push({ name: o.name, note: o.note, pa: o.pa }); });
    Object.keys(s.trapTile || {}).forEach(function (t) { out.push({ name: s.trapTile[t].name, note: s.trapTile[t].note, pa: t.replace(/[.,]$/, '') }); });
    Object.keys(s.trapSeq || {}).forEach(function (q) { out.push({ name: s.trapSeq[q].name, note: s.trapSeq[q].note, pa: q.split('|').join(' ') }); });
    return out;
  }
  T.mainLine = mainLine; T.traps = traps;
  T.mainNote = function (s) { return s.type === 'pick' ? mainLine(s).note : s.good; };
  T.LINES = []; T.BYID = {}; T.TRAPS = {};
  L.convos.forEach(function (c, ci) {
    c.steps.forEach(function (s, si) {
      var l = { id: c.id + ':' + (s.key == null ? si : s.key), c: c, ci: ci, s: s, si: si };
      T.LINES.push(l); T.BYID[l.id] = l;
      traps(s).forEach(function (t) { (T.TRAPS[t.name] = T.TRAPS[t.name] || []).push({ line: l, bad: t }); });
    });
  });
  /* the first question of each day: not in the conversations, and not counted among the new lines */
  T.DAILY = (L.daily || []).map(function (d) {
    var l = { id: d.id, daily: true, c: { id: 'day', title: d.title, who: d.who }, s: { dir: d.dir, answer: { pa: d.pa, say: d.say, en: d.en }, good: d.note }, lit: d.lit };
    T.BYID[l.id] = l; return l;
  });
  T.TRAP_NAMES = Object.keys(T.TRAPS);

  /* ---------- levels: a step passes once every line in it is solid (right after a gap of 5 days or more) and its mistakes are beaten ---------- */
  T.LV = (L.levels || []).map(function (v, i) {
    var lines = T.LINES.filter(function (l) { return l.c.lv === v.id; }), names = {};
    lines.forEach(function (l) { traps(l.s).forEach(function (t) { names[t.name] = 1; }); });
    return { id: v.id, name: v.name, can: v.can, i: i, lines: lines, traps: Object.keys(names), convos: L.convos.filter(function (c) { return c.lv === v.id; }) };
  });
  T.LINES.forEach(function (l) { l.step = -1; T.LV.forEach(function (v) { if (v.id === l.c.lv) l.step = v.i; }); });
  T.solid = function (id) { return !!(st.srs[id] && st.srs[id].solid); };
  T.stepSolid = function (v) { return v.lines.filter(function (l) { return T.solid(l.id); }).length; };
  T.stepOpen = function (v) { return v.traps.filter(function (n) { return st.found[n] && (st.beat[n] || 0) < 3; }); };
  T.curStep = function () { for (var i = 0; i < T.LV.length; i++) if (!st.passed[T.LV[i].id]) return i; return T.LV.length; };
  T.checkLevels = function (ch) {
    var ups = [];
    T.LV.forEach(function (v) {
      if (!st.passed[v.id] && T.stepSolid(v) === v.lines.length && !T.stepOpen(v).length) { st.passed[v.id] = today(); if (ch) ch['p/' + v.id] = 1; ups.push(v.id); }
    });
    return ups;
  };
  /* the placement check passed every step up to step upTo: their lines count as solid, and come back now and then */
  T.place = function (upTo) {
    var t = today(), at = now(), ch = { pl: 1 }, k = 0;
    for (var i = 0; i <= upTo && i < T.LV.length; i++) {
      var v = T.LV[i]; if (!st.passed[v.id]) { st.passed[v.id] = t; ch['p/' + v.id] = 1; }
      v.lines.forEach(function (l) { if (!T.solid(l.id)) { st.srs[l.id] = { iv: 13, due: t + 2 + (k++ % 14), reps: 1, lapses: 0, solid: 1, last: t, t: at }; ch['s/' + l.id] = 1; } });
    }
    st.placed = t;
    if (!st.days[t]) { st.days[t] = 1; ch['d/' + t] = 1; }
    return ch;
  };

  T.SWAPS = (L.swaps || []).filter(function (w) { return T.BYID[w.base]; });
  var SWID = {}; T.SWAPS.forEach(function (w) { SWID[w.id] = w; });
  T.dailyOn = function (day) { var n = T.DAILY.length; return n ? T.DAILY[((day - L.dailyFrom) % n + n) % n] : null; };
  T.firstToday = function () { return st.firstDay === today() ? null : T.dailyOn(today()); };
  T.lit = function (c) { return c.w ? L.lit[c.w.id] : c.l.lit || L.lit[c.l.id]; };

  /* ---------- building a lesson ---------- */
  function lineCard(k, l) { var tr = traps(l.s)[0], c = { k: k, id: l.id }; if (tr) c.z = tr.name; return c; }
  function swapCards(list) { return list.map(function (w, i) { return { k: 'swap', id: w.base, w: w.id, n: i + 1, o: list.length }; }); }
  T.lesson = function (cards) { return { d: today(), i: 0, c: cards, r: [0, 0, 0], a: [], t: 0 }; };
  T.openMistakes = function () { return T.TRAP_NAMES.filter(function (n) { return st.found[n] && (st.beat[n] || 0) < 3; }); };
  function mistakesNow() { var t = today(); return T.openMistakes().filter(function (n) { return st.beatDay[n] !== t; }).slice(0, 2); }
  function dueSwaps() {
    var t = today();
    return shuffle(T.SWAPS.filter(function (w) { var c = st.srs['swap:' + w.id]; return T.seen(w.base) && (!c || c.due <= t); }))
      .sort(function (a, b) { return (st.srs['swap:' + a.id] ? 1 : 0) - (st.srs['swap:' + b.id] ? 1 : 0); });
  }
  function byDue(a, b) { return st.srs[a.id].due - st.srs[b.id].due; }
  function dueLines(first) { var t = today(); return T.LINES.concat(T.DAILY).filter(function (l) { return l !== first && st.srs[l.id] && st.srs[l.id].due <= t; }).sort(byDue).slice(0, REVIEW_MAX); }
  function freshOrder() {
    var cs = T.curStep(), un = T.LINES.filter(function (l) { return !T.seen(l.id); });
    return un.filter(function (l) { return l.step >= cs; }).concat(un.filter(function (l) { return l.step < cs; }));
  }
  T.freshLeft = function () { return freshOrder().length; };
  /* while the review pile is small, up to 6 new lines, so a lesson has its full length */
  function newToday(dueN) {
    var n = NEW_PER, mistN = mistakesNow().length, swapN = Math.min(SWAP_PER, dueSwaps().length);
    while (n < NEW_MAX && dueN + mistN + swapN + n * 2 < MIN_CARDS) n++;
    return n;
  }
  function freshLines(dueN) { return freshOrder().slice(0, newToday(dueN || 0)); }
  T.build = function (ahead) {
    var first = T.firstToday(), due = dueLines(first), cards;
    if (ahead && !due.length) due = T.LINES.filter(function (l) { return st.srs[l.id]; }).sort(byDue).slice(0, 8);
    var rev = shuffle(due).map(function (l) { return lineCard('line', l); });
    cards = rev.slice(0, 3).concat(freshLines(due.length).map(function (l) { return lineCard('new', l); }), rev.slice(3));
    mistakesNow().forEach(function (n) {
      var from = T.TRAPS[n].filter(function (x) { return T.seen(x.line.id); }), x = shuffle(from.length ? from : T.TRAPS[n])[0];
      cards.splice(Math.min(cards.length, Math.ceil(cards.length / 2)), 0, { k: 'mistake', id: x.line.id, q: n, p: x.bad.pa });
    });
    if (first) cards.unshift(lineCard('daily', first));
    return T.lesson(cards.concat(swapCards(dueSwaps().slice(0, SWAP_PER))));
  };
  T.buildConvo = function (id) {
    return T.lesson(T.LINES.filter(function (l) { return l.c.id === id; }).map(function (l) { return lineCard(T.seen(l.id) ? 'line' : 'new', l); })
      .concat(swapCards(T.SWAPS.filter(function (w) { return T.BYID[w.base].c.id === id; }))));
  };
  T.buildSwaps = function () {
    var t = today(); function rank(w) { var c = st.srs['swap:' + w.id]; return !c ? 0 : c.due <= t ? 1 : 2; }
    return T.lesson(swapCards(shuffle(T.SWAPS.filter(function (w) { return T.seen(w.base); })).sort(function (a, b) { return rank(a) - rank(b); }).slice(0, 10)));
  };
  /* what is to come: of an open lesson, else of the one that would be built now */
  T.plan = function () {
    var x = T.open(), p = { due: 0, fresh: 0, mist: 0, swaps: 0 }, first = T.firstToday();
    if (x) x.c.slice(x.i).forEach(function (c) { p[c.k === 'swap' ? 'swaps' : c.k === 'mistake' ? 'mist' : c.k === 'new' || (c.k === 'daily' && !T.seen(c.id)) ? 'fresh' : 'due']++; });
    else {
      p.due = dueLines(first).length; p.fresh = freshLines(p.due).length; p.mist = mistakesNow().length; p.swaps = Math.min(SWAP_PER, dueSwaps().length);
      if (first) p[T.seen(first.id) ? 'due' : 'fresh']++;
    }
    return p;
  };
  /* a card with its line, swap and mistake. null if the lessons no longer have it */
  T.full = function (c) {
    var l = T.BYID[c.id], w = c.w ? SWID[c.w] : null, o = { kind: c.k, l: l, w: w, n: c.n, of: c.o, again: c.a, fresh: c.f, name: c.q, card: c };
    if (!l || (c.k === 'swap' && !w)) return null;
    if (c.k === 'mistake') { var f = (T.TRAPS[c.q] || []).filter(function (x) { return x.line === l; }); o.trap = (f.filter(function (x) { return x.bad.pa === c.p; })[0] || f[0] || {}).bad; if (!o.trap) return null; }
    return o;
  };
  /* takes out the cards that were deleted from the lessons since the lesson was built */
  T.tidy = function (x) {
    var i = x.i, keep = x.c.filter(function (c, n) { var ok = !!T.full(c); if (!ok && n < x.i) i--; return ok; });
    if (keep.length !== x.c.length) { x.c = keep; x.i = i; }
    return x;
  };
  return T;
}
