#!/usr/bin/env python3
"""
SSC Steno 2025 HUB - data builder
  python tools/build_data.py --chapterwise source/Steno25chapterwise.json --fullmocks source/Steno25fullmocks.json
Either argument can be left out (only that half is rebuilt, the other half of the manifest is kept).

Writes
  data/index.js            small manifest (the hub reads this)
  data/mocks/<code>.js     one full mock per file  (sectionals are cut out of it at run-time)
  data/chap/<code>.js      one chapter PART (<=25 Q) per file
  tools/codes.json         set id -> short code (m001 / c0001). APPEND-ONLY, never delete it:
                           saved questions are stored as  code + question id  so codes must stay stable.
After rebuilding, bump `dataVersion` in assets/config.js so browsers drop the old cache.
"""
import argparse, datetime, html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MONTHS = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
SUBJ = {"Math": ("MATH", "Maths"), "Reasoning": ("REASONING", "Reasoning"),
        "English": ("ENGLISH", "English"), "General Awareness": ("GK", "General Awareness")}
SUBJ_ORDER = ["MATH", "REASONING", "ENGLISH", "GK"]
KEEP = ("quid", "topic", "question", "options", "answer", "solution", "images")

def codes_load():
    p = os.path.join(ROOT, "tools", "codes.json")
    return p, (json.load(open(p, encoding="utf-8")) if os.path.exists(p) else {})

def code_for(codes, sid, prefix, width):
    if sid not in codes:
        n = 1 + max([int(v[1:]) for v in codes.values() if v.startswith(prefix)] or [0])
        codes[sid] = prefix + str(n).zfill(width)
    return codes[sid]

def slim_q(q, mk):
    o = {k: q[k] for k in KEEP if k in q and q[k] not in (None, "", {}, [])}
    m = q.get("marks") or {}
    if m and (m.get("correct") != mk.get("correct") or m.get("negative") != mk.get("negative")):
        o["marks"] = m
    return o

def dump_js(path, var, key, body):
    js = "window.%s=window.%s||{};window.%s[%s]=%s;" % (var, var, var, json.dumps(key),
         json.dumps(body, ensure_ascii=False, separators=(",", ":")))
    open(path, "w", encoding="utf-8").write(js)

def parse_id(tid):
    m = re.search(r"(\d{1,2})-([A-Z]{3})-(\d{4})(?:-SHIFT-(\d+))?", tid.upper())
    if not m: return "", 0, tid
    d, mon, y, sh = int(m.group(1)), m.group(2), int(m.group(3)), int(m.group(4) or 0)
    return datetime.date(y, MONTHS[mon], d).isoformat(), sh, "%02d %s %d" % (d, mon, y) + (" \u2022 SHIFT %02d" % sh if sh else "")

def check(tid, key, qs, problems):
    for q in qs:
        if str(q.get("answer")) not in (q.get("options") or {}) and not (q.get("images") or {}).get("options"):
            problems.append("%s %s Q%s: answer %r not in options" % (tid, key, q.get("no"), q.get("answer")))
        if not (q.get("question") or {}).get("en"):
            problems.append("%s %s Q%s: empty question" % (tid, key, q.get("no")))

def build_mocks(src, codes, problems):
    data = json.load(open(src, encoding="utf-8"))
    out = os.path.join(ROOT, "data", "mocks"); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith(".js"): os.remove(os.path.join(out, f))
    items = []
    for t in data["tests"]:
        tid = t["id"]; order = t["meta"].get("section_order") or list(t["sections"].keys())
        mk = t["marking"]; secs = {}
        for key in order:
            s = t["sections"][key]; check(tid, key, s["questions"], problems)
            secs[key] = {"seconds": s.get("time_seconds") or t["timing"]["sectional_seconds"].get(key, 900),
                         "questions": [slim_q(q, mk) for q in s["questions"]]}
        c = code_for(codes, tid, "m", 3)
        dump_js(os.path.join(out, c + ".js"), "HUB_DATA", c, {
            "id": tid, "code": c, "kind": "mock", "title": t["title"], "order": order, "marking": mk,
            "qualifying": t.get("qualifying_sections", []), "sections": secs})
        date, shift, meta = parse_id(tid)
        items.append({"c": c, "id": tid, "title": t["title"], "date": date, "shift": shift, "meta": meta, "order": order,
                      "counts": {k: len(v["questions"]) for k, v in secs.items()},
                      "seconds": {k: v["seconds"] for k, v in secs.items()}, "marking": mk,
                      "qualifying": t.get("qualifying_sections", [])})
    items.sort(key=lambda x: (x["date"], x["shift"], x["id"]))
    return items

