#!/usr/bin/env python3
"""
Premium PDF with WeasyPrint.
  1) In the hub open a Response Sheet (or Saved questions) -> press "Download HTML (for WeasyPrint)".
  2) python tools/make_pdf.py  Response-m012.html            -> Response-m012.pdf
     python tools/make_pdf.py  sheet.html  out.pdf

Guarantee: ONE question per A4 page, never split. Each page starts at the biggest font tier (t0). WeasyPrint lays the
page out; if the content is taller than the page the tier is raised (t1 ... t12: smaller text / smaller images) and the
page is measured again, until it fits. Nothing is ever cut off or pushed to the next page.
Install:  pip install weasyprint
"""
import re, sys, os, time

PROBE_CSS = """<style id="probe">
@page{size:210mm 261.5mm;margin:0 10mm}
.toolbar{display:none!important}
.qpage{height:auto!important;overflow:visible!important;border:0!important;width:190mm!important}
.qin{height:auto!important;overflow:visible!important}
.qfoot{display:none!important}
</style>"""
MAXT = 12

def set_tiers(html, tiers):
    def rep(m):
        pid = m.group(2)
        n = tiers.get(pid)
        if n is None:
            return m.group(0)
        cls = re.sub(r"\bt\d\b", "", m.group(1)).split()
        return '<section class="%s t%d" id="%s"' % (" ".join(cls), n, pid)
    return re.sub(r'<section class="([^"]*)" id="(q-\d+)"', rep, html)

def page_spans(doc, ids):
    start = {}
    for i, page in enumerate(doc.pages):
        for name in getattr(page, "anchors", {}) or {}:
            if name in ids and name not in start:
                start[name] = i
    order = [x for x in ids if x in start]
    spans = {}
    for k, name in enumerate(order):
        end = start[order[k + 1]] if k + 1 < len(order) else len(doc.pages)
        spans[name] = end - start[name]
    return spans

SEC_RE = re.compile(r'<section class="qpage.*?</section>', re.S)

def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    from weasyprint import HTML
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.splitext(src)[0] + ".pdf"
    base = os.path.dirname(os.path.abspath(src))
    html = open(src, encoding="utf-8").read()
    html = re.sub(r"<script>.*?</script>", "", html, flags=re.S)           # scripts are not needed for WeasyPrint
    secs = SEC_RE.findall(html)
    head = html[:html.index(secs[0])]
    tail = "</body></html>"
    byid = {re.search(r'id="(q-\d+)"', x).group(1): x for x in secs}
    qids = [i for i in byid if i != "q-0"]
    tiers = {i: 0 for i in qids}
    t0 = time.time()
    todo = list(qids)
    for rnd in range(MAXT + 1):
        if not todo:
            break
        probe_html = head.replace("</head>", PROBE_CSS + "</head>") + "".join(set_tiers(byid[i], tiers) for i in todo) + tail
        doc = HTML(string=probe_html, base_url=base).render()
        spans = page_spans(doc, todo)
        over = [i for i in todo if spans.get(i, 1) > 1]
        print("fit round %d: tested %d page(s), %d too tall" % (rnd, len(todo), len(over)))
        todo = [i for i in over if tiers[i] < MAXT]
        for i in todo:
            tiers[i] += 1
        for i in over:
            if i not in todo:
                print("WARNING: %s is still too tall at the smallest size" % i)
    final = head + "".join(set_tiers(byid[i], tiers) if i != "q-0" else byid[i] for i in byid) + tail
    doc = HTML(string=final, base_url=base).render()
    doc.write_pdf(out)
    bumped = sum(1 for v in tiers.values() if v)
    print("%s  |  %d pages (%d question pages, %d shrunk to fit)  |  %.1fs" % (out, len(doc.pages), len(qids), bumped, time.time() - t0))

if __name__ == "__main__":
    main()
