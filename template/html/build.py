#!/usr/bin/env python3
"""Builds the HTML version of the book from main.tex.

Usage (from the repository root):
    python3 template/html/build.py              # everything (figures + HTML)
    python3 template/html/build.py --sem-figs   # reuses the figures in build/figs

Output: the site/ folder (open site/index.html).

How it works
  1. Reads main.tex: the order of \\part / \\include / \\appendix comes from there, so
     reordering the chapters in the PDF reorders them in the HTML too.
  2. TikZ figures: each tikzpicture is compiled with real LaTeX
     (tikz externalization, same preamble and class as the PDF) and converted
     to SVG. In the HTML, the tikzpicture is replaced by that SVG.
  3. The text (chapters, macros.tex) is converted by LaTeXML into HTML5,
     one page per chapter.
"""
import argparse
import datetime
import functools
import html
import json
import math
import re
import shutil
import os
import subprocess
import sys
from pathlib import Path
import xml.etree.ElementTree as ET

MODELO = Path(__file__).resolve().parent.parent   # the template/ folder (not edited in the book)
ROOT = MODELO.parent                              # root of the book
HTML = MODELO / "html"     # site generator (part of the template)
PROPRIO = ROOT / "html"    # the book's own site files (site.json, renamed.json, privacy page, icons)
BUILD = ROOT / "build"
SITE = ROOT / "site"
FIGS = BUILD / "figs"      # compilation with real LaTeX (for the figures)
WEB = BUILD / "web"        # LaTeXML input
CACHE = ROOT / ".azulejo-cache" / "figs"   # compiled figures kept between builds (see figure_cache)
FIG_SRC = {}      # figure name -> its TikZ code, for the cache
FIG_SETUP = []    # \tikzset and similar settings found in the chapters (they change how figures look)


def run(cmd, cwd, check=True, timeout=3000, **kw):
    print("$", " ".join(map(str, cmd)), flush=True)
    r = subprocess.run(cmd, cwd=cwd, timeout=timeout, **kw)
    if check and r.returncode != 0:
        sys.exit(f"failed ({r.returncode}): {' '.join(map(str, cmd))}")
    return r


def strip_comments(text):
    """Removes %... comments, preserving lstlisting.

    A comment-only line disappears entirely (in TeX it produces nothing,
    not even a paragraph break); a truly blank line stays blank."""
    out, in_lst = [], False
    for line in text.split("\n"):
        original = line
        if r"\begin{lstlisting}" in original or r"\begin{verbatim}" in original:
            in_lst = True
        if not in_lst:
            # a % inside \verb|...| is code, not a comment
            vs = [m.span() for m in re.finditer(r"\\verb(.).*?\1", original)]
            corte = next((m.start() for m in re.finditer(r"(?<!\\)%", original)
                          if not any(a <= m.start() < b for a, b in vs)), None)
            line = original if corte is None else original[:corte]
            if line != original and not line.strip():
                line = None
        if r"\end{lstlisting}" in original or r"\end{verbatim}" in original:
            in_lst = False
        if line is not None:
            out.append(line)
    return "\n".join(out)


def _papel(name):
    """Role of a file included by main.tex: "front" (has \\makecover), "bib" (has \\printbibliography) or ""."""
    f = ROOT / (name + ".tex")
    if not f.exists():
        return ""
    t = strip_comments(f.read_text(encoding="utf-8"))
    t = re.sub(r"\\begin\{verbatim\}.*?\\end\{verbatim\}|\\verb(.).*?\1", "", t, flags=re.S)   # code shown in the text does not count
    return "front" if "\\makecover" in t else "bib" if "\\printbibliography" in t else ""


def arquivo_front():
    """The file included by main.tex that has \\makecover (e.g. front_matter.tex)."""
    body = strip_comments((ROOT / "main.tex").read_text(encoding="utf-8")).split(r"\begin{document}", 1)[-1]
    for name in re.findall(r"\\(?:include|input)\{(.+?)\}", body):
        if _papel(name) == "front":
            return ROOT / (name + ".tex")
    return None


def arquivo_bib():
    """Bibliography file from \\addbibresource (config.tex or main.tex); default biblio.bib."""
    m = re.search(r"\\addbibresource\{([^}]+)\}", ler_config())
    return ROOT / (m.group(1) if m else "biblio.bib")


def read_main():
    main = (ROOT / "main.tex").read_text(encoding="utf-8")
    pre, rest = main.split(r"\begin{document}", 1)
    body = rest.split(r"\end{document}", 1)[0]
    items = []  # ("part", title) | ("file", path) | ("appendix",) | ("front",) | ("bib",) | ("index",)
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
        if s == r"\printsymbols":   # the list of symbols (\defsymbol): a page of the site
            items.append(("symbols",))
            continue
        if s == r"\printhints":     # an unnumbered chapter only in the PDF: the site shows the hints under each exercise
            continue
        m = re.match(r"\\(?:include|input)\{(.+?)\}", s)
        if not m:
            continue
        name = m.group(1)
        papel = _papel(name)
        if papel == "front":           # the file with \makecover: cover and preface
            items.append(("front",))
        elif papel == "bib":           # the file with \printbibliography
            items.append(("bib",))
        elif (ROOT / (name + ".tex")).exists():
            items.append(("file", name))
        else:
            print(f"WARNING: main.tex includes '{name}', but the file does not exist; skipped.")
    return pre, items


def apendices_soltos():
    """True if the appendices come after the last part (main.tex has no \\part after \\appendix): the site then
    lists them outside that part, as the PDF does. A book with a part of appendices keeps them in it."""
    _, items = read_main()
    kinds = [i[0] for i in items]
    return "appendix" in kinds and "part" not in kinds[kinds.index("appendix"):]


def map_blocks(text, macro, fn):
    """Applies fn to each \\macro{...} block (with balanced braces) outside comments."""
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


# command -> number of brace arguments
SO_PARA_O_PDF = {
    "tdplotsetmaincoords": 2, "pgfmathdeclarefunction": 3, "pgfmathsetmacro": 2,
    "chapterimage": 1, "chapterspaceabove": 1, "chapterspacebelow": 1, "closeparts": 0,
}



# ---- formulas closer to the PDF: MathML adjustments on the LaTeXML output ----
ESCRITAS = {"msub": (1,), "msup": (1,), "msubsup": (1, 2), "munder": (1,), "mover": (1,), "munderover": (1, 2), "mmultiscripts": None}
LARG_IMG = {}   # Images/x -> width asked for in the LaTeX, in pt
INTEGRAIS = set("∫∬∭∮∯∰⨌")
ACENTOS = set("¯^ˆ̂~˜̃→⃗˙¨ˇ´`˘")


def _texto(e):
    return "".join(e.itertext())


def _folhas(e):
    """number of token leaves (mi, mn, mo, mtext) under e"""
    return sum(1 for x in e.iter() if x.tag in ("mi", "mn", "mo", "mtext") and (x.text or "").strip() not in ("", "⁢", "⁡"))


def _script_compacto(e):
    """TeX drops the medium and thick spaces of operators and relations in sub/superscripts"""
    for x in e.iter("mo"):
        if "lspace" not in x.attrib and "rspace" not in x.attrib and x.get("largeop") != "true":
            x.set("lspace", "0"); x.set("rspace", "0")


CERCAS = set("()[]{}⟨⟩|‖⌊⌋⌈⌉")
ALTOS = {"mfrac", "mtable", "munderover", "munder", "msqrt", "mroot", "msubsup"}


def ajusta_arvore(m, alt):
    pais = {c: p for p in m.iter() for c in p}
    for el in list(m.iter()):
        tag = el.tag
        filhos = list(el)
        # --- \left< ... \middle| ... \right>: around ordinary content the fences keep their normal size
        if tag == "mrow" and len(filhos) >= 3 and filhos[0].tag == "mo" and filhos[-1].tag == "mo" \
                and _texto(filhos[0]) in CERCAS and _texto(filhos[-1]) in CERCAS and filhos[0].get("stretchy") != "false" \
                and "minsize" not in filhos[0].attrib:   # \big( keeps its size
            alto = any(x.tag in ALTOS for f in filhos[1:-1] for x in f.iter())
            if not alto:
                for f in filhos:
                    if f.tag == "mo" and _texto(f) in CERCAS and f.get("stretchy") != "false" and "minsize" not in f.attrib:
                        f.set("stretchy", "false")
        # --- sub/superscripts and limits: no operator spacing inside them
        if tag in ESCRITAS and filhos:
            idx = ESCRITAS[tag]
            acento = el.get("accent") == "true" or el.get("accentunder") == "true"
            if idx is None:
                alvo = filhos[1:]
            else:
                alvo = [filhos[i] for i in idx if i < len(filhos)]
            for a in alvo:
                if not (acento and a.tag == "mo" and len(_texto(a)) <= 1):
                    _script_compacto(a)
        # --- \overset{def}{=}, \underset{x}{...}, \xrightarrow{f}: a script that is not an accent is small (not accent)
        if tag in ("mover", "munder") and len(filhos) == 2:
            chave = "accent" if tag == "mover" else "accentunder"
            esc = filhos[1]
            if el.get(chave) == "true" and not (esc.tag == "mo" and len(_texto(esc)) == 1 and _texto(esc) in ACENTOS):
                if not (esc.tag == "mo" and _texto(esc) in "⏟⏞︸︷"):
                    del el.attrib[chave]
                    if esc.tag == "mo":
                        esc.tag = "mi" if len(_texto(esc)) == 1 and not _texto(esc).isascii() else "mtext" if _texto(esc).isascii() and len(_texto(esc)) > 1 else "mi"
                        for k in ("lspace", "rspace", "stretchy"):
                            esc.attrib.pop(k, None)
                    base = filhos[0]
                    if base.tag == "mo" and _texto(base) in "→←↔⟶⟵⇒⇐":   # \xrightarrow{f}: long arrow, label close to it
                        longa = {"→": "⟶", "←": "⟵", "↔": "⟷", "⇒": "⟹", "⇐": "⟸"}
                        base.text = longa.get(_texto(base), _texto(base))
                        base.set("stretchy", "false"); base.set("lspace", "0.278em"); base.set("rspace", "0.278em")
                        n = _folhas(esc)
                        if n > 2:   # browsers do not stretch arrows: widen it by hand for long labels
                            k = round(min(0.42 * n + 0.2, 4), 2)
                            base.set("style", f"transform:scaleX({k});margin:0 {round((k - 1) * .82, 2)}em")
                        esc.set("style", "margin-bottom:-.32em")
        # --- \overline, \widehat, \widetilde over several symbols
        if tag == "mover" and el.get("accent") == "true" and len(filhos) == 2 and filhos[1].tag == "mo":
            base, ac = filhos
            c = _texto(ac)
            n = _folhas(base)
            if n > 1:
                if c == "¯":
                    ac.text = "‾"; ac.set("stretchy", "true")
                elif c in "^ˆ̂":
                    ac.text = "̂"; ac.set("stretchy", "true")
                elif c in "~˜̃":
                    ac.text = "˜"
                    ac.set("style", f"transform:translateY(-.08em) scale({min(0.95 * n + 0.6, 6):.2f},1.15)")
        # --- \boxed
        if tag == "menclose" and "box" in (el.get("notation") or ""):
            el.tag = "mrow"; del el.attrib["notation"]
            el.set("style", "border:.06em solid;padding:.25em .35em;margin:0 .1em")
        # --- integral with limits: the subscript tucks under the sign, as in TeX, and no extra gap before the integrand
        if tag in ("msub", "msubsup") and filhos and filhos[0].tag == "mo" and _texto(filhos[0]) in INTEGRAIS:
            filhos[0].set("rspace", "0.167em")   # TeX: thin space between an operator and what follows
            if tag == "msub" and _texto(filhos[0]) in "∫∮":
                filhos[1].set("style", "margin-left:-.25em")
            elif tag == "msub":
                # ∬, ∭...: the wide sign has room on its right; the subscript goes beside the lower end (as in TeX)
                # and the integrand comes closer, so the two don't look apart
                filhos[1].set("style", "margin-left:.1em")
                curto = len("".join(filhos[1].itertext()).replace("\u02dc", "").replace("\u0303", "")) <= 2
                el.set("style", "margin-right:" + ("-.35em" if curto else "-.1em"))   # a long subscript keeps its room
        # --- {}_{…} attached to the next symbol (LaTeXML reads R^{\mu}{}_{\nu} , as a prescript of the comma)
        if tag == "mmultiscripts" and filhos and filhos[0].tag == "mo":
            k = [i for i, x in enumerate(filhos) if x.tag == "mprescripts"]
            if k and len(filhos) == k[0] + 3 and k[0] == 1:
                pai = pais.get(el)
                if pai is not None:
                    i = list(pai).index(el)
                    sub = ET.Element("msub"); ET.SubElement(sub, "mrow"); sub.append(filhos[2])
                    pai.remove(el); pai.insert(i, filhos[0]); pai.insert(i, sub)
        # --- smallmatrix: LaTeXML shrinks each entry (mathsize 70%); shrink the whole table, so the gaps shrink too
        if tag == "mtable":
            toks = [x for x in el.iter() if x.tag in ("mi", "mn", "mo", "mtext")]
            if toks and all(x.get("mathsize") == "70%" for x in toks):
                for x in toks:
                    del x.attrib["mathsize"]
                el.set("style", "font-size:70%")
        # --- \sqrt[3]: the index sits closer to the sign
        if tag == "mroot" and len(filhos) == 2:
            filhos[1].set("style", "margin-right:-.2em")
        # --- multline: the table takes the full width; the last line goes right; the "+" that starts a line is binary
        if tag == "mtable":
            al = [mtd.get("columnalign") for mtd in el.iter("mtd")]
            if len(al) > 1 and al[0] == "left" and al[-1] == "right":
                m.set("class", (m.get("class", "") + " mml-multline").strip())
                for mtd in list(el.iter("mtd"))[1:]:
                    p = mtd
                    while len(p) and p[0].tag == "mrow":
                        p = p[0]
                    if len(p) and p[0].tag == "mo" and _texto(p[0]) in "+−-":
                        p[0].set("lspace", "0.222em"); p[0].set("rspace", "0.222em")
        # --- \ before a number or letter: LaTeXML keeps the space inside the token, and MathML drops it
        if tag in ("mi", "mn") and el.text and el.text[:1] == " " and el.text.strip():
            el.text = el.text.lstrip()
            alvo, pai = el, pais.get(el)
            # in a script (90^\circ, x_1) the space goes before the whole script, not inside it
            while pai is not None and pai.tag in ESCRITAS and list(pai).index(alvo) == 0:
                alvo, pai = pai, pais.get(pai)
            if pai is not None and pai.tag not in ESCRITAS:
                i = list(pai).index(alvo)
                sp = ET.Element("mspace"); sp.set("width", "0.333em"); pai.insert(i, sp)
        # --- \iff and \implies: long arrows with a thick space on each side
        if tag == "mo" and _texto(el) in ("⇔", "⟺") and "\\iff" in alt:
            el.text = "⟺"; el.set("lspace", "0.556em"); el.set("rspace", "0.556em")
        if tag == "mo" and _texto(el) in ("⟹", "⇒") and "\\implies" in alt:
            el.text = "⟹"; el.set("lspace", "0.556em"); el.set("rspace", "0.556em")
        if tag == "mo" and _texto(el) in ("⟸",) and "\\impliedby" in alt:
            el.set("lspace", "0.556em"); el.set("rspace", "0.556em")
        # --- \colon (f\colon X\to Y): punctuation, no space before, thick space after
        if tag == "mo" and _texto(el) == ":" and "\\colon" in alt and ":" not in alt.replace("\\colon", ""):
            el.set("lspace", "0.11em"); el.set("rspace", "0.33em")
        # --- the d of dx (LaTeXML writes it as an operator with no spacing data, so it took a thick space)
        if tag == "mo" and _texto(el) in ("𝑑", "d", "ⅆ", "∂") and "lspace" not in el.attrib:
            fino = _texto(el) != "∂" and re.search(r"\\[,;]\s*(\\mathrm\{d\}|d)", alt)   # \,dx keeps its thin space
            # LaTeXML often puts the \, on the invisible product before the d: then it is already there
            pai = pais.get(el); ant = None
            if pai is not None and list(pai)[0] is el:
                avo = pais.get(pai)
                if avo is not None:
                    irm = list(avo); i = irm.index(pai)
                    ant = irm[i - 1] if i else None
            if ant is not None and ant.tag == "mo" and _texto(ant) == "⁢" and ant.get("lspace") not in (None, "0", "0em"):
                fino = False
            el.set("lspace", "0.167em" if fino else "0")
        # --- \hat{f} on one letter: the small circumflex of the font, not the ASCII caret
        if tag == "mover" and el.get("accent") == "true" and len(filhos) == 2 and filhos[1].tag == "mo" \
                and _texto(filhos[1]) == "^" and _folhas(filhos[0]) == 1:
            filhos[1].text = "ˆ"
        # --- \partial: the italic ∂ of the math font (as in the PDF), not the upright STIX one
        if tag in ("mo", "mi") and _texto(el) == "∂":
            el.text = "\U0001D715"
        # --- \hline in array: LaTeXML adds an empty row with a top border, which broke the vertical rules;
        #     the line goes under the previous row instead
        if tag == "mtable":
            linhas = list(el)
            for k, tr in enumerate(linhas):
                tds = list(tr)
                if k and tr.tag == "mtr" and tds and all(len(td) == 0 and not (td.text or "").strip()
                                                         and "ltx_border_t" in (td.get("class") or "") for td in tds):
                    for td in linhas[k - 1]:
                        td.set("class", ((td.get("class") or "") + " ltx_border_b").strip())
                    el.remove(tr)
        # --- \triangle is smaller in TeX than the STIX triangle
        if tag in ("mo", "mi") and _texto(el) == "△":
            el.set("style", "font-size:.82em")
        # --- function names under a limit (\underset{x}{\operatorname{arg\,min}} f): thin space before the argument
    for pai in m.iter():
        fs = list(pai)
        for i in range(len(fs) - 1):
            a, b = fs[i], fs[i + 1]
            # \max_{i}|x_i|, \sup_{x}f(x), \operatorname*{arg\,min}_x f: thin space after the name
            if a.tag == "munder" and len(a) and a[0].tag in ("mi", "mo", "mrow") \
                    and re.fullmatch(r"[a-zA-Z⁢\s]{2,}", _texto(a[0])):
                if b.tag == "mo" and _texto(b) in ("⁢", "⁡"):
                    if b.get("lspace") in (None, "0", "0em"):
                        b.set("lspace", "0.167em")
                elif b.tag != "mo" and "style" not in a.attrib:
                    a.set("style", "margin-right:.167em")


