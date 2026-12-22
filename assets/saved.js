/* Saved questions page: subject cards -> year-wise list -> viewer.
   Data comes from the same JSON files as the mocks (loaded on demand, cached by the browser). */
var OPT_KEYS = ["option_1","option_2","option_3","option_4","option_5"];
var OPT_LETTERS = ["A","B","C","D","E"];

/* ---- Maths (LaTeX) rendering: KaTeX if loaded, else readable plain-text fallback ---- */
var MATH_DELIMS = [
  {left:"$$", right:"$$", display:true},
  {left:"\\[", right:"\\]", display:true},
  {left:"\\(", right:"\\)", display:false}
];
function texToHtml(t){
  var s = t;
  s = s.replace(/\\\{/g, "\u0001").replace(/\\\}/g, "\u0002");
  s = s.replace(/\\left|\\right|\\displaystyle|\\!|\\,|\\;|\\:/g, "");
  s = s.replace(/\\text\{([^{}]*)\}|\\mathrm\{([^{}]*)\}|\\textbf\{([^{}]*)\}/g, function(m,a,b,c){ return a||b||c||""; });
  for(var i=0;i<4;i++){
    s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)");
    s = s.replace(/\\sqrt\[([^\]]*)\]\{([^{}]*)\}/g, "<sup>$1</sup>&radic;($2)");
    s = s.replace(/\\sqrt\{([^{}]*)\}/g, "&radic;($1)");
  }
  s = s.replace(/\\sqrt\s*([0-9a-zA-Z])/g, "&radic;$1");
  s = s.replace(/\^\{([^{}]*)\}/g, "<sup>$1</sup>").replace(/\^([0-9a-zA-Z])/g, "<sup>$1</sup>");
  s = s.replace(/_\{([^{}]*)\}/g, "<sub>$1</sub>").replace(/_([0-9a-zA-Z])/g, "<sub>$1</sub>");
  var map = {times:"×", div:"÷", pm:"±", mp:"∓", cdot:"·", le:"≤", leq:"≤", ge:"≥", geq:"≥", ne:"≠", neq:"≠",
    approx:"≈", circ:"°", pi:"π", theta:"θ", alpha:"α", beta:"β", gamma:"γ", delta:"δ", Delta:"Δ", sigma:"σ",
    lambda:"λ", mu:"μ", infty:"∞", therefore:"∴", because:"∵", rightarrow:"→", Rightarrow:"⇒", to:"→",
    angle:"∠", triangle:"△", perp:"⊥", parallel:"∥", degree:"°", ldots:"…", cdots:"…", dots:"…", quad:" ", qquad:"  "};
  s = s.replace(/\\([a-zA-Z]+)/g, function(m,n){ return map.hasOwnProperty(n) ? map[n] : n; });
  s = s.replace(/\\%/g, "%").replace(/\\&/g, "&").replace(/\\\\/g, "<br>").replace(/\\ /g, " ");
  s = s.replace(/[{}]/g, "");
  s = s.replace(/\u0001/g, "{").replace(/\u0002/g, "}");
  return s;
}
function mathFallback(root){
  var h = root.innerHTML;
  if(h.indexOf("\\(") === -1 && h.indexOf("\\[") === -1 && h.indexOf("$$") === -1) return;
  h = h.replace(/\\\(([\s\S]*?)\\\)/g, function(m,t){ return "<span class=\"mathfb\">" + texToHtml(t) + "</span>"; });
  h = h.replace(/\\\[([\s\S]*?)\\\]/g, function(m,t){ return "<span class=\"mathfb\">" + texToHtml(t) + "</span>"; });
  h = h.replace(/\$\$([\s\S]*?)\$\$/g, function(m,t){ return "<span class=\"mathfb\">" + texToHtml(t) + "</span>"; });
  root.innerHTML = h;
}
function renderMath(root){
  if(!root) return;
  if(typeof renderMathInElement === "function"){
    try{ renderMathInElement(root, {delimiters: MATH_DELIMS, throwOnError:false, strict:false}); }catch(e){ mathFallback(root); }
  } else {
    mathFallback(root);
  }
}


