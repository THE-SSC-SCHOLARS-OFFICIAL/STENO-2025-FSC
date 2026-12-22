/* ============ HubSheet: premium PDF response sheet / saved-questions sheet ============
   - buildHtml(spec, assets)  -> one complete HTML document string (also works in Node: no DOM needed)
   - open(spec) / download(spec)  (browser): preview tab -> "Save as PDF", or a standalone .html for WeasyPrint
   - attemptSpec(...) / savedSpec(...): turn an attempt or saved questions into a spec
   One question = one A4 page. Rich text of the question data (bold, colours, highlighter marks, sub/sup, tables,
   images, Hindi) is kept; KaTeX maths is pre-rendered so WeasyPrint can print it too.                       */
(function (root) {
  var LET = ["A", "B", "C", "D", "E"];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function fmtTime(sec) { sec = Math.max(0, Math.round(sec || 0)); return sec < 60 ? sec + "s" : Math.floor(sec / 60) + "m " + (sec % 60) + "s"; }
  function fmtLong(sec) { sec = Math.max(0, Math.floor(sec || 0)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + "h " : "") + m + "m " + s + "s"; }

  /* ---------- maths: \( \)  \[ \]  $$ $$  ->  KaTeX html (no MathML, WeasyPrint friendly) ---------- */
  function texClean(t) {
    return t.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  }
  function renderMath(html, katex) {
    if (!html || !katex || html.indexOf("\\") === -1 && html.indexOf("$$") === -1) return html || "";
    function r(tex, display) {
      try { return katex.renderToString(texClean(tex), { output: "html", displayMode: display, throwOnError: false, strict: false }); }
      catch (e) { return esc(tex); }
    }
    return html.replace(/\$\$([\s\S]+?)\$\$/g, function (m, t) { return r(t, true); })
      .replace(/\\\[([\s\S]+?)\\\]/g, function (m, t) { return r(t, true); })
      .replace(/\\\(([\s\S]+?)\\\)/g, function (m, t) { return r(t, false); });
  }

  /* ---------- rich-text polish ---------- */
  function polishSolution(h) {
    /* highlight the closing "Hence, the correct answer is option (n) ..." line (English + Hindi) */
    return h.replace(/<b>\s*((?:Hence|Thus|Therefore)[^<]{0,12}the correct answer[\s\S]*?|अतः सही उत्तर[\s\S]*?|इसलिए सही उत्तर[\s\S]*?)<\/b>/i,
      function (m, inner) { return '<span class="final"><b>' + inner + "</b></span>"; });
  }
  function pick(en, hi, lang) {
    en = en || ""; hi = hi || "";
    if (lang === "hi" && hi) return '<div class="hi">' + hi + "</div>";
    if (lang === "bi" && hi && en) { if (hi.replace(/\s+/g, "") === en.replace(/\s+/g, "")) return en; return en + '<hr class="bi-sep"><div class="hi">' + hi + "</div>"; }
    return en || hi;
  }

  /* ---------- one question page ---------- */
  function pageHtml(it, idx, total, o, K, brand) {
    var ans = String(it.answer || ""), mark = String(it.mark || "");
    var st = it.review ? "rev" : !mark ? "skip" : mark === ans ? "ok" : "bad";
    var stTxt = !mark ? "Skipped" : mark === ans ? "Correct" : "Wrong";
    if (it.review && mark) stTxt += " \u2022 Marked";
    var mk = it.marks || {}, gain = !mark ? 0 : mark === ans ? (mk.correct != null ? mk.correct : 1) : -(mk.negative != null ? mk.negative : 0.25);
    var chips = '<span class="chip sec">' + esc(it.secName || "") + "</span>" + (it.topic ? '<span class="chip topic">' + esc(it.topic) + "</span>" : "");
    if (it.showStatus !== false) chips += '<span class="chip ' + (st === "rev" ? "rev" : st) + '">' + esc(stTxt) + '</span><span class="chip mk">' + (gain > 0 ? "+" : gain < 0 ? "\u2212" : "") + Math.abs(gain) + " marks</span>";
    var h = '<section class="qpage t0" id="q-' + (idx + 1) + '"><div class="qin">';
    h += '<div class="rib"><span class="r1">' + esc(brand) + '</span><span class="r2">' + esc(it.setTitle || "") + "</span></div>";
    h += '<div class="qh"><div class="qnoc"><div class="qno"><small>QUESTION</small><b>' + esc(it.no) + '</b></div></div><div class="qmeta"><div class="chips">' + chips + "</div>" +
      '<div class="qsub">' + esc(it.sub || "") + "</div></div></div>";
    h += '<div class="qbox">' + renderMath(pick(it.q.en, it.q.hi, o.lang), K) + "</div>";
    h += '<div class="opts">';
    (it.opts || []).forEach(function (op) {
      var isR = op.k === ans, isY = op.k === mark;
      var cls = "opt" + (isR ? " right" : isY ? " wrong" : "");
      var tags = "";
      if (isR) tags += '<span class="tag c">Correct</span>';
      if (isY) tags = '<span class="tag y">Your answer</span>' + tags;
      h += '<div class="' + cls + '"><span class="L">' + LET[parseInt(op.k, 10) - 1] + "</span>" + tags + '<span class="ot">' + renderMath(pick(op.en, op.hi, o.lang), K) + "</span></div>";
    });
    h += "</div>";
    if (it.showStatus !== false || it.time != null) {
      h += '<div class="strip"><div class="b"><small>Your answer</small><b>' + (mark ? LET[parseInt(mark, 10) - 1] : "\u2014") + "</b></div>" +
        '<div class="g"><small>Correct answer</small><b>' + (ans ? LET[parseInt(ans, 10) - 1] : "\u2014") + "</b></div>" +
        '<div class="' + (gain < 0 ? "r" : gain > 0 ? "g" : "b") + '"><small>Marks</small><b>' + (gain > 0 ? "+" : gain < 0 ? "\u2212" : "") + Math.abs(gain) + "</b></div>" +
        '<div class="o"><small>' + (it.time != null ? "Time spent" : "Source") + "</small><b>" + (it.time != null ? fmtTime(it.time) : esc(it.srcShort || "")) + "</b></div></div>";
    }
    if (o.solution) {
      var sol = pick(it.sol && it.sol.en, it.sol && it.sol.hi, o.lang);
      h += sol ? '<div class="sol"><span class="lab">Solution</span>' + polishSolution(renderMath(sol, K)) + "</div>" : '<div class="nosol">No solution text is available for this question.</div>';
    }
    h += '</div><div class="qfoot"><span class="f1">' + esc(it.footer || brand) + '</span><span class="f2">Q ' + esc(it.no) + " / " + esc(it.of || total) + "</span></div></section>";
    return h;
  }

  function coverHtml(sp, brand) {
    var c = sp.cover; if (!c) return "";
    var h = '<section class="qpage cover t0" id="q-0"><div class="qin">';
    h += '<div class="hero"><div class="k">' + esc(brand) + " \u2022 Response sheet</div><h1>" + esc(sp.title) + "</h1><p>" + esc(sp.subtitle || "") + "</p>" +
      '<div class="score"><small>SCORE</small><b>' + esc(c.score) + "</b><em>/ " + esc(c.max) + "</em></div></div>";
    h += '<div class="body"><table class="cards"><tr>';
    [["g", "Correct", c.correct], ["r", "Wrong", c.wrong], ["k", "Skipped", c.skipped], ["b", "Accuracy", c.accuracy + "%"], ["o", "Time", c.time]].forEach(function (x) {
      h += '<td class="cardx ' + x[0] + '"><div><small>' + x[1] + "</small><b>" + esc(x[2]) + "</b></div></td>";
    });
    h += "</tr></table>";
    if (c.sections && c.sections.length) {
      h += "<h2>Section-wise performance</h2><table class=\"st\"><tr><th>Section</th><th>Qs</th><th>Correct</th><th>Wrong</th><th>Skipped</th><th>Score</th><th>Accuracy</th></tr>";
      c.sections.forEach(function (s) { h += "<tr" + (s.total ? ' class="tot"' : "") + "><td>" + esc(s.name) + "</td><td>" + s.q + "</td><td>" + s.c + "</td><td>" + s.w + "</td><td>" + s.u + "</td><td><b>" + s.score + "</b> / " + s.max + "</td><td>" + s.acc + "%</td></tr>"; });
      h += "</table>";
    }
    h += "<h2>Question map</h2><div class=\"qpal\">";
    (sp.items || []).forEach(function (it) {
      var mk = String(it.mark || ""), cl = it.review ? "p-rev" : !mk ? "p-skip" : mk === String(it.answer) ? "p-ok" : "p-bad";
      h += '<span class="' + cl + '">' + esc(it.no) + "</span>";
    });
    h += '</div><div class="legend"><b>How to read this sheet</b> \u2014 every question has its own page. <span class="hl-g">Green</span> option = correct answer, <span class="hl-o" style="background:linear-gradient(transparent 52%,rgba(239,68,68,.35) 52%)">red</span> option = your wrong answer, the <b>Solution</b> box sits below the options. ' +
      "Palette: green = correct, red = wrong, grey = skipped, orange = marked for review.</div></div></div>";
    h += '<div class="qfoot"><span class="f1">' + esc(sp.generated || "") + '</span><span class="f2">Summary</span></div></section>';
    return h;
  }

  /* browser-side fit: raise the tier until the page content fits, so no question ever spills onto a 2nd page */
  var FIT = "(" + function () {
    function imgsReady(page) {
      var list = [].slice.call(page.querySelectorAll("img")).filter(function (i) { return !i.complete; });
      return Promise.all(list.map(function (i) { return new Promise(function (r) { i.addEventListener("load", r); i.addEventListener("error", r); setTimeout(r, 9000); }); }));
    }
    function fitPage(p) {
      var inn = p.querySelector(".qin");
      for (var t = 0; t <= 12; t++) {
        p.className = p.className.replace(/\bt\d\b/g, "").replace(/\s+/g, " ").trim() + " t" + t;
        if (inn.scrollHeight <= inn.clientHeight + 1) return t;
      }
      return 12;
    }
    window.__fitAll = function () {
      var pages = [].slice.call(document.querySelectorAll(".qpage:not(.cover)"));
      return Promise.all(pages.map(imgsReady)).then(function () {
        var n = 0; pages.forEach(function (p) { if (fitPage(p) > 0) n++; });
        var s = document.getElementById("fitState"); if (s) s.textContent = pages.length + " pages ready";
        return n;
      });
    };
    window.addEventListener("load", function () { (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(window.__fitAll); });
    window.__savePdf = function () { window.__fitAll().then(function () { window.print(); }); };
    window.__saveHtml = function () {
      window.__fitAll().then(function () {
        var h = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([h], { type: "text/html" }));
        a.download = (document.title || "sheet").replace(/[^\w\-]+/g, "_") + ".html"; document.body.appendChild(a); a.click(); a.remove();
      });
    };
  }.toString() + ")();";

  function buildHtml(spec, assets) {
    assets = assets || {};
    var o = { lang: (spec.opts && spec.opts.lang) || "en", solution: !(spec.opts && spec.opts.solution === false) };
    var K = assets.katex || (root.katex || null);
    var brand = spec.brand || "THE SSC SCHOLARS OFFICIAL";
    var items = spec.items || [], total = items.length;
    var head = '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>' + esc(spec.fileTitle || spec.title) + "</title>";
    if (assets.base) head += '<base href="' + esc(assets.base) + '">';
    if (assets.css) head += "<style>" + assets.css + "</style>";
    (assets.links || []).forEach(function (u) { head += '<link rel="stylesheet" href="' + esc(u) + '">'; });
    var body = '<div class="toolbar"><div class="t">' + esc(spec.title) + ' \u2022 <span id="fitState">fitting pages\u2026</span></div>' +
      '<button type="button" onclick="__savePdf()">Save as PDF</button><button type="button" class="g" onclick="__saveHtml()">Download HTML (for WeasyPrint)</button></div>';
    body += coverHtml(spec, brand);
    items.forEach(function (it, i) { body += pageHtml(it, i, total, o, K, brand); });
    return "<!DOCTYPE html><html lang=\"en\"><head>" + head + "</head><body>" + body + "<script>" + FIT + "</script></body></html>";
  }

  /* ---------- specs ---------- */
  function attemptSpec(cfg, Q, state, res, o) {
    o = o || {};
    var items = [], secOf = function (i) { for (var k = 0; k < cfg.sections.length; k++) if (i >= cfg.sections[k].start && i < cfg.sections[k].end) return k; return cfg.sections.length - 1; };
    var want = o.filter || "all";
    Q.forEach(function (q, i) {
      var s = state.q[i], sel = s.selected == null ? "" : String(s.selected);
      var out = !sel ? "skipped" : sel === q.answer ? "correct" : "wrong";
      var rev = s.status === "marked" || s.status === "markedans";
      if (want === "wrong" && out !== "wrong") return; if (want === "skipped" && out !== "skipped") return;
      if (want === "marked" && !rev) return; if (want === "notcorrect" && out === "correct") return;
      var sk = cfg.sections[secOf(i)];
      items.push({ no: i + 1, of: Q.length, secName: sk.name, topic: q.topic, setTitle: cfg.setTitle, sub: cfg.examTitle,
        q: q.question, opts: Object.keys(q.options).map(function (k) { var n = k.replace("option_", ""); return { k: n, en: q.options[k].en, hi: q.options[k].hi }; }),
        answer: q.answer, mark: sel, review: rev, sol: q.solution_text, marks: { correct: q.correct_score, negative: q.negative_score }, time: s.t || 0,
        footer: cfg.examTitle });
    });
    var cover = null;
    if (o.cover !== false && res) {
      cover = { score: res.score, max: res.maxMarks, correct: res.correct, wrong: res.wrong, skipped: res.unattempt, accuracy: res.accuracy, time: fmtLong(res.timeTaken),
        sections: res.sections.filter(function (x) { return !x.qualifying; }).map(function (x) { return { name: x.name, q: x.total, c: x.correct, w: x.wrong, u: x.unattempt, score: x.score, max: x.maxMarks, acc: x.accuracy }; }) };
      if (!cfg.single) cover.sections.push({ name: "Total", total: 1, q: res.total, c: res.correct, w: res.wrong, u: res.unattempt, score: res.score, max: res.maxMarks, acc: res.accuracy });
    }
    return { title: cfg.examTitle, subtitle: cfg.sectionLabel + " \u2022 " + (state.finishedAt ? new Date(state.finishedAt).toLocaleString("en-IN") : ""), fileTitle: "Response-" + (cfg.setCode || "sheet"),
      generated: "Generated " + new Date().toLocaleDateString("en-IN"), cover: cover, items: items, opts: { lang: o.lang || "en", solution: o.solution !== false } };
  }
  /* saved questions: entries = [{q:<normalised question>, mark, setTitle, secName, no}] */
  function savedSpec(list, o) {
    o = o || {};
    var items = list.map(function (e, i) {
      var q = e.q;
      return { no: i + 1, of: list.length, secName: e.secName, topic: q.topic, setTitle: e.setTitle, sub: e.setTitle, q: q.question,
        opts: Object.keys(q.options).map(function (k) { return { k: k.replace("option_", ""), en: q.options[k].en, hi: q.options[k].hi }; }),
        answer: q.answer, mark: e.mark, sol: q.solution_text, marks: { correct: q.correct_score, negative: q.negative_score }, time: null, srcShort: e.srcShort || "",
        showStatus: !!e.mark, footer: "Saved questions" };
    });
    return { title: o.title || "Saved Questions", subtitle: list.length + " questions \u2022 one per page", fileTitle: "Saved-questions", generated: "Generated " + new Date().toLocaleDateString("en-IN"),
      cover: null, items: items, opts: { lang: o.lang || "en", solution: o.solution !== false } };
  }

  /* ---------- browser: preview tab / standalone html ---------- */
  function abs(p) { return new URL(p, document.baseURI).href; }
  function fetchText(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.text(); }); }
  function toDataUri(u) {
    return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.blob(); }).then(function (b) {
      return new Promise(function (res) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.readAsDataURL(b); });
    });
  }
  function inlineCss(cssUrl) {
    return fetchText(cssUrl).then(function (css) {
      var urls = {}; css.replace(/url\(([^)]+)\)/g, function (m, u) { u = u.replace(/['"]/g, ""); if (!/^data:/.test(u)) urls[u] = 1; return m; });
      return Promise.all(Object.keys(urls).map(function (u) { return toDataUri(new URL(u, cssUrl).href).then(function (d) { return [u, d]; }).catch(function () { return [u, null]; }); }))
        .then(function (pairs) { pairs.forEach(function (p) { if (p[1]) css = css.split("url(" + p[0] + ")").join("url(" + p[1] + ")"); }); return css; });
    });
  }
  var CSS_CACHE = null;
  function loadAssets() {
    if (CSS_CACHE) return Promise.resolve(CSS_CACHE);
    var f = abs("assets/fonts/fonts.css"), k = abs("assets/vendor/katex/katex.min.css"), s = abs("assets/sheet.css");
    return Promise.all([inlineCss(f), inlineCss(k), fetchText(s)]).then(function (a) { CSS_CACHE = { css: a.join("\n") }; return CSS_CACHE; })
      .catch(function () { return { links: [f, k, s], base: abs("./") }; });   /* file:// fallback: plain links */
  }
  function make(spec) { return loadAssets().then(function (a) { a.katex = root.katex; return buildHtml(spec, a); }); }
  function open(spec) {
    var w = root.open("", "_blank");
    if (w) { try { w.document.write('<title>Preparing PDF\u2026</title><body style="font:600 15px Arial;padding:40px;color:#0b1b4a">Preparing your PDF sheet\u2026</body>'); } catch (e) {} }
    return make(spec).then(function (html) {
      if (w && !w.closed) { w.document.open(); w.document.write(html); w.document.close(); }
      else { var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.target = "_blank"; document.body.appendChild(a); a.click(); a.remove(); }
    }).catch(function (e) { if (w) w.close(); alert("Could not build the PDF sheet: " + (e && e.message || e)); });
  }

  root.HubSheet = { buildHtml: buildHtml, attemptSpec: attemptSpec, savedSpec: savedSpec, open: open, make: make, renderMath: renderMath };
  if (typeof module !== "undefined" && module.exports) module.exports = root.HubSheet;
})(typeof window !== "undefined" ? window : globalThis);
