/* test.html?m=full&id=m012            -> full mock (4 locked sections)
   test.html?m=sec&k=MATH&id=m012      -> sectional cut from that mock (MATH / ENGLISH / REASONING / GK)
   test.html?m=chap&id=c0034           -> one chapter part
   Loads data/<mocks|chap>/<code>.js, builds the questions, then starts the engine. */
(function () {
  var H = window.HubCommon, C = window.HUB_CONFIG;
  var P = new URLSearchParams(location.search);
  var mode = P.get("m") || "full", id = P.get("id"), k = P.get("k");
  var subject = mode === "chap" ? "CH" : mode === "sec" ? k : "Full";
  function $(i) { return document.getElementById(i); }
  function fail(msg, sub) {
    $("loadingScreen").classList.add("err");
    $("loadMsg").textContent = msg; $("loadSub").textContent = sub || ""; $("loadBack").style.display = "inline-block";
  }
  var valid = subject === "Full" || subject === "CH" || (C.sections && C.sections[subject]);
  if (!id || !valid) { fail("This test link is incomplete.", "Open the Hub, choose a test and press Start."); return; }
  $("loadSub").textContent = subject === "Full" ? "Full mock" : subject === "CH" ? "Chapter test" : H.secDef(subject).short + " sectional";

  H.loadData(id).then(function (t) {
    var b = H.buildTest(t, subject, C.year);
    if (!b.questions.length) { fail("This test has no questions.", id); return; }
    window.MOCK_CFG = b.cfg; window.MOCK_QUESTIONS = b.questions;
    var sc = document.createElement("script");
    sc.src = "assets/engine.js";
    sc.onload = function () { $("loadingScreen").style.display = "none"; };
    sc.onerror = function () { fail("The test engine could not be loaded.", "assets/engine.js is missing or unreachable."); };
    document.body.appendChild(sc);
  }).catch(function (e) { var d = H.describeError(e); fail(d.msg, d.sub); });
})();
