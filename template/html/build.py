#!/usr/bin/env python3
"""Gera a versão HTML da apostila a partir do main.tex.

Uso (na raiz do repositório):
    python3 template/html/build.py              # tudo (figuras + HTML)
    python3 template/html/build.py --sem-figs   # reaproveita as figuras de build/figs

Saída: pasta site/ (abra site/index.html).

Como funciona
  1. Lê main.tex: a ordem de \\part / \\include / \\appendix vem de lá, então
     trocar a ordem dos capítulos no PDF troca também no HTML.
  2. Figuras TikZ: cada tikzpicture é compilado com o LaTeX de verdade
     (tikz externalization, mesmo preâmbulo e classe do PDF) e convertido
     para SVG. No HTML, o tikzpicture é trocado por esse SVG.
  3. O texto (capítulos, macros.tex) é convertido por LaTeXML em HTML5,
     uma página por capítulo.
"""
import argparse
import datetime
import html
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path

MODELO = Path(__file__).resolve().parent.parent   # pasta modelo/ (não editada na apostila)
ROOT = MODELO.parent                              # raiz da apostila
HTML = MODELO / "html"     # gerador do site (do modelo)
PROPRIO = ROOT / "html"    # the book's own site files (site.json, renamed.json, privacy page, icons)
BUILD = ROOT / "build"
SITE = ROOT / "site"
FIGS = BUILD / "figs"      # compilação com LaTeX de verdade (para as figuras)
WEB = BUILD / "web"        # entrada do LaTeXML


def run(cmd, cwd, check=True, timeout=3000, **kw):
    print("$", " ".join(map(str, cmd)), flush=True)
    r = subprocess.run(cmd, cwd=cwd, timeout=timeout, **kw)
    if check and r.returncode != 0:
        sys.exit(f"falhou ({r.returncode}): {' '.join(map(str, cmd))}")
    return r


def strip_comments(text):
    """Remove comentários %..., preservando lstlisting.

    Uma linha só de comentário some por inteiro (no TeX ela não vira nada,
    nem parágrafo); uma linha em branco de verdade continua em branco."""
    out, in_lst = [], False
    for line in text.split("\n"):
        original = line
        if r"\begin{lstlisting}" in original:
            in_lst = True
        if not in_lst:
            line = re.sub(r"(?<!\\)%.*$", "", original)
            if line != original and not line.strip():
                line = None
        if r"\end{lstlisting}" in original:
            in_lst = False
        if line is not None:
            out.append(line)
    return "\n".join(out)


def read_main():
    main = (ROOT / "main.tex").read_text(encoding="utf-8")
    pre, rest = main.split(r"\begin{document}", 1)
    body = rest.split(r"\end{document}", 1)[0]
    items = []  # ("part", título) | ("file", caminho) | ("appendix",) | ("front",) | ("bib",) | ("index",)
    for line in strip_comments(body).split("\n"):
        s = line.strip()
        m = re.match(r"\\part\*?\{(.*)\}$", s)
        if m:
            items.append(("part", m.group(1)))
            continue
        if s == r"\appendix":
            items.append(("appendix",))
            continue
        if s == r"\printindex":
            items.append(("index",))
            continue
        m = re.match(r"\\(?:include|input)\{(.+?)\}", s)
        if not m:
            continue
        name = m.group(1)
        if name == "paginas_iniciais":
            items.append(("front",))
        elif name == "paginas_finais":
            items.append(("bib",))
        elif (ROOT / (name + ".tex")).exists():
            items.append(("file", name))
        else:
            print(f"AVISO: main.tex inclui '{name}', mas o arquivo não existe; ignorado.")
    return pre, items


def map_blocks(text, macro, fn):
    """Aplica fn ao bloco \\macro{...} (com chaves balanceadas) fora de comentários."""
    out, pos, key = [], 0, "\\" + macro + "{"
    while True:
        i = text.find(key, pos)
        if i < 0:
            break
        j, depth = i + len(key), 1
        while j < len(text) and depth:
            depth += {"{": 1, "}": -1}.get(text[j], 0) if text[j - 1] != "\\" else 0
            j += 1
        out.append(text[pos:i])
        out.append(fn(text[i:j]))
        pos = j
    out.append(text[pos:])
    return "".join(out)


# comando -> número de argumentos entre chaves
SO_PARA_O_PDF = {
    "tdplotsetmaincoords": 2, "pgfmathdeclarefunction": 3, "pgfmathsetmacro": 2,
    "chapterimage": 1, "chapterspaceabove": 1, "chapterspacebelow": 1,
}


def drop_commands(text):
    """Remove comandos que só servem ao layout do PDF/figuras (e seus argumentos)."""
    for name, nargs in SO_PARA_O_PDF.items():
        pat = re.compile(r"\\" + name + r"(?![A-Za-z])")
        while True:
            m = pat.search(text)
            if not m:
                break
            j = m.end()
            for _ in range(nargs):
                while j < len(text) and text[j] in " \t\n":
                    j += 1
                if j >= len(text) or text[j] != "{":
                    break
                depth = 0
                while j < len(text):
                    depth += {"{": 1, "}": -1}.get(text[j], 0)
                    j += 1
                    if depth == 0:
                        break
            text = text[:m.start()] + text[j:]
    # \ornament[figura]: enfeite do PDF, sem lugar no HTML
    text = re.sub(r"\\ornament(?![A-Za-z])(\s*\[[^\]]*\])?", "", text)
    return text


def process_chapter(name, counter):
    """Devolve (texto_para_figs, texto_para_web) com as figuras numeradas."""
    text = strip_comments((ROOT / (name + ".tex")).read_text(encoding="utf-8"))
    pat = re.compile(r"\\begin\{tikzpicture\}.*?\\end\{tikzpicture\}", re.S)
    figs_parts, web_parts, pos = [], [], 0
    for m in pat.finditer(text):
        counter[0] += 1
        fig = f"fig{counter[0]:03d}"
        figs_parts.append(text[pos:m.start()])
        figs_parts.append(f"\\tikzsetnextfilename{{{fig}}}" + m.group(0))
        web_parts.append(text[pos:m.start()])
        web_parts.append(f"\\htmlfig{{{fig}}}")
        pos = m.end()
    figs_parts.append(text[pos:])
    web_parts.append(text[pos:])
    # Linhas em branco dentro de \tikzset{...} quebram a externalização.
    figs = map_blocks("".join(figs_parts), "tikzset",
                      lambda b: re.sub(r"\n[ \t]*(?=\n)", "", b))
    web = "".join(web_parts)
    # \tikzset e afins só servem para as figuras; o LaTeXML não precisa deles.
    web = map_blocks(web, "tikzset", lambda b: "")
    web = drop_commands(web)
    web = re.sub(r"\\usetikzlibrary\{[^}]*\}", "", web)
    # \includegraphics[scale=s]{Images/x.pdf}: o tamanho vem do PDF; para o LaTeXML (que recebe o SVG e nem sempre
    # sabe medi-lo) a escala vira largura explícita em pt, igual à do PDF
    def _escala(m):
        esc = re.search(r"scale\s*=\s*([\d.]+)", m.group(1))
        arq = ROOT / (m.group(2) + ".pdf")
        if not esc or not arq.exists():
            return m.group(0)
        try:
            info = subprocess.run(["pdfinfo", str(arq)], capture_output=True, text=True).stdout
            larg = float(re.search(r"Page size:\s*([\d.]+)", info).group(1))
        except Exception:
            return m.group(0)
        return "\\includegraphics[width=%.1fpt]{%s.pdf}" % (float(esc.group(1)) * larg, m.group(2))
    web = re.sub(r"\\includegraphics\[([^\]]*)\]\{(Images/[\w\-]+)\.pdf\}", _escala, web)
    web = re.sub(r"(Images/[\w\-]+)\.pdf", r"\1.svg", web)
    return figs, web


def ler_config():
    """Escolhas da apostila: config.tex (e, se ainda houver, o preâmbulo de main.tex), sem comentários."""
    textos = [(ROOT / f).read_text(encoding="utf-8") for f in ("config.tex", "main.tex") if (ROOT / f).exists()]
    return strip_comments("\n".join(textos))


SITE_PADRAO = {
    "name": "", "short_name": "",     # name of the installable app (empty: the document title)
    "description": "",                # description of the installable app (empty: title and author)
    "sidebar_line": "",               # line under the author at the top of the sidebar (e.g. "Lecture notes · University X")
    "credits": "",                    # sentence after the © on the site cover (empty: the title)
    "license_note": "",               # extra sentence after the license text
    "logo": "", "logo_alt": "",       # logo on the site cover (a path inside Images/)
    "theme_color": "#0a2d6e",         # color of the browser bar and of the installable app
    "pdf": "",                        # file name of the PDF to download (empty: document.pdf)
    "storage_prefix": "az",           # prefix of the data saved in the browser: use a different one per site on the same domain
    "id": "azulejo",                  # name of the Drive file, of the exported backup and of the offline cache
    "google_client_id": "",           # sync through Google Drive (empty: no sign-in button)
    "correction_form": None,          # {"url": ".../formResponse", "fields": {"excerpt", "location", "suggestion", "contact"}} (empty: no "Suggest a correction")
    "privacy_page": "privacy.html",   # html/<this file> becomes the privacy page (missing file: no page and no link)
}


def ler_site():
    """html/site.json da apostila sobre o padrão do modelo (chaves que começam com _ são comentários)."""
    import json
    cfg = dict(SITE_PADRAO)
    arq = PROPRIO / "site.json"
    if arq.exists():
        cfg.update({k: v for k, v in json.loads(arq.read_text(encoding="utf-8")).items() if not k.startswith("_")})
    t, sobre, _, autor = capa_textos()
    cfg["name"] = cfg["name"] or t
    cfg["short_name"] = cfg["short_name"] or cfg["name"]
    cfg["description"] = cfg["description"] or (f"{t} — {autor}" if autor else t)
    cfg["pdf"] = cfg["pdf"] or "document.pdf"
    if not re.fullmatch(r"[a-z0-9]{1,16}", cfg["storage_prefix"] or ""):
        sys.exit("site.json: prefixo deve ter só letras minúsculas e números (até 16)")
    if not re.fullmatch(r"[a-z0-9-]{1,40}", cfg["id"] or ""):
        sys.exit("site.json: id deve ter só letras minúsculas, números e hífen")
    if not (cfg["privacy_page"] and re.fullmatch(r"[\w-]+\.html", cfg["privacy_page"]) and (PROPRIO / cfg["privacy_page"]).exists()):
        cfg["privacy_page"] = ""
    return cfg