_MATH = re.compile(r"<math\b[^>]*>.*?</math>", re.S)


def ajusta_mathml(h):
    def um(mt):
        s = mt.group(0)
        xmlns = 'xmlns="http://www.w3.org/1998/Math/MathML"' in s
        t = s.replace(' xmlns="http://www.w3.org/1998/Math/MathML"', "")
        try:
            m = ET.fromstring(t)
        except ET.ParseError:
            return s
        ajusta_arvore(m, m.get("alttext", ""))
        if "mml-multline" in m.get("class", ""):
            return multline(m)
        out = ET.tostring(m, encoding="unicode", short_empty_elements=False)
        if xmlns:
            out = out.replace("<math ", '<math xmlns="http://www.w3.org/1998/Math/MathML" ', 1)
        return out
    return _MATH.sub(um, h)


def multline(m):
    """multline: one line per <math>, first on the left, middle ones centered, last on the right (as in the PDF)"""
    tab = next(m.iter("mtable"))
    linhas = list(tab.iter("mtr"))
    out = ['<div class="mml-ml">']
    for i, tr in enumerate(linhas):
        lado = "l" if i == 0 else "r" if i == len(linhas) - 1 else "c"
        mtd = tr.find("mtd")
        corpo = "".join(ET.tostring(x, encoding="unicode", short_empty_elements=False) for x in mtd)
        alt = f' alttext="{m.get("alttext", "").replace(chr(34), "&quot;")}"' if i == 0 else ' aria-hidden="true"'
        out.append(f'<div class="mml-ml-{lado}"><math class="ltx_Math" display="inline"{alt}><mstyle displaystyle="true">{corpo}</mstyle></math></div>')
    return "".join(out) + "</div>"


def drop_commands(text):
    """Removes commands that only matter for the PDF/figure layout (and their arguments),
    outside verbatim and \\verb (code shown in the text stays as written)."""
    partes = re.split(r"(\\begin\{verbatim\}.*?\\end\{verbatim\}|\\verb(.).*?\2)", text, flags=re.S)
    return "".join(_drop_fora(x) if k % 3 == 0 else x for k, x in enumerate(partes) if k % 3 != 2)


def _drop_fora(text):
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
    # supplementary exercises: an unnumbered chapter, exercises numbered with the part (as in the PDF)
    def _sup(m):
        titulo = m.group(1) if m.group(1) is not None else r"\termsupplementary~\Roman{part}"
        return (r"\chapter*{%s}\setcounter{exerciseT}{0}\renewcommand{\theexerciseT}{\Roman{part}.\arabic{exerciseT}}" % titulo)
    # \backchapter{Title} (and its 1.0 name \chapterclear): an unnumbered chapter
    text = re.sub(r"\\(?:backchapter|chapterclear)(?=\s*\{)", r"\\chapter*", text)
    text = re.sub(r"\\begin\{supplementaryexercises\}(?:\s*\[([^\]]*)\])?", _sup, text)
    text = text.replace(r"\end{supplementaryexercises}", r"\renewcommand{\theexerciseT}{\thechapter.\arabic{exerciseT}}")
    # \[ ... \tag{...} \]: LaTeXML drops the tag there, but keeps it in equation*
    text = re.sub(r"\\\[((?:(?!\\\]).)*?\\tag\*?\{(?:(?!\\\]).)*?)\\\]",
                  lambda m: r"\begin{equation*}" + m.group(1) + r"\end{equation*}", text, flags=re.S)
    # \coverfigures: the grid of the template's figures, drawn in SVG after LaTeXML
    text = re.sub(r"\\coverfigures(?![A-Za-z])", r"\\par\\textbf{@coverfigures:}\\par", text)
    # \colorpalettes, \tilepatterns, \templatepreview: samples drawn in HTML after LaTeXML (clickable on the site)
    for mac in ("colorpalettes", "tilepatterns", "templatepreview"):
        text = re.sub(r"\\" + mac + r"(?![A-Za-z])", r"\\par\\textbf{@" + mac + r":}\\par", text)
    # \ornament[figure]: PDF decoration, no place in the HTML
    text = re.sub(r"\\ornament(?![A-Za-z])(\s*\[[^\]]*\])?", "", text)
    return text


SETTING = re.compile(r"\\(?:tikzset|tikzstyle|pgfplotsset|pgfkeys|usetikzlibrary|usepgfplotslibrary"
                     r"|definecolor|colorlet|pgfmathsetmacro|(?:re)?newcommand\*?|def)(?![A-Za-z])")


def settings_outside_figures(text, figpat):
    """Settings written in a chapter outside the figures (\\tikzset{...}, \\definecolor..., \\newcommand...),
    with their arguments: they can change how later figures look."""
    rest = figpat.sub("", text)
    out = []
    for m in SETTING.finditer(rest):
        i, n = m.end(), len(rest)
        while i < n:
            c = rest[i]
            if c in " \t*=":
                i += 1
            elif c in "{[":
                close, depth, j = "}" if c == "{" else "]", 0, i
                while j < n:
                    if rest[j] == c:
                        depth += 1
                    elif rest[j] == close:
                        depth -= 1
                        if depth == 0:
                            break
                    j += 1
                i = j + 1
            elif c == "\\":
                mm = re.match(r"\\[A-Za-z@]+", rest[i:])
                i += len(mm.group(0)) if mm else 2
            elif c == "#" and i + 1 < n:
                i += 2
            else:
                break
        out.append(rest[m.start():i])
    return out


def figure_cache(figs):
    """Compiled figures are kept in .azulejo-cache/figs/ between builds, under a key made of the figure's
    code and of everything that can change its look (preamble, config.tex, macros, the template's LaTeX
    files, Images/, the \\tikzset of the chapters). A figure whose key is in the cache is not compiled again.
    Returns {figure name: key}."""
    import hashlib
    base = hashlib.sha256(b"azulejo-figs-1")
    # the same files that are copied into the figures document (any .tex a figure may \\input, .bib, .sty...)
    files = sorted(f for f in ROOT.glob("*") if f.is_file() and f.suffix in (".tex", ".bib", ".sty", ".cls", ".ist")
                   and f.name != "main.tex")
    files += sorted(f for f in MODELO.rglob("*") if f.is_file() and HTML not in f.parents and f.suffix != ".pyc")
    files += sorted(f for f in (ROOT / "Images").rglob("*") if f.is_file()) if (ROOT / "Images").is_dir() else []
    for f in files:
        if f.is_file():
            base.update(str(f.relative_to(ROOT)).encode() + b"\0" + f.read_bytes() + b"\0")
    base.update("\n".join(FIG_SETUP).encode())
    base.update(figs.encode())   # the preamble of the figures document
    # a figure that shows a number of the book (\\ref, \\cite, a counter) changes when the text around it changes:
    # it is always compiled again
    depende = re.compile(r"\\(?:ref|eqref|pageref|autoref|cref|Cref|nameref|cite\w*|the[A-Za-z]+|arabic|roman|Roman|alph|value)\b")
    return {fig: hashlib.sha256(base.digest() + code.encode()).hexdigest()[:24]
            for fig, code in FIG_SRC.items() if not depende.search(code)}


def process_chapter(name, counter):
    """Returns (text_for_figs, text_for_web) with the figures numbered."""
    text = strip_comments((ROOT / (name + ".tex")).read_text(encoding="utf-8"))
    # code shown in the text (verbatim, \verb) is skipped: a tikzpicture there is an example, not a figure
    pat = re.compile(r"(\\begin\{verbatim\}.*?\\end\{verbatim\}|\\verb(.).*?\2)"
                     r"|\\begin\{tikzpicture\}.*?\\end\{tikzpicture\}", re.S)
    figs_parts, web_parts, pos = [], [], 0
    for m in pat.finditer(text):
        if m.group(1):
            continue
        counter[0] += 1
        fig = f"fig{counter[0]:03d}"
        figs_parts.append(text[pos:m.start()])
        figs_parts.append(f"\\tikzsetnextfilename{{{fig}}}" + m.group(0))
        FIG_SRC[fig] = m.group(0)
        web_parts.append(text[pos:m.start()])
        web_parts.append(f"\\htmlfig{{{fig}}}")
        pos = m.end()
    figs_parts.append(text[pos:])
    web_parts.append(text[pos:])
    FIG_SETUP.extend(settings_outside_figures(text, pat))
    # Blank lines inside \tikzset{...} break externalization.
    figs = map_blocks("".join(figs_parts), "tikzset",
                      lambda b: re.sub(r"\n[ \t]*(?=\n)", "", b))
    web = "".join(web_parts)
    # \tikzset and the like only matter for the figures; LaTeXML does not need them.
    web = map_blocks(web, "tikzset", lambda b: "")
    web = drop_commands(web)
    web = re.sub(r"\\usetikzlibrary\{[^}]*\}", "", web)
    # \includegraphics[scale=s]{Images/x.pdf}: the size comes from the PDF; for LaTeXML (which gets the SVG and cannot
    # always measure it) the scale becomes an explicit width in pt, the same as in the PDF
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
        LARG_IMG[m.group(2)] = float(esc.group(1)) * larg
        return "\\includegraphics[width=%.1fpt]{%s.pdf}" % (LARG_IMG[m.group(2)], m.group(2))
    web = re.sub(r"\\includegraphics\[([^\]]*)\]\{(Images/[\w\-]+)\.pdf\}", _escala, web)
    # width=... as written (pt, cm, mm, in, or a fraction of \textwidth/\linewidth): kept for the website too,
    # because LaTeXML often cannot read the SVG and drops the size
    UN = {"pt": 1, "bp": 72.27 / 72, "cm": 28.4528, "mm": 2.84528, "in": 72.27, "\\textwidth": 335, "\\linewidth": 335}
    for m in re.finditer(r"\\includegraphics\[[^\]]*?width\s*=\s*([\d.]*)\s*(pt|bp|cm|mm|in|\\textwidth|\\linewidth)[^\]]*\]\{(Images/[\w\-]+)\.(?:pdf|svg)\}", web):
        LARG_IMG[m.group(3)] = float(m.group(1) or 1) * UN[m.group(2)]
    web = re.sub(r"(Images/[\w\-]+)\.pdf", r"\1.svg", web)
    return figs, web


@functools.lru_cache(maxsize=None)   # read once per build
def ler_config():
    """The book's choices: config.tex (and, if still present, the preamble of main.tex), without comments."""
    textos = [(ROOT / f).read_text(encoding="utf-8") for f in ("config.tex", "main.tex") if (ROOT / f).exists()]
    return strip_comments("\n".join(textos))


# defaults of azulejo.cls, used when config.tex does not set the option
PADROES_CAPA = {"coverpattern": "triangles", "chapterpattern": "triangles", "coverfigure": "none", "chapterendfigure": "none"}


def opcao_capa(nome):
    """\\coverpattern, \\coverfigure... as config.tex sets them, or the class default."""
    m = re.search(r"\\renewcommand\{\\" + nome + r"\}\{([^{}]*)\}", ler_config())
    return m.group(1).strip() if m else PADROES_CAPA[nome]


SITE_PADRAO = {
    "name": "", "short_name": "",     # name of the installable app (empty: the document title)
    "description": "",                # description of the installable app (empty: title and author)
    "sidebar_line": "",               # line under the author at the top of the sidebar (empty: \\supertitle of config.tex)
    "credits": "",                    # sentence after the © on the site cover (empty: the title)
    "license": "",                    # license of YOUR text: "CC BY-NC-SA 4.0", "CC BY-SA 4.0", "CC BY 4.0", "CC0 1.0",
                                      # or {"name": ..., "url": ...} (empty: no license shown, all rights reserved)
    "license_note": "",               # extra sentence after the license text
    "logo": "", "logo_alt": "",       # logo on the site cover, a path inside Images/ (empty: \\coverlogo of config.tex)
    "logo_height": "",                # height of the logo on the site cover, e.g. "1.5rem" (empty: the default)
    "theme_color": "",                # browser bar and installed app; empty: the book's main color
    "icon": "",                       # icon of the site and of the installable app: one square PDF or PNG, e.g. "Images/icon.pdf",
                                      # or "figure": the cover figure on white (the small tab icon keeps the initials)
                                      # (empty: up to 2 initials of the title, the second in the accent color; html/icons/ with all sizes wins over both)
    "icon_text": "",                  # the initials of that default icon, 1 or 2 characters (empty: from the title)
    "pdf": "",                        # file name of the PDF to download (empty: <repository name>.pdf); false: website only, no PDF
    "storage_prefix": "",             # prefix of the data saved in the browser (empty: from the repository name)
    "id": "",                         # name of the Drive file, of the exported backup and of the offline cache
                                      # (empty: the repository name). Books on the same domain (user.github.io/...)
                                      # share the browser's storage: each one needs its own prefix and id.
    "google_client_id": "",           # sync through Google Drive (empty: no sign-in button)
    "account": "sync",                # account button: "sync" (only with google_client_id) or "always"
    "correction_form": None,          # {"url": ".../formResponse", "fields": {"excerpt", "location", "suggestion", "contact"}} (empty: no "Suggest a correction")
    "privacy_page": "privacy.html",   # html/<this file> becomes the privacy page (missing file: no page and no link)
    "copy_latex": True,               # hold (or right-click) a formula to copy its LaTeX; false: off
    "copy_code": True,                # a "Copy" button on code blocks (verbatim); false: off
    "lecture_summary": True,          # "Lecture summary" (definitions and results) at the end of each lecture; false: off
                                      # (\\nosummary in one lecture turns it off there; appendices never have one)
    "showcase": False,                # true: the home page invites readers to try (or shuffle) the palettes, patterns and figures
                                      # of the reference appendix (\\colorpalettes etc.); meant for the template's example
}


