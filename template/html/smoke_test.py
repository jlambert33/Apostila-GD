"""Smoke test of the generated site (runs in GitHub Actions before publishing).

Opens the pages in a real browser and fails on JavaScript errors, content security
policy (CSP) blocks, figures that do not load, or if the main features
(toolbar, search, panel, settings, hints, exercises) stop working.

The buttons are found by their aria-label in the language the site was built in
(read from template/html/i18n/<language>.json). The page and the search word come
from the book itself (see alvo()).

Usage:  python3 template/html/smoke_test.py [site_folder]
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

SITE = Path(sys.argv[1] if len(sys.argv) > 1 else "site").resolve()
falhas = []


def falha(msg):
    falhas.append(msg)
    print("FAILURE:", msg)


def rotulos(pg):
    """Interface labels in the site's language (the keys are the English texts of app.js)."""
    cod = (pg.evaluate("document.documentElement.lang") or "en").lower().split("-")[0]
    arq = Path(__file__).resolve().parent / "i18n" / f"{cod}.json"
    tr = json.loads(arq.read_text(encoding="utf-8")) if cod != "en" and arq.exists() else {}
    return lambda k: tr.get(k) or k


def alvo(site):
    """Page and search word used by the test: the first chapter with exercises (from capitulos.json)
    and the longest word of its title, so the test works for any book."""
    import re
    caps = json.loads((Path(site) / "capitulos.json").read_text(encoding="utf-8"))
    cap = next((c for c in caps if c.get("ex")), caps[0])
    palavras = sorted(re.findall(r"[^\W\d_]{4,}", cap["t"]), key=len, reverse=True)
    return cap["f"], (palavras[0] if palavras else cap["t"]).lower()


def servidor():
    class Quieto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    h = functools.partial(Quieto, directory=str(SITE))
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f"http://127.0.0.1:{s.server_address[1]}/"


def padrao_capa():
    """Tile pattern of the cover (\\coverpattern in the book's config.tex) when the template has its tiles; else None."""
    import re
    cfg = SITE.parent / "config.tex"
    if not cfg.exists():
        return None
    txt = "\n".join(l.split("%")[0] for l in cfg.read_text(encoding="utf-8").splitlines())
    m = re.search(r"\\renewcommand\{\\coverpattern\}\{([A-Za-z]+)\}", txt)
    ok = m and (Path(__file__).resolve().parent.parent / "figures" / f"tiles-{m.group(1)}.tex").exists()
    return m.group(1) if ok else None