def idioma_doc():
    """Código do idioma escolhido em config.tex (\\doclanguage{pt}); padrão en."""
    m = re.search(r"\\doclanguage\{([A-Za-z-]+)\}", ler_config())
    cod = m.group(1) if m else "en"
    if not (MODELO / "languages" / f"{cod}.tex").exists():
        sys.exit(f"idioma '{cod}' sem template/languages/{cod}.tex")
    return cod


def termos():
    """Termos do documento (\\termlecture etc.) lidos de template/languages/<idioma>.tex; config.tex pode trocar algum."""
    out = {}
    rx = r"\\(?:providecommand|newcommand|renewcommand)\{\\(term\w+|\w+language)\}\{([^{}]*)\}"
    proprios = {m.group(1): m.group(2) for m in re.finditer(rx, ler_config())}   # config.tex vem antes e vence
    for m in re.finditer(rx, strip_comments((MODELO / "languages" / f"{idioma_doc()}.tex").read_text(encoding="utf-8"))):
        out[m.group(1)] = m.group(2)
    out.update(proprios)
    return out


_I18N = {}


def _i18n(cod):
    import json
    if cod not in _I18N:
        arq = HTML / "i18n" / f"{cod}.json"
        _I18N[cod] = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {}
    return _I18N[cod]


def T(s, **v):
    """Texto do site no idioma do documento. A chave é o texto em português (como no app.js);
    as traduções ficam em template/html/i18n/<idioma>.json; o que faltar sai em inglês e, sem inglês, em português."""
    cod = idioma_doc()
    r = s if cod == "en" else (_i18n(cod).get(s) or s)
    for k, x in v.items():
        r = r.replace("{" + k + "}", str(x))
    return r


def data_doc():
    return datetime.date.today().strftime(T('%Y-%m-%d'))


def capa_textos():
    """(titulo, sobretitulo, subtitulo, autor) do bloco CAPA de config.tex."""
    src = ler_config()
    def g(nome, padrao=""):
        m = re.search(r"\\renewcommand\{\\" + nome + r"\}\{((?:[^{}]|\{[^{}]*\})*)\}", src)
        return m.group(1).strip() if m else padrao
    return g("booktitle", "Title"), g("supertitle"), g("booksubtitle"), g("bookauthor")


def geogebra_cartoes(h):
    """\\geogebra{url}{texto}: vira um cartão com "Abrir aqui" (o applet só carrega ao tocar,
    por privacidade e para não pesar a página) e "Abrir no GeoGebra" (link externo)."""
    import html as _h
    rx = re.compile(r'<p class="ltx_p"><span class="ltx_text ltx_font_bold">GeoGebra:</span>\s*'
                    r'<a href="(https://www\.geogebra\.org/(?:m|material/show/id)/([A-Za-z0-9]+))"[^>]*>(.*?)</a></p>', re.S)
    def card(m):
        url, gid, txt = m.group(1), m.group(2), m.group(3)
        return (f'<div class="ggb" data-ggb="{gid}"><div class="ggb-topo"><span class="ggb-rot">GeoGebra</span>'
                f'<span class="ggb-tit">{txt}</span></div>'
                f'<div class="ggb-acoes"><button type="button" class="ggb-abrir">{T('Open here')}</button>'
                f'<a class="ggb-ext" href="{_h.escape(url)}" target="_blank" rel="noopener">{T('Open in GeoGebra')} ↗</a></div></div>')
    return rx.sub(card, h)


def _fim_elemento(h, i):
    """Posição logo após o elemento MathML que começa em h[i] ('<tag ...>')."""
    m = re.match(r"<([a-zA-Z]+)\b[^>]*?(/?)>", h[i:])
    nome = m.group(1)
    if m.group(2):
        return i + m.end()
    prof, j = 0, i
    rx = re.compile(r"<(/?)" + nome + r"\b[^>]*?(/?)>")
    for t in rx.finditer(h, i):
        if t.group(2):
            continue
        prof += -1 if t.group(1) else 1
        if prof == 0:
            return t.end()
    return len(h)


def linha_apos_indice(h):
    """N_s' : <msubsup>N s ′</msubsup> vira N_s seguido da linha (como f′), em vez da linha espremida sobre o índice."""
    saida, pos = [], 0
    for m in re.finditer(r"<msubsup>", h):
        if m.start() < pos:
            continue
        a = m.end(); b = _fim_elemento(h, a); c = _fim_elemento(h, b)
        sup = re.match(r"<mo>(\u2032+)</mo></msubsup>", h[c:])
        if not sup:
            continue
        saida.append(h[pos:m.start()])
        saida.append("<mrow><msub>" + h[a:c] + f'</msub><mo lspace="0" rspace="0">{sup.group(1)}</mo></mrow>')
        pos = c + sup.end()
    saida.append(h[pos:])
    return "".join(saida)


def expoentes_na_altura(h, tag="msup"):
    """x², b², f⁻¹, (x−a)²: o navegador sobe o expoente conforme a altura da base (letra alta, parêntese),
    bem mais que o TeX. Para base letra ou grupo que termina em ), ], |, ‖, o expoente vai numa base vazia
    logo depois: fica sempre na altura padrão, como no PDF. Frações, raízes e somatórios não mudam."""
    fechos = ")]|‖}"
    # dentro de raiz não mexe: a barra da raiz é calculada pela altura do conteúdo e encostaria no expoente
    marcas = [(r.start(), 1 if r.group(1) == "" else -1) for r in re.finditer(r"<(/?)m(?:sqrt|root)\b", h)]
    mi, prof = 0, 0
    saida, pos = [], 0
    for m in re.finditer("<" + tag + ">", h):
        while mi < len(marcas) and marcas[mi][0] < m.start():
            prof += marcas[mi][1]; mi += 1
        if prof > 0 or m.start() < pos:
            continue
        a = m.end()
        if not h.startswith("<m", a):
            continue
        b = _fim_elemento(h, a)
        base = h[a:b]
        ok = False
        if re.fullmatch(r"<mi\b[^>]*>[^<]{1,2}</mi>", base):
            ok = True
        elif base.startswith("<mrow>") and not re.search(r"<(mfrac|msqrt|mroot|munderover|munder|mover|mtable)\b", base):
            ult = re.search(r"<mo\b[^>]*>([^<]*)</mo></mrow>$", base)
            ok = bool(ult and ult.group(1) and ult.group(1)[-1] in fechos)
        if not ok or not h.startswith("<m", b):
            continue
        c = _fim_elemento(h, b)
        if not h.startswith("</" + tag + ">", c):
            continue
        saida.append(h[pos:m.start()])
        saida.append("<mrow>" + base + "<" + tag + "><mrow></mrow>" + h[b:c] + "</" + tag + "></mrow>")
        pos = c + len("</" + tag + ">")
    saida.append(h[pos:])
    return "".join(saida)


def qed_a_direita(h):
    """∎ sempre na margem direita: no fim do parágrafo (fim automático da demonstração) e,
    com \\qedhere, na altura da última linha da fórmula (sai de dentro da fórmula)."""
    fim = T('end of proof')
    h = re.sub(r"\s*∎</p>", ' <span class="qed" aria-label="' + fim + '">∎</span></p>', h)
    def tabela(m):
        t = m.group(0)
        if "∎</mo>" not in t:
            return t
        t = re.sub(r"<mo\b[^>]*>∎</mo>", "", t)
        t = t.replace('class="ltx_equation', 'class="com-qed ltx_equation', 1)
        i = t.rfind("</td>")
        return t[:i] + '<span class="qed qed-eq" aria-label="' + fim + '">∎</span>' + t[i:]
    h = re.sub(r"<table\b[^>]*ltx_eqn_table[^>]*>.*?</table>", tabela, h, flags=re.S)
    # ∎ que sobrar dentro de fórmula em linha: pelo menos reto
    h = re.sub(r'<mo class="ltx_mathvariant_italic"([^>]*?) mathvariant="italic"([^>]*)>∎</mo>', r"<mo\1\2>∎</mo>", h)
    return h


def primes_sem_expoente(h):
    """<msup>BASE<mo>′</mo></msup> vira <mrow>BASE<mo>′</mo></mrow> (a linha já é elevada na fonte).
    Uma troca por vez, recalculando as posições (há msup com linha dentro de outro)."""
    marca = re.compile(r"<mo>(\u2032+)</mo></msup>")
    while True:
        pilha, pares = [], {}
        for m in re.finditer(r"<msup>|</msup>", h):
            if m.group(0) == "<msup>":
                pilha.append(m.start())
            elif pilha:
                pares[m.start()] = pilha.pop()
        for m in marca.finditer(h):
            abre = pares.get(m.end() - len("</msup>"))
            if abre is not None:
                h = (h[:abre] + "<mrow>" + h[abre + len("<msup>"):m.start()]
                     + f'<mo lspace="0" rspace="0">{m.group(1)}</mo></mrow>' + h[m.end():])
                break
        else:
            return h


def front_matter():
    """Título, autor e prefácio. Título/subtítulo/autor vêm do bloco CAPA de config.tex."""
    src = (ROOT / "paginas_iniciais.tex").read_text(encoding="utf-8")
    t, sobre, sub, author = capa_textos()
    title = T('{sobre}: {titulo}', sobre=sobre, titulo=t) if sobre else t
    clean = strip_comments(src)
    m = re.search(r"(\\chapter\*\{[^{}]*\}.*?)\\setcounter\{tocdepth\}", clean, re.S)   # o prefácio: primeiro \chapter*
    preface = m.group(1) if m else ""
    return title, sub, author, preface


def titulo_prefacio():
    m = re.match(r"\\chapter\*\{([^{}]*)\}", front_matter()[3])
    return m.group(1) if m else ""


