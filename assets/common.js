/* ===== HOTLINK FIX =====
   Question images are hotlinked (res.cloudinary.com). Some hosts refuse requests that carry this site's address as
   Referer: every page sends no Referer; if an image still fails it is retried once through public image proxies. */
(function () {
  function proxies(u) { var e = encodeURIComponent(u); return ["https://wsrv.nl/?url=" + e, "https://images.weserv.nl/?url=" + e]; }
  document.addEventListener("error", function (ev) {
    var img = ev.target;
    if (!img || img.tagName !== "IMG") return;
    var orig = img.getAttribute("data-orig-src");
    if (!orig) {
      orig = img.getAttribute("src") || "";
      if (!/^https?:\/\/(sscexams\.cbexams\.com|res\.cloudinary\.com)\//i.test(orig)) return;
      img.setAttribute("data-orig-src", orig); img.setAttribute("data-fb", "0");
    }
    var n = parseInt(img.getAttribute("data-fb") || "0", 10), list = proxies(orig);
    if (n >= list.length) return;
    img.setAttribute("data-fb", String(n + 1)); img.referrerPolicy = "no-referrer"; img.src = list[n];
  }, true);
})();

/* Shared helpers: hub (index.html), test page (test.html), saved page (saved.html), PDF sheet.
   Data lives in data/mocks/<code>.js and data/chap/<code>.js (plain <script> tags => works from file:// too). */
(function () {
  var C = window.HUB_CONFIG, SEC = C.sections || {};
  var DEF = C.defaults || { correct: 1, negative: 0.25, sectionSeconds: 900 };
  var P = "steno25hub_";

  /* ---------- data loading ---------- */
  function ver() { return C.dataVersion ? "?v=" + encodeURIComponent(C.dataVersion) : ""; }
  function loadScript(url, ok) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = url; s.async = true;
      s.onload = function () { var v = ok(); if (v) resolve(v); else { var e = new Error("Bad data file"); e.url = url; reject(e); } };
      s.onerror = function () { var e = new Error("Not found"); e.status = 404; e.url = url; reject(e); };
      document.head.appendChild(s);
    });
  }
  function loadIndex() {
    if (window.HUB_INDEX) return Promise.resolve(window.HUB_INDEX);
    return loadScript(C.dataDir + "/index.js" + ver(), function () { return window.HUB_INDEX; });
  }
  /* code: "m012" (full mock) or "c0123" (chapter part) */
  function dirOf(code) { return code.charAt(0) === "c" ? "chap" : "mocks"; }
  function loadData(code) {
    window.HUB_DATA = window.HUB_DATA || {};
    if (window.HUB_DATA[code]) return Promise.resolve(window.HUB_DATA[code]);
    return loadScript(C.dataDir + "/" + dirOf(code) + "/" + encodeURIComponent(code) + ".js" + ver(), function () { return window.HUB_DATA[code]; });
  }
  function describeError(e) {
    if (e && e.status === 404) return { msg: "This test file was not found.", sub: "Run \"python tools/build_data.py ...\" and upload the data folder (missing: " + (e.url || "") + ")." };
    return { msg: "The data could not be loaded.", sub: String((e && e.message) || e) };
  }

  /* ---------- test progress (one localStorage key per test) ----------
     subject: "Full" | MATH | ENGLISH | REASONING | GK (sectional) | "CH" (chapter part);  code: set code */
  function storageKey(year, subject, code) { return P + "hub_" + year + "_" + subject + "_" + code; }
  function readStatus(year, subject, code) {
    try {
      var raw = localStorage.getItem(storageKey(year, subject, code));
      if (!raw) return null;
      var s = JSON.parse(raw).s;
      if (!s) return null;
      if (s.phase === "submitted" && s.result) return { kind: "done", score: s.result.score, max: s.result.maxMarks };
      if (s.phase === "testing" || s.phase === "paused") return { kind: "progress", left: s.timeLeft, sec: s.secIdx || 0 };
      return null;
    } catch (e) { return null; }
  }

  function secDef(key) { var d = SEC[key] || {}; return { name: d.name || key, short: d.short || key }; }
  function fmtScore(v) { var n = parseFloat(v); return isNaN(n) ? "" : String(Math.round(n * 100) / 100); }

  /* ---------- text cleaning (escaped tags / entities in the source data) ---------- */
  var IMG_RE = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(.*?)\2/gi;
  var DBL_ENT = /&amp;(#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/g;
  function undouble(html) {
    for (var i = 0; i < 3 && html.indexOf("&amp;") !== -1; i++) { var n = html.replace(DBL_ENT, "&$1;"); if (n === html) break; html = n; }
    return html;
  }
  var _ta = null;
  function decodeText(s) {
    if (s == null) return ""; s = String(s);
    if (s.indexOf("&") === -1) return s;
    s = undouble(s);
    if (typeof document === "undefined") return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");
    if (!_ta) _ta = document.createElement("textarea");
    _ta.innerHTML = s; return _ta.value;
  }
  var ESC_TAG = /&lt;(\/?)(span|p|br|b|i|u|em|strong|sub|sup|img|div|font|table|thead|tbody|tr|td|th|ul|ol|li|mark|h[1-6])((?:\s[^<>]*?)?)(\/?)&gt;/gi;
  function unescapeTags(html) {
    if (!html) return "";
    html = undouble(html);
    if (html.indexOf("&lt;") === -1) return html;
    return html.replace(ESC_TAG, function (m, slash, tag, attrs, selfc) {
      attrs = attrs.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&");
      return "<" + slash + tag + attrs + selfc + ">";
    });
  }
  function fixSrc(html) {
    html = unescapeTags(html);
    if (!html || html.toLowerCase().indexOf("<img") === -1) return html || "";
    var base = C.imagesBase || (C.dataDir + "/");
    return html.replace(IMG_RE, function (m, head, q, u) { if (/^(https?:|data:|\/\/|\/)/i.test(u)) return m; return head + q + base + u.replace(/^\.\//, "") + q; });
  }
  function fixUrl(u) { if (!u || /^(https?:|data:|\/\/|\/)/i.test(u)) return u || ""; return (C.imagesBase || (C.dataDir + "/")) + u.replace(/^\.\//, ""); }
  function withImg(html, url) { html = html || ""; if (!url || html.indexOf(url) !== -1) return html; return html + '<br><img src="' + url + '" alt="">'; }
  function solWithImg(html, urls) { if (!urls) return html; if (typeof urls === "string") urls = [urls]; urls.forEach(function (u) { html = withImg(html, fixUrl(u)); }); return html; }

  /* one question of the JSON -> the shape the engine (and the PDF sheet) understands */
  function normQ(q, i, cs, ns) {
    var raw = q.options || {}, opts = {};
    for (var n = 1; n <= 5; n++) {
      var v = raw[String(n)]; if (!v) continue;
      if (typeof v === "string") v = { en: v, hi: "" };
      opts["option_" + n] = { en: fixSrc(v.en || ""), hi: v.hi ? fixSrc(v.hi) : "", image: "" };
    }
    var im = q.images || {}, imo = im.options || {};
    for (var m = 1; m <= 5; m++) {
      var urls = imo[String(m)]; if (!urls) continue;
      if (typeof urls === "string") urls = [urls];
      if (!opts["option_" + m]) opts["option_" + m] = { en: "", hi: "", image: "" };
      urls.forEach(function (u) { var o = opts["option_" + m], src = fixUrl(u); if (!o.en) o.en = '<img src="' + src + '" alt="">'; else o.en = withImg(o.en, src); });
    }
    var qq = q.question || {}, sol = q.solution || {}, mk = q.marks || {};
    var ans = String(q.answer == null ? "" : q.answer).trim().replace(/^option[_\s]?(\d+)$/i, "$1");
    return {
      q_no: i + 1, id: String(q.quid || "").replace(/^Q/, ""),
      topic: decodeText(q.topic),
      question: { en: fixSrc(qq.en || ""), hi: qq.hi ? fixSrc(qq.hi) : "" },
      question_image: "", options: opts, answer: ans,
      correct_score: mk.correct != null ? mk.correct : cs, negative_score: mk.negative != null ? mk.negative : ns,
      solution_text: { en: solWithImg(fixSrc(sol.en || ""), im.solution), hi: sol.hi ? fixSrc(sol.hi) : "" },
      solution_image: ""
    };
  }

  /* subject: "Full" -> every section of a mock, locked one after the other
              MATH / ENGLISH / REASONING / GK -> one section of a mock
              "CH" -> a chapter part (single section)                                    */
  function buildTest(t, subject, year) {
    var mk = t.marking || {};
    var cs = mk.correct != null ? mk.correct : DEF.correct, ns = mk.negative != null ? mk.negative : DEF.negative;
    var isCh = subject === "CH", isFull = subject === "Full";
    var keys = isFull || isCh ? (t.order || Object.keys(t.sections)) : [subject];
    var questions = [], sections = [], start = 0, total = 0;
    keys.forEach(function (key) {
      var s = t.sections[key]; if (!s) return;
      var def = isCh ? { name: t.chapter, short: t.chapter } : secDef(key);
      var secs = parseInt(s.seconds, 10) || DEF.sectionSeconds, n = s.questions.length;
      var subjKey = isCh ? t.subject : key;
      s.questions.forEach(function (q) { var nq = normQ(q, questions.length, cs, ns); nq.subj = subjKey; questions.push(nq); });
      sections.push({ key: key, name: def.name, short: def.short, part: 1, qualifying: (t.qualifying || []).indexOf(key) !== -1,
        start: start, end: start + n, count: n, seconds: secs, minutes: Math.round(secs / 60 * 100) / 100 });
      start += n; total += secs;
    });
    var sectionName = isFull ? "" : isCh ? t.chapter : secDef(subject).short;
    var title = String(t.title || t.id).toUpperCase().replace(/^STENO\b/, "SSC STENO");
    var setTitle = isCh ? String(t.title) : String(t.title || t.id) + (isFull ? "" : " - " + sectionName);
    return {
      cfg: {
        examTitle: isCh ? title : title + (isFull ? " - FULL MOCK" : " - " + sectionName.toUpperCase() + " SECTIONAL"),
        sectionLabel: isFull ? "Full Mock" : isCh ? "Chapter Test" : sectionName + " Sectional",
        storageKey: storageKey(year, subject, t.code), year: String(year), subject: subject, setId: t.code, setCode: t.code,
        setRealId: t.id, chapterName: sectionName, setTitle: setTitle, flat: true, single: !isFull,
        sections: sections, totalTimeSeconds: total,
        correctScoreDisplay: fmtScore(cs), negativeScoreDisplay: fmtScore(ns), defaultCorrectScore: cs, defaultNegativeScore: ns
      },
      questions: questions
    };
  }
  function summaryOf(entry, subject) {
    var mk = entry.marking || {}, cs = mk.correct != null ? mk.correct : DEF.correct;
    var keys = subject === "Full" ? entry.order : [subject], q = 0, sec = 0;
    keys.forEach(function (k) { q += (entry.counts || {})[k] || 0; sec += (entry.seconds || {})[k] || DEF.sectionSeconds; });
    return { questions: q, seconds: sec, marks: q * cs };
  }

  /* ---------- SAVED QUESTIONS ----------
     Only an IDENTITY is stored, never the question text:  "<set code>|<question id>|<your option>|<time>|<subject letter>"
     (base-36 numbers, ~20 bytes per question) => thousands of saved questions fit in a few KB of localStorage.
     The question itself is loaded from data/ when you open Saved. */
  var SAVED_KEY = P + "saved_v2";
  var LETTER2SUBJ = {}; Object.keys(SEC).forEach(function (k) { LETTER2SUBJ[SEC[k].letter] = k; });
  function b36(n) { return Math.max(0, Math.floor(Number(n) || 0)).toString(36); }
  function fromB36(s) { return parseInt(s, 36) || 0; }
  function packSaved(e) { return [e.code, b36(e.quid), e.mark || "", b36((e.at || Date.now()) / 1000), (SEC[e.subj] || {}).letter || "", e.sec ? "s" : ""].join("|"); }
  function unpackSaved(str) {
    var a = String(str).split("|"); if (a.length < 2) return null;
    var quid = fromB36(a[1]);
    return { id: a[0] + "|" + quid, code: a[0], quid: String(quid), mark: a[2] || "", at: fromB36(a[3]) * 1000, subj: LETTER2SUBJ[a[4]] || "", sec: a[5] === "s" };
  }
  function rawSaved() { try { var a = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function readSaved() { return rawSaved().map(unpackSaved).filter(Boolean); }
  function writeRaw(list) { try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
  function savedId(code, quid) { return code + "|" + quid; }
  function addSaved(e) {
    var id = savedId(e.code, e.quid);
    var list = rawSaved().filter(function (s) { var u = unpackSaved(s); return u && u.id !== id; });
    list.push(packSaved(e)); return writeRaw(list);
  }
  function removeSaved(id) { return writeRaw(rawSaved().filter(function (s) { var u = unpackSaved(s); return u && u.id !== id; })); }
  function countSaved() { return rawSaved().length; }

  /* ---------- attempt history ---------- */
  function attemptsKey(year, subject, code) { return P + "hub_attempts_" + year + "_" + subject + "_" + code; }
  function readAttemptsRaw(key) { try { var a = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function getAttempts(year, subject, code) {
    var key = attemptsKey(year, subject, code), list = readAttemptsRaw(key);
    try {
      var cur = JSON.parse(localStorage.getItem(storageKey(year, subject, code)) || "null");
      if (cur && cur.s && cur.s.phase === "submitted" && cur.s.finishedAt) {
        var id = String(cur.s.finishedAt);
        if (!list.some(function (a) { return a.id === id; })) { list.push({ id: id, at: cur.s.finishedAt, n: cur.n, s: cur.s }); try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {} }
      }
    } catch (e) {}
    return list.slice().sort(function (a, b) { return a.at - b.at; });
  }
  function addAttempt(year, subject, code, n, snapshot) {
    var key = attemptsKey(year, subject, code), list = readAttemptsRaw(key);
    var at = snapshot.finishedAt || Date.now(), id = String(at);
    list = list.filter(function (a) { return a.id !== id; });
    list.push({ id: id, at: at, n: n, s: snapshot });
    try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  function getAttempt(year, subject, code, attemptId) {
    var list = getAttempts(year, subject, code);
    for (var i = 0; i < list.length; i++) if (list[i].id === String(attemptId)) return { attempt: list[i], number: i + 1 };
    return null;
  }
  function fmtAttemptDate(ms) {
    var d = new Date(ms);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) + ", " + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  }

  window.HubCommon = {
    PREFIX: P, SAVED_KEY: SAVED_KEY,
    loadIndex: loadIndex, loadData: loadData, describeError: describeError,
    storageKey: storageKey, readStatus: readStatus, buildTest: buildTest, summaryOf: summaryOf, secDef: secDef, normQ: normQ,
    getAttempts: getAttempts, addAttempt: addAttempt, getAttempt: getAttempt, fmtAttemptDate: fmtAttemptDate,
    readSaved: readSaved, addSaved: addSaved, removeSaved: removeSaved, savedId: savedId, countSaved: countSaved,
    unescapeTags: unescapeTags, decodeText: decodeText, fmtScore: fmtScore, fixSrc: fixSrc
  };
})();
