"""Gera os ladrilhamentos das aberturas (cabecalho/lad-*.tex), em TikZ.

  chapeu     ladrilhamento aperiódico pelo "chapéu" (Smith, Myers, Kaplan, Goodman-Strauss, 2023);
             os chapéus refletidos da metade de cima ficam com o tom de destaque (não é sorteio).
  penrose    losangos de Penrose; parte dos losangos finos com o tom de destaque.
  hexagonos  colmeia; alguns hexágonos com o tom de destaque.

As cores são cormodelo e "fig@quente" (cordestaque misturado ao cormodelo, definido em figuras.tex),
então seguem a paleta. As peças destacadas são sorteadas aqui, uma vez, com semente fixa:
o desenho é o mesmo em toda compilação. Para sortear outro, rode com outra semente:
    python3 cabecalho/gerar_ladrilhos.py 12
Penrose e hexágonos só usam a biblioteca padrão; o chapéu precisa do pacote einstein-tiling
(pip install einstein-tiling). A compilação do LaTeX não precisa de nada disso.
"""
import sys, math, random, cmath, pathlib

SEMENTE = int(sys.argv[1]) if len(sys.argv) > 1 else 7
W, H = 14.8, 6.2          # cm (largura da página A5; a figura é escalada para \paperwidth)
aqui = pathlib.Path(__file__).parent


def fade(y):              # y em cm a partir do topo: forte em cima, some embaixo
    t = max(0.0, y / H)
    return max(0.0, 1 - t ** 0.9 * 1.05)


def tikz(nome, polys):
    """polys: lista de (pontos [(x, y a partir do topo)], intensidade 0..1, destacada?)"""
    L = [f"% Gerado por cabecalho/gerar_ladrilhos.py ({nome}, semente {SEMENTE}). Não edite à mão.",
         r"\begin{tikzpicture}[x=1cm, y=1cm, line join=round]",
         rf"\clip (0,0) rectangle ({W},{-H});"]
    for P, p, dest in polys:
        pct = max(0, min(100, round(p * 100)))
        if pct < 2:
            continue
        cor = "fig@quente" if dest else "cormodelo"
        pts = " -- ".join(f"({x:.3f},{-y:.3f})" for x, y in P)
        L.append(rf"\filldraw[fill={cor}!{pct}, draw=white, line width=.35pt] {pts} -- cycle;")
    L.append(r"\end{tikzpicture}")
    (aqui / f"lad-{nome}.tex").write_text("\n".join(L) + "\n", encoding="utf-8")
    print(nome, sum(1 for _, _, d in polys if d), "destacadas de", len(polys))


def dentro(P, margem=1.0):
    ys = [y for _, y in P]; xs = [x for x, _ in P]
    return max(ys) > -margem and min(ys) < H + margem and max(xs) > -margem and min(xs) < W + margem


def centro_y(P):
    return sum(y for _, y in P) / len(P)


def chapeu():
    from einstein_tiling import supertile, hat_polygons, label_violations
    tiles = supertile("H", 3)
    assert not label_violations(tiles), "o pedaço gerado quebra as regras de encaixe"
    polys = list(hat_polygons(tiles))
    xs = [x for _, _, P in polys for x, _ in P]; ys = [y for _, _, P in polys for _, y in P]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; sc = 0.23
    rnd = random.Random(SEMENTE); out = []
    for name, refl, P in polys:
        Q = [(W / 2 + (x - cx) * sc, H * 0.15 + (y - cy) * sc) for x, y in P]
        if not dentro(Q):
            continue
        f = fade(centro_y(Q)); base = {"H": 0.80, "T": 0.62, "P": 0.70, "F": 0.55}[name]
        dest = refl and centro_y(Q) < 0.5 * H
        out.append((Q, f * base + rnd.uniform(-0.04, 0.04), dest))
    tikz("chapeu", out)


def penrose():
    """Losangos de Penrose por subdivisão de triângulos de Robinson."""
    g = (1 + 5 ** 0.5) / 2; tris = []
    for i in range(10):
        b = cmath.rect(1, (2 * i - 1) * math.pi / 10); c = cmath.rect(1, (2 * i + 1) * math.pi / 10)
        if i % 2 == 0:
            b, c = c, b
        tris.append((0, 0j, b, c))
    for _ in range(6):
        nt = []
        for col, A, B, C in tris:
            if col == 0:
                P = A + (B - A) / g; nt += [(0, C, P, B), (1, P, C, A)]
            else:
                Q = B + (A - B) / g; R = B + (C - B) / g; nt += [(1, R, C, A), (1, Q, R, B), (0, R, Q, A)]
        tris = nt
    rh = {}   # as duas metades de cada losango compartilham o lado B-C
    for col, A, B, C in tris:
        m = (B + C) / 2
        rh.setdefault((col, round(m.real, 6), round(m.imag, 6)), []).append((A, B, C))
    sc = 15.0; rnd = random.Random(SEMENTE); out = []
    for (col, _, _), parts in sorted(rh.items()):
        if len(parts) == 2:
            (A1, B, C), (A2, _, _) = parts; pts = [A1, B, A2, C]
        else:
            pts = list(parts[0])
        Q = [(W / 2 + z.real * sc, H * 0.05 + z.imag * sc) for z in pts]
        if not dentro(Q):
            continue
        f = fade(centro_y(Q)); r = rnd.random()
        dest = col == 1 and r < 0.12 and centro_y(Q) < 0.6 * H
        out.append((Q, f * (0.82 if col == 0 else 0.58) + (rnd.random() - 0.5) * 0.1, dest))
    tikz("penrose", out)


def hexagonos():
    r = 0.62; hw = r * 3 ** 0.5; rnd = random.Random(SEMENTE); out = []; usados = []
    for j in range(-1, int(H / (1.5 * r)) + 2):
        for i in range(-1, int(W / hw) + 2):
            cx = i * hw + (hw / 2 if j % 2 else 0); cy = j * 1.5 * r
            P = [(cx + r * math.cos(math.radians(60 * k + 30)), cy + r * math.sin(math.radians(60 * k + 30)))
                 for k in range(6)]
            f = fade(cy)
            # destaque esparso: nunca dois vizinhos
            dest = (rnd.random() < 0.08 and cy < 0.6 * H and 0 < cx < W
                    and all(math.hypot(cx - a, cy - b) > 2.5 * hw for a, b in usados))
            if dest:
                usados.append((cx, cy))
            out.append((P, f * 0.85 + rnd.uniform(-0.1, 0.05), dest))
    tikz("hexagonos", out)


penrose()
hexagonos()
try:
    chapeu()
except ImportError:
    print("chapeu: não gerado (instale einstein-tiling)")
