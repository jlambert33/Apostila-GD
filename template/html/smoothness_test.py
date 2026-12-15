"""Smoothness test of the navigation between lectures (desktop and phone).

For each page change (footer, table of contents, search, back), it measures:
  - whether the page reloaded (it should not);
  - frame by frame (requestAnimationFrame): whether any frame showed an intermediate state
    (no toolbar, no text, empty sidebar, duplicated toolbar);
  - whether the toolbar buttons moved;
  - the time between the click and the new content, and the longest pause between frames (jank);
  - long browser tasks (> 50 ms) and layout shift after the change;
  - in the recorded video: whether the toolbar region changed pixels (ignoring the progress line
    and, on the phone, the ☰, which turns blue with the table of contents open) and whether any frame was blank.

The search button is found by its aria-label in the site's language (template/html/i18n/<language>.json).
The page name and the search word used below come from the sample book; adjust them for yours.

Usage: python3 template/html/smoothness_test.py site
"""
import glob
import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from functools import partial

from playwright.sync_api import sync_playwright

LOG = """(() => {
  window.__q = []; window.__lt = []; window.__cls = 0;
  try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({ type: "longtask", buffered: false }); } catch (e) {}
  try { new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: "layout-shift", buffered: false }); } catch (e) {}
  (function f(t) {
    const m = document.querySelector(".ltx_page_main"), lado = document.documentElement.getAttribute("data-lado");
    const v = document.querySelector(".lado-vista");
    window.__q.push({ t, url: document.title,
      main: !!(m && m.textContent.trim().length > 50),
      fer: document.querySelectorAll(".ferramentas").length,
      lado: lado && lado !== "sumario" && innerWidth >= 1024 ? !!(v && v.children.length) : true });
    requestAnimationFrame(f);
  })(performance.now());
})()"""

POS = "[...document.querySelectorAll('.ferramentas > .fbtn')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return Math.round(r.left)+','+Math.round(r.top)}).join(' ')"


def alvo(site):
    """Page and search word used by the test: the first chapter with exercises (from capitulos.json)
    and the longest word of its title, so the test works for any book."""
    import re
    caps = json.loads((Path(site) / "capitulos.json").read_text(encoding="utf-8"))
    cap = next((c for c in caps if c.get("ex")), caps[0])
    palavras = sorted(re.findall(r"[^\W\d_]{4,}", cap["t"]), key=len, reverse=True)
    return cap["f"], (palavras[0] if palavras else cap["t"]).lower()


def servir(pasta):
    class Quieto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), partial(Quieto, directory=pasta))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def rotulo(pg, k):
    """Interface label in the site's language (the key is the English text of app.js)."""
    cod = (pg.evaluate("document.documentElement.lang") or "en").lower().split("-")[0]
    arq = os.path.join(os.path.dirname(os.path.abspath(__file__)), "i18n", cod + ".json")
    tr = json.load(open(arq, encoding="utf-8")) if cod != "en" and os.path.exists(arq) else {}
    return tr.get(k) or k