def head_tema(cfg):
    """Script que aplica tema/fonte antes de pintar (chaves com o prefixo do site), manifesto e ícones."""
    p = cfg["storage_prefix"]
    return ('<script>try{var d=document.documentElement,L=localStorage,f=L.getItem("' + p + '-fs");'
            'if(L.getItem("' + p + '-foco")=="1")d.classList.add("foco");'
            'var l=L.getItem("' + p + '-lado");if(l)d.setAttribute("data-lado",l);'
            '["tema","fonte","lh","alin"].forEach(function(k){var v=L.getItem("' + p + '-"+k);if(v)d.setAttribute("data-"+k,v)});'
            'f=parseFloat(f);if(f>=.8&&f<=1.6)d.style.setProperty("--fs",f)}catch(e){}</script>'
            '<script src="app.js" defer></script>'
            '<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="' + html.escape(cfg["theme_color"]) + '">'
            '<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png">')


def csp(cfg, head):
    """Política de segurança: só os scripts do site; Google (login/Drive) e o formulário só se configurados."""
    import base64 as _b64, hashlib as _hl
    inline = re.search(r"<script>(.*?)</script>", head, re.S).group(1)
    g = bool(cfg["google_client_id"])
    form = bool((cfg["correction_form"] or {}).get("url"))
    conn = " ".join(["'self'"] + (["https://www.googleapis.com", "https://accounts.google.com/gsi/"] if g else [])
                    + (["https://docs.google.com/forms/"] if form else []))
    return ('<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; '
            "script-src 'self' 'sha256-" + _b64.b64encode(_hl.sha256(inline.encode()).digest()).decode() + "'"
            + (" https://accounts.google.com/gsi/client" if g else "") + "; "
            "connect-src " + conn + "; "
            "frame-src 'self'" + (" https://accounts.google.com/gsi/" if g else "") + " https://www.geogebra.org; "
            "img-src 'self' data:" + (" https://*.googleusercontent.com" if g else "") + "; "
            "style-src 'self' 'unsafe-inline'" + (" https://accounts.google.com/gsi/style" if g else "") + "; "
            "font-src 'self'; object-src 'self'; base-uri 'self'; form-action 'none'\">")


def direitos(autor):
    return ('<div class="direitos">© {ano} ' + html.escape(autor) + ' · ' + T('license') + ' '
            '<a href="' + T('https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en') + '">CC BY-NC-SA 4.0</a> · '
            '<a href="index.html#direitos">' + T('copyright') + '</a></div>')


def pos_processar(site):
    """Língua do documento, sumário recolhível, primes em MathML e o script do site (app.js)."""
    cfg, tm = ler_site(), termos()
    lang = tm.get("htmllanguage", "en")
    HEAD_TEMA = head_tema(cfg)
    CSP = csp(cfg, HEAD_TEMA)
    DIREITOS = direitos(capa_textos()[3])
    for f in sorted(site.glob("*.html")):
        h = f.read_text(encoding="utf-8")
        h = h.replace('<html lang="en">', f'<html lang="{lang}">', 1)
        tipo = ("cap" if re.match(r"(Ch|A)\d", f.name) else "capx" if f.name.startswith("Chx") else "parte" if f.name.startswith("Pt")
                else "capa" if f.name == "index.html" else "outro")
        if "data-tipo=" not in h:
            h = h.replace(f'<html lang="{lang}">', f'<html lang="{lang}" data-tipo="{tipo}">', 1)
        h = re.sub(r' title="In [^"]*"', "", h)  # dicas em inglês dos links ("In …")
        if 'class="sumario"' not in h:
            h = re.sub(r'(<nav class="ltx_TOC">.*?</nav>)',
                       r'<details class="sumario"><summary>' + tm.get("termcontents", "Contents") + r'</summary>\1</details>', h, count=1, flags=re.S)
        h = re.sub(r'<a class="baixar-pdf"[^>]*>.*?</a>', "", h, flags=re.S)  # o PDF fica só na capa
        if f.name == "index.html" and '<nav class="ltx_page_navbar"><a ' not in h:   # a capa não traz o título na barra lateral
            h = h.replace('<nav class="ltx_page_navbar">', '<nav class="ltx_page_navbar"><a href="./" class="ltx_ref" rel="start"></a>', 1)
        if f.name == "bib.html":  # "Cited by: p1" apontando para o próprio \nocite não ajuda o leitor
            def _cit(m):
                resto = re.sub(r'<a href="(?:Pt\d+\.html)?#p\d+"[^>]*>.*?</a>', "", m.group(2), flags=re.S)
                resto = re.sub(r"\s*,\s*(?=[,.]|$)|^\s*,\s*", "", resto.strip()).strip(" ,")
                return "" if not re.search(r"<a ", resto) else m.group(1) + resto + ".\n</span>"
            h = re.sub(r'(<span class="ltx_bibblock ltx_bib_cited">Cited by: )(.*?)\.\s*</span>', _cit, h, flags=re.S)
            # rótulos em inglês do estilo bibliográfico do LaTeXML
            h = h.replace('ltx_bib_cited">Cited by: ', 'ltx_bib_cited">' + T('Cited by: '))
            h = h.replace('<span class="ltx_bibblock">External Links: ', '<span class="ltx_bibblock">')
            h = re.sub(r'(ltx_bib_edition">)(\d+) edition<', lambda m: m.group(1) + T('{n} ed.', n=m.group(2)) + "<", h)
            e_ = T(' and ')
            h = re.sub(r'(<span class="ltx_text ltx_bib_author">)(.*?)(</span>\s*<span class="ltx_text ltx_bib_(?:year|etal))',
                       lambda m: m.group(1) + re.sub(r",? and ", e_, m.group(2)) + m.group(3), h, flags=re.S)
        if f.name == "idx.html":  # "2nd item" → "item 2"
            h = re.sub(r">(\d+)(?:st|nd|rd|th) item<", lambda m: ">" + T('item {n}', n=m.group(1)) + "<", h)
        # referências e índice remissivo no menu de todas as páginas (o LaTeXML só os lista em alguns capítulos)
        if (site / "bib.html").exists() or (site / "idx.html").exists():
            m = re.search(r'<nav class="ltx_TOC">.*?</nav>', h, re.S)
            if m:
                toc, extra = m.group(0), ""
                for arq, nome, cls in (("bib.html", tm.get("termbibliography"), "bibliography"), ("idx.html", tm.get("termindex"), "index")):
                    if (site / arq).exists() and f'ltx_ref_title">{nome}</span>' not in toc:
                        if f.name == arq:
                            extra += f'<li class="ltx_tocentry ltx_tocentry_{cls} ltx_ref_self"><span class="ltx_ref ltx_ref_self"><span class="ltx_text ltx_ref_title">{nome}</span></span></li>'
                        else:
                            extra += f'<li class="ltx_tocentry ltx_tocentry_{cls}"><a href="{arq}" class="ltx_ref"><span class="ltx_text ltx_ref_title">{nome}</span></a></li>'
                novo = toc[:toc.rindex("</ol>")] + extra + "</ol></nav>" if extra else toc
                if "ltx_tocentry_capa" not in novo:  # a capa (Início) no topo do sumário
                    ini = ('<li class="ltx_tocentry ltx_tocentry_capa ltx_ref_self"><span class="ltx_ref ltx_ref_self"><span class="ltx_text ltx_ref_title">' + T('Home') + '</span></span></li>'
                           if f.name == "index.html" else
                           '<li class="ltx_tocentry ltx_tocentry_capa"><a href="index.html" class="ltx_ref"><span class="ltx_text ltx_ref_title">' + T('Home') + '</span></a></li>')
                    novo = novo.replace('<ol class="ltx_toclist">', '<ol class="ltx_toclist">' + ini, 1)
                h = h.replace(toc, novo, 1)
        # f' em MathML: o LaTeXML usa <msup> com a linha como expoente, que fica solta;
        # a linha (U+2032) já vem elevada na fonte, então vai direto ao lado da letra.
        # Vale para qualquer base (letra, γ̃, (φ⁻¹), (v·w)): com a base alta o expoente subia demais.
        h = primes_sem_expoente(h)
        h = geogebra_cartoes(h)
        h = linha_apos_indice(h)
        # sumário dentro da página de uma parte: Referências e Índice não são capítulos da parte
        _i = h.find('class="ltx_page_main"')
        if _i > 0:
            h = h[:_i] + re.sub(r'<li class="ltx_tocentry">\s*<a href="(?:bib|idx)\.html"[^>]*>.*?</a>\s*</li>', "", h[_i:], flags=re.S)
        for _ in range(4):                       # expoente dentro de base com expoente: (… − b²)²
            h2 = expoentes_na_altura(expoentes_na_altura(h), "msub")
            if h2 == h:
                break
            h = h2
        h = qed_a_direita(h)
        # til: o "~" ASCII fica alto demais sobre letras altas (Ũ, T̃); o acento ˜ (U+02DC) encosta por igual
        h = h.replace("<mo>~</mo></mover>", "<mo>\u02dc</mo></mover>")
        # letra em itálico inclina para a direita: o acento centrado na caixa fica à esquerda do topo da letra
        def _acento(m):
            d = ".22em" if re.match(r"[A-Z]$", m.group(2)) else ".12em"
            extra = ""
            if m.group(3) == "\u02dc":   # til mais largo e um pouco acima, como no PDF
                extra = f";transform:translateY(-.1em) scale(1.6,1.12);transform-origin:calc(50% + {d}) 100%"
            return f'{m.group(1)}<mo style="padding-left:{d}{extra}">{m.group(3)}</mo></mover>'
        h = re.sub(r'(<mover accent="true"><mi>([^<])</mi>)<mo>([\u02dc\u02d9])</mo></mover>', _acento, h)
        # ∇ é prefixo de f (∇f), não operador binário: sem espaço dos lados
        h = re.sub(r'<mo(?: rspace="[^"]*")?>\u2207</mo>', '<mo lspace="0" rspace="0.05em">\u2207</mo>', h)
        # pontuação colada na fórmula em linha: "… = 0." não deixa o ponto sozinho na linha de baixo
        h = re.sub(r'(<math\b[^>]*display="inline"[^>]*>(?:(?!</math>).)*</math>)((?:[)\]][.,;:]?)|[.,;:])', r'<span class="nobr">\1\2</span>', h, flags=re.S)
        h = re.sub(r'<div class="ltx_page_logo">.*?</div>',
                   lambda m: DIREITOS.format(ano=datetime.date.today().year), h, count=1, flags=re.S)
        h = re.sub(r"<script>(?:if \(matchMedia|\(function \(\) \{var wide).*?</script>", "", h, flags=re.S)
        h = re.sub(r'<script>try\{var d=document\.documentElement.*?</script><script src="app\.js" defer></script>', "", h, flags=re.S)
        h = h.replace("</head>", HEAD_TEMA + "</head>", 1)
        # figuras sem largura/altura no HTML: lê do próprio SVG (o ajuste de tamanho das figuras depende disso)
        def _dims(m):
            tagobj = m.group(0)
            if re.search(r'\swidth="', tagobj) and re.search(r'\sheight="', tagobj):
                return tagobj
            arq = site / m.group(1)
            try:
                cab = arq.read_text(encoding="utf-8", errors="replace")[:600]
                w = re.search(r'<svg[^>]*\swidth="([\d.]+)', cab); hh = re.search(r'<svg[^>]*\sheight="([\d.]+)', cab)
                if w and hh:
                    return tagobj[:-1] + f' width="{round(float(w.group(1)))}" height="{round(float(hh.group(1)))}">'
            except OSError:
                pass
            return tagobj
        h = re.sub(r'<object[^>]*\sdata="([^"]+\.svg)"[^>]*>', _dims, h)
        # figuras de Images/ com largura explícita: o LaTeXML converte pt em px a 100 dpi; volta para pt (mesma unidade das TikZ)
        def _pt(m):
            t = m.group(0)
            return re.sub(r'\s(width|height)="([\d.]+)"', lambda k: f' {k.group(1)}="{round(float(k.group(2)) * 72.27 / 100)}"', t)
        h = re.sub(r'<object[^>]*\sdata="Images/[^"]+\.svg"[^>]*>', _pt, h)
        # figuras (SVG em <object>): descrição para leitores de tela
        h = re.sub(r'<object(?![^>]*aria-label)([^>]*)>', r'<object role="img" aria-label="' + tm.get("termfigure", "Figure") + r'"\1>', h)
        # política de segurança: só scripts do site (e o do login do Google), conexões só com o Google Drive
        h = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>', "", h)
        h = re.sub(r'(<meta (?:charset="[^"]*"|http-equiv="content-type"[^>]*?)\s*/?>)', lambda m: m.group(1) + CSP, h, count=1, flags=re.I)
        f.write_text(h, encoding="utf-8")