(function () {
  var C = window.HUB_CONFIG, H = window.HubCommon;
  var IDX = null, INFO = {};                       /* code -> {kind, subject, chapter, title} */
  var S = { type: "all", subject: "", group: "", result: "all", q: "" };
  var V = { list: [], pos: 0, q: null, lang: "en", picked: null, mine: false, sol: false, seq: 0 };
  var cache = {};                                  /* code -> {title, byId:{quid:{q,sec}}} */
  var SELKEY = "steno25hub_saved_selection";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  var toastT;
  function toast(m) { var t = $("svToast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2200); }
  function opt(value, text, disabled) { var o = document.createElement("option"); o.value = value; o.textContent = text; if (disabled) o.disabled = true; return o; }
  function plain(html) { return String(html || "").replace(/\\[()\[\]]/g, "").replace(/\$\$?/g, "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\\([a-zA-Z]+)/g, "$1").replace(/[{}]/g, "").replace(/\s+/g, " ").trim(); }
  function subjName(k) { return (C.sections[k] || {}).name || k || "Other"; }

  /* ---------- manifest lookup: a saved entry only has code + question id ---------- */
  function buildInfo() {
    INFO = {};
    IDX.mocks.forEach(function (t) { INFO[t.c] = { kind: "full", subject: "", chapter: "", title: t.title }; });
    IDX.chap.forEach(function (s) { s.chapters.forEach(function (ch) { ch.subs.forEach(function (sb) { sb.parts.forEach(function (p) {
      INFO[p.c] = { kind: "chap", subject: s.key, chapter: ch.name, sub: sb.name, title: ch.name + (sb.name ? " \u203A " + sb.name : "") + " \u2022 Part " + p.p };
    }); }); }); });
  }
  function entries() {
    return H.readSaved().map(function (e) {
      var i = INFO[e.code] || { kind: e.code.charAt(0) === "c" ? "chap" : "full", subject: "", chapter: "", title: e.code };
      if (i.kind === "full" && e.sec) i = { kind: "sec", subject: "", chapter: "", title: i.title };   /* saved while solving a sectional */
      e.kind = i.kind; e.subject = i.kind === "chap" ? i.subject : e.subj; e.group = i.kind === "chap" ? i.chapter : i.kind === "sec" ? i.title + " \u203A " + subjName(e.subj) : i.title; e.title = i.title; return e;
    }).filter(function (e) { return INFO[e.code]; });      /* codes that no longer exist in data/ are ignored */
  }
  function base() {
    return entries().filter(function (e) {
      return (S.type === "all" || e.kind === S.type) && (!S.subject || e.subject === S.subject);
    });
  }

  /* ---------- pickers ---------- */
  function saveSel() { try { localStorage.setItem(SELKEY, JSON.stringify({ type: S.type, subject: S.subject, group: S.group })); } catch (e) {} }
  function restoreSel() { try { var r = JSON.parse(localStorage.getItem(SELKEY) || "null"); if (r) { S.type = r.type || "all"; S.subject = r.subject || ""; S.group = r.group || ""; } } catch (e) {} }
  function renderPickers() {
    var all = entries();
    $("selType").value = S.type;
    var selS = $("selSubject"); clear(selS); selS.appendChild(opt("", "All subjects (" + all.filter(function (e) { return S.type === "all" || e.kind === S.type; }).length + ")"));
    C.subjectOrder.forEach(function (k) {
      var n = all.filter(function (e) { return (S.type === "all" || e.kind === S.type) && e.subject === k; }).length;
      selS.appendChild(opt(k, subjName(k) + " (" + n + ")", n === 0));
    });
    if (S.subject && !all.some(function (e) { return (S.type === "all" || e.kind === S.type) && e.subject === S.subject; })) S.subject = "";
    selS.value = S.subject;
    var list = base(), map = {}, order = [];
    list.forEach(function (e) { if (!map[e.group]) { map[e.group] = 0; order.push(e.group); } map[e.group]++; });
    order.sort(function (a, b) { return a.localeCompare(b); });
    var selG = $("selChapter"); clear(selG);
    selG.appendChild(opt("", "All chapters / mocks / sectionals (" + list.length + ")"));
    order.forEach(function (g) { selG.appendChild(opt(g, g + " (" + map[g] + ")")); });
    if (S.group && !map[S.group]) S.group = "";
    selG.value = S.group;
  }

  /* ---------- load questions for the visible list ---------- */
  function loadSet(code) {
    if (cache[code]) return Promise.resolve(cache[code]);
    return H.loadData(code).then(function (t) {
      var mk = t.marking || {}, cs = mk.correct != null ? mk.correct : 1, ns = mk.negative != null ? mk.negative : 0.25, byId = {};
      (t.order || Object.keys(t.sections)).forEach(function (key) {
        ((t.sections[key] || {}).questions || []).forEach(function (q, i) {
          var n = H.normQ(q, i, cs, ns); n.subj = t.kind === "chap" ? t.subject : key;
          byId[n.id] = { q: n, sec: t.kind === "chap" ? t.chapter : (C.sections[key] || {}).name || key };
        });
      });
      cache[code] = { title: t.title, byId: byId, kind: t.kind };
      return cache[code];
    });
  }
  function hydrate(list) {
    var codes = {}; list.forEach(function (e) { codes[e.code] = 1; });
    return Promise.all(Object.keys(codes).map(function (c) { return loadSet(c).catch(function () { return null; }); })).then(function () {
      list.forEach(function (e) {
        var c = cache[e.code], hit = c && c.byId[e.quid];
        e.q = hit ? hit.q : null; e.secName = hit ? hit.sec : ""; e.setTitle = c ? c.title : e.title;
        e.res = !e.q ? "skipped" : !e.mark ? "skipped" : (e.mark === e.q.answer ? "correct" : "wrong");
        e.preview = e.q ? plain(e.q.question.en || e.q.question.hi) : "";
      });
      return list;
    });
  }

  /* ---------- list ---------- */
  var CUR = [], seqL = 0;
  function render() {
    renderPickers();
    var total = entries().length, note = $("svNote"), view = $("listView");
    if (!total) { note.hidden = false; note.className = "note"; note.innerHTML = "<b>Nothing saved yet.</b> During a test tap the Save button on any question; it shows up here (only its id is stored, so thousands of questions fit)."; view.hidden = true; return; }
    note.hidden = true; view.hidden = false;
    var list = base().filter(function (e) { return !S.group || e.group === S.group; }).sort(function (a, b) { return b.at - a.at; });
    var my = ++seqL, host = $("qList");
    $("listTitle").textContent = (S.group || "All saved questions") + " (" + list.length + ")";
    clear(host); host.appendChild(el("div", "sv-empty", "Loading " + list.length + " question" + (list.length === 1 ? "" : "s") + "..."));
    hydrate(list).then(function () {
      if (my !== seqL) return;
      var qs = S.q.toLowerCase().split(/\s+/).filter(Boolean);
      CUR = list.filter(function (e) {
        if (S.result !== "all" && e.res !== S.result) return false;
        var hay = (e.preview + " " + e.group + " " + (e.q ? e.q.topic : "")).toLowerCase();
        return qs.every(function (t) { return hay.indexOf(t) !== -1; });
      });
      $("listTitle").textContent = (S.group || "All saved questions") + " (" + CUR.length + (CUR.length !== list.length ? " of " + list.length : "") + ")";
      clear(host);
      CUR.forEach(function (e, idx) {
        var row = el("div", "sv-row");
        row.appendChild(el("div", "sv-no", "#" + (idx + 1)));
        var main = el("div", "sv-main");
        main.appendChild(el("div", "sv-prev", (e.preview.length > 190 ? e.preview.slice(0, 187) + "..." : e.preview) || "(question data not found)"));
        var sub = el("div", "sv-sub");
        sub.appendChild(el("span", "", e.title + (e.secName && e.kind === "full" ? " \u00B7 " + e.secName : "")));
        if (e.q && e.q.topic) sub.appendChild(el("span", "", e.q.topic));
        sub.appendChild(el("span", "chip " + e.res, e.res === "correct" ? "Marked: correct" : e.res === "wrong" ? "Marked: wrong" : "Not answered"));
        main.appendChild(sub); row.appendChild(main);
        var x = el("button", "sv-x", "\u2715"); x.type = "button"; x.title = "Remove from Saved";
        x.addEventListener("click", function (ev) { ev.stopPropagation(); if (confirm("Remove this question from Saved?")) { H.removeSaved(e.id); render(); toast("Removed"); } });
        row.appendChild(x);
        row.addEventListener("click", function () { openViewer(CUR, idx); });
        host.appendChild(row);
      });
      if (!CUR.length) host.appendChild(el("div", "sv-empty", "No saved questions match this selection."));
      $("pdfBtn").disabled = !CUR.length;
    });
  }

  /* ---------- PDF of the visible list ---------- */
  function makePdf() {
    var list = CUR.filter(function (e) { return e.q; });
    if (!list.length) { toast("Nothing to export"); return; }
    if (!window.HubSheet) { toast("assets/sheet.js is missing"); return; }
    var spec = HubSheet.savedSpec(list.map(function (e) {
      return { q: e.q, mark: e.mark, setTitle: e.title, secName: e.secName || subjName(e.subject), srcShort: e.kind === "chap" ? "Chapter" : e.kind === "sec" ? "Sectional" : "Full mock" };
    }), { title: (S.group || "Saved Questions"), lang: $("pdfLang").value, solution: $("pdfSol").checked });
    HubSheet.open(spec);
  }

  /* ---------- viewer ---------- */
  function pick(en, hi, lang) {
    en = en || ""; hi = hi || "";
    if (lang === "hi" && hi) return '<div class="hi">' + hi + "</div>";
    if (lang === "bi" && hi && en) { if (hi.replace(/\s+/g, "") === en.replace(/\s+/g, "")) return en; return en + '<hr class="bi-sep"><div class="hi">' + hi + "</div>"; }
    return en || hi;
  }
  function openViewer(list, pos) { V.list = list; V.pos = pos; $("viewer").hidden = false; document.body.style.overflow = "hidden"; showQuestion(); }
  function closeViewer() { $("viewer").hidden = true; document.body.style.overflow = ""; V.seq++; render(); }
  function showQuestion() {
    var e = V.list[V.pos], mySeq = ++V.seq;
    V.q = null; V.picked = null; V.mine = false; V.sol = false;
    $("vCount").textContent = "Question " + (V.pos + 1) + " of " + V.list.length;
    $("vPrev").disabled = V.pos === 0; $("vNext").disabled = V.pos === V.list.length - 1;
    $("vMeta").textContent = subjName(e.subject) + " \u00B7 " + e.title + (e.secName && e.kind === "full" ? " \u00B7 " + e.secName : "") + (e.q && e.q.topic ? " \u00B7 " + e.q.topic : "");
    var mk = $("vMock"); mk.className = "v-mock " + (e.res || "skipped");
    mk.textContent = e.mark ? "When you saved it you had marked " + OPT_LETTERS[parseInt(e.mark, 10) - 1] + (e.res === "correct" ? " (correct)" : " (wrong)") : "You had not answered this when you saved it";
    $("vBody").hidden = true; var ld = $("vLoad"); ld.hidden = false; ld.className = "v-load"; ld.textContent = "Loading question...";
    (e.q ? Promise.resolve(e.q) : loadSet(e.code).then(function (c) { return c.byId[e.quid] && c.byId[e.quid].q; })).then(function (q) {
      if (mySeq !== V.seq) return;
      if (!q) throw new Error("Question not found in the data files.");
      V.q = q; ld.hidden = true; $("vBody").hidden = false;
      var hasHi = !!(q.question && q.question.hi); $("vLang").hidden = !hasHi; if (!hasHi) V.lang = "en"; $("vLang").value = V.lang;
      paintQuestion();
    }).catch(function (err) { if (mySeq !== V.seq) return; ld.className = "v-load err"; ld.textContent = "Could not load this question (" + (err && err.message ? err.message : "error") + ")."; });
  }
  function paintQuestion() {
    var q = V.q, e = V.list[V.pos];
    $("vQ").innerHTML = pick(q.question.en, q.question.hi, V.lang);
    $("vQImg").innerHTML = "";
    var html = "";
    OPT_KEYS.forEach(function (key, idx) {
      var o = q.options[key]; if (!o) return;
      var val = String(idx + 1), cls = "v-opt", tags = [];
      if (V.picked) { cls += " locked"; if (val === q.answer) { cls += " right"; tags.push('<span class="tg">CORRECT</span>'); } else if (val === V.picked) { cls += " wrongpick"; tags.push('<span class="tg">YOUR PICK</span>'); } }
      if (V.sol && !V.picked && val === q.answer) { cls += " right"; tags.push('<span class="tg">CORRECT</span>'); }
      if (V.mine && val === e.mark) { cls += " mine"; tags.push('<span class="tg mine">MARKED EARLIER</span>'); }
      html += '<div class="' + cls + '" data-v="' + val + '"><div class="lt">' + OPT_LETTERS[idx] + '</div><div class="bd">' + pick(o.en, o.hi, V.lang) + "</div>" + tags.join("") + "</div>";
    });
    $("vOpts").innerHTML = html;
    Array.prototype.forEach.call($("vOpts").querySelectorAll(".v-opt"), function (n) { n.addEventListener("click", function () { if (V.picked) return; V.picked = n.getAttribute("data-v"); paintQuestion(); }); });
    var fb = $("vFb"); fb.className = "v-fb"; fb.textContent = "";
    if (V.picked) { var ok = V.picked === q.answer; fb.className = "v-fb " + (ok ? "ok" : "no"); fb.textContent = ok ? "Correct!" : "Incorrect. The correct option is " + OPT_LETTERS[parseInt(q.answer, 10) - 1] + "."; }
    var ex = $("vExpl");
    if (V.sol) { var st = q.solution_text ? pick(q.solution_text.en, q.solution_text.hi, V.lang) : ""; ex.hidden = false; ex.innerHTML = "<h4>Solution</h4><p><b>Correct answer:</b> Option " + OPT_LETTERS[parseInt(q.answer, 10) - 1] + "</p>" + (st || "<i>No solution text provided.</i>"); }
    else { ex.hidden = true; ex.innerHTML = ""; }
    $("tMine").classList.toggle("on", V.mine); $("tSol").classList.toggle("on", V.sol); $("tSol").textContent = V.sol ? "Hide solution" : "Show solution";
    $("tMine").style.display = e.mark ? "" : "none";
    renderMath($("vQ")); renderMath($("vOpts")); renderMath(ex);
  }

  function init() {
    $("selType").addEventListener("change", function () { S.type = this.value; S.subject = ""; S.group = ""; saveSel(); render(); });
    $("selSubject").addEventListener("change", function () { S.subject = this.value; S.group = ""; saveSel(); render(); });
    $("selChapter").addEventListener("change", function () { S.group = this.value; saveSel(); render(); });
    $("selResult").addEventListener("change", function () { S.result = this.value; render(); });
    var t; $("svSearch").addEventListener("input", function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { S.q = v; render(); }, 220); });
    $("pdfBtn").addEventListener("click", makePdf);
    $("vClose").addEventListener("click", closeViewer);
    $("vPrev").addEventListener("click", function () { if (V.pos > 0) { V.pos--; showQuestion(); top0(); } });
    $("vNext").addEventListener("click", function () { if (V.pos < V.list.length - 1) { V.pos++; showQuestion(); top0(); } });
    $("vLang").addEventListener("change", function () { V.lang = this.value; if (V.q) paintQuestion(); });
    $("tMine").addEventListener("click", function () { V.mine = !V.mine; if (V.q) paintQuestion(); });
    $("tSol").addEventListener("click", function () { V.sol = !V.sol; if (V.q) paintQuestion(); });
    $("tReset").addEventListener("click", function () { V.picked = null; V.sol = false; V.mine = false; if (V.q) paintQuestion(); });
    $("tAi").addEventListener("click", function () { if (V.q) AskAI.open(V.q, V.list[V.pos].mark, V.lang); });
    $("tRemove").addEventListener("click", function () {
      var e = V.list[V.pos]; H.removeSaved(e.id); V.list.splice(V.pos, 1); toast("Removed from Saved");
      if (!V.list.length) { closeViewer(); return; }
      if (V.pos >= V.list.length) V.pos = V.list.length - 1; showQuestion();
    });
    document.addEventListener("keydown", function (ev) {
      if ($("viewer").hidden) return;
      if (ev.key === "Escape") closeViewer(); else if (ev.key === "ArrowRight") $("vNext").click(); else if (ev.key === "ArrowLeft") $("vPrev").click();
    });
    window.addEventListener("storage", function (ev) { if (ev.key === "steno25hub_saved_v2" && $("viewer").hidden) render(); });
  }
  function top0() { var s = document.querySelector(".v-scroll"); if (s) s.scrollTop = 0; }
  restoreSel(); init();
  H.loadIndex().then(function (idx) { IDX = idx; buildInfo(); render(); })
    .catch(function (e) { var d = H.describeError(e); var n = $("svNote"); n.hidden = false; n.className = "note"; n.innerHTML = "<b>" + d.msg + "</b> " + d.sub; });
})();