def main():
    site = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "site")
    pagina, palavra = alvo(site)
    srv = servir(site)
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    falhas, linhas = [], []

    def ok(nome, cond, extra=""):
        linhas.append(f"{'OK     ' if cond else 'FAILURE'} {nome}{('  ' + extra) if extra else ''}")
        if not cond:
            falhas.append(nome)

    vid = tempfile.mkdtemp()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        for nome, ctx, barra in (("PC", dict(viewport={"width": 1366, "height": 800}), (0, 4, 64, 800)),
                                 ("CEL", dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True), (72, 4, 390, 60))):
            pasta = os.path.join(vid, nome); os.makedirs(pasta)
            c = b.new_context(service_workers="block", record_video_dir=pasta, record_video_size=ctx["viewport"], **ctx)
            pg = c.new_page(); erros = []
            pg.on("pageerror", lambda e: erros.append(str(e)))
            pg.goto(base + pagina); pg.wait_for_timeout(1500)
            pg.evaluate("document.querySelectorAll('.retomar').forEach(e=>e.remove()); window.__marca = 1")
            if nome == "PC":   # sidebar on search, to check that it persists across pages
                pg.click(f'.fbtn[aria-label="{rotulo(pg, "Search the text")}"]'); pg.keyboard.type(palavra); pg.wait_for_timeout(800)
            pg.evaluate(LOG)
            pos0 = pg.evaluate(POS)

            def troca(rot, js):
                pg.evaluate("window.__lt = []; window.__cls = 0; window.__t0 = performance.now();"
                            "window.__q = [{ t: window.__t0, url: document.title, main: true, fer: 1, lado: true }];" + js)
                pg.wait_for_timeout(1500)
                q = pg.evaluate("window.__q"); t0 = pg.evaluate("window.__t0")
                urls = [x["url"] for x in q]
                ruins = [x for x in q if not x["main"] or x["fer"] != 1 or not x["lado"]]
                mudou = next((x["t"] for x in q if x["url"] != urls[0]), None)
                gaps = [round(q[i + 1]["t"] - q[i]["t"]) for i in range(len(q) - 1)]
                ok(f"{nome} {rot}: no reload", pg.evaluate("window.__marca === 1"))
                ok(f"{nome} {rot}: page changed", len(set(urls)) > 1, " → ".join(u.split(" ‣ ")[0] for u in dict.fromkeys(urls)))
                ok(f"{nome} {rot}: no intermediate frame", not ruins, f"{len(ruins)} of {len(q)} frames")
                ok(f"{nome} {rot}: buttons stayed in place", pg.evaluate(POS) == pos0)
                tempo = round(mudou - t0) if mudou else -1
                ok(f"{nome} {rot}: new content in < 400 ms", 0 <= tempo < 400, f"{tempo} ms")
                ok(f"{nome} {rot}: no jank > 200 ms", max(gaps or [0]) <= 200, f"longest pause between frames {max(gaps or [0])} ms; long tasks {pg.evaluate('window.__lt')}")
                ok(f"{nome} {rot}: no layout shift afterwards", pg.evaluate("window.__cls") < 0.1, f"CLS {pg.evaluate('window.__cls'):.3f}")

            troca("footer (next lecture)", "document.querySelector('.ltx_page_footer a[rel=next]').click()")
            if nome == "PC":
                ok("PC search kept", pg.evaluate("(document.querySelector('.lado-vista input[type=search]')||{}).value") == palavra)
                troca("search result", "[...document.querySelectorAll('.lado-vista .busca-item')].find(a => a.pathname !== location.pathname).click()")   # a result on another page
                troca("keyboard arrow", "document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))")
            else:
                pg.tap("details.sumario > summary"); pg.wait_for_timeout(300)
                troca("table of contents", "[...document.querySelectorAll('details.sumario .ltx_TOC a.ltx_ref')].filter(a=>!a.closest('.ltx_ref_self')).pop().click()")
            troca("back", "history.back()")
            ok(f"{nome} no JavaScript errors", not erros, "; ".join(erros[:2]))
            pg.close(); c.close()

            # video: the toolbar must not change pixels and no frame may be blank
            webm = glob.glob(os.path.join(pasta, "*.webm"))
            if webm and shutil.which("ffmpeg"):
                import numpy as np
                from PIL import Image
                fr = os.path.join(pasta, "q"); os.makedirs(fr)
                subprocess.run(["ffmpeg", "-loglevel", "error", "-i", webm[0], "-vf", "fps=25", os.path.join(fr, "%04d.png")], check=True)
                qs = sorted(glob.glob(os.path.join(fr, "*.png")))[40:]   # skip the initial load
                x0, y0, x1, y1 = barra
                ref = None; maxdif = 0; brancos = 0
                for f in qs:
                    a = np.asarray(Image.open(f).convert("L"), dtype=np.int16)
                    reg = a[y0:y1, x0:x1]
                    if ref is None: ref = reg
                    maxdif = max(maxdif, float(np.mean(np.abs(reg - ref))))
                    if a.std() < 4: brancos += 1
                ok(f"{nome} video: toolbar stable over {len(qs)} frames", maxdif < 6, f"max mean difference {maxdif:.1f}")
                ok(f"{nome} video: no blank frame", brancos == 0, f"{brancos} blank")
        b.close()
    srv.shutdown()
    print("\n".join(linhas))
    print(f"\n{len(linhas)} checks; {len(falhas)} failure(s).")
    shutil.rmtree(vid, ignore_errors=True)
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