_TEX = {"alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε", "zeta": "ζ", "eta": "η", "theta": "θ", "vartheta": "θ", "iota": "ι",
        "kappa": "κ", "lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "rho": "ρ", "sigma": "σ", "tau": "τ", "phi": "φ", "varphi": "φ", "chi": "χ", "psi": "ψ",
        "omega": "ω", "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ", "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω",
        "to": "→", "in": "∈", "subset": "⊂", "subseteq": "⊆", "times": "×", "cdot": "·", "partial": "∂", "infty": "∞", "neq": "≠", "leq": "≤", "geq": "≥", "leqslant": "≤",
        "geqslant": "≥", "nabla": "∇", "sum": "Σ", "int": "∫", "ell": "ℓ", "dots": "…", "ldots": "…", "cdots": "…", "pm": "±", "perp": "⊥", "circ": "∘", "langle": "⟨",
        "rangle": "⟩", "forall": "∀", "exists": "∃", "Rightarrow": "⇒", "Leftrightarrow": "⇔", "mapsto": "↦", "approx": "≈", "sim": "∼", "cong": "≅", "sen": "sen"}


def tex_texto(t):
    """Fórmula em LaTeX -> texto legível (para busca e trechos)."""
    t = re.sub(r"\\mathbb\{([A-Z])\}", lambda m: {"R": "ℝ", "N": "ℕ", "Z": "ℤ", "Q": "ℚ", "C": "ℂ"}.get(m.group(1), m.group(1)), t)
    t = re.sub(r"\\(?:operatorname|mathrm|mathcal|mathbb|mathbf|mathbfit|text|left|right|big|Big|bigl|bigr|displaystyle)\b", "", t)
    par = lambda x: x if len(x) <= 1 or re.fullmatch(r"\\?\w+", x) else "(" + x + ")"
    for _ in range(3):   # \frac{a}{b} -> a/b (algumas camadas de aninhamento)
        t = re.sub(r"\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", lambda m: par(m.group(1)) + "/" + par(m.group(2)), t)
    t = re.sub(r"\\[dt]?frac\s*(\w)\s*(\w)", r"\1/\2", t)
    t = re.sub(r"\\(?:qed|qedhere|blacksquare|square)\b", "", t)
    t = re.sub(r"\\(?:tilde|widetilde|hat|widehat|bar|overline|vec|dot|ddot|check|breve|acute|grave|underline)\b", "", t)
    t = re.sub(r"\\d?frac", "", t).replace("\\prime", "\u2032").replace("\\,", " ").replace("\\;", " ").replace("\\ ", " ")
    t = re.sub(r"\\([A-Za-z]+)", lambda m: _TEX.get(m.group(1), m.group(1)), t)
    return re.sub(r"[{}\\]", "", t)


def sem_camadas(h):
    """Remove dicas e respostas (blocos ltx_theorem_dicaT / respostaT) — não entram na busca nem nos índices."""
    while True:
        m = re.search(r'<div[^>]*class="ltx_theorem ltx_theorem_(?:dicaT|respostaT)"[^>]*>', h)
        if not m:
            return h
        i, prof = m.end(), 1
        for t in re.finditer(r'<(/?)div\b', h[i:]):
            prof += -1 if t.group(1) else 1
            if prof == 0:
                h = h[:m.start()] + h[i + t.end() + h[i + t.end():].find(">") + 1:]
                break
        else:
            return h