def part_no(t):
    m = re.search(r"(\d+)", (t.get("part") or {}).get("section") or t["id"][-3:])
    return int(m.group(1)) if m else 0

def build_chap(src, codes, problems):
    data = json.load(open(src, encoding="utf-8"))
    out = os.path.join(ROOT, "data", "chap"); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith(".js"): os.remove(os.path.join(out, f))
    tree = {}
    for t in data["tests"]:
        p = [html.unescape(x) for x in t["catalog"]["path"]]
        sk, sname = SUBJ.get(p[2], (p[2].upper(), p[2]))
        chapter = p[3]; sub = p[4] if len(p) > 4 else ""
        mk = t["marking"]; tid = t["id"]
        skey = list(t["sections"].keys())[0]; s = t["sections"][skey]
        check(tid, skey, s["questions"], problems)
        c = code_for(codes, tid, "c", 4)
        pn = part_no(t)
        dump_js(os.path.join(out, c + ".js"), "HUB_DATA", c, {
            "id": tid, "code": c, "kind": "chap", "title": html.unescape(t["title"]), "subject": sk, "subjectName": sname,
            "chapter": chapter, "sub": sub, "part": pn, "order": [skey], "marking": mk,
            "qualifying": t.get("qualifying_sections", []),
            "sections": {skey: {"seconds": s.get("time_seconds") or 900, "questions": [slim_q(q, mk) for q in s["questions"]]}}})
        node = tree.setdefault(sk, {"key": sk, "name": sname, "chapters": {}})
        ch = node["chapters"].setdefault(chapter, {"name": chapter, "subs": {}})
        sb = ch["subs"].setdefault(sub, {"name": sub, "parts": []})
        sb["parts"].append({"c": c, "id": tid, "n": len(s["questions"]), "sec": s.get("time_seconds") or 900, "p": pn})
    res = []
    for sk in SUBJ_ORDER + [k for k in tree if k not in SUBJ_ORDER]:
        if sk not in tree: continue
        n = tree[sk]
        chs = []
        for cname in sorted(n["chapters"], key=lambda x: x.lower()):
            ch = n["chapters"][cname]
            subs = []
            for sname in sorted(ch["subs"], key=lambda x: (x != "All Mixed", x.lower())):
                sb = ch["subs"][sname]; sb["parts"].sort(key=lambda x: (x["p"], x["id"]))
                subs.append(sb)
            chs.append({"name": cname, "subs": subs})
        res.append({"key": sk, "name": n["name"], "chapters": chs})
    return res

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chapterwise"); ap.add_argument("--fullmocks")
    a = ap.parse_args()
    if not (a.chapterwise or a.fullmocks): sys.exit(__doc__)
    cp, codes = codes_load()
    idxp = os.path.join(ROOT, "data", "index.js")
    old = {}
    if os.path.exists(idxp):
        try: old = json.loads(open(idxp, encoding="utf-8").read()[len("window.HUB_INDEX="):-1])
        except Exception: old = {}
    problems = []
    mocks = build_mocks(a.fullmocks, codes, problems) if a.fullmocks else old.get("mocks", [])
    chap = build_chap(a.chapterwise, codes, problems) if a.chapterwise else old.get("chap", [])
    json.dump(codes, open(cp, "w", encoding="utf-8"), indent=0, sort_keys=True)
    idx = {"exam": "SSC Steno 2025", "built": datetime.datetime.now().isoformat(timespec="seconds"), "mocks": mocks, "chap": chap}
    open(idxp, "w", encoding="utf-8").write("window.HUB_INDEX=" + json.dumps(idx, ensure_ascii=False, separators=(",", ":")) + ";")
    nparts = sum(len(sb["parts"]) for s in chap for c in s["chapters"] for sb in c["subs"])
    print("mocks: %d | chapters: %d | chapter parts: %d | data problems: %d" % (
        len(mocks), sum(len(s["chapters"]) for s in chap), nparts, len(problems)))
    for p in problems[:25]: print("  -", p)

if __name__ == "__main__":
    main()