@functools.lru_cache(maxsize=None)   # read once per build
def ler_site():
    """The book's html/site.json over the template defaults (keys starting with _ are comments)."""
    import json
    cfg = dict(SITE_PADRAO)
    arq = PROPRIO / "site.json"
    if arq.exists():
        try:
            dados = json.loads(arq.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            sys.exit(f"error: {arq.relative_to(ROOT)}, line {e.lineno}, column {e.colno}: {e.msg}. "
                     "Check commas and double quotes (a comma after the last item is not allowed).")
        cfg.update({k: v for k, v in dados.items() if not k.startswith("_")})
    t, sobre, _, autor = capa_textos()
    cfg["name"] = cfg["name"] or t
    cfg["short_name"] = cfg["short_name"] or cfg["name"]
    cfg["description"] = cfg["description"] or (f"{t} — {autor}" if autor else t)
    if not cfg["theme_color"]:
        main = cores_livro()[0]
        cfg["theme_color"] = "#0a2d6e" if main == PALETAS["azulejo"][0] else "#" + main.lower()
    # without storage_prefix/id: the repository name (GITHUB_REPOSITORY in the CI, otherwise the
    # book's folder), so two books made from the template never mix their readers' data
    repo = (os.environ.get("GITHUB_REPOSITORY", "").split("/")[-1] or ROOT.name).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", repo).strip("-")[:40] or "book"
    if cfg["pdf"] is not False:
        cfg["pdf"] = cfg["pdf"] or slug + ".pdf"
    # the same choices as the PDF, unless site.json says otherwise: one place to edit
    cfg["sidebar_line"] = cfg["sidebar_line"] or sobre
    if not cfg["logo"]:
        m = re.search(r"\\renewcommand\{\\coverlogo\}\{([^{}]*)\}", ler_config())
        lg = (m.group(1).strip() if m else "")
        if re.fullmatch(r"Images/[\w\-]+\.(pdf|svg|png|jpe?g)", lg, re.I):   # Images/*.pdf become .svg on the site
            cfg["logo"] = re.sub(r"\.pdf$", ".svg", lg, flags=re.I)
    cfg["id"] = cfg["id"] or slug
    cfg["storage_prefix"] = cfg["storage_prefix"] or (slug.replace("-", "")[:16] or "book")
    if not re.fullmatch(r"[a-z0-9]{1,16}", cfg["storage_prefix"] or ""):
        sys.exit("site.json: storage_prefix must contain only lowercase letters and digits (up to 16)")
    if not re.fullmatch(r"[a-z0-9-]{1,40}", cfg["id"] or ""):
        sys.exit("site.json: id must contain only lowercase letters, digits and hyphens")
    if not (cfg["privacy_page"] and re.fullmatch(r"[\w-]+\.html", cfg["privacy_page"]) and (PROPRIO / cfg["privacy_page"]).exists()):
        cfg["privacy_page"] = ""
    return cfg


def livro():
    """True with \\renewcommand{\\booktype}{book} in config.tex: chapters, not lectures."""
    m = re.search(r"\\renewcommand\{\\booktype\}\{(\w+)\}", ler_config())
    return bool(m and m.group(1) == "book")


def exercicio_palavra():
    """True with \\renewcommand{\\exerciselabel}{word} in config.tex: "Exercise 2.1." (default: only the number)."""
    m = re.search(r"\\renewcommand\{\\exerciselabel\}\{(\w+)\}", ler_config())
    return bool(m and m.group(1) == "word")


def rotulo_exercicio(site):
    """\\exerciselabel in config.tex: "number" (default) leaves only the number in the title of an exercise, as in the PDF."""
    if exercicio_palavra():
        return
    pat = re.compile(r'(<div id="Thmexercise[^"]*" class="ltx_theorem ltx_theorem_exerciseT">\s*<h3 class="ltx_title ltx_runin ltx_title_theorem">\s*'
                     r'<span class="ltx_tag ltx_tag_theorem"><span class="ltx_text ltx_font_bold">)[^<\d]*?(\d)')
    for f in sorted(site.glob("*.html")):
        h = f.read_text(encoding="utf-8")
        h2 = pat.sub(r"\1\2", h)
        if h2 != h:
            f.write_text(h2, encoding="utf-8")


def idioma_doc():
    """Code of the language chosen in config.tex (\\doclanguage{pt}); default en."""
    m = re.search(r"\\doclanguage\{([A-Za-z-]+)\}", ler_config())
    cod = m.group(1) if m else "en"
    if not (MODELO / "languages" / f"{cod}.tex").exists():
        sys.exit(f"language '{cod}' has no template/languages/{cod}.tex")
    return cod


def termos():
    """Document terms (\\termlecture etc.) read from template/languages/<language>.tex; config.tex may override some."""
    out = {}
    rx = r"\\(?:providecommand|newcommand|renewcommand)\{\\(term\w+|url\w+|\w+language)\}\{([^{}]*)\}"
    proprios = {m.group(1): m.group(2) for m in re.finditer(rx, ler_config())}   # config.tex comes first and wins
    for m in re.finditer(rx, strip_comments((MODELO / "languages" / f"{idioma_doc()}.tex").read_text(encoding="utf-8"))):
        out[m.group(1)] = m.group(2)
    if livro() and "termlecture" not in proprios:
        out["termlecture"] = out.get("termchapter", out.get("termlecture", ""))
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
    """Site text in the document language. The key is the English text (as in app.js);
    translations live in template/html/i18n/<language>.json; anything missing comes out in English."""
    cod = idioma_doc()
    r = s if cod == "en" else (_i18n(cod).get(s) or s)
    for k, x in v.items():
        r = r.replace("{" + k + "}", str(x))
    return r


def TT(s, **v):
    """T() inside a span that app.js translates again when the reader chose another interface language."""
    import json
    return f'<span data-t="{html.escape(s)}" data-a="{html.escape(json.dumps(v, ensure_ascii=False))}">{T(s, **v)}</span>'


def data_doc():
    return datetime.date.today().strftime(T('%Y-%m-%d'))


def versao_capa():
    """\\bookversion of config.tex: "date" (default), "none", or a text such as "2nd edition, 2026" (as plain text)."""
    m = re.search(r"\\renewcommand\{\\bookversion\}\{((?:[^{}]|\{[^{}]*\})*)\}", ler_config())
    v = m.group(1).strip() if m else "date"
    if v in ("date", "none"):
        return v
    v = re.sub(r"\\textsuperscript\{([ao])\}", lambda m: "ª" if m.group(1) == "a" else "º", v)   # 2\textsuperscript{a} → 2ª
    v = re.sub(r"\\[A-Za-z]+\*?\s*", "", v.replace("~", " ").replace("---", "—").replace("--", "–"))
    return re.sub(r"\s+", " ", v.replace("{", "").replace("}", "")).strip()


def capa_textos():
    """(title, supertitle, subtitle, author) from the COVER block of config.tex."""
    src = ler_config()
    def g(nome, padrao=""):
        m = re.search(r"\\renewcommand\{\\" + nome + r"\}\{((?:[^{}]|\{[^{}]*\})*)\}", src)
        return m.group(1).strip() if m else padrao
    return g("booktitle", "Title"), g("supertitle"), g("booksubtitle"), g("bookauthor")


def geogebra_cartoes(h):
    """\\geogebra{url}{text}: becomes a card with "Open here" (the applet only loads on tap,
    for privacy and to keep the page light) and "Open in GeoGebra" (external link)."""
    import html as _h
    rx = re.compile(r'<p class="ltx_p"><span class="ltx_text ltx_font_bold">GeoGebra:</span>\s*'
                    r'<a href="(https://www\.geogebra\.org/(?:m|material/show/id)/([A-Za-z0-9]+))"[^>]*>(.*?)</a></p>', re.S)
    def card(m):
        url, gid, txt = m.group(1), m.group(2), m.group(3)
        return (f'<div class="ggb" data-ggb="{gid}"><div class="ggb-topo"><span class="ggb-rot">GeoGebra</span>'
                f'<span class="ggb-tit">{txt}</span></div>'
                f'<div class="ggb-acoes"><button type="button" class="ggb-abrir">{T('Open here')}</button>'
                f'<a class="ggb-ext" href="{_h.escape(url)}" target="_blank" rel="noopener">{T('Open in GeoGebra')} ↗</a></div></div>')
    h = rx.sub(card, h)
    if "@coverfigures:" in h:
        nomes = ["hyperbolic", "torus", "moebius", "koch", "petersen", "fourier", "binomial", "lorenz",
                 "cayley", "riemann", "saddle", "pythagoras", "cone", "sierpinski", "commutative", "predatorprey",
                 "bst", "lissajous", "spacetime", "hilbert", "ulam", "trefoil", "pappus", "voronoi", "zsquared", "zeta", "skewlines", "golden"]
        grade = "".join(f'<button type="button" class="amostra" data-fig="{n}"><figure>'
                        f'{hiperbolico_svg() if n == "hyperbolic" else tikz_svg(MODELO / "figures" / f"{n}.tex")}'
                        f'<figcaption><code>{n}</code></figcaption></figure></button>' for n in nomes)
        h = re.sub(r'<p class="ltx_p"><span class="ltx_text ltx_font_bold">@coverfigures:</span></p>',
                   lambda m: f'<div class="figgrade">{grade}</div>', h)
    marca = lambda mac: f'<p class="ltx_p"><span class="ltx_text ltx_font_bold">@{mac}:</span></p>'
    if marca("colorpalettes") in h:
        import json as _json
        bot = []
        for n, (mc, ac) in PALETAS.items():
            barra = (f'<span class="pal-barra"><span style="background:color-mix(in srgb,#{mc} 6%,#fff)"><b style="color:#{mc}">Aa</b>'
                     f' <b style="color:#{ac}">1.1</b></span><span style="background:#{mc}"></span><span style="background:#{ac}"></span></span>')
            bot.append(f'<button type="button" class="amostra pal" data-pal="{n}" data-css="{_h.escape(css_de(mc, ac), quote=True)}">'
                       f'{barra}<code>{n}</code></button>')
        reset = f'<button type="button" class="pal-volta" hidden>{T("Back to the book's choices")}</button>'
        h = h.replace(marca("colorpalettes"), f'<div class="palgrade">{"".join(bot)}</div>{reset}')
    if marca("tilepatterns") in h:
        grade = "".join(f'<button type="button" class="amostra" data-lad="{n}"><figure>{ladrilho_svg(n)}'
                        f'<figcaption><code>{n}</code></figcaption></figure></button>'
                        for n in ("triangles", "hat", "penrose", "hexagons", "girih", "truchet", "cubes", "cairo", "portuguese", "copacabana"))
        h = h.replace(marca("tilepatterns"), f'<div class="figgrade ladgrade">{grade}</div>')
    if marca("templatepreview") in h:
        titulo = _h.escape(re.sub(r"\\[A-Za-z]+|[{}]", "", capa_textos()[0]).strip())
        fig = opcao_capa("coverfigure")
        fsvg = hiperbolico_svg() if fig == "hyperbolic" else (tikz_svg(MODELO / "figures" / f"{fig}.tex") if (MODELO / "figures" / f"{fig}.tex").exists() else "")
        previa = (f'<div class="capinha" aria-live="polite"><div class="capinha-lad">{ladrilho_svg()}</div>'
                  f'<p class="capinha-tit">{titulo}</p><div class="capinha-fig">{fsvg}</div><span class="capinha-linha"></span></div>')
        h = h.replace(marca("templatepreview"), previa)
    # lecture title as in the PDF: "Lecture 1" -> label and number in their own spans (the CSS puts the number big)
    h = re.sub(r'<span class="ltx_tag ltx_tag_chapter">([^<]*?)\s*(\d+)\s*</span>(.*?)</h1>',
               r'<span class="ltx_tag ltx_tag_chapter"><span class="cap-num">\2</span><span class="cap-rot">\1</span></span><span class="cap-tit">\3</span></h1>', h, count=1, flags=re.S)
    # \\begin{exercises}[n]: the marks become paragraphs of their own, siblings of the exercises between them;
    # the opening one becomes the box with n columns and the closing one closes it
    par = r'<div[^>]*class="ltx_para[^"]*"[^>]*>\s*<p class="ltx_p"><span class="ltx_text ltx_font_bold">{}</span></p>\s*</div>'
    h = re.sub(par.format(r'@cols(\d):'), r'<div class="ex-cols" style="--cols:\1">', h)
    h = re.sub(par.format('@endcols:'), '</div>', h)
    # \\nosummary: a hidden mark that turns off the lecture summary of this page
    h = re.sub(r'(?:<div class="ltx_para[^"]*"[^>]*>\s*)?<p class="ltx_p"><span class="ltx_text ltx_font_bold">@nosummary</span></p>(?:\s*</div>)?',
               '<span class="sem-resumo" hidden></span>', h)
    # \\link and \\video: the same card, with one button that opens the page
    rot_video = termos().get("termvideo", "Video")
    rx2 = re.compile(r'<p class="ltx_p"><span class="ltx_text ltx_font_bold">(@link|' + re.escape(rot_video) + r'):</span>\s*'
                     r'<a href="([^"]+)"[^>]*>(.*?)</a></p>', re.S)
    def card2(m):
        tipo, url, txt = m.group(1), _h.unescape(m.group(2)), m.group(3)
        if not re.match(r"https?://", url):
            sys.exit(f"ERROR: \\link and \\video take a web address starting with http:// or https:// (got {url[:80]!r})")
        video = tipo != "@link"
        rot = rot_video if video else re.sub(r"^www\.", "", re.sub(r"^[a-z]+://([^/]+).*$", r"\1", url))
        botao = T("Watch") if video else T("Open")
        yt = re.search(r"(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^#]*&)?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})", url)
        vm = re.search(r"vimeo\.com/(?:video/)?(\d+)", url)
        if video and (yt or vm):
            # YouTube/Vimeo: played on the page, but only when the reader asks (privacy, light page)
            fonte, vid, nome = ("yt", yt.group(1), "YouTube") if yt else ("vimeo", vm.group(1), "Vimeo")
            return (f'<div class="ggb lnk lnk-video" data-video="{fonte}:{vid}"><div class="ggb-topo"><span class="ggb-rot">{_h.escape(rot)}</span>'
                    f'<span class="ggb-tit">{txt}</span></div>'
                    f'<div class="ggb-acoes"><button type="button" class="ggb-abrir">{T("Play here")}</button>'
                    f'<a class="ggb-ext" href="{_h.escape(url)}" target="_blank" rel="noopener">{T("Open on")} {nome} ↗</a></div></div>')
        return (f'<div class="ggb lnk{" lnk-video" if video else ""}"><div class="ggb-topo"><span class="ggb-rot">{_h.escape(rot)}</span>'
                f'<span class="ggb-tit">{txt}</span></div>'
                f'<div class="ggb-acoes"><a class="ggb-abrir" href="{_h.escape(url)}" target="_blank" rel="noopener">{botao} ↗</a></div></div>')
    h = rx2.sub(card2, h)
    # \\colab: a notebook card, "Open in Colab" (+ "View on GitHub" for a notebook of the repository)
    rx3 = re.compile(r'<p class="ltx_p"><span class="ltx_text ltx_font_bold">@colab:</span>\s*<a href="([^"]+)"[^>]*>(.*?)</a></p>', re.S)
    def card3(m):
        alvo, txt = _h.unescape(m.group(1)), m.group(2)
        colab, gh = colab_urls(alvo)
        extra = f'<a class="ggb-ext" href="{_h.escape(gh)}" target="_blank" rel="noopener">{T("View on GitHub")} ↗</a>' if gh else ""
        return (f'<div class="ggb lnk lnk-colab"><div class="ggb-topo"><span class="ggb-rot">{_h.escape(termos().get("termnotebook", "Notebook"))}</span>'
                f'<span class="ggb-tit">{txt}</span></div>'
                f'<div class="ggb-acoes"><a class="ggb-abrir" href="{_h.escape(colab)}" target="_blank" rel="noopener">{T("Open in Colab")} ↗</a>{extra}</div></div>')
    return rx3.sub(card3, h)


def colab_urls(alvo):
    """(Colab link, GitHub page or None) for the argument of \\colab: a path in \\colabrepo, or a full address."""
    cfg = ler_config()
    m = re.search(r"\\colabrepo\{([^{}]*)\}", cfg); repo = m.group(1).strip() if m else ""
    m = re.search(r"\\colabbranch\{([^{}]*)\}", cfg); ramo = m.group(1).strip() if m else "main"
    if ":" in alvo and not re.match(r"https?://", alvo):
        sys.exit(f"ERROR: \\colab takes a notebook path or an address starting with https:// (got {alvo[:80]!r})")
    if "://" in alvo:
        g = re.match(r"https?://github\.com/([^/]+/[^/]+)/blob/(.+\.ipynb)$", alvo)
        if g:   # a notebook on GitHub: open it in Colab
            return f"https://colab.research.google.com/github/{g.group(1)}/blob/{g.group(2)}", alvo
        return alvo, None
    if not repo:
        print(f"  warning: \\colab{{{alvo}}} without \\colabrepo{{user/repository}} in config.tex")
    caminho = alvo.lstrip("/")
    return (f"https://colab.research.google.com/github/{repo}/blob/{ramo}/{caminho}",
            f"https://github.com/{repo}/blob/{ramo}/{caminho}")


def _fim_elemento(h, i):
    """Position right after the MathML element that starts at h[i] ('<tag ...>')."""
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
    """N_s' : <msubsup>N s ′</msubsup> becomes N_s followed by the prime (like f′), instead of the prime squeezed over the subscript."""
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
    """x², b², f⁻¹, (x−a)²: the browser raises the superscript according to the height of the base (tall letter, parenthesis),
    much more than TeX does. For a letter base or a group ending in ), ], |, ‖, the superscript goes on an empty base
    right after it: it always sits at the standard height, as in the PDF. Fractions, roots and sums are unchanged."""
    fechos = ")]|‖}"
    # leave roots alone: the radical bar is sized by the content height and would touch the superscript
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
    """∎ always at the right margin: at the end of the paragraph (automatic end of proof) and,
    with \\qedhere, level with the last line of the formula (moved out of the formula)."""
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
    # any ∎ left inside an inline formula: at least upright
    h = re.sub(r'<mo class="ltx_mathvariant_italic"([^>]*?) mathvariant="italic"([^>]*)>∎</mo>', r"<mo\1\2>∎</mo>", h)
    return h


def primes_sem_expoente(h):
    """<msup>BASE<mo>′</mo></msup> becomes <mrow>BASE<mo>′</mo></mrow> (the prime is already raised in the font).
    One replacement at a time, recomputing positions (there are msup with primes nested in others)."""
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
    """Title, author and preface. Title/subtitle/author come from the COVER block of config.tex."""
    f = arquivo_front()
    src = f.read_text(encoding="utf-8") if f else ""
    t, sobre, sub, author = capa_textos()
    title = T('{sobre}: {titulo}', sobre=sobre, titulo=t) if sobre else t
    clean = strip_comments(src)
    m = re.search(r"(\\chapter\*\{[^{}]*\}.*?)\\setcounter\{tocdepth\}", clean, re.S)   # the preface: the first \chapter*
    preface = m.group(1) if m else ""
    return title, sub, author, preface


def titulo_prefacio():
    m = re.match(r"\\chapter\*\{([^{}]*)\}", front_matter()[3])
    return m.group(1) if m else ""


def head_tema(cfg):
    """Script that applies theme/font before the first paint (keys with the site prefix), manifest and icons."""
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
    """Content security policy: only the site's scripts; Google (sign-in/Drive) and the form only if configured."""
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
            "frame-src 'self'" + (" https://accounts.google.com/gsi/" if g else "") + " https://www.geogebra.org https://www.youtube-nocookie.com https://player.vimeo.com; "
            "img-src 'self' data:" + (" https://*.googleusercontent.com" if g else "") + "; "
            "style-src 'self' 'unsafe-inline'" + (" https://accounts.google.com/gsi/style" if g else "") + "; "
            "font-src 'self'; object-src 'self'; base-uri 'self'; form-action 'none'\">")