def main():
    srv, base = servidor()
    pagina, palavra = alvo(SITE)
    paginas = sorted(p.name for p in SITE.glob("*.html"))
    with sync_playwright() as p:
        nav = p.chromium.launch()
        ctx = nav.new_context(viewport={"width": 390, "height": 844})
        ctx.route("https://**/*", lambda r: r.abort())  # no external network during the test
        pg = ctx.new_page()
        erros = []
        pg.on("pageerror", lambda e: erros.append(f"{pg.url}: {e}"))
        pg.on("console", lambda m: erros.append(f"{pg.url}: {m.text}") if "Content Security Policy" in m.text else None)

        for nome in paginas:
            pg.goto(base + nome)
            pg.wait_for_timeout(250)
            redirecionamento = pg.query_selector('meta[http-equiv="refresh"]') is not None
            if not redirecionamento:
                if not pg.query_selector(".ferramentas"):
                    falha(f"{nome}: toolbar did not appear (did app.js fail?)")
                quebradas = pg.evaluate("[...document.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth === 0 && !i.src.startsWith('https:')).map(i => i.src)")
                if quebradas:
                    falha(f"{nome}: broken images {quebradas[:3]}")
            if nome == "index.html" and padrao_capa():
                n = pg.evaluate("document.querySelectorAll('.capa-hero .capa-lad polygon, .capa-hero .capa-lad path').length")
                if n < 10:
                    falha(f"index.html: the cover has no '{padrao_capa()}' tiles ({n} shapes)")

        def recursos():
            pg.set_default_timeout(5000)
            # main features on a chapter page
            pg.goto(base + pagina)
            pg.wait_for_timeout(400)
            L = rotulos(pg)
            pg.click(f'.fbtn[aria-label="{L("Search the text")}"]')
            pg.keyboard.type(palavra)
            pg.wait_for_timeout(800)
            if not pg.query_selector(".busca-item"):
                falha(f"search returned no results for '{palavra}'")
            pg.keyboard.press("Escape")
            pg.goto(base + pagina)
            pg.wait_for_timeout(300)
            pg.click(f'.fbtn[aria-label="{L("Index of results and bookmarks")}"], .fbtn[aria-label="{L("Index and bookmarks")}"]')
            pg.wait_for_timeout(600)
            if not pg.query_selector(".painel .marcar-aqui, .lado-vista .marcar-aqui"):
                falha("bookmarks panel did not open")
            pg.goto(base + pagina)
            pg.wait_for_timeout(300)
            for rot in (L("Reading settings"), L("Study mode")):
                pg.click(f'.fbtn[aria-label="{rot}"]')
                pg.wait_for_timeout(300)
                if not pg.query_selector(".pop:not([hidden])"):
                    falha(f"popup '{rot}' did not open")
                pg.keyboard.press("Escape")
            if pg.query_selector(".fbtn-conta"):
                pg.click(".fbtn-conta")
                pg.wait_for_timeout(300)
                if not pg.query_selector(".conta-pop:not([hidden])"):
                    falha("account popup did not open")
            else:   # no account button: Export and Import must be in the settings
                pg.click(f'.fbtn[aria-label="{L("Reading settings")}"]')
                pg.wait_for_timeout(300)
                if not pg.query_selector('.pop:not([hidden]) [data-s="exp"]'):
                    falha("no account button and no Export in the settings")
                pg.keyboard.press("Escape")
            ex = pg.query_selector(".ltx_theorem_exerciseT .feito-btn:not(.duvida-btn)")
            if not ex:
                falha("Done/Question buttons did not appear on the exercises")
            # smooth navigation: changes lecture without reloading, without duplicating the toolbar, and back works
            pg.keyboard.press("Escape")
            if not pg.query_selector(".ltx_page_footer a[rel=next]"):
                return   # the last page: nothing to navigate to
            pg.evaluate("window.__suave = 1; document.querySelector('.ltx_page_footer a[rel=next]').click()")
            pg.wait_for_timeout(1200)
            if pg.evaluate("window.__suave") != 1:
                falha("smooth navigation reloaded the page")
            if pg.evaluate("document.querySelectorAll('.ferramentas').length") != 1:
                falha("smooth navigation duplicated the toolbar")
            tem_ex = "ltx_theorem_exerciseT" in pg.content()   # the next page may have no exercises (e.g. a one-chapter book)
            if tem_ex and not pg.query_selector(".ltx_theorem_exerciseT .feito-btn:not(.duvida-btn)"):
                falha("smooth navigation: Done/Question buttons did not reappear")
            pg.go_back()
            pg.wait_for_timeout(1200)
            if pg.evaluate("window.__suave") != 1 or pagina[:-5] not in pg.url:
                falha("smooth navigation: back did not work")

        for tentativa in (1, 2):
            antes = len(falhas)
            try:
                recursos()
                break
            except Exception as e:  # a click that cannot find its button is already a failure
                msg = str(e).splitlines()[0]
                if tentativa == 1 and "Execution context was destroyed" in msg:
                    del falhas[antes:]   # the page changed under the test (not a site error): once more
                    continue
                falha(f"main features: {msg}")
                break
        for e in erros:
            falha(e)
        nav.close()
    srv.shutdown()
    print(f"\n{len(paginas)} pages checked; {len(falhas)} failure(s).")
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