def gerar_busca(site):
    """site/busca.json: um registro por seção (título, contexto, texto sem tags; fórmulas viram LaTeX)."""
    import html as _html, json
    regs = []
    for f in sorted(site.glob("*.html")):
        if f.name in ("index.html", "idx.html") or f.name.startswith("Pt"):
            continue
        h = sem_camadas(f.read_text(encoding="utf-8"))
        m = re.search(r'<div class="ltx_page_content">(.*)</div>\s*<footer', h, re.S)
        corpo = m.group(1) if m else h
        def _tex(k):
            return " " + tex_texto(_html.unescape(k.group(1))) + " "
        corpo = re.sub(r'<math[^>]*alttext="([^"]*)"[^>]*>.*?</math>', _tex, corpo, flags=re.S)
        corpo = re.sub(r'<(script|style)[^>]*>.*?</\1>', " ", corpo, flags=re.S)
        mt = re.search(r'<h1[^>]*>(.*?)</h1>', corpo, re.S)
        cap = re.sub(r'\s+', ' ', _html.unescape(re.sub(r'<[^>]+>', ' ', mt.group(1)))).strip() if mt else f.stem
        for parte in re.split(r'(?=<section id="[^"]+" class="ltx_)', corpo):
            ms = re.match(r'<section id="([^"]+)" class="ltx_', parte)
            mh = re.search(r'<h[1-6][^>]*>(.*?)</h[1-6]>', parte, re.S)
            tit = re.sub(r'\s+', ' ', _html.unescape(re.sub(r'<[^>]+>', ' ', mh.group(1)))).strip() if mh else cap
            txt = re.sub(r'\s+', ' ', _html.unescape(re.sub(r'<[^>]+>', ' ', parte))).strip()
            if txt.startswith(tit):
                txt = txt[len(tit):].strip()
            if len(txt) < 40:
                continue
            regs.append({"u": f.name + ("#" + ms.group(1) if ms else ""), "t": tit, "c": cap, "x": txt})
    (site / "busca.json").write_text(json.dumps(regs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"busca.json: {len(regs)} seções")


def gerar_resultados(site):
    """site/resultados.json: definições, teoremas, exemplos etc. (rótulo, nome, trecho e termos definidos)."""
    import html as _html, json
    from html.parser import HTMLParser

    def limpa(t):
        return tex_texto(_html.unescape(t))

    class P(HTMLParser):
        def __init__(self, arq):
            super().__init__(convert_charrefs=True)
            self.arq, self.out, self.rec = arq, [], None
            self.cap = ""
            self.in_h1 = False

        def handle_starttag(self, tag, attrs):
            a = dict(attrs); cls = (a.get("class") or "").split()
            if tag == "h1" and not self.cap:
                self.in_h1 = True; self.h1 = []
            r = self.rec
            if r is None:
                if tag == "div" and "ltx_theorem" in cls:
                    tp = next((c[len("ltx_theorem_"):] for c in cls if c.startswith("ltx_theorem_")), "")
                    self.rec = dict(id=a.get("id", ""), tp=tp, depth=1, text=[], title=[], terms=[], in_title=False,
                                    in_math=False, cur=None, curdepth=0, curtag="")
                return
            if tag == "div": r["depth"] += 1
            if tag == "h6" and "ltx_title_theorem" in cls: r["in_title"] = True
            if tag == "math":
                r["in_math"] = True
                (r["title"] if r["in_title"] else r["text"]).append(" " + limpa(a.get("alttext", "")) + " ")
            if r["tp"] == "definitionT" and not r["in_title"] and not r["in_math"]:
                if r["cur"] is None and ((tag == "span" and "ltx_font_bold" in cls) or (tag == "em" and "ltx_emph" in cls)):
                    r["cur"], r["curdepth"], r["curtag"] = [], 1, tag
                elif r["cur"] is not None and tag == r["curtag"]:
                    r["curdepth"] += 1

        def handle_endtag(self, tag):
            if tag == "h1" and self.in_h1:
                self.in_h1 = False; self.cap = re.sub(r"\s+", " ", "".join(self.h1)).strip()
            r = self.rec
            if r is None: return
            if tag == "math": r["in_math"] = False
            if tag == "h6": r["in_title"] = False
            if r["cur"] is not None and tag == r["curtag"]:
                r["curdepth"] -= 1
                if r["curdepth"] == 0:
                    t = re.sub(r"\s+", " ", "".join(r["cur"])).strip(" .,;:()")
                    if 3 <= len(t) <= 60: r["terms"].append(t)
                    r["cur"] = None
            if tag == "div":
                r["depth"] -= 1
                if r["depth"] == 0: self.fim(); self.rec = None

        def handle_data(self, d):
            if self.in_h1: self.h1.append(d)
            r = self.rec
            if r is None or r["in_math"]: return
            (r["title"] if r["in_title"] else r["text"]).append(d)
            if r["cur"] is not None: r["cur"].append(d)

        def fim(self):
            r = self.rec
            tit = re.sub(r"\s+", " ", "".join(r["title"])).strip()
            m = re.match(r"^(\S+(?: \d+(?:\.\d+)*)?)\s*\.?\s*(?:\((.*)\))?\.?$", tit)
            rot, nome = (m.group(1), (m.group(2) or "").strip()) if m else (tit, "")
            txt = re.sub(r"\s+", " ", "".join(r["text"])).strip()
            termos = list(dict.fromkeys(([nome] if nome else []) + r["terms"]))
            self.out.append({"id": r["id"], "f": self.arq, "tp": r["tp"], "r": rot, "n": nome, "x": txt[:220], "k": termos, "c": self.cap})

    regs = []
    for f in sorted(site.glob("Ch*.html")) + sorted(site.glob("A*.html")):
        p = P(f.name); p.feed(sem_camadas(f.read_text(encoding="utf-8")))
        regs.extend(p.out)
    (site / "resultados.json").write_text(json.dumps(regs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # capitulos.json: ordem do sumário, título e nº de exercícios (para o painel de progresso)
    ordem, parte = [], {}
    for pt in sorted(site.glob("Pt*.html")):
        txt_pt = pt.read_text(encoding="utf-8")
        mh = re.search(r"<h1[^>]*>(.*?)</h1>", txt_pt, re.S)
        tpt = re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", mh.group(1)))).strip() if mh else ""
        for m in re.finditer(r'<li class="ltx_tocentry ltx_tocentry_chapter">\s*<a href="([A-Za-z]+\d+\.html)"', txt_pt):
            if m.group(1) not in ordem: ordem.append(m.group(1))
            parte[m.group(1)] = tpt
    for f in sorted(site.glob("Ch*.html")) + sorted(site.glob("A*.html")):
        if f.name not in ordem: ordem.append(f.name)
    caps = []
    for nome in ordem:
        arq = site / nome
        if not arq.exists(): continue
        h = arq.read_text(encoding="utf-8")
        mt = re.search(r"<h1[^>]*>(.*?)</h1>", h, re.S)
        tit = re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", mt.group(1)))).strip() if mt else nome
        caps.append({"f": nome, "t": tit, "ex": sum(1 for r in regs if r["f"] == nome and r["tp"] == "exerciseT")})
    # títulos repetidos (ex.: dois "Exercícios suplementares") ganham o nome da parte para se distinguirem
    for c in caps:
        if c["f"].startswith("Chx") and parte.get(c["f"]) and sum(1 for d in caps if d["t"] == c["t"]) > 1:
            c["t"] = parte[c["f"]] + " · " + c["t"]
    (site / "capitulos.json").write_text(json.dumps(caps, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"resultados.json: {len(regs)} itens; capitulos.json: {len(caps)}")


def gerar_indice(site):
    """site/indice.json: entradas do índice remissivo (frase completa e referências) para a consulta por seleção."""
    import json
    from html.parser import HTMLParser
    f = site / "idx.html"
    if not f.exists():
        return

    class P(HTMLParser):
        def __init__(self):
            super().__init__(); self.pilha = []; self.cap = None; self.ref = None; self.out = []; self.atual = None
        def handle_starttag(self, tag, a):
            a = dict(a); c = a.get("class", "")
            if tag == "li" and "ltx_indexentry" in c: self.pilha.append([None, []]); self.atual = self.pilha[-1]
            elif tag == "span" and "ltx_indexphrase" in c: self.cap = []
            elif tag == "a" and "ltx_ref" in c and self.pilha: self.ref = [a.get("href", ""), []]
        def handle_data(self, d):
            if self.cap is not None: self.cap.append(d)
            if self.ref is not None: self.ref[1].append(d)
        def handle_endtag(self, tag):
            if tag == "span" and self.cap is not None:
                self.pilha[-1][0] = re.sub(r"\s+", " ", "".join(self.cap)).strip(); self.cap = None
            elif tag == "a" and self.ref is not None:
                self.pilha[-1][1].append([self.ref[0], re.sub(r"\s+", " ", "".join(self.ref[1])).strip()]); self.ref = None
            elif tag == "li" and self.pilha:
                fr, refs = self.pilha.pop()
                if refs:
                    frase = " ".join([x[0] for x in self.pilha if x[0]] + [fr or ""]).strip()
                    self.out.append({"k": frase, "r": refs})
    p = P(); p.feed(f.read_text(encoding="utf-8"))
    (site / "indice.json").write_text(json.dumps(p.out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"indice.json: {len(p.out)} entradas")


def _slug(t, maxi=40):
    import unicodedata
    t = unicodedata.normalize("NFD", t).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    if len(t) > maxi:
        t = t[:maxi + 1].rsplit("-", 1)[0]
    soltas = ("e", "de", "da", "do", "das", "dos", "a", "o", "em", "com", "para", "por")
    while "-" in t and t.rsplit("-", 1)[1] in soltas:   # não termina em "-e", "-de"...
        t = t.rsplit("-", 1)[0]
    return t or "pagina"


def renomear(site):
    """Dá às páginas nomes fixos, tirados do título (curvas-planas-e-curvatura-com-sinal.html
    em vez de Ch3.html). Assim, incluir ou retirar um capítulo não muda o endereço dos outros,
    e as marcas dos alunos (feitos, grifos, marcadores) continuam no lugar certo.
    Os endereços antigos de html/renamed.json (congelado) viram páginas de redirecionamento."""
    import html as _html, json
    caps = {c["f"]: c["t"] for c in json.loads((site / "capitulos.json").read_text(encoding="utf-8"))}
    def titulo(f):
        h = (site / f).read_text(encoding="utf-8")
        m = re.search(r'<h1 class="ltx_title[^"]*">(.*?)</h1>', h, re.S)
        t = re.sub(r'<span class="ltx_tag[^"]*">.*?</span>', " ", m.group(1), flags=re.S) if m else f
        return re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()
    alvo = [f.name for f in site.glob("*.html") if re.match(r"(Ch\d+|Chx\d+|A\d+|Pt\d+)\.html$", f.name)]
    base = {f: ("parte-" if f.startswith("Pt") else "") + _slug(titulo(f)) for f in alvo}
    usados, novo = {}, {}
    for f in sorted(alvo, key=lambda x: (x[:2], int(re.sub(r"\D", "", x) or 0))):
        nome = base[f]
        if list(base.values()).count(nome) > 1 and " · " in caps.get(f, ""):   # "Exercícios suplementares" de cada parte
            nome = _slug("exercicios " + re.sub(r"^Parte [IVXLC]+\s+", "", caps[f].split(" · ")[0]))
        while nome in usados or nome in ("index", "bib", "idx", "busca", ler_site()["privacy_page"][:-5]):
            nome += "-2"
        usados[nome] = f
        novo[f] = nome + ".html"
    rx = re.compile(r"(?<![\w.-])(" + "|".join(re.escape(f[:-5]) for f in novo) + r")\.html")
    troca = lambda t: rx.sub(lambda m: novo[m.group(1) + ".html"], t)
    for f in list(site.glob("*.html")) + list(site.glob("*.json")):
        t = f.read_text(encoding="utf-8"); t2 = troca(t)
        if t2 != t: f.write_text(t2, encoding="utf-8")
    for velho, n in novo.items():
        (site / velho).rename(site / n)
    # mapa congelado dos nomes antigos (só da primeira publicação): migração das marcas e redirecionamentos
    cong = PROPRIO / "renamed.json"
    if not cong.exists():
        cong.write_text(json.dumps(novo, ensure_ascii=False, indent=1), encoding="utf-8")
    mapa = {k: v for k, v in json.loads(cong.read_text(encoding="utf-8")).items() if (site / v).exists() and not (site / k).exists()}
    (site / "renamed.json").write_text(json.dumps(mapa, ensure_ascii=False), encoding="utf-8")
    for velho, n in mapa.items():
        (site / velho).write_text(
            '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="robots" content="noindex">'
            f'<meta http-equiv="refresh" content="0; url={n}"><title>{T('Page moved')}</title>'
            f'<script>location.replace("{n}" + location.hash)</script></head>'
            f'<body><p>{T('This page has moved:')} <a href="{n}">{n}</a>.</p></body></html>', encoding="utf-8")
    print(f"renomeadas: {len(novo)} páginas")


def gerar_privacidade(site):
    """privacidade.html no mesmo molde das outras páginas (barra, tema, sumário, rodapé),
    a partir do texto em html/privacidade.html. Fica fora da busca e dos índices."""
    pagina = ler_site()["privacy_page"]
    if not pagina:
        return
    base = (site / "bib.html").read_text(encoding="utf-8")
    fonte = (PROPRIO / pagina).read_text(encoding="utf-8")
    corpo = re.search(r"<body>(.*)</body>", fonte, re.S).group(1)
    corpo = re.sub(r'<p><a href="index.html">[^<]*</a></p>\s*', "", corpo, count=1)        # o "voltar" vira a barra do site
    corpo = re.sub(r"<h1>(.*?)</h1>", r'<h1 class="ltx_title ltx_title_document">\1</h1>', corpo, count=1)
    corpo = corpo.replace('class="sub"', 'class="priv-sub"')
    h = re.sub(r"<title>.*?</title>", "<title>" + T('Privacy policy') + " ‣ " + html.escape(front_matter()[0]) + "</title>", base, count=1, flags=re.S)
    h = re.sub(r'(<div class="ltx_page_content">).*(</div>\s*<footer)', lambda m: m.group(1) + '<article class="ltx_document privacidade">' + corpo + "</article>" + m.group(2), h, count=1, flags=re.S)
    h = re.sub(r'(<footer class="ltx_page_footer">)\s*<div class="ltx_align_center">.*?</div>', r"\1", h, count=1, flags=re.S)   # sem anterior/próximo
    nb = termos().get("termbibliography")
    h = h.replace(f'<li class="ltx_tocentry ltx_tocentry_bibliography ltx_ref_self"><span class="ltx_ref ltx_ref_self"><span class="ltx_text ltx_ref_title">{nb}</span></span></li>',
                  f'<li class="ltx_tocentry ltx_tocentry_bibliography"><a href="bib.html" class="ltx_ref"><span class="ltx_text ltx_ref_title">{nb}</span></a></li>')
    (site / pagina).write_text(h, encoding="utf-8")



def capa_sup():
    """Cover surface of the site: \\coverfigure of config.tex when it is torus or moebius (default: torus)."""
    m = re.search(r"\\renewcommand\{\\coverfigure\}\{(\w+)\}", ler_config())
    return "mobius" if m and m.group(1) == "moebius" else "toro"

def superficie_svg(tipo="toro", nu=34, nv=15):
    """Superfície da capa (toro ou faixa de Möbius), desenhada em SVG com o algoritmo do pintor."""
    R, r = 2.2, 0.9
    def X(u, v):
        if tipo == "toro":
            return ((R + r*math.cos(v))*math.cos(u), (R + r*math.cos(v))*math.sin(u), r*math.sin(v))
        s = (v/math.pi - 1)*1.0  # v in [0,2pi] -> s in [-1,1]
        return ((2 + s*math.cos(u/2))*math.cos(u), (2 + s*math.cos(u/2))*math.sin(u), s*math.sin(u/2))
    if tipo != "toro": nu, nv = 40, 6
    # rotação: inclina para ver de cima e de lado
    a, b = (math.radians(-62), math.radians(24)) if tipo == "toro" else (math.radians(-55), math.radians(120))
    def rot(p):
        x, y, z = p
        x, y = x*math.cos(b) - y*math.sin(b), x*math.sin(b) + y*math.cos(b)
        y, z = y*math.cos(a) - z*math.sin(a), y*math.sin(a) + z*math.cos(a)
        return (x, y, z)
    L = (-.35, .55, .76); n = math.sqrt(sum(c*c for c in L)); L = tuple(c/n for c in L)
    faces = []
    for i in range(nu):
        for j in range(nv):
            us = (2*math.pi*i/nu, 2*math.pi*(i+1)/nu)
            vs = (2*math.pi*j/nv, 2*math.pi*(j+1)/nv)
            P = [rot(X(us[0], vs[0])), rot(X(us[1], vs[0])), rot(X(us[1], vs[1])), rot(X(us[0], vs[1]))]
            e1 = [P[2][k]-P[0][k] for k in range(3)]; e2 = [P[3][k]-P[1][k] for k in range(3)]
            N = (e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0])
            nn = math.sqrt(sum(c*c for c in N)) or 1
            d = abs(sum(N[k]*L[k] for k in range(3))/nn)
            z = sum(p[2] for p in P)/4
            faces.append((z, P, d))
    faces.sort(key=lambda f: f[0])
    xs = [p[0] for f in faces for p in f[1]]; ys = [p[1] for f in faces for p in f[1]]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys); s = 40; m = 2
    out = []
    for z, P, d in faces:
        g = int(80 + 175 * d ** 1.2)
        pts = " ".join(f"{s*(p[0]-x0)+m:.1f},{s*(y1-p[1])+m:.1f}" for p in P)
        out.append(f'<polygon points="{pts}" fill="rgb({g},{g},{g})"/>')
    w, h = s * (x1 - x0) + 2 * m, s * (y1 - y0) + 2 * m
    return (f'<svg class="capa-sup" viewBox="0 0 {w:.0f} {h:.0f}" aria-hidden="true"><g stroke="rgba(10,38,80,.55)" stroke-width=".5" stroke-linejoin="round">'
            + "".join(out) + "</g></svg>")

def ladrilho_svg():
    """Faixa da capa com o mesmo ladrilhamento do PDF (\\coverpattern em config.tex), lido de template/figures/tiles-*.tex.
    As cores vêm do CSS (--p-tit e --p-dest), então seguem a paleta e o tema."""
    src = ler_config()
    m = re.search(r"\\renewcommand\{\\coverpattern\}\{([A-Za-z]+)\}", src)
    arq = MODELO / "figures" / f"tiles-{m.group(1)}.tex" if m else None
    if not arq or not arq.exists():
        return ""
    tex = arq.read_text(encoding="utf-8")
    cm = re.search(r"\\clip \(0,0\) rectangle \(([\d.]+),(-?[\d.]+)\)", tex)
    W, H = float(cm.group(1)), -float(cm.group(2))
    polis = []
    for mm in re.finditer(r"\\filldraw\[fill=(maincolor|fig@quente)!(\d+)[^\]]*\] (.*?) -- cycle;", tex):
        cor, pct, pts = mm.group(1), int(mm.group(2)), mm.group(3)
        xy = re.findall(r"\((-?[\d.]+),(-?[\d.]+)\)", pts)
        pontos = " ".join(f"{float(x)*10:.1f},{-float(y)*10:.1f}" for x, y in xy)
        cls = ' class="q"' if cor == "fig@quente" else ""
        polis.append(f'<polygon{cls} style="--o:{pct/100:.2f}" points="{pontos}"/>')
    return (f'<svg class="capa-lad" viewBox="0 0 {W*10:.0f} {H*10:.0f}" preserveAspectRatio="xMidYMin meet" aria-hidden="true">'
            + "".join(polis) + "</svg>")


def gerar_capa(site):
    """Reescreve o topo de index.html: cartão de capa, estatísticas, partes, dicas e direitos autorais."""
    import html as _html, json
    f = site / "index.html"
    h = f.read_text(encoding="utf-8")
    if 'class="capa-hero"' in h or '<h1 class="ltx_title ltx_title_document"' not in h:
        return
    caps = json.loads((site / "capitulos.json").read_text(encoding="utf-8"))
    res = json.loads((site / "resultados.json").read_text(encoding="utf-8"))
    n_cap = sum(1 for c in caps if re.match(r"Ch\d+\.html$", c["f"]))
    n_exem = sum(1 for r in res if r["tp"] == "exampleT")
    n_exer = sum(1 for r in res if r["tp"] == "exerciseT")
    n_def = sum(1 for r in res if r["tp"] == "definitionT")
    n_teo = sum(1 for r in res if r["tp"] in ("theoremeT", "propT", "lemaT", "corollaryT"))
    title, sub, author, _ = front_matter()
    principal, eyebrow, _, _ = capa_textos()
    tm, pref = termos(), titulo_prefacio()
    esc = _html.escape
    def txt(x): return re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()

    # partes e seus capítulos (lidos das páginas Pt*.html)
    partes = []
    for m in re.finditer(r'<a href="(Pt\d+\.html)"[^>]*><span class="ltx_text ltx_ref_title"><span class="ltx_tag ltx_tag_ref">([^<]*)</span>(.*?)</span></a>', h, re.S):
        arq, romano, nome = m.group(1), m.group(2).strip(), txt(m.group(3))
        pt = (site / arq).read_text(encoding="utf-8")
        capsp = []
        for c in re.finditer(r'<li class="ltx_tocentry ltx_tocentry_(?:chapter|appendix)">\s*<a href="[^"]+"[^>]*><span class="ltx_text ltx_ref_title">(?:<span class="ltx_tag ltx_tag_ref">([^<]*)</span>)?(.*?)</span></a>', pt, re.S):
            capsp.append((c.group(1).strip() if c.group(1) else "", txt(c.group(2))))
        if (arq, romano) not in [(p[0], p[1]) for p in partes]:
            partes.append((arq, romano, nome, capsp))
    cards = []
    for arq, romano, nome, capsp in partes:
        nums = [int(n) for n, _ in capsp if n.isdigit()]
        faixa = (T('Lectures {a}–{b}', a=min(nums), b=max(nums)) if len(nums) > 1 else f"{tm['termlecture']} {nums[0]}") if nums else ""
        titulos = " · ".join(dict.fromkeys(t for n, t in capsp if (n or not nums) and t != pref))
        if len(titulos) > 110: titulos = titulos[:107].rsplit(" ", 1)[0] + "…"
        cards.append(f'<a class="parte-card" href="{arq}"><span class="parte-num">{esc(romano)}</span><span class="parte-corpo"><span class="parte-tit">{esc(nome)}</span>'
                     f'<span class="parte-faixa">{esc(faixa)}</span><span class="parte-desc">{esc(titulos)}</span></span></a>')
    extras_capa = ""
    for arq, rot, nome, desc in (("bib.html", T('Ref'), tm["termbibliography"], T('Books and papers cited in the text.')),
                                 ("idx.html", "A–Z", tm["termindex"], T('Terms in the text, with links to where they appear.'))):
        if (site / arq).exists():
            extras_capa += (f'<a class="parte-card parte-pref" href="{arq}"><span class="parte-num">{rot}</span><span class="parte-corpo">'
                            f'<span class="parte-tit">{nome}</span><span class="parte-desc">{desc}</span></span></a>')
    data = data_doc()
    ano = datetime.date.today().year
    cfg = ler_site()
    pdf = f'<a class="btn btn-sec" href="{esc(cfg["pdf"])}" download>{T('Download the PDF')}</a>' if (site / cfg["pdf"]).exists() else ""
    logo = f'<img class="capa-logo" src="{esc(cfg["logo"])}" alt="{esc(cfg["logo_alt"])}">\n' if cfg["logo"] else ""
    creditos = esc(cfg["credits"] or principal)
    nota_lic = " " + esc(cfg["license_note"]) if cfg["license_note"] else ""
    priv = " " + T('See the <a href="{page}">privacy policy</a>.', page=cfg["privacy_page"]) if cfg["privacy_page"] else ""
    google = bool(cfg["google_client_id"])
    curva = ""
    lad = ladrilho_svg()
    html_capa = f"""<section class="capa-hero{' pdf' if lad else ''}">{curva}{lad}
{logo}<p class="capa-eyebrow">{esc(eyebrow)}</p>
<h1 class="capa-titulo">{esc(principal)}</h1>
<p class="capa-sub">{esc(txt(sub).replace("--", "–")) if sub else ""}</p>
{superficie_svg(capa_sup())}
<p class="capa-autor">{esc(author)}</p>
<p class="capa-versao">{T('Version of {data}', data=data)}</p>
<div class="capa-stats"><span><b>{n_cap}</b> {T('lectures')}</span><span><b>{n_def}</b> {T('definitions')}</span><span><b>{n_teo}</b> {T('theorems and propositions')}</span><span><b>{n_exem}</b> {T('examples')}</span><span><b>{n_exer}</b> {T('exercises')}</span></div>
<div class="capa-acoes"><a class="btn" href="Chx1.html">{T('Start reading')}</a>{pdf}</div>
</section>
<div id="continuar-slot"></div>
<nav class="ltx_TOC capa-partes"><a class="parte-card parte-pref" href="Chx1.html"><span class="parte-num">★</span><span class="parte-corpo"><span class="parte-tit">{esc(pref)}</span><span class="parte-desc">{T('Goals, prerequisites and how the material is organized.')}</span></span></a>
{chr(10).join(cards)}{extras_capa}</nav>
<section class="capa-dicas"><h2>{T('How to use this site')}</h2><ul>
<li>{T('<b>Tap a reference</b> such as “{ref}” to see the statement in a box, without leaving your place.', ref=tm["termlemma"] + " 13.1")}</li>
<li>{T('<b>Select a passage</b> to look up the definition, highlight it or add a note.')}</li>
<li>{T('Mark exercises as <b>Done</b> or <b>Question</b>; the <b>book</b> button at the top shows your study and opens a study session.')}</li>
<li>{T('Under the <b>gear</b>: font size and typeface, light, sepia or dark theme, and the <b>full help</b>.')}{(" " + T('With the <b>account</b> button, sign in with Google to have your highlights and progress on all your devices.')) if google else ""}</li>
</ul></section>
<div class="capa-direitos" id="direitos"><h2>{T('Copyright')}</h2>
<p>© {ano} {esc(author)}. {creditos}</p>
<p>{T('This work is licensed under the <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en">Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License (CC BY-NC-SA 4.0)</a>: it may be copied, adapted and shared for non-commercial purposes, with credit to the author and under the same license.')}{nota_lic}</p>
<p>{T('The PDF is based on the <a href="https://www.latextemplates.com/template/legrand-orange-book">Legrand Orange Book</a> template by Mathias Legrand (adapted by Goro Akechi), licensed under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en">CC BY-NC-SA 4.0</a>; this HTML version adapts the same template for reading on the web.')}</p>
<p>{T('Highlights, notes and progress are stored in your browser.') if not google else T('Highlights, notes and progress are stored in your browser; syncing with Google Drive is optional.')}{priv}</p>
<p class="capa-nota">{T('Last updated: {data}. Web version generated automatically from the LaTeX source with <a href="https://dlmf.nist.gov/LaTeXML/">LaTeXML</a>.', data=data)}</p></div>
"""
    h = re.sub(r'<h1 class="ltx_title ltx_title_document".*?</nav>', lambda m: html_capa, h, count=1, flags=re.S)
    f.write_text(h, encoding="utf-8")



def sumario_completo(site):
    """Põe em todas as páginas o sumário inteiro (partes → aulas → seções). O LaTeXML só expande a parte e a
    aula atuais; aqui juntamos o que cada página sabe e redesenhamos a árvore. O app.js põe as setas de abrir/fechar."""
    tag = re.compile(r"<(/?)(ol|li)\b([^>]*)>", re.I)

    def arvore(h):
        raiz = {"filhos": [], "cab": ""}; pilha = [raiz]; pos = 0; atual = None
        for m in tag.finditer(h):
            fecha, nome, attrs = m.group(1), m.group(2).lower(), m.group(3)
            if nome == "li" and not fecha:
                atual = {"cls": (re.search(r'class="([^"]*)"', attrs) or [None, ""])[1], "cab": "", "filhos": [], "ini": m.end()}
                pilha[-1]["filhos"].append(atual); pilha.append(atual)
            elif nome == "ol" and not fecha:
                if pilha[-1] is not raiz and not pilha[-1]["cab"]:
                    pilha[-1]["cab"] = h[pilha[-1]["ini"]:m.start()]
                pilha.append({"filhos": pilha[-1]["filhos"] if pilha[-1] is raiz else None, "lista": True, "dono": pilha[-1]})
                if pilha[-2] is not raiz:
                    pilha[-1]["filhos"] = pilha[-2]["filhos"]
            elif nome == "ol" and fecha:
                pilha.pop()
            elif nome == "li" and fecha:
                li = pilha.pop()
                if not li["cab"]:
                    li["cab"] = h[li["ini"]:m.start()]
        return raiz["filhos"]

    def alvo(cab, pag):
        m = re.search(r'<a href="([^"]*)"', cab)
        if m:
            u = m.group(1)
            return (pag + u) if u.startswith("#") else u
        return pag   # ltx_ref_self: a própria página

    def titulo(cab):
        m = re.search(r'<(?:a|span)[^>]*class="ltx_ref[^"]*"[^>]*>(.*)</(?:a|span)>', cab, re.S)
        return m.group(1) if m else cab

    def tipo(cls):
        m = re.search(r"ltx_tocentry_(\w+)", cls or ""); return m.group(1) if m else "chapter"

    paginas = {}
    rx_toc = re.compile(r'(<details class="sumario"><summary>[^<]*</summary><nav class="ltx_TOC">)(.*?)(</nav></details>)', re.S)
    for f in sorted(site.glob("*.html")):
        h = f.read_text(encoding="utf-8")
        m = rx_toc.search(h)
        if m:
            paginas[f.name] = (h, m)
    if not paginas:
        return
    titulos, filhos_parte, secoes, raiz_ordem = {}, {}, {}, None
    for nome, (h, m) in paginas.items():
        itens = arvore(m.group(2))
        if raiz_ordem is None or nome == "index.html":
            raiz_ordem = [(tipo(i["cls"]), alvo(i["cab"], nome)) for i in itens]
        for i in itens:
            ra = alvo(i["cab"], nome); titulos.setdefault(ra, titulo(i["cab"]))
            if "ltx_ref_self" in i["cab"]: titulos[ra] = titulo(i["cab"])
            if tipo(i["cls"]) == "part" and i["filhos"]:
                filhos_parte[ra] = [alvo(c["cab"], nome) for c in i["filhos"]]
            for c in i["filhos"] + ([i] if tipo(i["cls"]) != "part" else []):
                ca = alvo(c["cab"], nome); titulos.setdefault(ca, titulo(c["cab"]))
                if c is not i and c["filhos"] and "ltx_ref_self" in (c["cls"] or ""):
                    secoes[ca] = []
                    for sct in c["filhos"]:
                        sa = alvo(sct["cab"], nome); titulos[sa] = titulo(sct["cab"]); secoes[ca].append(sa)
                elif c is i and c["filhos"] and "ltx_ref_self" in (c["cls"] or ""):
                    secoes[ca] = [alvo(sct["cab"], nome) for sct in c["filhos"]]
                    for sct in c["filhos"]: titulos[alvo(sct["cab"], nome)] = titulo(sct["cab"])

    def entrada(href, tp, pag, filhos_html=""):
        eu = href == pag
        cab = (f'<span class="ltx_ref ltx_ref_self">{titulos.get(href, href)}</span>' if eu
               else f'<a href="{html.escape(href)}" class="ltx_ref">{titulos.get(href, href)}</a>')
        return f'<li class="ltx_tocentry ltx_tocentry_{tp}{" ltx_ref_self" if eu else ""}">{cab}{filhos_html}</li>'

    def ramo(href, pag):
        secs = secoes.get(href, [])
        sub = ("".join(entrada(sa, "section", pag) for sa in secs))
        return f'<ol class="ltx_toclist ltx_toclist_chapter">{sub}</ol>' if sub else ""

    # o que já está no nível de cima (Referências, Índice) não se repete dentro da última parte
    no_topo = {href for tp, href in raiz_ordem if tp != "part"}
    for k in filhos_parte:
        filhos_parte[k] = [c for c in filhos_parte[k] if c not in no_topo]
    for nome, (h, m) in paginas.items():
        partes = []
        for tp, href in raiz_ordem:
            if tp == "part":
                caps = "".join(entrada(c, "chapter", nome, ramo(c, nome)) for c in filhos_parte.get(href, []))
                partes.append(entrada(href, "part", nome, f'<ol class="ltx_toclist ltx_toclist_part">{caps}</ol>' if caps else ""))
            else:
                partes.append(entrada(href, tp, nome, ramo(href, nome) if tp == "chapter" else ""))
        novo = m.group(1) + '<ol class="ltx_toclist">' + "".join(partes) + "</ol>" + m.group(3)
        (site / nome).write_text(h[:m.start()] + novo + h[m.end():], encoding="utf-8")
    print(f"sumário completo: {len(filhos_parte)} partes, {len(secoes)} aulas com seções, {len(paginas)} páginas")


def gerar_pwa(site):
    """App instalável: manifesto, ícones, service worker (leitura sem internet) e a lista para "Baixar tudo"."""
    import hashlib, json
    cfg = ler_site()
    shutil.copytree(HTML / "icons", site / "icons", dirs_exist_ok=True)
    if (PROPRIO / "icons").is_dir():          # ícones próprios da apostila substituem os do modelo
        shutil.copytree(PROPRIO / "icons", site / "icons", dirs_exist_ok=True)
    manifesto = {
        "name": cfg["name"], "short_name": cfg["short_name"],
        "description": cfg["description"],
        "lang": termos().get("htmllanguage", "en"), "start_url": "./", "scope": "./", "display": "standalone",
        "background_color": "#ffffff", "theme_color": cfg["theme_color"],
        "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                  {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
                  {"src": "icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}
    (site / "manifest.webmanifest").write_text(json.dumps(manifesto, ensure_ascii=False, indent=1), encoding="utf-8")
    fora = {"sw.js", "offline.json", "versao.json", cfg["pdf"]}
    arqs = sorted(str(f.relative_to(site)).replace("\\", "/") for f in site.rglob("*")
                  if f.is_file() and f.name not in fora and not f.name.startswith("."))
    (site / "offline.json").write_text(json.dumps(arqs, ensure_ascii=False), encoding="utf-8")
    h = hashlib.sha256()
    for a in arqs: h.update(a.encode()); h.update((site / a).read_bytes())
    (site / "sw.js").write_text((HTML / "sw.js").read_text(encoding="utf-8").replace("__VERSAO__", h.hexdigest()[:12]).replace("__ID__", cfg["id"]), encoding="utf-8")
    # versão publicada: o app compara com a da cópia offline baixada e avisa quando há conteúdo novo
    (site / "versao.json").write_text(json.dumps({"v": h.hexdigest()[:12]}), encoding="utf-8")

CSS_LABELS = {"--t-prev": "Previous", "--t-next": "Next", "--t-done": "Done", "--t-question": "Question",
              "--t-has-question": "Has a question"}   # labels drawn by style.css (app.js swaps them for the reader's language)


def css_vars(author):
    """CSS variables used by style.css: sidebar title and line, and the labels in CSS content."""
    def q(x):
        return '"' + x.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\A ") + '"'
    t = capa_textos()[0]
    lateral = "\n".join(x for x in (author, ler_site()["sidebar_line"]) if x)
    v = {"--az-title": t, "--az-sidebar": lateral}
    v.update({k: T(x) for k, x in CSS_LABELS.items()})
    return ":root { " + " ".join(f"{k}: {q(x)};" for k, x in v.items()) + " }\n"


def escrever_app(site):
    """app.js com a configuração do site (html/site.json + título, autor e idioma de config.tex) embutida."""
    import json
    cfg = ler_site()
    t, _, _, autor = capa_textos()
    az = {k: cfg[k] for k in ("storage_prefix", "id", "short_name", "sidebar_line", "google_client_id", "correction_form", "privacy_page")}
    az.update({"title": t, "author": autor, "language": idioma_doc()})
    # todas as traduções da interface (o leitor pode trocar o idioma do app em Configurações)
    i18n = {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in sorted((HTML / "i18n").glob("*.json"))}
    js = (HTML / "app.js").read_text(encoding="utf-8")
    for marca, obj in (("/*AZ*/", az), ("/*I18N*/", i18n)):
        if marca not in js:
            continue
        i, j = js.index(marca), js.rindex(marca)
        js = js[:i] + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + js[j + len(marca):]
    (site / "app.js").write_text(js, encoding="utf-8")


def env_names(env):
    """The template environment plus the author's aliases (\\newenvironment{x}{\\begin{env}}... in macros.tex)."""
    src = strip_comments((ROOT / "macros.tex").read_text(encoding="utf-8")) if (ROOT / "macros.tex").exists() else ""
    return [env] + re.findall(r"\\newenvironment\{(\w+)\}\{\\begin\{" + env + r"\}\}", src)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", help="PDF já compilado, oferecido para download no menu")
    ap.add_argument("--sem-figs", action="store_true",
                    help="não recompila as figuras (usa build/figs já existente)")
    args = ap.parse_args()

    pre, items = read_main()
    title, sub, author, preface = front_matter()

    if not args.sem_figs and BUILD.exists():
        shutil.rmtree(BUILD)
    for d in (FIGS / "figs", FIGS / "capitulos", WEB / "capitulos", WEB / "figs", WEB / "Images"):
        d.mkdir(parents=True, exist_ok=True)

    # ---- 1. monta as entradas dos dois documentos --------------------------------
    counter = [0]
    figs_body, web_body = [], []
    n_exem = n_exer = 0
    for it in items:
        kind = it[0]
        if kind == "part":
            figs_body.append(f"\\part{{{it[1]}}}")
            web_body.append(f"\\part{{{it[1]}}}")
        elif kind == "appendix":
            figs_body.append(r"\appendix")
            web_body.append(r"\appendix")
        elif kind == "file":
            name = it[1]
            f_txt, w_txt = process_chapter(name, counter)
            n_exem += sum(w_txt.count("\\begin{%s}" % e) for e in env_names("example"))
            n_exer += sum(w_txt.count("\\begin{%s}" % e) for e in env_names("exercise"))
            for base, txt in ((FIGS, f_txt), (WEB, w_txt)):
                dest = base / (name + ".tex")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_text(txt, encoding="utf-8")
            figs_body.append(f"\\input{{{name}}}")
            web_body.append(f"\\input{{{name}}}")
        elif kind == "front":
            pass  # título e prefácio entram no começo do documento (abaixo)
        elif kind == "bib":
            # o LaTeXML não entende \nocite{*}: lista todas as chaves do biblio.bib
            chaves = ",".join(re.findall(r"^@\w+\{([^,\s]+),", (ROOT / "biblio.bib").read_text(encoding="utf-8"), flags=re.M))
            web_body.append(r"\nocite{" + chaves + r"}\bibliographystyle{plain}\bibliography{biblio}")
            figs_body.append(r"\nocite{*}")
        elif kind == "index":
            web_body.append(r"\printindex")

    web_text = "\n".join(web_body)

    # ---- 2. documento das figuras (LaTeX de verdade, preâmbulo do PDF) ----------
    # o preâmbulo de main.tex carrega config.tex, modelo/ e preambulo.tex: tudo vai junto
    for f in ROOT.glob("*"):
        if f.is_file() and f.suffix in (".tex", ".bib", ".sty", ".cls", ".ist") and f.name != "main.tex":
            shutil.copy(f, FIGS / f.name)
    shutil.copytree(ROOT / "Images", FIGS / "Images", dirs_exist_ok=True)
    shutil.copytree(MODELO, FIGS / MODELO.name, dirs_exist_ok=True, ignore=shutil.ignore_patterns("html"))
    figs_tex = (
        pre
        + "\n\\usetikzlibrary{external}\n"
          "\\tikzset{external/only named=true}\n"
          "\\tikzset{external/system call={pdflatex -shell-escape -interaction=nonstopmode "
          "-jobname \"\\image\" \"\\texsource\"}}\n"
          "\\tikzexternalize[prefix=figs/, mode=list and make]\n"
          # dados do gnuplot (tkz-fct, raw gnuplot) com o nome de cada figura: sem isso todas usam
          # figs.tkzparfct.*, e duas figuras compiladas ao mesmo tempo (make -j2) trocam as curvas
          "\\tikzset{prefix=\\pgfactualjobname.}\n"
          "\\begin{document}\n"
        + "\n".join(figs_body)
        + "\n\\end{document}\n"
    )
    (FIGS / "figs.tex").write_text(figs_tex, encoding="utf-8")

    if not args.sem_figs:
        run(["pdflatex", "-shell-escape", "-interaction=nonstopmode", "figs.tex"], FIGS, check=False)
        run(["biber", "figs"], FIGS, check=False)
        run(["make", "-j2", "-k", "-f", "figs.makefile"], FIGS, check=False)

    n_svg = 0
    for pdf in sorted((FIGS / "figs").glob("fig*.pdf")):
        run(["pdftocairo", "-svg", str(pdf), str(WEB / "figs" / (pdf.stem + ".svg"))], FIGS)
        n_svg += 1
    print(f"figuras convertidas: {n_svg} de {counter[0]}")
    missing = [f"fig{i:03d}" for i in range(1, counter[0] + 1)
               if not (WEB / "figs" / f"fig{i:03d}.svg").exists()]
    if missing:
        print("AVISO: sem figura para", ", ".join(missing))

    for pdf in (ROOT / "Images").glob("*.pdf"):
        run(["pdftocairo", "-svg", str(pdf), str(WEB / "Images" / (pdf.stem + ".svg"))], ROOT)
    for f in (ROOT / "Images").glob("*"):
        if f.suffix.lower() in (".svg", ".png", ".jpg", ".jpeg"):
            shutil.copy(f, WEB / "Images" / f.name)

    # ---- 3. documento do LaTeXML ----------------------------------------------------
    shutil.copy(ROOT / "macros.tex", WEB / "macros.tex")
    bib = (ROOT / "biblio.bib").read_text(encoding="utf-8")
    bib = re.sub(r"([,}])[ \t]*%.*$", r"\1", bib, flags=re.M)
    (WEB / "biblio.bib").write_text(bib, encoding="utf-8")
    data = data_doc()
    preface_w = (preface.replace(r"\total{totalexamples}", str(n_exem))
                      .replace(r"\total{totalexercises}", str(n_exer)))
    head = (HTML / "preamble.tex").read_text(encoding="utf-8")
    web_doc = (
        head
        + f"\n\\title{{{title}\\\\ \\large {sub}}}\n\\author{{{author}}}\n\\date{{{T('Version of {data}', data=data)}}}\n"
        + "\\begin{document}\n\\maketitle\n"
        + preface_w + "\n"
        + web_text
        + "\n\\end{document}\n"
    )
    (WEB / "web.tex").write_text(web_doc, encoding="utf-8")
    (WEB / "style.css").write_text(css_vars(author) + (HTML / "style.css").read_text(encoding="utf-8"), encoding="utf-8")
    shutil.copy(MODELO / "languages" / f"{idioma_doc()}.tex", WEB / "language.tex")

    if SITE.exists():
        shutil.rmtree(SITE)
    SITE.mkdir()
    r = run(
        ["latexmlc", "--format=html5", "--dest=" + str(SITE / "index.html"),
         "--splitat=chapter", "--navigationtoc=context", "--css=style.css",
         "--bibliography=biblio.bib",
         "--timeout=3000", "--log=latexml.log", "web.tex"],
        WEB, check=False,
    )
    # LaTeXML só copia o que as páginas referenciam; garante figuras e imagens.
    for d in ("figs", "Images"):
        shutil.copytree(WEB / d, SITE / d, dirs_exist_ok=True)
    shutil.copy(WEB / "style.css", SITE / "style.css")
    shutil.copytree(HTML / "fonts", SITE / "fonts", dirs_exist_ok=True)
    escrever_app(SITE)
    if args.pdf and Path(args.pdf).exists():
        shutil.copy(args.pdf, SITE / ler_site()["pdf"])
    pos_processar(SITE)
    gerar_busca(SITE)
    gerar_resultados(SITE)
    gerar_indice(SITE)
    gerar_capa(SITE)
    renomear(SITE)
    gerar_privacidade(SITE)
    sumario_completo(SITE)
    gerar_pwa(SITE)
    log = (WEB / "latexml.log").read_text(errors="replace") if (WEB / "latexml.log").exists() else ""
    for line in log.splitlines()[-6:]:
        print(line)
    if not (SITE / "index.html").exists():
        sys.exit("o LaTeXML não gerou index.html; veja build/web/latexml.log")
    print(f"\nPronto: {SITE / 'index.html'}")


if __name__ == "__main__":
    main()