_CC = {"CC BY-NC-SA 4.0": "by-nc-sa/4.0", "CC BY-SA 4.0": "by-sa/4.0", "CC BY 4.0": "by/4.0",
       "CC BY-NC 4.0": "by-nc/4.0", "CC BY-ND 4.0": "by-nd/4.0", "CC BY-NC-ND 4.0": "by-nc-nd/4.0"}


def licenca(cfg):
    """(name, url) of the book's license from site.json; ("", "") when none is given."""
    lic = cfg.get("license") or ""
    if isinstance(lic, dict):
        return str(lic.get("name", "")), str(lic.get("url", ""))
    if lic in _CC:
        if lic == "CC BY-NC-SA 4.0":   # the book's original license: link to the deed in the document language
            return lic, T('https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en')
        return lic, "https://creativecommons.org/licenses/" + _CC[lic] + "/deed.en"
    if lic == "CC0 1.0":
        return lic, "https://creativecommons.org/publicdomain/zero/1.0/deed.en"
    return str(lic), ""


def direitos(autor):
    nome, url = licenca(ler_site())
    lic = (T('license') + ' ' + (f'<a href="{html.escape(url)}">{html.escape(nome)}</a>' if url else html.escape(nome)) + ' · ') if nome else ""
    return ('<div class="direitos">© {ano} ' + html.escape(autor) + ' · ' + lic +
            '<a href="index.html#direitos">' + T('copyright') + '</a> · ' +
            T('made with <a href="https://github.com/jlambert33/azulejo">Azulejo</a>') + '</div>')


NOTACOES = []   # \defsymbol of every page: {f, id, s (MathML of the symbol), a (its LaTeX), m (meaning, HTML)}


def notacoes_da_pagina(h, arq):
    """\\defsymbol{symbol}{meaning} arrives as three bold marks around the formula and the meaning: each one becomes
    an empty anchor (the place where the symbol is introduced) and an entry of NOTACOES. A paragraph that held
    only marks is dropped, keeping the anchors."""
    import html as _html
    # LaTeXML puts the formula (and the marks of the next \\defsymbol) inside the bold of the marks: they are read
    # as text. Each match holds one </span> and one bold <span>, so what is left stays balanced.
    B = '<span class="ltx_text ltx_font_bold">'
    rx = re.compile(r"@symbol:(.*?)@meaning:(.*?)@end:", re.S)
    n = [0]
    def _um(m):
        n[0] += 1
        ident = f"not{n[0]}"
        mm = re.search(r"<math\b.*?</math>", m.group(1), re.S)
        s = mm.group(0) if mm else ""
        alt = _html.unescape(re.search(r'alttext="([^"]*)"', s).group(1)) if 'alttext="' in s else ""
        s = re.sub(r'\s(?:id|xref)="[^"]*"', "", s)
        s = re.sub(r'<annotation.*?</annotation>', "", s, flags=re.S)
        sig = re.sub(r"^\s*</span>", "", m.group(2))
        sig = re.sub(re.escape(B) + r"\s*$", "", sig).strip()
        sig = re.sub(r'\s(?:id|xref)="[^"]*"', "", sig)      # formulas in the meaning: no repeated ids elsewhere
        NOTACOES.append({"f": arq, "id": ident, "s": s, "a": alt, "m": sig})
        return f'<span id="{ident}" class="az-not"></span>'
    h = rx.sub(_um, h)
    if n[0]:
        h = re.sub(re.escape(B) + r'((?:<span id="not\d+" class="az-not"></span>)+)</span>', r"\1", h)
        h = re.sub(r'<div id="[^"]*" class="ltx_para">\s*<p class="ltx_p">\s*((?:<span id="not\d+" class="az-not"></span>\s*)+)</p>\s*</div>',
                   lambda m: m.group(1), h)
    return h


def pos_processar(site):
    """Document language, collapsible table of contents, primes in MathML and the site script (app.js)."""
    cfg, tm = ler_site(), termos()
    lang = tm.get("htmllanguage", "en")
    HEAD_TEMA = head_tema(cfg)
    CSP = csp(cfg, HEAD_TEMA)
    SOLTOS = apendices_soltos()
    DIREITOS = direitos(capa_textos()[3])
    for f in sorted(site.glob("*.html")):
        h = f.read_text(encoding="utf-8")
        h = h.replace('<html lang="en">', f'<html lang="{lang}">', 1)
        tipo = ("cap" if re.match(r"(Ch|A)\d", f.name) else "capx" if f.name.startswith("Chx") else "parte" if f.name.startswith("Pt")
                else "capa" if f.name == "index.html" else "outro")
        if "data-tipo=" not in h:
            h = h.replace(f'<html lang="{lang}">', f'<html lang="{lang}" data-tipo="{tipo}">', 1)
        h = re.sub(r' title="In [^"]*"', "", h)  # English link tooltips ("In …")
        if 'class="sumario"' not in h:
            h = re.sub(r'(<nav class="ltx_TOC">.*?</nav>)',
                       r'<details class="sumario"><summary>' + tm.get("termcontents", "Contents") + r'</summary>\1</details>', h, count=1, flags=re.S)
        h = re.sub(r'<a class="baixar-pdf"[^>]*>.*?</a>', "", h, flags=re.S)  # the PDF link stays on the cover only
        if f.name == "index.html" and '<nav class="ltx_page_navbar"><a ' not in h:   # the cover does not show the title in the sidebar
            h = h.replace('<nav class="ltx_page_navbar">', '<nav class="ltx_page_navbar"><a href="./" class="ltx_ref" rel="start" aria-hidden="true" tabindex="-1"></a>', 1)
        if f.name == "bib.html":  # "Cited by: p1" pointing at the \nocite itself does not help the reader
            def _cit(m):
                resto = re.sub(r'<a href="(?:Pt\d+\.html)?#p\d+"[^>]*>.*?</a>', "", m.group(2), flags=re.S)
                resto = re.sub(r"\s*,\s*(?=[,.]|$)|^\s*,\s*", "", resto.strip()).strip(" ,")
                return "" if not re.search(r"<a ", resto) else m.group(1) + resto + ".\n</span>"
            h = re.sub(r'(<span class="ltx_bibblock ltx_bib_cited">Cited by: )(.*?)\.\s*</span>', _cit, h, flags=re.S)
            # English labels of the LaTeXML bibliography style
            h = h.replace('ltx_bib_cited">Cited by: ', 'ltx_bib_cited">' + T('Cited by: '))
            h = h.replace('<span class="ltx_bibblock">External Links: ', '<span class="ltx_bibblock">')
            h = re.sub(r'(ltx_bib_edition">)(\d+) edition<', lambda m: m.group(1) + T('{n} ed.', n=m.group(2)) + "<", h)
            e_ = T(' and ')
            h = re.sub(r'(<span class="ltx_text ltx_bib_author">)(.*?)(</span>\s*<span class="ltx_text ltx_bib_(?:year|etal))',
                       lambda m: m.group(1) + re.sub(r",? and ", e_, m.group(2)) + m.group(3), h, flags=re.S)
        if f.name == "idx.html":  # "2nd item" → "item 2"
            h = re.sub(r">(\d+)(?:st|nd|rd|th) item<", lambda m: ">" + T('item {n}', n=m.group(1)) + "<", h)
        # bibliography and index in the menu of every page (LaTeXML only lists them in some chapters)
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
                if "ltx_tocentry_capa" not in novo:  # the cover (Home) at the top of the table of contents
                    ini = ('<li class="ltx_tocentry ltx_tocentry_capa ltx_ref_self"><span class="ltx_ref ltx_ref_self"><span class="ltx_text ltx_ref_title">' + T('Home') + '</span></span></li>'
                           if f.name == "index.html" else
                           '<li class="ltx_tocentry ltx_tocentry_capa"><a href="index.html" class="ltx_ref"><span class="ltx_text ltx_ref_title">' + T('Home') + '</span></a></li>')
                    novo = novo.replace('<ol class="ltx_toclist">', '<ol class="ltx_toclist">' + ini, 1)
                h = h.replace(toc, novo, 1)
        # f' in MathML: LaTeXML uses <msup> with the prime as a superscript, which floats loose;
        # the prime (U+2032) is already raised in the font, so it goes right next to the letter.
        # Applies to any base (letter, γ̃, (φ⁻¹), (v·w)): with a tall base the superscript rose too high.
        h = primes_sem_expoente(h)
        h = geogebra_cartoes(h)
        h = linha_apos_indice(h)
        # table of contents inside a part page: Bibliography, Index and the appendices are not chapters of the part
        _i = h.find('class="ltx_page_main"')
        if _i > 0:
            _fora = ["bib\\.html", "idx\\.html"] + ([re.escape(a) for a in re.findall(r'<link rel="appendix" href="([^"#]+)"', h)] if SOLTOS else [])
            h = h[:_i] + re.sub(r'<li class="ltx_tocentry[^"]*">\s*<a href="(?:' + "|".join(_fora) + r')"[^>]*>.*?</a>\s*(?:<ol.*?</ol>\s*)?</li>', "", h[_i:], flags=re.S)
        for _ in range(4):                       # superscript inside a base with a superscript: (… − b²)²
            h2 = expoentes_na_altura(expoentes_na_altura(h), "msub")
            if h2 == h:
                break
            h = h2
        h = qed_a_direita(h)
        # tilde: the ASCII "~" sits too high over tall letters (Ũ, T̃); the accent ˜ (U+02DC) sits evenly
        h = h.replace("<mo>~</mo></mover>", "<mo>\u02dc</mo></mover>")
        # italic letters lean right: an accent centered on the box ends up left of the top of the letter.
        # Shift (em) that puts the accent over the top of each letter, measured on the XCharter italics
        # (ascender letters such as b, d, h, k take the default).
        DESLOC = {"σ": 0.06, "γ": -0.01, "t": -0.04, "v": -0.02, "u": -0.06, "U": -0.02, "T": 0.03, "N": -0.05, "W": -0.02, "B": 0.06, "y": -0.07, "φ": 0.06, "I": 0.01, "S": 0.08, "x": 0.01, "R": 0.01, "A": 0.09, "κ": -0.03, "s": -0.02, "V": -0.04, "n": -0.05, "p": -0.02, "q": 0.03, "z": -0.03, "r": -0.01, "l": 0.02, "f": 0.06, "g": -0.03, "a": 0.04, "e": 0.04, "o": -0.0, "E": 0.04, "F": 0.02, "G": 0.11, "H": 0.03, "K": 0.0, "L": -0.1, "M": 0.02, "P": 0.05, "Q": 0.05, "X": -0.04, "Y": -0.04, "Z": 0.07, "C": 0.08, "D": -0.01, "J": 0.19, "O": 0.06, "α": 0.08, "β": 0.09, "δ": 0.1, "ε": 0.09, "ζ": 0.09, "η": 0.03, "θ": 0.07, "λ": -0.02, "μ": 0.05, "ξ": -0.0, "π": 0.01, "ρ": 0.07, "τ": -0.04, "χ": 0.04, "ψ": 0.09, "ω": 0.03}
        def _acento(m):
            d = DESLOC.get(m.group(2), 0.03)
            extra = ""
            if m.group(3) == "\u02dc":   # wider tilde, slightly higher, as in the PDF
                extra = f";transform:translateY(-.1em) scale(1.6,1.12);transform-origin:calc(50% + {d / 2:g}em) 100%"
            elif m.group(3) in "\u02d9\u00a8":   # \dot, \ddot: a little higher, they touched the letter
                extra = ";transform:translateY(-.14em)"
            lado = "left" if d >= 0 else "right"   # the padding widens the box: the accent moves by d/2
            return f'{m.group(1)}<mo style="padding-{lado}:{abs(d):g}em{extra}">{m.group(3)}</mo></mover>'
        h = re.sub(r'(<mover accent="true"><mi>([^<])</mi>)<mo>([\u02dc\u02d9\u00a8])</mo></mover>', _acento, h)
        # verbatim and \verb: LaTeXML turns ' and ` into curly quotes; code must keep the ASCII ones (to copy it)
        h = re.sub(r'(<(pre|code)\b[^>]*class="[^"]*ltx_verbatim[^"]*"[^>]*>)(.*?)(</\2>)',
                   lambda m: m.group(1) + m.group(3).replace("\u2019", "'").replace("\u2018", "`") + m.group(4), h, flags=re.S)
        # ∇ is a prefix of f (∇f), not a binary operator: no space around it
        h = re.sub(r'<mo(?: rspace="[^"]*")?>\u2207</mo>', '<mo lspace="0" rspace="0.05em">\u2207</mo>', h)
        # \mid is a relation in TeX (thick space on each side); LaTeXML writes it with no space
        h = re.sub(r'<mo\b[^>]*>\u2223</mo>', '<mo lspace="0.2778em" rspace="0.2778em">\u2223</mo>', h)
        # | and \| (also with \left \right, as in \abs and \norm) are ordinary symbols in TeX: no space around them
        h = re.sub(r'<mo( stretchy="false")?>([|\u2016])</mo>', r'<mo\1 lspace="0" rspace="0">\2</mo>', h)
        # (after the line above) determinants (vmatrix): a class on the matrix gives its entries room next to the bars (style.css)
        h = re.sub(r'(<mo lspace="0" rspace="0">[|\u2016]</mo>)<mtable(?![^>]*class=)', r'\1<mtable class="az-barras"', h)
        # align/gather: LaTeXML puts each row in its own <tbody>, and the CSS turns each <tbody> into a table,
        # so the columns (the "=" of align) did not line up. One <tbody> per table; the row keeps the id.
        def _uma_tbody(m):
            corpo = m.group(2)
            if corpo.count("<tbody") < 2:
                return m.group(0)
            corpo = re.sub(r'<tbody id="([^"]*)">(\s*)<tr\b', r'\2<tr id="\1"', corpo)
            corpo = re.sub(r"</?tbody>", "", corpo)
            return m.group(1) + "<tbody>" + corpo + "</tbody></table>"
        h = re.sub(r'(<table\b[^>]*\bltx_eqn_table\b[^>]*>)(.*?)</table>', _uma_tbody, h, flags=re.S)
        # \text{span}\{…\}: in the PDF the brace keeps a little room from the word; the STIX brace touches it
        h = h.replace('</mtext><mo>\u2062</mo><mrow><mo stretchy="false">{</mo>', '</mtext><mo lspace="0.08em">\u2062</mo><mrow><mo stretchy="false">{</mo>')
        # ± ∓ come from the text font (see style.css), whose glyphs have wide side bearings: pull them in
        h = re.sub(r'<mo((?: (?!style)[a-z]+="[^"]*")*)>([\u00b1\u2213])</mo>', r'<mo\1 style="margin:0 -.07em">\2</mo>', h)
        # fraction rule of exactly 1px: with the font's thickness (about 1.4px) the browser rounds some rules
        # to 1 pixel and others to 2, so fractions on the same page looked different
        h = h.replace("<mfrac>", '<mfrac linethickness="1px">')
        # "/" is an ordinary symbol in TeX (x^{2/3}, \pi/2): no space around it
        h = h.replace('<mo>/</mo>', '<mo lspace="0" rspace="0">/</mo>')
        # scripts, accents, arrows, \boxed, multline, \iff, \colon...: closer to what TeX prints
        h = ajusta_mathml(h)
        # punctuation glued to the inline formula: "… = 0." does not leave the period alone on the next line,
        # and "(" right before it is not left alone at the end of a line: "( z > 0 …"
        def _cola(m):
            return m.group(0) if not (m.group(1) or m.group(3)) else f'<span class="nobr">{m.group(1)}{m.group(2)}{m.group(3)}</span>'
        h = re.sub(r'([(\[]?)(<math\b[^>]*display="inline"[^>]*>(?:(?!</math>).)*</math>)((?:[)\]][.,;:]?)|[.,;:]|)', _cola, h, flags=re.S)
        h = re.sub(r'<div class="ltx_page_logo">.*?</div>',
                   lambda m: DIREITOS.format(ano=datetime.date.today().year), h, count=1, flags=re.S)
        h = re.sub(r"<script>(?:if \(matchMedia|\(function \(\) \{var wide).*?</script>", "", h, flags=re.S)
        h = re.sub(r'<script>try\{var d=document\.documentElement.*?</script><script src="app\.js" defer></script>', "", h, flags=re.S)
        h = h.replace("</head>", HEAD_TEMA + "</head>", 1)
        # figures without width/height in the HTML: read them from the SVG itself (figure sizing depends on it)
        def _dims(m):
            tagobj = m.group(0)
            arq = site / m.group(1)
            pedida = LARG_IMG.get(m.group(1)[:-4]) if m.group(1).startswith("Images/") else None   # width asked for in the LaTeX (pt)
            if pedida:
                tagobj = re.sub(r'\s(width|height)="[^"]*"', "", tagobj)
            elif re.search(r'\swidth="', tagobj) and re.search(r'\sheight="', tagobj):
                return tagobj
            try:
                cab = arq.read_text(encoding="utf-8", errors="replace")[:600]
                w = re.search(r'<svg[^>]*\swidth="([\d.]+)', cab); hh = re.search(r'<svg[^>]*\sheight="([\d.]+)', cab)
                if w and hh and pedida and m.group(1).startswith("Images/"):
                    k = pedida * 100 / 72.27 / float(w.group(1))   # in px at 100 dpi, like LaTeXML (converted back to pt below)
                    return tagobj[:-1] + f' width="{round(float(w.group(1)) * k)}" height="{round(float(hh.group(1)) * k)}">'
                if w and hh:
                    return tagobj[:-1] + f' width="{round(float(w.group(1)))}" height="{round(float(hh.group(1)))}">'
            except OSError:
                pass
            return tagobj
        h = re.sub(r'<object[^>]*\sdata="([^"]+\.svg)"[^>]*>', _dims, h)
        # figures from Images/ with an explicit width: LaTeXML converts pt to px at 100 dpi; convert back to pt (same unit as the TikZ ones)
        def _pt(m):
            t = m.group(0)
            return re.sub(r'\s(width|height)="([\d.]+)"', lambda k: f' {k.group(1)}="{round(float(k.group(2)) * 72.27 / 100)}"', t)
        h = re.sub(r'<object[^>]*\sdata="Images/[^"]+\.svg"[^>]*>', _pt, h)
        # landmarks: the text is the main region (target of the "Skip to content" link)
        h = h.replace('<div class="ltx_page_content">', '<div class="ltx_page_content" role="main" id="conteudo" tabindex="-1">', 1)
        # titles of theorems, proofs...: LaTeXML makes them <h6>; one level below the heading they sit under
        # (\paragraph titles too: LaTeXML makes them <h4> even right under a section)
        nivel, secao, pilha = 1, 1, []
        def _nivel(m):
            nonlocal nivel, secao
            if m.group(1):
                n = int(m.group(1))
                if "ltx_title_paragraph" in m.group(2) or "ltx_title_subparagraph" in m.group(2):
                    n = nivel = min(secao + 1, 6)
                elif n == 6 and "ltx_title_" in m.group(2):
                    n = min(nivel + 1, 6)
                else:
                    nivel = secao = n
                pilha.append(n)
                return f"<h{n}{m.group(2)}>"
            return f"</h{pilha.pop() if pilha else m.group(3)}>"
        h = re.sub(r"<h([1-6])(\b[^>]*)>|</h([1-6])>", _nivel, h)
        # figures (SVG in <object>): description for screen readers, from the caption when there is one
        def _fig_desc(m):
            blk = m.group(0)
            cap = re.search(r"<figcaption[^>]*>(.*?)</figcaption>", blk, re.S)
            if not cap:
                return blk
            t = re.sub(r'<math[^>]*alttext="([^"]*)".*?</math>', lambda x: " " + tex_texto(html.unescape(x.group(1))) + " ", cap.group(1), flags=re.S)
            t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()
            t = re.sub(r"\s+([.,;:])", r"\1", t)
            if not t:
                return blk
            return re.sub(r"<object(?![^>]*aria-label)", '<object role="img" aria-label="' + html.escape(t[:300], quote=True) + '"', blk)
        h = re.sub(r"<figure\b.*?</figure>", _fig_desc, h, flags=re.S)
        h = re.sub(r'<object(?![^>]*aria-label)([^>]*)>', r'<object role="img" aria-label="' + tm.get("termfigure", "Figure") + r'"\1>', h)
        h = notacoes_da_pagina(h, f.name)
        # security policy: only the site's scripts (and Google sign-in), connections only to Google Drive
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
    """LaTeX formula -> readable text (for search and excerpts)."""
    t = re.sub(r"\\mathbb\{([A-Z])\}", lambda m: {"R": "ℝ", "N": "ℕ", "Z": "ℤ", "Q": "ℚ", "C": "ℂ"}.get(m.group(1), m.group(1)), t)
    t = re.sub(r"\\(?:operatorname|mathrm|mathcal|mathbb|mathbf|mathbfit|text|left|right|big|Big|bigl|bigr|displaystyle)\b", "", t)
    t = t.replace("\\prime", "\u2032")
    for _ in range(2):   # a^{2} -> a^2, so that the \frac below finds no inner braces
        t = re.sub(r"([\^_])\{([^{}]*)\}", lambda m: m.group(1) + (m.group(2) if len(m.group(2)) <= 1 or re.fullmatch(r"\\?\w+|\u2032+|\(\w+\)", m.group(2)) else "(" + m.group(2) + ")"), t)
    par = lambda x: x if len(x) <= 1 or re.fullmatch(r"\\?\w+", x) else "(" + x + ")"
    for _ in range(3):   # \frac{a}{b} -> a/b and \sqrt{x} -> √x (a few levels of nesting)
        t = re.sub(r"\\sqrt\s*\{([^{}]*)\}", lambda m: "√" + par(m.group(1)), t)
        t = re.sub(r"\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", lambda m: par(m.group(1)) + "/" + par(m.group(2)), t)
    t = re.sub(r"\\[dt]?frac\s*(\w)\s*(\w)", r"\1/\2", t)
    t = re.sub(r"\\(?:qed|qedhere|blacksquare|square)\b", "", t)
    t = re.sub(r"\\(?:tilde|widetilde|hat|widehat|bar|overline|vec|dot|ddot|check|breve|acute|grave|underline)\b", "", t)
    t = re.sub(r"\\d?frac", "", t).replace("\\prime", "\u2032").replace("\\,", " ").replace("\\;", " ").replace("\\ ", " ")
    t = re.sub(r"\\([A-Za-z]+)", lambda m: _TEX.get(m.group(1), m.group(1)), t)
    t = re.sub("\\^(\u2032+)", r"\1", t)   # γ^′ -> γ′
    t = re.sub(r"\^([0-9n])(?![0-9])", lambda m: "⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ"["0123456789n".index(m.group(1))], t)   # x^2 -> x²
    return re.sub(r"[{}\\]", "", t)


