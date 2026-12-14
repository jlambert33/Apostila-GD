"""Teste de fumaça do site gerado (roda no GitHub Actions antes de publicar).

Abre as páginas num navegador de verdade e falha se aparecer erro de JavaScript,
bloqueio da política de segurança (CSP), figura que não carrega ou se as funções
principais (barra, busca, painel, configurações, dicas, exercícios) pararem de funcionar.

Uso:  python3 modelo/html/teste_fumaca.py [pasta_do_site]
"""
import functools
import http.server
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

SITE = Path(sys.argv[1] if len(sys.argv) > 1 else "site").resolve()
falhas = []


def falha(msg):
    falhas.append(msg)
    print("FALHA:", msg)


def servidor():
    class Quieto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    h = functools.partial(Quieto, directory=str(SITE))
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f"http://127.0.0.1:{s.server_address[1]}/"


def main():
    srv, base = servidor()
    paginas = sorted(p.name for p in SITE.glob("*.html"))
    with sync_playwright() as p:
        nav = p.chromium.launch()
        ctx = nav.new_context(viewport={"width": 390, "height": 844})
        ctx.route("https://**/*", lambda r: r.abort())  # nada de rede externa no teste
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
                    falha(f"{nome}: barra de ferramentas não apareceu (app.js falhou?)")
                quebradas = pg.evaluate("[...document.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth === 0 && !i.src.startsWith('https:')).map(i => i.src)")
                if quebradas:
                    falha(f"{nome}: imagens quebradas {quebradas[:3]}")

        try:
            pg.set_default_timeout(5000)
            # funções principais numa página de capítulo
            pg.goto(base + "o-que-e-uma-curva.html")
            pg.wait_for_timeout(400)
            pg.click('.fbtn[aria-label="Buscar no texto"]')
            pg.keyboard.type("curvatura")
            pg.wait_for_timeout(800)
            if not pg.query_selector(".busca-item"):
                falha("busca não retornou resultados para 'curvatura'")
            pg.keyboard.press("Escape")
            pg.goto(base + "o-que-e-uma-curva.html")
            pg.wait_for_timeout(300)
            pg.click('.fbtn[aria-label^="Índice"]')
            pg.wait_for_timeout(600)
            if not pg.query_selector(".painel .marcar-aqui, .lado-vista .marcar-aqui"):
                falha("painel de marcadores não abriu")
            pg.goto(base + "o-que-e-uma-curva.html")
            pg.wait_for_timeout(300)
            for rot in ("Configurações de leitura", "Modo estudo"):
                pg.click(f'.fbtn[aria-label="{rot}"]')
                pg.wait_for_timeout(300)
                if not pg.query_selector(".pop:not([hidden])"):
                    falha(f"popup '{rot}' não abriu")
                pg.keyboard.press("Escape")
            pg.click(".fbtn-conta")
            pg.wait_for_timeout(300)
            if not pg.query_selector(".conta-pop:not([hidden])"):
                falha("popup da conta não abriu")
            ex = pg.query_selector(".ltx_theorem_exerciseT .feito-btn:not(.duvida-btn)")
            if not ex:
                falha("botões Feito/Dúvida não apareceram nos exercícios")
            # navegação suave: troca de aula sem recarregar, sem duplicar a barra, e voltar funciona
            pg.keyboard.press("Escape")
            pg.evaluate("window.__suave = 1; document.querySelector('.ltx_page_footer a[rel=next]').click()")
            pg.wait_for_timeout(1200)
            if pg.evaluate("window.__suave") != 1:
                falha("navegação suave recarregou a página")
            if pg.evaluate("document.querySelectorAll('.ferramentas').length") != 1:
                falha("navegação suave duplicou a barra de ferramentas")
            if not pg.query_selector(".ltx_theorem_exerciseT .feito-btn:not(.duvida-btn)"):
                falha("navegação suave: botões Feito/Dúvida não reapareceram")
            pg.go_back()
            pg.wait_for_timeout(1200)
            if pg.evaluate("window.__suave") != 1 or "o-que-e-uma-curva" not in pg.url:
                falha("navegação suave: voltar não funcionou")
        except Exception as e:  # um clique que não acha o botão já é falha
            falha(f"funções principais: {str(e).splitlines()[0]}")
        for e in erros:
            falha(e)
        nav.close()
    srv.shutdown()
    print(f"\n{len(paginas)} páginas verificadas; {len(falhas)} falha(s).")
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
