"""Teste de suavidade da navegação entre aulas (computador e celular).

Para cada troca de página (rodapé, sumário, busca, voltar), mede:
  - se a página recarregou (não deveria);
  - quadro a quadro (requestAnimationFrame): se algum quadro mostrou estado intermediário
    (sem barra, sem texto, lateral vazia, barra duplicada);
  - se os botões da barra mudaram de lugar;
  - o tempo entre o clique e o conteúdo novo, e a maior pausa entre quadros (travada);
  - tarefas longas do navegador (> 50 ms) e deslocamento de layout depois da troca;
  - no vídeo gravado: se a região da barra mudou de pixels (sem contar a linha de progresso
    e, no celular, o ☰, que fica azul com o sumário aberto) e se algum quadro ficou em branco.

Uso: python3 template/html/smoothness_test.py site
"""
import glob
import http.server
import os
import shutil
import subprocess
import sys
import tempfile
import threading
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
      main: !!(m && m.textContent.trim().length > 200),
      fer: document.querySelectorAll(".ferramentas").length,
      lado: lado && lado !== "sumario" && innerWidth >= 1024 ? !!(v && v.children.length) : true });
    requestAnimationFrame(f);
  })(performance.now());
})()"""

POS = "[...document.querySelectorAll('.ferramentas > .fbtn')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return Math.round(r.left)+','+Math.round(r.top)}).join(' ')"


def servir(pasta):
    class Quieto(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), partial(Quieto, directory=pasta))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    site = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "site")
    srv = servir(site)
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    falhas, linhas = [], []

    def ok(nome, cond, extra=""):
        linhas.append(f"{'OK   ' if cond else 'FALHA'} {nome}{('  ' + extra) if extra else ''}")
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
            pg.goto(base + "o-que-e-uma-curva.html"); pg.wait_for_timeout(1500)
            pg.evaluate("document.querySelectorAll('.retomar').forEach(e=>e.remove()); window.__marca = 1")
            if nome == "PC":   # lateral na busca, para conferir que ela se mantém entre as páginas
                pg.click('.fbtn[aria-label="Buscar no texto"]'); pg.keyboard.type("curvatura"); pg.wait_for_timeout(800)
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
                ok(f"{nome} {rot}: sem recarregar", pg.evaluate("window.__marca === 1"))
                ok(f"{nome} {rot}: trocou de página", len(set(urls)) > 1, " → ".join(u.split(" ‣ ")[0] for u in dict.fromkeys(urls)))
                ok(f"{nome} {rot}: nenhum quadro intermediário", not ruins, f"{len(ruins)} de {len(q)} quadros")
                ok(f"{nome} {rot}: botões no mesmo lugar", pg.evaluate(POS) == pos0)
                tempo = round(mudou - t0) if mudou else -1
                ok(f"{nome} {rot}: conteúdo novo em < 400 ms", 0 <= tempo < 400, f"{tempo} ms")
                ok(f"{nome} {rot}: sem travada > 200 ms", max(gaps or [0]) <= 200, f"maior pausa entre quadros {max(gaps or [0])} ms; tarefas longas {pg.evaluate('window.__lt')}")
                ok(f"{nome} {rot}: sem deslocamento de layout depois", pg.evaluate("window.__cls") < 0.1, f"CLS {pg.evaluate('window.__cls'):.3f}")

            troca("rodapé (próxima aula)", "document.querySelector('.ltx_page_footer a[rel=next]').click()")
            if nome == "PC":
                ok("PC busca mantida", pg.evaluate("(document.querySelector('.lado-vista input[type=search]')||{}).value") == "curvatura")
                troca("resultado da busca", "document.querySelector('.lado-vista .busca-item').click()")
                troca("seta do teclado", "document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))")
            else:
                pg.tap("details.sumario > summary"); pg.wait_for_timeout(300)
                troca("sumário", "[...document.querySelectorAll('details.sumario .ltx_TOC a.ltx_ref')].filter(a=>!a.closest('.ltx_ref_self')).pop().click()")
            troca("voltar", "history.back()")
            ok(f"{nome} sem erros de JavaScript", not erros, "; ".join(erros[:2]))
            pg.close(); c.close()

            # vídeo: a barra não pode mudar de pixels e nenhum quadro pode ficar em branco
            webm = glob.glob(os.path.join(pasta, "*.webm"))
            if webm and shutil.which("ffmpeg"):
                import numpy as np
                from PIL import Image
                fr = os.path.join(pasta, "q"); os.makedirs(fr)
                subprocess.run(["ffmpeg", "-loglevel", "error", "-i", webm[0], "-vf", "fps=25", os.path.join(fr, "%04d.png")], check=True)
                qs = sorted(glob.glob(os.path.join(fr, "*.png")))[40:]   # pula o carregamento inicial
                x0, y0, x1, y1 = barra
                ref = None; maxdif = 0; brancos = 0
                for f in qs:
                    a = np.asarray(Image.open(f).convert("L"), dtype=np.int16)
                    reg = a[y0:y1, x0:x1]
                    if ref is None: ref = reg
                    maxdif = max(maxdif, float(np.mean(np.abs(reg - ref))))
                    if a.std() < 4: brancos += 1
                ok(f"{nome} vídeo: barra estável em {len(qs)} quadros", maxdif < 6, f"diferença média máx {maxdif:.1f}")
                ok(f"{nome} vídeo: nenhum quadro em branco", brancos == 0, f"{brancos} em branco")
        b.close()
    srv.shutdown()
    print("\n".join(linhas))
    print(f"\n{len(linhas)} verificações; {len(falhas)} falha(s).")
    shutil.rmtree(vid, ignore_errors=True)
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