def sem_camadas(h):
    """Removes hints and answers (ltx_theorem_dicaT / respostaT blocks) — they are left out of search and the indexes."""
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
    """site/busca.json: one record per section (title, context, text without tags; formulas become LaTeX)."""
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
    print(f"busca.json: {len(regs)} sections")


def gerar_resultados(site):
    """site/resultados.json: definitions, theorems, examples etc. (label, name, excerpt and defined terms)."""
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
    # capitulos.json: table-of-contents order, title and number of exercises (for the progress panel)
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
    # repeated titles (e.g. two "Supplementary exercises") get the part name to tell them apart
    for c in caps:
        if c["f"].startswith("Chx") and parte.get(c["f"]) and sum(1 for d in caps if d["t"] == c["t"]) > 1:
            c["t"] = parte[c["f"]] + " · " + c["t"]
    (site / "capitulos.json").write_text(json.dumps(caps, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    notacoes_no_site(site, regs, caps)
    print(f"resultados.json: {len(regs)} items; capitulos.json: {len(caps)}")


def notacoes_no_site(site, regs, caps):
    """The symbols of \\defsymbol: entries of type "symbol" in resultados.json (search and browse by type),
    and the table of the page of \\printsymbols, in the order of the book."""
    import html as _html, json
    if not NOTACOES:
        return
    pos = {c["f"]: i for i, c in enumerate(caps)}
    tit = {c["f"]: c["t"] for c in caps}
    itens = sorted(NOTACOES, key=lambda e: (pos.get(e["f"], 999), int(e["id"][3:])))
    for e in itens:
        txt = re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", "", e["m"])).replace("\u2062", "").replace("\u2061", "")).strip()
        nomes = re.sub(r"[{}_^\\]+", " ", re.sub(r"\\([A-Za-z]+)", r" \1 ", e["a"])).split()   # \kappa_{g} → kappa g
        uni = re.sub(r"\s+", "", _html.unescape(re.sub(r"<[^>]+>", "", e["s"])))                # κg
        regs.append({"id": e["id"], "f": e["f"], "tp": "symbol", "r": "", "n": "", "x": txt, "s": e["s"],
                     "k": [txt, " ".join(nomes), uni, e["a"]], "c": tit.get(e["f"], "")})
    (site / "resultados.json").write_text(json.dumps(regs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    marca = '<p class="ltx_p"><span class="ltx_text ltx_font_bold">@symbollist:</span></p>'
    for f in site.glob("*.html"):
        h = f.read_text(encoding="utf-8")
        if marca not in h:
            continue
        linhas = "".join(f'<tr><td class="nt-s">{e["s"]}</td><td class="nt-m">{e["m"]}</td>'
                         f'<td class="nt-p"><a href="{e["f"]}#{e["id"]}" class="ltx_ref">{_html.escape(tit.get(e["f"], ""))}</a></td></tr>'
                         for e in itens)
        h = h.replace(marca, f'<table class="notacoes"><tbody>{linhas}</tbody></table>')
        f.write_text(h, encoding="utf-8")
    print(f"symbols: {len(itens)}")


def gerar_indice(site):
    """site/indice.json: index entries (full phrase and references) for the look-up-by-selection feature."""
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
    print(f"indice.json: {len(p.out)} entries")


def _slug(t, maxi=40):
    import unicodedata
    t = unicodedata.normalize("NFD", t).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    if len(t) > maxi:
        t = t[:maxi + 1].rsplit("-", 1)[0]
    # words a page name should not end with ("-de", "-of"...): \urlstopwords in the language file
    tm = termos()
    soltas = {w.strip() for w in tm.get("urlstopwords", "").split(",") if w.strip()}
    while "-" in t and t.rsplit("-", 1)[1] in soltas:
        t = t.rsplit("-", 1)[0]
    return t or tm.get("urlpage", "page")


def renomear(site):
    """Gives pages fixed names taken from their titles (plane-curves-and-signed-curvature.html
    instead of Ch3.html). This way, adding or removing a chapter does not change the address of the others,
    and the readers' marks (done, highlights, bookmarks) stay in the right place.
    The old addresses in html/renamed.json (frozen) become redirect pages."""
    import html as _html, json
    caps = {c["f"]: c["t"] for c in json.loads((site / "capitulos.json").read_text(encoding="utf-8"))}
    def titulo(f):
        h = (site / f).read_text(encoding="utf-8")
        m = re.search(r'<h1 class="ltx_title[^"]*">(.*?)</h1>', h, re.S)
        t = re.sub(r'<span class="cap-(?:num|rot)">.*?</span>', " ", m.group(1)) if m else f   # lecture label and number
        t = re.sub(r'<span class="ltx_tag[^"]*">.*?</span>', " ", t, flags=re.S) if m else f
        return re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()
    alvo = [f.name for f in site.glob("*.html") if re.match(r"(Ch\d+|Chx\d+|A\d+|Pt\d+)\.html$", f.name)]
    tm = termos()
    parte = _slug(tm.get("urlpart", "part")) + "-"
    base = {f: (parte if f.startswith("Pt") else "") + _slug(titulo(f)) for f in alvo}
    usados, novo = {}, {}
    for f in sorted(alvo, key=lambda x: (x[:2], int(re.sub(r"\D", "", x) or 0))):
        nome = base[f]
        # chapters with the same title (e.g. one "Exercises" chapter per part) get "<exercises>-<part title>"
        if list(base.values()).count(nome) > 1 and " · " in caps.get(f, ""):
            nome = _slug(tm.get("termexercises", "Exercises") + " "
                         + re.sub(r"^" + re.escape(tm.get("termpart", "Part")) + r" [IVXLC]+\s+", "", caps[f].split(" · ")[0]))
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
    # frozen map of the old names (from the first publication only): migration of marks and redirects
    cong = PROPRIO / "renamed.json"
    if not cong.exists():
        cong.write_text(json.dumps(novo, ensure_ascii=False, indent=1), encoding="utf-8")
    mapa = {k: v for k, v in json.loads(cong.read_text(encoding="utf-8")).items() if (site / v).exists() and not (site / k).exists()}
    (site / "renamed.json").write_text(json.dumps(mapa, ensure_ascii=False), encoding="utf-8")
    lang = termos().get("htmllanguage", "en")
    for velho, n in mapa.items():
        (site / velho).write_text(
            f'<!DOCTYPE html><html lang="{lang}"><head><meta charset="utf-8"><meta name="robots" content="noindex">'
            f'<meta http-equiv="refresh" content="0; url={n}"><title>{T('Page moved')}</title>'
            f'<script>location.replace("{n}" + location.hash)</script></head>'
            f'<body><p>{T('This page has moved:')} <a href="{n}">{n}</a>.</p></body></html>', encoding="utf-8")
    print(f"renamed: {len(novo)} pages")


def gerar_privacidade(site):
    """The privacy page, in the same layout as the other pages (toolbar, theme, table of contents, footer),
    built from the text in html/<privacy_page>. It is left out of search and the indexes."""
    pagina = ler_site()["privacy_page"]
    if not pagina:
        return
    # the layout comes from a back-matter page (bibliography or index), or else from the first chapter
    modelo = next((f for f in ("bib.html", "idx.html") if (site / f).exists()), None) or \
        sorted(c["f"] for c in json.loads((site / "capitulos.json").read_text(encoding="utf-8")))[0]
    base = (site / modelo).read_text(encoding="utf-8")
    fonte = (PROPRIO / pagina).read_text(encoding="utf-8")
    corpo = re.search(r"<body>(.*)</body>", fonte, re.S).group(1)
    corpo = re.sub(r'<p><a href="index.html">[^<]*</a></p>\s*', "", corpo, count=1)        # the "back" link is replaced by the site toolbar
    corpo = re.sub(r"<h1>(.*?)</h1>", r'<h1 class="ltx_title ltx_title_document">\1</h1>', corpo, count=1)
    corpo = corpo.replace('class="sub"', 'class="priv-sub"')
    h = re.sub(r"<title>.*?</title>", "<title>" + T('Privacy policy') + " ‣ " + html.escape(front_matter()[0]) + "</title>", base, count=1, flags=re.S)
    h = re.sub(r'(<div class="ltx_page_content">).*(</div>\s*<footer)', lambda m: m.group(1) + '<article class="ltx_document privacidade">' + corpo + "</article>" + m.group(2), h, count=1, flags=re.S)
    h = re.sub(r'(<footer class="ltx_page_footer">)\s*<div class="ltx_align_center">.*?</div>', r"\1", h, count=1, flags=re.S)   # no previous/next
    # in the menu, the page the layout came from becomes a link again
    h = re.sub(r'<li class="ltx_tocentry ([^"]*?) ?ltx_ref_self"><span class="ltx_ref ltx_ref_self">(.*?)</span></li>',
               lambda m: f'<li class="ltx_tocentry {m.group(1)}"><a href="{modelo}" class="ltx_ref">{m.group(2)}</a></li>', h, count=1, flags=re.S)
    (site / pagina).write_text(h, encoding="utf-8")



def figura_capa():
    """Figure of the site cover, the same as \\coverfigure of config.tex: a figure of the template
    (template/figures/<name>.tex, drawn again in SVG), none, or an image file (shown if an .svg of the
    same name exists in the book)."""
    nome = opcao_capa("coverfigure")
    if nome in ("none", ""):
        return ""
    if nome == "hyperbolic":
        return hiperbolico_svg()
    tex = MODELO / "figures" / f"{nome}.tex"
    if re.fullmatch(r"[a-z]+", nome) and nome != "figures" and tex.exists():
        return tikz_svg(tex)
    svg = (ROOT / nome).with_suffix(".svg")
    if svg.exists():
        return f'<img class="capa-sup" src="{html.escape(svg.relative_to(ROOT).as_posix())}" alt="">'
    return ""


def _cor_svg(c):
    """maincolor!40 -> a CSS color that follows the palette and the theme (white is the page background)"""
    c = c.strip()
    if c == "white":
        return "var(--fb)"
    m = re.fullmatch(r"(maincolor|accentcolor)(?:!(\d+))?", c)
    if not m:
        return "none"
    v = "var(--fm)" if m.group(1) == "maincolor" else "var(--fa)"
    return v if not m.group(2) or m.group(2) == "100" else f"color-mix(in srgb, {v} {m.group(2)}%, var(--fb))"


def tikz_svg(arq):
    """A figure of the template (the small TikZ subset that make_covers.py and make_surfaces.py write) in SVG."""
    tex = arq.read_text(encoding="utf-8")
    num = r"(-?[\d.]+)"
    esc_ = float((re.search(r"\\begin\{tikzpicture\}\[[^\]]*scale=([\d.]+)", tex) or [0, 1])[1])
    k = 100 * esc_                                   # 1 TikZ unit -> k SVG units
    pt = 100 / 28.4528                               # 1 pt (line widths do not follow the TikZ scale)
    base = {}
    mb = re.search(r"\\begin\{tikzpicture\}\[([^\]]*)\]", tex)
    for opt in (mb.group(1).split(",") if mb else []):
        if "=" in opt:
            kk, vv = opt.split("=", 1); base[kk.strip()] = vv.strip()
    out = []; xs = []; ys = []
    for mm in re.finditer(r"\\(filldraw|fill|draw)\[([^\]]*)\]\s*(.*?);\s*$", tex, re.M):
        cmd, opts, corpo = mm.groups()
        o = dict(base); cor = None
        for opt in opts.split(","):
            opt = opt.strip()
            if "=" in opt:
                kk, vv = opt.split("=", 1); o[kk.strip()] = vv.strip()
            elif opt:
                cor = opt
        if cmd == "fill":
            o["fill"] = cor or o.get("fill"); stroke = None
        elif cmd == "draw":
            stroke = cor or o.get("draw"); o["fill"] = None
        else:
            stroke = o.get("draw")
        lw = float(re.sub(r"pt$", "", o.get("line width", ".4pt"))) * pt
        fill = _cor_svg(o["fill"]) if o.get("fill") else "none"
        st = f";stroke:{_cor_svg(stroke)};stroke-width:{lw:.2f}" if stroke else ""
        cap = o.get("line cap")
        if stroke and cap in ("butt", "round", "rect"):
            st += ";stroke-linecap:" + ("square" if cap == "rect" else cap)
        estilo = f' style="fill:{fill}{st}"'
        pts = [(float(x) * k, -float(y) * k) for x, y in re.findall(r"\(" + num + "," + num + r"\)", corpo)]
        if "rectangle" in corpo and len(pts) == 2:
            (ax, ay), (bx, by) = pts
            pts = [(ax, ay), (bx, ay), (bx, by), (ax, by)]; corpo += " cycle"
        mc = re.search(r"circle \(" + num + r"\)", corpo)
        if mc and pts:
            (x, y), r = pts[0], float(mc.group(1)) * k
            out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}"{estilo}/>'); xs += [x - r, x + r]; ys += [y - r, y + r]
            continue
        if len(pts) < 2:
            continue
        xs += [p[0] for p in pts]; ys += [p[1] for p in pts]
        tag = "polygon" if "cycle" in corpo else "polyline"
        out.append(f'<{tag} points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}"{estilo}/>')
    tam = {"\\tiny": 5, "\\scriptsize": 7, "\\footnotesize": 8, "\\small": 9, "\\large": 14.4, "\\Large": 17.3, "\\LARGE": 20.7, "\\huge": 24.9}
    for mm in re.finditer(r"\\node\[([^\]]*)\] at \(" + num + "," + num + r"\) \{(.*?)\};\s*$", tex, re.M):
        opts, x, y, txt = mm.groups()
        cor = next((o.strip() for o in opts.split(",") if o.strip() and "=" not in o), "maincolor")
        fnt = next((v.strip() for kk, v in (o.split("=", 1) for o in opts.split(",") if "=" in o) if kk.strip() == "font"), "")
        fs = next((tam[c] for c in re.findall(r"\\[A-Za-z]+", fnt) if c in tam), 10)
        mt = re.fullmatch(r"\$\\math(sf|it|rm)\{(.*?)\}\$", txt.strip())
        fam, letra = (mt.group(1), mt.group(2)) if mt else ("sf" if "\\sffamily" in fnt else "rm", txt.strip("$ "))
        fonte = ("font-family:sans-serif" if fam == "sf" else "font-family:serif" + (";font-style:italic" if fam == "it" else "")) + (";font-weight:700" if "\\bfseries" in fnt else "")
        out.append(f'<text x="{float(x) * k:.1f}" y="{-float(y) * k:.1f}" text-anchor="middle" dominant-baseline="central" '
                   f'style="fill:{_cor_svg(cor)};{fonte};font-size:{fs / 28.4528 * 100:.1f}px">{html.escape(letra)}</text>')
    mbb = re.search(r"\\useasboundingbox \(" + num + "," + num + r"\) rectangle \(" + num + "," + num + r"\)", tex)
    if mbb:
        x0, y0, x1, y1 = (float(v) * k for v in mbb.groups()); x0, x1, y0, y1 = x0, x1, -y1, -y0
    else:
        m_ = 2 * pt; x0, x1, y0, y1 = min(xs) - m_, max(xs) + m_, min(ys) - m_, max(ys) + m_
    return (f'<svg class="capa-sup capa-fig" viewBox="{x0:.0f} {y0:.0f} {x1 - x0:.0f} {y1 - y0:.0f}" aria-hidden="true" '
            f'stroke-linejoin="round" stroke-linecap="round">' + "".join(out) + "</svg>")

def hiperbolico_svg():
    """The hyperbolic tiling of the cover (template/figures/hyperbolic.tex) in SVG, colored by the CSS palette."""
    tex = (MODELO / "figures" / "hyperbolic.tex").read_text(encoding="utf-8")
    out = []
    for mm in re.finditer(r"\\fill(?:draw)?\[(?:fill=)?(maincolor|accentcolor)!(\d+)[^\]]*\] (.*?) -- cycle;", tex):
        cor, pct = mm.group(1), int(mm.group(2))
        pts = " ".join(f"{float(x)*100:.1f},{-float(y)*100:.1f}" for x, y in re.findall(r"\((-?[\d.]+),(-?[\d.]+)\)", mm.group(3)))
        cls = "a" if cor == "accentcolor" else ("e" if pct >= 50 else "c")
        out.append(f'<polygon class="{cls}" points="{pts}"/>')
    return ('<svg class="capa-sup capa-hip" viewBox="-102 -102 204 204" aria-hidden="true"><circle r="100" class="f"/>'
            + "".join(out) + '<circle r="100" class="b"/></svg>')

def ladrilho_svg(nome=None):
    """Cover strip with the same tiling as the PDF (\\coverpattern in config.tex, or the pattern named), read from
    template/figures/tiles-*.tex. The colors come from the CSS (--p-tit and --p-dest): they follow the palette and the theme."""
    if nome is None:
        nome = opcao_capa("coverpattern")
    arq = MODELO / "figures" / f"tiles-{nome}.tex" if nome else None
    if not arq or not arq.exists():
        return ""
    tex = arq.read_text(encoding="utf-8")
    cm = re.search(r"\\clip \(0,0\) rectangle \(([\d.]+),(-?[\d.]+)\)", tex)
    W, H = float(cm.group(1)), -float(cm.group(2))
    polis = []
    for mm in re.finditer(r"\\fill(?:draw)?\[(?:fill=)?(maincolor|fig@quente)!(\d+)[^\]]*\] (.*?) -- cycle;", tex):
        cor, pct, pts = mm.group(1), int(mm.group(2)), mm.group(3)
        xy = re.findall(r"\((-?[\d.]+),(-?[\d.]+)\)", pts)
        pontos = " ".join(f"{float(x)*10:.1f},{-float(y)*10:.1f}" for x, y in xy)
        cls = ' class="q"' if cor == "fig@quente" else ""
        polis.append(f'<polygon{cls} style="--o:{pct/100:.2f}" points="{pontos}"/>')
    # arcs drawn over the tiles (Truchet): white strokes
    import math
    for mm in re.finditer(r"\\draw\[white, line width=([\d.]+)pt[^\]]*\] \((-?[\d.]+),(-?[\d.]+)\) arc\[start angle=(-?\d+), end angle=(-?\d+), radius=([\d.]+)\];", tex):
        lw, x, y, a0, a1, r = (float(v) for v in mm.groups())
        cx, cy = x - r * math.cos(math.radians(a0)), y - r * math.sin(math.radians(a0))
        ex, ey = cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1))
        polis.append(f'<path class="a" stroke-width="{lw*0.353:.2f}" d="M{x*10:.1f},{-y*10:.1f} A{r*10:.1f},{r*10:.1f} 0 0 0 {ex*10:.1f},{-ey*10:.1f}"/>')
    # patterns with thin pieces (waves, petals, rings): no outline, which would eat them (the gaps are in the file)
    fino = ' data-fino=""' if nome in ("copacabana", "portuguese") else ""
    return (f'<svg class="capa-lad"{fino} viewBox="0 0 {W*10:.0f} {H*10:.0f}" preserveAspectRatio="xMidYMin meet" aria-hidden="true">'
            + "".join(polis) + "</svg>")


def gerar_capa(site):
    """Rewrites the top of index.html: cover card, statistics, parts, tips and copyright."""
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

    # parts and their chapters (read from the Pt*.html pages)
    partes = []
    for m in re.finditer(r'<a href="(Pt\d+\.html)"[^>]*><span class="ltx_text ltx_ref_title"><span class="ltx_tag ltx_tag_ref">([^<]*)</span>(.*?)</span></a>', h, re.S):
        arq, romano, nome = m.group(1), m.group(2).strip(), txt(m.group(3))
        pt = (site / arq).read_text(encoding="utf-8")
        capsp = []
        apx = re.findall(r'<link rel="appendix" href="([^"#]+)"', pt) if apendices_soltos() else []
        for c in re.finditer(r'<li class="ltx_tocentry ltx_tocentry_(?:chapter|appendix)">\s*<a href="([^"]+)"[^>]*><span class="ltx_text ltx_ref_title">(?:<span class="ltx_tag ltx_tag_ref">([^<]*)</span>)?(.*?)</span></a>', pt, re.S):
            if c.group(1).split("#")[0] not in apx:
                capsp.append((c.group(2).strip() if c.group(2) else "", txt(c.group(3))))
        if (arq, romano) not in [(p[0], p[1]) for p in partes]:
            partes.append((arq, romano, nome, capsp))
    cards = []
    for arq, romano, nome, capsp in partes:
        nums = [int(n) for n, _ in capsp if n.isdigit()]
        faixa = ((T('Chapters {a}–{b}', a=min(nums), b=max(nums)) if livro() else T('Lectures {a}–{b}', a=min(nums), b=max(nums))) if len(nums) > 1 else f"{tm['termlecture']} {nums[0]}") if nums else ""
        titulos = " · ".join(dict.fromkeys(t for n, t in capsp if (n or not nums) and t != pref))
        if len(titulos) > 110: titulos = titulos[:107].rsplit(" ", 1)[0] + "…"
        cards.append(f'<a class="parte-card" href="{arq}"><span class="parte-num">{esc(romano)}</span><span class="parte-corpo"><span class="parte-tit">{esc(nome)}</span>'
                     f'<span class="parte-faixa">{esc(faixa)}</span><span class="parte-desc">{esc(titulos)}</span></span></a>')
    extras_capa = ""
    apendices = []                               # appendices: cards of their own, after the bibliography
    paginas_apx = "".join(f.read_text(encoding="utf-8")[:4000] for f in sorted(site.glob("Ch*.html"))[:1] + sorted(site.glob("*.html"))[:3])
    for m in re.finditer(r'<link rel="appendix" href="([^"#]+)" title="([^"]*)"', paginas_apx if apendices_soltos() else ""):
        if m.group(1) not in [a[0] for a in apendices]:
            rotulo = _html.unescape(m.group(2)).split(" ‣ ")[0]
            mm = re.match(r"\S+ ([A-Z])\s+(.*)", rotulo)
            apendices.append((m.group(1), mm.group(1) if mm else "", mm.group(2) if mm else rotulo))
    simb = [(f.name, "α", tm.get("termsymbollist", "Symbols"), T('The notation, with links to where each symbol is defined.'))
            for f in sorted(site.glob("*.html")) if 'class="notacoes"' in f.read_text(encoding="utf-8")]
    for arq, rot, nome, desc in ([("bib.html", T('Ref'), tm["termbibliography"], T('Books and papers cited in the text.'))]
                                 + simb
                                 + [(a, l or "+", esc(n), "") for a, l, n in apendices]
                                 + [("idx.html", "A–Z", tm["termindex"], T('Terms in the text, with links to where they appear.'))]):
        if (site / arq).exists():
            extras_capa += (f'<a class="parte-card parte-pref" href="{arq}"><span class="parte-num">{rot}</span><span class="parte-corpo">'
                            f'<span class="parte-tit">{nome}</span><span class="parte-desc">{desc}</span></span></a>')
    data = data_doc()
    v = versao_capa()
    versao_html = ("" if v == "none" else f'<p class="capa-versao">{TT("Version of {data}", data=data)}</p>' if v == "date"
                   else f'<p class="capa-versao">{esc(v)}</p>')
    ano = datetime.date.today().year
    cfg = ler_site()
    pdf = f'<a class="btn btn-sec" href="{esc(cfg["pdf"])}" download>{T('Download the PDF')}</a>' if tem_pdf(site) else ""
    alt_logo = f' style="height:{esc(cfg["logo_height"])}"' if re.fullmatch(r"[\d.]+(rem|em|px)", cfg.get("logo_height") or "") else ""
    logo = f'<img class="capa-logo" src="{esc(cfg["logo"])}" alt="{esc(cfg["logo_alt"])}"{alt_logo}>\n' if cfg["logo"] else ""
    creditos = esc(cfg["credits"] or principal)
    nota_lic = " " + esc(cfg["license_note"]) if cfg["license_note"] else ""
    lic_nome, lic_url = licenca(cfg)
    if lic_nome == "CC BY-NC-SA 4.0":
        texto_lic = "<p>" + T('This work is licensed under the <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en">Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License (CC BY-NC-SA 4.0)</a>: it may be copied, adapted and shared for non-commercial purposes, with credit to the author and under the same license.') + nota_lic + "</p>"
    elif lic_nome:
        texto_lic = "<p>" + T('This work is licensed under {license}.', license=(f'<a href="{esc(lic_url)}">{esc(lic_nome)}</a>' if lic_url else esc(lic_nome))) + nota_lic + "</p>"
    else:
        texto_lic = "<p>" + nota_lic.strip() + "</p>" if nota_lic.strip() else ""
    priv = " " + T('See the <a href="{page}">privacy policy</a>.', page=cfg["privacy_page"]) if cfg["privacy_page"] else ""
    google = bool(cfg["google_client_id"])
    curva = ""
    lad = ladrilho_svg()
    # the site cover looks like the PDF's (white, with the pattern if there is one); only \\coverpattern{band}
    # keeps the dark card, its counterpart of the PDF's plain band
    html_capa = f"""<section class="capa-hero{'' if opcao_capa('coverpattern') == 'band' else ' pdf'}">{curva}{lad}
{logo}<p class="capa-eyebrow">{esc(eyebrow)}</p>
<h1 class="capa-titulo">{esc(principal)}</h1>
<p class="capa-sub">{esc(txt(sub).replace("--", "–")) if sub else ""}</p>
{figura_capa()}
<p class="capa-autor">{esc(author)}</p>
{versao_html}
<div class="capa-stats"><span><b>{n_cap}</b> {TT(('chapter' if n_cap == 1 else 'chapters') if livro() else ('lecture' if n_cap == 1 else 'lectures'))}</span><span><b>{n_def}</b> {TT('definition' if n_def == 1 else 'definitions')}</span><span><b>{n_teo}</b> {TT('theorem or proposition' if n_teo == 1 else 'theorems and propositions')}</span><span><b>{n_exem}</b> {TT('example' if n_exem == 1 else 'examples')}</span><span><b>{n_exer}</b> {TT('exercise' if n_exer == 1 else 'exercises')}</span></div>
<div class="capa-acoes"><a class="btn" href="Chx1.html">{TT('Start reading')}</a>{pdf}</div>
</section>
<div id="continuar-slot"></div>
<nav class="ltx_TOC capa-partes"><a class="parte-card parte-pref" href="Chx1.html"><span class="parte-num">★</span><span class="parte-corpo"><span class="parte-tit">{esc(pref)}</span><span class="parte-desc">{TT('Goals, prerequisites and how the material is organized.')}</span></span></a>
{chr(10).join(cards)}{extras_capa}</nav>
<section class="capa-dicas"><h2>{TT('How to use this site')}</h2><ul>
<li>{TT('<b>Tap a reference</b> such as “{ref}” to see the statement in a box, without leaving your place.', ref=tm["termlemma"] + " 13.1")}</li>
<li>{TT('<b>Select a passage</b> to look up the definition, highlight it or add a note.')}</li>
<li>{TT('Mark exercises as <b>Done</b> or <b>Question</b>; the <b>book</b> button at the top shows your study and opens a study session.')}</li>
<li>{TT('Under the <b>gear</b>: font size and typeface, light, sepia or dark theme, and the <b>full help</b>.')}{(" " + T('With the <b>account</b> button, sign in with Google to have your highlights and progress on all your devices.')) if google else ""}</li>
</ul></section>
<div class="capa-direitos" id="direitos"><h2>{TT('Copyright')}</h2>
<p>© {ano} {esc(author)}. {creditos}</p>
{texto_lic}
<p>{TT('The PDF is based on the <a href="https://www.latextemplates.com/template/legrand-orange-book">Legrand Orange Book</a> template by Mathias Legrand (adapted by Goro Akechi), licensed under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en">CC BY-NC-SA 4.0</a>; this HTML version adapts the same template for reading on the web.') if tem_pdf(site) else TT('The look of this site adapts the <a href="https://www.latextemplates.com/template/legrand-orange-book">Legrand Orange Book</a> template by Mathias Legrand (adapted by Goro Akechi), licensed under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.en">CC BY-NC-SA 4.0</a>.')}</p>
<p>{TT('<a href="https://github.com/jlambert33/azulejo">Azulejo</a> template: adapted by hand by Jordan Lambert and extended to the web with Claude (Anthropic).')}</p>
<p>{TT('Highlights, notes and progress are stored in your browser.') if not google else T('Highlights, notes and progress are stored in your browser; syncing with Google Drive is optional.')}{priv}</p>
<p class="capa-nota">{TT('Last updated: {data}. Web version generated automatically from the LaTeX source with <a href="https://dlmf.nist.gov/LaTeXML/">LaTeXML</a>.', data=data)}</p></div>
"""
    h = re.sub(r'<h1 class="ltx_title ltx_title_document".*?</nav>', lambda m: html_capa, h, count=1, flags=re.S)
    f.write_text(h, encoding="utf-8")



def sumario_completo(site):
    """Puts the full table of contents (parts → lectures → sections) on every page. LaTeXML only expands the current
    part and lecture; here we merge what each page knows and redraw the tree. app.js adds the expand/collapse arrows."""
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
        return pag   # ltx_ref_self: the page itself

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

    # appendices are not inside the last part (LaTeXML has no way to close a part): top level, after the bibliography
    apendices = []
    for h, _ in (paginas.values() if apendices_soltos() else []):
        for a in re.findall(r'<link rel="appendix" href="([^"#]+)"', h):
            if a not in apendices: apendices.append(a)
    if apendices:
        raiz_ordem = [(tp, href) for tp, href in raiz_ordem if href not in apendices]
        pos = next((i + 1 for i, (tp, _) in enumerate(raiz_ordem) if tp == "bibliography"),
                   next((i for i, (tp, _) in enumerate(raiz_ordem) if tp == "index"), len(raiz_ordem)))
        raiz_ordem[pos:pos] = [("chapter", a) for a in apendices]
    # the list of symbols (\printsymbols, after the bibliography in main.tex) is not inside the last part either
    simbolos = sorted(f.name for f in site.glob("*.html") if 'class="notacoes"' in f.read_text(encoding="utf-8"))
    if simbolos:
        raiz_ordem = [(tp, href) for tp, href in raiz_ordem if href not in simbolos]
        pos = next((i + 1 for i, (tp, _) in enumerate(raiz_ordem) if tp == "bibliography"),
                   next((i for i, (tp, h) in enumerate(raiz_ordem) if h in apendices or tp == "index"), len(raiz_ordem)))
        raiz_ordem[pos:pos] = [("chapter", s) for s in simbolos]
    # what is already at the top level (Bibliography, Index, appendices, symbols) is not repeated inside the last part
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
        resto = h[m.end():]
        for s in simbolos:   # nor in the chapter list of the part page
            resto = re.sub(r'<li class="ltx_tocentry[^"]*">\s*<a href="' + re.escape(s) + r'"[^>]*>.*?</a>\s*</li>', "", resto, flags=re.S)
        (site / nome).write_text(h[:m.start()] + novo + resto, encoding="utf-8")
    # the browser title of the back pages (bibliography, appendices, index) does not name the last part
    rotulos = []
    for f in site.glob("*.html"):
        mt = re.search(r"<title>([^<‣]*?) ‣ ", f.read_text(encoding="utf-8"))
        if mt and re.search(r'<li class="ltx_tocentry ltx_tocentry_part ltx_ref_self"', f.read_text(encoding="utf-8")):
            rotulos.append(mt.group(1).strip())
    for nome in ["bib.html", "idx.html"] + apendices + simbolos:
        f = site / nome
        if rotulos and f.exists():
            h = f.read_text(encoding="utf-8")
            h2 = re.sub(r"<title>[^<]*</title>", lambda m: re.sub(r" ‣ (?:" + "|".join(map(re.escape, rotulos)) + r")(?= ‣ )", "", m.group(0)), h, count=1)
            if h2 != h: f.write_text(h2, encoding="utf-8")
    print(f"full table of contents: {len(filhos_parte)} parts, {len(secoes)} lectures with sections, {len(paginas)} pages")


def titulos_aba(site):
    """Browser tab titles, as LaTeXML writes them, run words together: "Lecture 2 How to Use ‣ Notes: Title Subtitle".
    They become "Lecture 2: How to Use ‣ Notes: Title" (the subtitle is left out: the title is long enough)."""
    titulo, sub, _, _ = front_matter()
    tm = termos()
    rotulos = [tm.get(k) for k in ("termlecture", "termchapter", "termpart", "termappendix") if tm.get(k)]
    num = re.compile(r"^((?:" + "|".join(map(re.escape, rotulos)) + r") [0-9IVXLCA-Z]+) (?!‣)(.+)$") if rotulos else None
    for f in site.glob("*.html"):
        h = f.read_text(encoding="utf-8")
        m = re.search(r"<title>([^<]*)</title>", h)
        if not m:
            continue
        partes = [p.strip() for p in html.unescape(m.group(1)).split(" ‣ ")]
        if sub:
            partes = [titulo if p == f"{titulo} {sub}" else p for p in partes]
        if num:
            partes = [num.sub(r"\1: \2", p) for p in partes]
        novo = "<title>" + html.escape(" ‣ ".join(partes), quote=False) + "</title>"
        if novo != m.group(0):
            f.write_text(h[:m.start()] + novo + h[m.end():], encoding="utf-8")


def gerar_pwa(site):
    """Installable app: manifest, icons, service worker (offline reading) and the file list for "Download everything"."""
    import hashlib, json
    cfg = ler_site()
    shutil.copytree(HTML / "icons", site / "icons", dirs_exist_ok=True)   # fallback if the icons cannot be made
    if (PROPRIO / "icons").is_dir():          # the book's own icons, every size, replace everything
        shutil.copytree(PROPRIO / "icons", site / "icons", dirs_exist_ok=True)
    else:
        gerar_icones(site / "icons", cfg)
    manifesto = {
        "name": cfg["name"], "short_name": cfg["short_name"],
        "description": cfg["description"],
        "lang": termos().get("htmllanguage", "en"), "start_url": "./", "scope": "./", "display": "standalone",
        "background_color": "#ffffff", "theme_color": cfg["theme_color"],
        "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                  {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
                  {"src": "icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}
    (site / "manifest.webmanifest").write_text(json.dumps(manifesto, ensure_ascii=False, indent=1), encoding="utf-8")
    # the pages ask for style.css and app.js with the version in the address: a browser that still holds the
    # previous ones in its HTTP cache (GitHub Pages: 10 minutes) does not mix them with the new pages
    hv = hashlib.sha256((site / "style.css").read_bytes() + (site / "app.js").read_bytes()).hexdigest()[:10]
    for pg in site.glob("*.html"):
        t = pg.read_text(encoding="utf-8")
        t2 = t.replace('href="style.css"', f'href="style.css?v={hv}"').replace('src="app.js"', f'src="app.js?v={hv}"')
        if t2 != t:
            pg.write_text(t2, encoding="utf-8")
    fora = {"sw.js", "offline.json", "versao.json", cfg["pdf"]}
    arqs = sorted(str(f.relative_to(site)).replace("\\", "/") for f in site.rglob("*")
                  if f.is_file() and f.name not in fora and not f.name.startswith("."))
    (site / "offline.json").write_text(json.dumps(arqs, ensure_ascii=False), encoding="utf-8")
    h = hashlib.sha256()
    for a in arqs: h.update(a.encode()); h.update((site / a).read_bytes())
    (site / "sw.js").write_text((HTML / "sw.js").read_text(encoding="utf-8").replace("__VERSAO__", h.hexdigest()[:12]).replace("__ID__", cfg["id"]), encoding="utf-8")
    # published version: the app compares it with the downloaded offline copy and tells the reader when there is new content
    (site / "versao.json").write_text(json.dumps({"v": h.hexdigest()[:12]}), encoding="utf-8")

CSS_LABELS = {"--t-prev": "Previous", "--t-next": "Next", "--t-done": "Done", "--t-question": "Question",
              "--t-has-question": "Has a question"}   # labels drawn by style.css (app.js swaps them for the reader's language)


# ready-made palettes of \\colorpalette{...} (the same as in azulejo.cls): main color (titles, ~30%) and accent (~10%)
PALETAS = {"azulejo": ("0B2A5B", "C2410C"), "forest": ("1B4332", "B45309"), "graphite": ("2B2D42", "C1121F"),
           "wine": ("5B1A32", "0F766E"), "petrol": ("0E4D64", "94600B"), "plum": ("3B1F5C", "0E7490"),
           "ink": ("1C1917", "A16207"), "terracotta": ("7C2D12", "0369A1")}


def cor_config(nome, padrao):
    """Color \\definecolor{<nome>}{HTML|RGB}{...} of config.tex as RRGGBB; else the one of \\colorpalette{...}; else padrao."""
    m = re.search(r"\\definecolor\{" + nome + r"\}\{(HTML|RGB)\}\{([^}]*)\}", ler_config())
    if not m:
        pal = re.search(r"\\colorpalette\{\s*([A-Za-z]+)\s*\}", ler_config())
        if pal and pal.group(1) in PALETAS and nome in ("maincolor", "accentcolor"):
            return PALETAS[pal.group(1)][nome == "accentcolor"]
        return padrao
    if m.group(1) == "HTML":
        return m.group(2).strip().upper()
    return "".join("%02X" % int(x) for x in m.group(2).split(","))


def _rgb(h):
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def _hex(c):
    return "#%02x%02x%02x" % tuple(max(0, min(255, round(v))) for v in c)


def _mistura(a, b, t):
    """a mixed with b: t = 0 gives a, t = 1 gives b (colors RRGGBB or [r, g, b])."""
    a = _rgb(a) if isinstance(a, str) else a
    b = _rgb(b) if isinstance(b, str) else b
    return [x + (y - x) * t for x, y in zip(a, b)]


def _contraste(a, b):
    def lum(c):
        c = [v / 255 for v in c]
        c = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]
        return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
    l1, l2 = sorted((lum(a), lum(b)), reverse=True)
    return (l1 + .05) / (l2 + .05)


def _clareia(cor, fundo, minimo):
    """cor made lighter, same hue and still colorful, just enough to reach the contrast minimo on fundo (dark theme)."""
    import colorsys
    h, l, s = colorsys.rgb_to_hls(*[v / 255 for v in _rgb(cor)])
    s = max(s, .55)
    for i in range(101):
        c = [v * 255 for v in colorsys.hls_to_rgb(h, l + (1 - l) * i / 100, s)]
        if _contraste(c, _rgb(fundo)) >= minimo:
            return c
    return _rgb("FFFFFF")


def cores_livro():
    """(main, accent) of the book as RRGGBB."""
    return cor_config("maincolor", PALETAS["azulejo"][0]), cor_config("accentcolor", PALETAS["azulejo"][1])


def css_paleta():
    """CSS variables of the site for the book's colors. Empty for the default palette: style.css already has
    hand-tuned values for it. Other colors: the same 60-30-10 roles, derived from main and accent."""
    main, acc = cores_livro()
    if (main, acc) == PALETAS["azulejo"]:
        return ""
    return "/* book colors (config.tex) */\n" + css_de(main, acc)


def css_de(main, acc):
    """The site's color variables (light and dark themes) for a main color and an accent (RRGGBB)."""
    escuro = "12161C"
    claro = (":root { --p-tit: #%s; --p-sec-1: %s; --p-sec-2: #%s; --p-sec-3: %s;\n"
             "  --p-dest: #%s; --p-dest-claro: %s; --p-dest-hover: %s; --p-dest-borda: %s; --p-sobre-dest: #fff; }\n"
             % (main.lower(), _hex(_mistura(main, "000000", .2)), main.lower(), _hex(_mistura(main, "FFFFFF", .15)),
                acc.lower(), _hex(_mistura(acc, "FFFFFF", .92)), _hex(_mistura(acc, "FFFFFF", .86)),
                _hex(_mistura(acc, "FFFFFF", .55))))
    a = _clareia(acc, escuro, 6)
    noite = ('html[data-tema="escuro"] { --cor: %s; --acc: %s; --sobre-acc: %s; --hover: %s; --hover-b: %s; --atual: %s;\n'
             '  --p-noite-1: %s; --p-noite-2: %s; --p-noite-3: %s; --p-noite-lad: %s; --p-noite-hip: %s; }\n'
             % (_hex(_clareia(main, escuro, 9)), _hex(a), _hex(_mistura(acc, "000000", .85)),
                _hex(_mistura(escuro, a, .13)), _hex(_mistura(escuro, a, .45)), _hex(_mistura(escuro, a, .18)),
                _hex(_mistura(main, "000000", .45)), _hex(_mistura(main, "000000", .1)), _hex(_mistura(main, "FFFFFF", .12)),
                _hex(_clareia(main, escuro, 4.5)), _hex(_clareia(main, escuro, 7))))
    return claro + noite


def iniciais(cfg):
    """1 or 2 letters for the default icon: icon_text, or the first letters of the first two words of the title."""
    txt = cfg.get("icon_text") or ""
    if not txt:
        t = re.sub(r"\\[A-Za-z]+\*?|[{}~]", " ", capa_textos()[0])
        stop = {w.strip().lower() for w in termos().get("urlstopwords", "").split(",") if w.strip()}
        pal = [w for w in re.findall(r"[^\W_]+", t) if w.lower() not in stop] or re.findall(r"[^\W_]+", t) or ["A"]
        txt = "".join(w[0] for w in pal[:2]).upper()
    return "".join(c for c in txt if c.isalnum())[:2] or "A"   # as written: "az" stays lowercase


def gerar_icones(dest, cfg):
    """The 5 PNG icons, made with LaTeX and pdftoppm: from site.json "icon" (square PDF/PNG), or initials in the book's colors.
    Page 1 is the normal icon; page 2 the "maskable" one (content inside the central 80%, for Android)."""
    tmp = WEB / "icon"
    tmp.mkdir(parents=True, exist_ok=True)
    fundo = cor_config("maincolor", cfg["theme_color"].lstrip("#").upper())
    figura = None
    if cfg["icon"] == "figure":     # the cover figure on white; the small favicon keeps the initials
        nome = opcao_capa("coverfigure")
        if re.fullmatch(r"[a-z]+", nome) and nome != "figures" and (MODELO / "figures" / f"{nome}.tex").exists():
            # compiled on its own first, cropped to the drawing (not to its square box)
            (tmp / "figura.tex").write_text(
                r"\documentclass[tikz,border=0pt]{standalone}\definecolor{maincolor}{HTML}{%s}\definecolor{accentcolor}{HTML}{%s}"
                r"\tikzset{use as bounding box/.code={}}\begin{document}\input{%s}\end{document}"
                % (fundo, cor_config("accentcolor", "C2410C"), (MODELO / "figures" / f"{nome}.tex").as_posix()), encoding="utf-8")
            r = subprocess.run(["pdflatex", "-interaction=nonstopmode", "-halt-on-error", "figura.tex"], cwd=tmp, capture_output=True, text=True)
            if r.returncode == 0 and (tmp / "figura.pdf").exists():
                figura = r"\includegraphics{%s}" % (tmp / "figura.pdf").as_posix()
            else:
                print("warning: could not draw the cover figure for the icon (see build/web/icon/figura.log); using the initials")
        elif nome not in ("", "none") and (ROOT / nome).with_suffix(".pdf").exists():
            figura = r"\includegraphics{%s}" % (ROOT / nome).with_suffix(".pdf").as_posix()
        else:
            print('warning: site.json "icon": "figure", but \\coverfigure has no figure; using the initials')
    if figura:
        def pag_fig(e):
            return (r"\sbox\fig{%s}\pgfmathsetmacro\s{%s*min(3.5cm/\wd\fig,3.5cm/(\ht\fig+\dp\fig))}" % (figura, e) +
                    r"\begin{tikzpicture}\useasboundingbox (0,0) rectangle (4,4);\fill[white] (0,0) rectangle (4,4);"
                    r"\node[inner sep=0,scale=\s] at (2,2) {\usebox\fig};\end{tikzpicture}")
    if cfg["icon"] and not figura and cfg["icon"] != "figure":
        arq = (ROOT / cfg["icon"]).resolve()
        if not arq.exists():
            sys.exit(f'site.json: icon "{cfg["icon"]}" not found')
        img = arq.as_posix()
        pag = lambda e: (r"\begin{tikzpicture}\useasboundingbox (0,0) rectangle (4,4);\fill[white] (0,0) rectangle (4,4);"
                         r"\node at (2,2) {\includegraphics[width=%scm,height=%scm,keepaspectratio]{%s}};\end{tikzpicture}" % (4 * e, 4 * e, img))
    else:
        # 1 or 2 letters (first in maincolor, second in accentcolor) on a light tint of maincolor;
        # page 1: a maincolor band at the bottom edge; page 2 (Android): a short bar under the letters
        letras = iniciais(cfg)
        dois = r"{\color{fundo}%s}{\color{destaque}%s}" % (letras[0], letras[1:])
        def pag(e):
            barra = (r"\fill[fundo] (0,0) rectangle (4,.35);" if e == 1 else
                     r"\fill[fundo] ([xshift=-%.2fcm,yshift=-.55cm]L.south) rectangle ([xshift=%.2fcm,yshift=-.35cm]L.south);" % (0.95 * e, 0.95 * e))
            return (r"\sbox\letras{\fontsize{100}{100}\selectfont\bfseries %s}" % dois +
                    r"\pgfmathsetmacro\s{%s*min(2.9cm/\wd\letras,2.1cm/\ht\letras)}" % e +
                    r"\begin{tikzpicture}\useasboundingbox (0,0) rectangle (4,4);\fill[fundo!8] (0,0) rectangle (4,4);"
                    r"\node[inner sep=0,scale=\s] (L) at (2,%s) {\usebox\letras};%s\end{tikzpicture}" % ("2.15" if e == 1 else "2.2", barra))   # a bit above the center: letters and band together look centered
    if figura:      # pages: 1 the icon, 2 the maskable one, 3 the initials for the favicon
        paginas = pag_fig(1) + pag_fig(0.74) + pag(1)
    else:
        paginas = pag(1) + pag(0.78 if cfg["icon"] and cfg["icon"] != "figure" else 0.88)
    tex = (r"\documentclass[tikz,border=0pt]{standalone}\usepackage[T1]{fontenc}\usepackage[utf8]{inputenc}\usepackage{XCharter}"
           r"\usepackage{graphicx}\newsavebox\letras\newsavebox\fig\definecolor{fundo}{HTML}{%s}\definecolor{destaque}{HTML}{%s}"
           r"\begin{document}%s\end{document}"
           % (fundo, cor_config("accentcolor", "C2410C"), paginas))
    (tmp / "icon.tex").write_text(tex, encoding="utf-8")
    r = subprocess.run(["pdflatex", "-interaction=nonstopmode", "-halt-on-error", "icon.tex"], cwd=tmp, capture_output=True, text=True)
    if r.returncode != 0 or not (tmp / "icon.pdf").exists():
        print("warning: could not make the icons (see build/icon/icon.log); using the template's")
        return
    for nome, tam, p in (("icon-192", 192, 1), ("icon-512", 512, 1), ("apple-touch-icon", 180, 1),
                         ("favicon-32", 32, 3 if figura else 1), ("maskable-512", 512, 2)):
        subprocess.run(["pdftoppm", "-f", str(p), "-l", str(p), "-scale-to", str(tam), "-png", "-singlefile",
                        str(tmp / "icon.pdf"), str(dest / nome)], check=True)


def css_vars(author):
    """CSS variables used by style.css: sidebar title and line, and the labels in CSS content."""
    def q(x):
        return '"' + x.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\A ") + '"'
    t = capa_textos()[0]
    lateral = "\n".join(x for x in (author, ler_site()["sidebar_line"]) if x)
    v = {"--az-title": t, "--az-sidebar": lateral}
    v.update({k: T(x) for k, x in CSS_LABELS.items()})
    return ":root { " + " ".join(f"{k}: {q(x)};" for k, x in v.items()) + " }\n"


def tem_pdf(site):
    """the site offers the PDF: it was not turned off ("pdf": false) and the file is there"""
    nome = ler_site()["pdf"]
    return bool(nome) and (site / nome).exists()


def escrever_app(site):
    """app.js with the site configuration embedded (html/site.json + title, author and language from config.tex)."""
    import json
    cfg = ler_site()
    t, _, _, autor = capa_textos()
    az = {k: cfg[k] for k in ("storage_prefix", "id", "short_name", "sidebar_line", "google_client_id", "account", "correction_form", "privacy_page", "copy_latex", "copy_code", "lecture_summary")}
    az.update({"title": t, "author": autor, "language": idioma_doc(), "booktype": "book" if livro() else "lectures",
               "pdf": cfg["pdf"] if tem_pdf(site) else ""})
    az["showcase"] = ""   # filled in by vitrine(), once the pages have their final names
    # all interface translations (the reader can change the app language in the settings)
    i18n = {f.stem: json.loads(f.read_text(encoding="utf-8")) for f in sorted((HTML / "i18n").glob("*.json"))}
    js = (HTML / "app.js").read_text(encoding="utf-8")
    for marca, obj in (("/*AZ*/", az), ("/*I18N*/", i18n)):
        if marca not in js:
            continue
        i, j = js.index(marca), js.rindex(marca)
        js = js[:i] + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + js[j + len(marca):]
    (site / "app.js").write_text(js, encoding="utf-8")


def vitrine(site):
    """"showcase": true in site.json: app.js learns the page (and section) with the palette samples."""
    import json
    if not ler_site().get("showcase"):
        return
    for f in sorted(site.glob("*.html")):
        s = f.read_text(encoding="utf-8"); i = s.find('class="palgrade"')
        if i >= 0:
            ids = re.findall(r'<section[^>]*\bid="([^"]+)"', s[:i])
            alvo = f.name + ("#" + ids[-1] if ids else "")
            js = (site / "app.js").read_text(encoding="utf-8")
            (site / "app.js").write_text(js.replace('"showcase":""', '"showcase":' + json.dumps(alvo), 1), encoding="utf-8")
            return


def env_names(env):
    """The template environment plus the author's aliases (\\newenvironment{x}{\\begin{env}}... in macros.tex)."""
    src = strip_comments((ROOT / "macros.tex").read_text(encoding="utf-8")) if (ROOT / "macros.tex").exists() else ""
    return [env] + re.findall(r"\\newenvironment\{(\w+)\}\{\\begin\{" + env + r"\}\}", src)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", help="an already compiled PDF, offered for download on the site")
    ap.add_argument("--sem-figs", action="store_true",
                    help="do not recompile the figures (reuse the existing build/figs)")
    args = ap.parse_args()
    # files named in site.json: check them before the long build, not after
    cfg = ler_site()
    for chave in ("logo", "icon"):
        arq = ROOT / cfg.get(chave, "")
        if cfg.get(chave) and not (chave == "icon" and cfg[chave] == "figure") and not arq.is_file() and not (arq.suffix == ".svg" and arq.with_suffix(".pdf").is_file()):  # Images/*.pdf become .svg
            sys.exit(f'error: html/site.json: {chave} "{cfg[chave]}" not found (the path is relative to the book folder)')

    pre, items = read_main()
    title, sub, author, preface = front_matter()

    if not args.sem_figs and BUILD.exists():
        shutil.rmtree(BUILD)
    for d in (FIGS / "figs", FIGS / "capitulos", WEB / "capitulos", WEB / "figs", WEB / "Images"):
        d.mkdir(parents=True, exist_ok=True)

    # ---- 1. build the inputs of the two documents ---------------------------------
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
            pass  # title and preface go at the beginning of the document (below)
        elif kind == "bib":
            # LaTeXML does not understand \nocite{*}: list every key of biblio.bib
            chaves = ",".join(re.findall(r"^@\w+\{([^,\s]+),", arquivo_bib().read_text(encoding="utf-8"), flags=re.M))
            web_body.append(r"\nocite{" + chaves + r"}\bibliographystyle{plain}\bibliography{biblio}")
            figs_body.append(r"\nocite{*}")
        elif kind == "index":
            web_body.append(r"\printindex")
        elif kind == "symbols":
            web_body.append(r"\printsymbols")

    web_text = "\n".join(web_body)

    # ---- 2. figures document (real LaTeX, PDF preamble) -------------------------
    # the preamble of main.tex loads config.tex, template/ and preambulo.tex: everything is copied along
    for f in ROOT.glob("*"):
        if f.is_file() and f.suffix in (".tex", ".bib", ".sty", ".cls", ".ist") and f.name != "main.tex":
            shutil.copy(f, FIGS / f.name)
    if (ROOT / "Images").is_dir():
        shutil.copytree(ROOT / "Images", FIGS / "Images", dirs_exist_ok=True)
    shutil.copytree(MODELO, FIGS / MODELO.name, dirs_exist_ok=True, ignore=shutil.ignore_patterns("html"))
    figs_tex = (
        pre
        + "\n\\usetikzlibrary{external}\n"
          "\\tikzset{external/only named=true}\n"
          "\\tikzset{external/system call={pdflatex -shell-escape -interaction=nonstopmode "
          "-jobname \"\\image\" \"\\texsource\"}}\n"
          "\\tikzexternalize[prefix=figs/, mode=list and make]\n"
          # gnuplot data (tkz-fct, raw gnuplot) named after each figure: otherwise they all use
          # figs.tkzparfct.*, and two figures compiled at the same time (make -j2) swap their curves
          "\\tikzset{prefix=\\pgfactualjobname.}\n"
          "\\begin{document}\n"
        + "\n".join(figs_body)
        + "\n\\end{document}\n"
    )
    (FIGS / "figs.tex").write_text(figs_tex, encoding="utf-8")

    if not args.sem_figs:
        run(["pdflatex", "-shell-escape", "-interaction=nonstopmode", "figs.tex"], FIGS, check=False)
        run(["biber", "figs"], FIGS, check=False)
        keys = figure_cache(pre)
        CACHE.mkdir(parents=True, exist_ok=True)
        reused = 0
        for fig, key in keys.items():   # copied after the run above: newer than its .md5, make skips it
            if (CACHE / (key + ".pdf")).is_file():
                shutil.copy(CACHE / (key + ".pdf"), FIGS / "figs" / (fig + ".pdf"))
                reused += 1
        print(f"figures from the cache: {reused} of {len(keys)}", flush=True)
        run(["make", "-j2", "-k", "-f", "figs.makefile"], FIGS, check=False)
        for fig, key in keys.items():
            pdf = FIGS / "figs" / (fig + ".pdf")
            if pdf.is_file() and not (CACHE / (key + ".pdf")).is_file():
                shutil.copy(pdf, CACHE / (key + ".pdf"))
        for old in CACHE.glob("*.pdf"):   # keep only the figures of this version
            if old.stem not in keys.values():
                old.unlink()

    n_svg = 0
    for pdf in sorted((FIGS / "figs").glob("fig*.pdf")):
        run(["pdftocairo", "-svg", str(pdf), str(WEB / "figs" / (pdf.stem + ".svg"))], FIGS)
        n_svg += 1
    print(f"figures converted: {n_svg} of {counter[0]}")
    missing = [f"fig{i:03d}" for i in range(1, counter[0] + 1)
               if not (WEB / "figs" / f"fig{i:03d}.svg").exists()]
    if missing:
        # a figure that failed to compile must stop the build (and the CI), not leave a gap on the site
        sys.exit("ERROR: no figure for " + ", ".join(missing) + " (the LaTeX errors of each figure are in build/figs/figs/figNNN.log)")

    for pdf in (ROOT / "Images").glob("*.pdf"):
        run(["pdftocairo", "-svg", str(pdf), str(WEB / "Images" / (pdf.stem + ".svg"))], ROOT)
    for f in (ROOT / "Images").glob("*"):
        if f.suffix.lower() in (".svg", ".png", ".jpg", ".jpeg"):
            shutil.copy(f, WEB / "Images" / f.name)

    # ---- 3. LaTeXML document --------------------------------------------------------
    shutil.copy(ROOT / "macros.tex", WEB / "macros.tex")
    bib = arquivo_bib().read_text(encoding="utf-8") if arquivo_bib().exists() else ""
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
    # LaTeXML puts the index at section level, inside the last open chapter: without a bibliography
    # before it, the index would end up at the bottom of the last chapter instead of on its own page
    (WEB / "azindex.sty.ltxml").write_text(
        "package LaTeXML::Package::Pool;\nuse strict;\nuse warnings;\nuse LaTeXML::Package;\n"
        "AssignMapping('BACKMATTER_ELEMENT', 'ltx:index' => 'ltx:chapter');\n1;\n", encoding="utf-8")
    web_doc = web_doc.replace("\\begin{document}", "\\usepackage{azindex}\n\\begin{document}", 1)
    (WEB / "web.tex").write_text(web_doc, encoding="utf-8")
    (WEB / "style.css").write_text(css_vars(author) + (HTML / "style.css").read_text(encoding="utf-8") + css_paleta(),
                                   encoding="utf-8")
    lang = (MODELO / "languages" / f"{idioma_doc()}.tex").read_text(encoding="utf-8")
    if livro():  # \booktype{book}: chapters are "Chapter", as in template/preamble.tex
        lang += "\n\\renewcommand{\\termlecture}{%s}\n" % termos()["termlecture"]
    (WEB / "language.tex").write_text(lang, encoding="utf-8")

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
    # LaTeXML only copies what the pages reference; make sure figures and images are there.
    for d in ("figs", "Images"):
        shutil.copytree(WEB / d, SITE / d, dirs_exist_ok=True)
    shutil.copy(WEB / "style.css", SITE / "style.css")
    shutil.copytree(HTML / "fonts", SITE / "fonts", dirs_exist_ok=True)
    if ler_site()["pdf"] is not False and args.pdf and Path(args.pdf).exists():
        shutil.copy(args.pdf, SITE / ler_site()["pdf"])
    escrever_app(SITE)
    pos_processar(SITE)
    gerar_busca(SITE)
    gerar_resultados(SITE)
    gerar_indice(SITE)
    gerar_capa(SITE)
    renomear(SITE)
    vitrine(SITE)
    gerar_privacidade(SITE)
    sumario_completo(SITE)
    rotulo_exercicio(SITE)
    titulos_aba(SITE)
    gerar_pwa(SITE)
    log = (WEB / "latexml.log").read_text(errors="replace") if (WEB / "latexml.log").exists() else ""
    for line in log.splitlines()[-6:]:
        print(line)
    if not (SITE / "index.html").exists():
        sys.exit("LaTeXML did not produce index.html; see build/web/latexml.log")
    print(f"\nDone: {SITE / 'index.html'}")


if __name__ == "__main__":
    main()
