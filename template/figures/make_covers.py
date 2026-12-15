"""Generates the cover figures template/figures/<name>.tex in TikZ.

Each figure uses only maincolor and accentcolor (mixed with white), so it follows the palette;
the website draws the same file in SVG. Run it once (python3 template/figures/make_covers.py)
if you change a figure. torus.tex and moebius.tex come from make_surfaces.py,
hyperbolic.tex from make_hyperbolic.py.
"""
import cmath, itertools, math, pathlib


def P(pts):
    return " -- ".join(f"({x:.3f},{y:.3f})" for x, y in pts)


def koch():      # fractals: Koch snowflake, three generations
    def it(a, b, n):
        if n == 0:
            return [a]
        d = (b - a) / 3; p1 = a + d; p2 = a + 2 * d; tip = p1 + d * cmath.exp(-1j * math.pi / 3)
        return it(a, p1, n - 1) + it(p1, tip, n - 1) + it(tip, p2, n - 1) + it(p2, b, n - 1)
    V = [0.95 * cmath.exp(1j * (math.pi / 2 + 2 * math.pi * k / 3)) for k in range(3)]
    L = []
    for n, col, sc in ((4, "maincolor!25", 1), (2, "maincolor!55", .72), (0, "accentcolor!85", .5)):
        pts = []
        for k in range(3):
            pts += it(V[k], V[(k + 1) % 3], n)
        L.append(rf"\fill[{col}] {P([(sc * p.real, sc * p.imag) for p in pts])} -- cycle;")
    return L


def petersen():  # graph theory: Petersen graph
    out = [cmath.exp(1j * (math.pi / 2 + 2 * math.pi * k / 5)) * .95 for k in range(5)]
    inn = [cmath.exp(1j * (math.pi / 2 + 2 * math.pi * k / 5)) * .45 for k in range(5)]
    E = ([(out[k], out[(k + 1) % 5]) for k in range(5)] + [(out[k], inn[k]) for k in range(5)]
         + [(inn[k], inn[(k + 2) % 5]) for k in range(5)])
    L = [rf"\draw[maincolor!70, line width=1.6pt] {P([(a.real, a.imag), (b.real, b.imag)])};" for a, b in E]
    for k, v in enumerate(out + inn):
        col = "accentcolor!85" if k in (0, 7, 8) else "maincolor"
        L.append(rf"\filldraw[fill={col}, draw=white, line width=1.2pt] ({v.real:.3f},{v.imag:.3f}) circle (0.09);")
    return L


def fourier():   # analysis: partial sums of the Fourier series of a square wave
    L = [r"\draw[maincolor!30, line width=.6pt] (-1.000,0.000) -- (1.000,0.000);"]
    for n, col, w in ((1, "maincolor!30", 1.2), (3, "maincolor!55", 1.2), (9, "maincolor!80", 1.2), (41, "accentcolor!90", 1.6)):
        pts = []
        for k in range(401):
            x = -1 + 2 * k / 400; t = 2 * math.pi * x
            pts.append((x, .6 * sum(4 / math.pi * math.sin((2 * j + 1) * t) / (2 * j + 1) for j in range(n))))
        L.append(rf"\draw[{col}, line width={w}pt] {P(pts)};")
    return L


def binomial():  # probability: binomial distribution and the normal curve
    n = 14; L = []
    for k in range(n + 1):
        p = math.comb(n, k) / 2 ** n
        x0 = -1 + 2 * k / (n + 1); w = 2 / (n + 1)
        L.append(rf"\filldraw[fill=maincolor!{30 + int(50 * p / 0.21)}, draw=white, line width=.6pt] "
                 rf"{P([(x0, -.8), (x0 + w, -.8), (x0 + w, -.8 + 7.5 * p), (x0, -.8 + 7.5 * p)])} -- cycle;")
    pts = []
    for k in range(201):
        x = -1 + 2 * k / 200; m = (x + 1) / 2 * (n + 1) - .5
        pts.append((x, -.8 + 7.5 * math.exp(-(m - n / 2) ** 2 / (n / 2)) / math.sqrt(math.pi * n / 2)))
    L.append(rf"\draw[accentcolor, line width=1.6pt] {P(pts)};")
    return L


def lorenz():    # dynamical systems: Lorenz attractor, the last stretch of the orbit in the accent color
    s, r, b = 10, 28, 8 / 3; x, y, z = 1, 1, 1; dt = .005; pts = []
    for k in range(16000):
        dx, dy, dz = s * (y - x), x * (r - z) - y, x * y - b * z
        x, y, z = x + dx * dt, y + dy * dt, z + dz * dt
        if k > 500 and k % 3 == 0:
            pts.append((x / 22, (z - 25) / 24))
    corte = len(pts) - 260
    L = []
    for i in range(0, corte, 400):
        L.append(rf"\draw[maincolor!{int(35 + 55 * i / corte)}, line width=.45pt] {P(pts[i:min(i + 401, corte + 1)])};")
    L.append(rf"\draw[accentcolor, line width=1.1pt] {P(pts[corte:])};")
    return L


def cayley():    # algebra: Cayley table of the symmetric group S3, one shade per element
    G = list(itertools.permutations(range(3)))
    idx = {g: i for i, g in enumerate(G)}
    shades = ["accentcolor!85", "maincolor!20", "maincolor!40", "maincolor!60", "maincolor!80", "maincolor"]
    L = []; s = 2 / 6
    for i, a in enumerate(G):
        for j, b in enumerate(G):
            c = idx[tuple(a[b[k]] for k in range(3))]
            x0 = -1 + j * s; y0 = 1 - (i + 1) * s
            L.append(rf"\filldraw[fill={shades[c]}, draw=white, line width=1.2pt] "
                     rf"{P([(x0, y0), (x0 + s, y0), (x0 + s, y0 + s), (x0, y0 + s)])} -- cycle;")
    return L


def riemann():   # calculus: Riemann sums under a curve, centered
    g = lambda x: .35 + .45 * math.sin(2.2 * x) * math.exp(-.2 * x * x) + .15 * x
    vs = [g(-1 + 2 * k / 400) for k in range(401)]; lo, hi = min(vs), max(vs); f = lambda x: .12 + 1.43 * (g(x) - lo) / (hi - lo)
    L = []; n = 12; a, b = -.9, .9; w = (b - a) / n; y0 = -.78
    for k in range(n):
        x0 = a + k * w; h = f(x0 + w / 2)
        L.append(rf"\filldraw[fill=maincolor!{35 + 4 * k}, draw=white, line width=.8pt] "
                 rf"{P([(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)])} -- cycle;")
    L.append(rf"\draw[accentcolor, line width=1.8pt] {P([(-1 + 2 * k / 200, y0 + f(-1 + 2 * k / 200)) for k in range(201)])};")
    L.append(rf"\draw[maincolor, line width=.8pt] (-1.000,{y0:.3f}) -- (1.000,{y0:.3f});")
    return L


def saddle():    # several variables: the saddle z = x^2 - y^2, its highest part in the accent color
    a, b = .6, .55
    def R(x, y, z):
        X = x * math.cos(a) - y * math.sin(a); Y = x * math.sin(a) + y * math.cos(a)
        return (X * .62, (z * math.cos(b) + Y * math.sin(b)) * .62, Y * math.cos(b) - z * math.sin(b))
    n = 14; Q = []
    for i in range(n):
        for j in range(n):
            c = [(-1 + 2 * (i + di) / n, -1 + 2 * (j + dj) / n) for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1))]
            P3 = [R(x, y, x * x - y * y) for x, y in c]
            zc = (c[0][0] + c[2][0]) ** 2 / 4 - (c[0][1] + c[2][1]) ** 2 / 4
            Q.append((sum(p[2] for p in P3), [(p[0], p[1]) for p in P3], zc))
    Q.sort(reverse=True)
    L = []
    for _, pts, zc in Q:
        col = f"maincolor!{int(30 + 45 * (zc + 1) / 2)}" if zc < .55 else "accentcolor!80"
        L.append(rf"\filldraw[fill={col}, draw=white, line width=.4pt] {P(pts)} -- cycle;")
    return L


def pythagoras():  # basic mathematics: the Pythagorean theorem, centered
    A, B, C = (0, 0), (.6, 0), (0, .45)
    def sq(p, q):
        dx, dy = q[0] - p[0], q[1] - p[1]
        return [p, q, (q[0] - dy, q[1] + dx), (p[0] - dy, p[1] + dx)]
    S = [(sq(B, A), "maincolor!45"), (sq(A, C), "maincolor!70"), (sq(C, B), "maincolor!20")]
    xs = [x for s, _ in S for x, _ in s]; ys = [y for s, _ in S for _, y in s]
    k = 1.9 / max(max(xs) - min(xs), max(ys) - min(ys))
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    T = lambda p: ((p[0] - cx) * k, (p[1] - cy) * k)
    L = [rf"\filldraw[fill={c}, draw=white, line width=1pt] {P([T(p) for p in s])} -- cycle;" for s, c in S]
    L.append(rf"\filldraw[fill=accentcolor!90, draw=white, line width=1pt] {P([T(A), T(B), T(C)])} -- cycle;")
    e = .06
    L.append(rf"\draw[white, line width=.8pt] {P([T((e, 0)), T((e, e)), T((0, e))])};")
    return L


def cone():      # analytic geometry: a double cone cut by a plane; the section, an ellipse, in the accent color
    al, be, sc = 0.0, .42, .46
    def V(x, y, z):          # rotation into view coordinates (x right, y up, z depth: larger is farther)
        X = x * math.cos(al) - y * math.sin(al); Y = x * math.sin(al) + y * math.cos(al)
        return (X, z * math.cos(be) + Y * math.sin(be), Y * math.cos(be) - z * math.sin(be))
    R = lambda x, y, z: tuple(c * sc for c in V(x, y, z))
    Ld = (-.55, .25, -.8); nl = math.sqrt(sum(v * v for v in Ld)); Ld = [v / nl for v in Ld]
    def tom(n, base=20, var=58):
        n = V(*n); nn = math.sqrt(sum(v * v for v in n)) or 1; n = [v / nn for v in n]
        dentro = n[2] > 0                             # the normal points away: we see the inner side
        if dentro: n = [-v for v in n]
        luz = max(0, sum(n[j] * Ld[j] for j in range(3))) * (.55 if dentro else 1)
        return int(base + var * (1 - luz))
    h, k, a, c = 1.7, .7, .42, -.95                  # cone x^2 + y^2 = (k z)^2, plane z = a x + c
    X0, X1, Y0, Y1 = -1.75, 1.75, -1.35, 1.35
    itens = []                                        # (depth, kind, points, shade)
    nr, n = 20, 44
    for zs in (-1, 1):
        for m in range(nr):
            for i in range(n):
                t0, t1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; tm = (t0 + t1) / 2
                z0, z1 = h * m / nr, h * (m + 1) / nr
                q = [(k * z0 * math.cos(t0), k * z0 * math.sin(t0), zs * z0), (k * z0 * math.cos(t1), k * z0 * math.sin(t1), zs * z0),
                     (k * z1 * math.cos(t1), k * z1 * math.sin(t1), zs * z1), (k * z1 * math.cos(t0), k * z1 * math.sin(t0), zs * z1)]
                pr = [R(*p) for p in q]
                itens.append((sum(p[2] for p in pr) / 4, "c", [p[:2] for p in pr], tom((math.cos(tm), math.sin(tm), -zs * k))))
    np_ = 26
    for i in range(np_):
        for j in range(np_):
            xs = [X0 + (X1 - X0) * (i + d) / np_ for d in (0, 1)]; ys = [Y0 + (Y1 - Y0) * (j + d) / np_ for d in (0, 1)]
            q = [(xs[0], ys[0]), (xs[1], ys[0]), (xs[1], ys[1]), (xs[0], ys[1])]
            pr = [R(x, y, a * x + c) for x, y in q]
            itens.append((sum(p[2] for p in pr) / 4, "p", [p[:2] for p in pr], 9))
    cantos = [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1), (X0, Y0)]
    for (xa, ya), (xb, yb) in zip(cantos, cantos[1:]):
        for m in range(np_):
            p0 = R(xa + (xb - xa) * m / np_, ya + (yb - ya) * m / np_, 0); p1 = R(xa + (xb - xa) * (m + 1) / np_, ya + (yb - ya) * (m + 1) / np_, 0)
            p0 = R(xa + (xb - xa) * m / np_, ya + (yb - ya) * m / np_, a * (xa + (xb - xa) * m / np_) + c)
            p1 = R(xa + (xb - xa) * (m + 1) / np_, ya + (yb - ya) * (m + 1) / np_, a * (xa + (xb - xa) * (m + 1) / np_) + c)
            itens.append(((p0[2] + p1[2]) / 2 - .01, "b", [p0[:2], p1[:2]], 0))
    E = []
    for i in range(241):
        t = 2 * math.pi * i / 240; r = -c / (1 / k + a * math.cos(t)); E.append(R(r * math.cos(t), r * math.sin(t), -r / k))
    frente = []                                       # the ellipse is seen where the cone faces the viewer
    for i in range(240):
        t = 2 * math.pi * (i + .5) / 240
        if V(math.cos(t), math.sin(t), k)[2] < 0: frente.append(i)
    L = []
    for _, tipo, pts, t in sorted(itens, key=lambda f: -f[0]):
        if tipo == "b":
            L.append(rf"\draw[maincolor!40, line width=.8pt] {P(pts)};")
        else:                                         # a thicker outline of the same color hides the seams between pieces
            L.append(rf"\filldraw[fill=maincolor!{t}, draw=maincolor!{t}, line width={'.6' if tipo == 'p' else '.3'}pt] {P(pts)} -- cycle;")
    trechos, atual = [], []
    for i in range(240):
        if i in frente: atual.append(i)
        elif atual: trechos.append(atual); atual = []
    if atual: trechos.append(atual)
    if len(trechos) > 1 and trechos[0][0] == 0 and trechos[-1][-1] == 239: trechos[0] = trechos.pop() + trechos[0]
    for tr in trechos:
        L.append(rf"\draw[accentcolor, line width=2.2pt] {P([E[i][:2] for i in tr] + [E[tr[-1] + 1][:2]])};")
    return L


def sierpinski():  # fractals: the Sierpinski triangle, one smaller copy in the accent color
    L = []
    def rec(a, b, c, n, path):
        if n == 0:
            col = "accentcolor!85" if path.startswith("21") else f"maincolor!{min(95, 55 + 8 * path.count('2') + 3 * path.count('1'))}"
            L.append(rf"\fill[{col}] {P([a, b, c])} -- cycle;"); return
        m = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
        rec(a, m(a, b), m(a, c), n - 1, path + "0"); rec(m(a, b), b, m(b, c), n - 1, path + "1"); rec(m(a, c), m(b, c), c, n - 1, path + "2")
    rec((-1, -.866), (1, -.866), (0, .866), 5, "")
    return L


def commutative():  # category theory: a commutative square and its diagonal, the composite, in the accent color
    pos = {"A": (-.62, .55), "B": (.62, .55), "C": (-.62, -.55), "D": (.62, -.55)}
    L = []
    r, q = .14, 1.0                                  # the background: a square with rounded corners, as a polygon
    canto = [(1 - r + r * math.cos(t), 1 - r + r * math.sin(t)) for t in [math.pi / 2 * k / 8 for k in range(9)]]
    fundo = canto + [(-x, y) for x, y in reversed(canto)] + [(-x, -y) for x, y in canto] + [(x, -y) for x, y in reversed(canto)]
    L.append(rf"\fill[maincolor!8] {P(fundo)} -- cycle;")
    def seta(p, q, col, rot, w=1.6, sh=.2):
        x0, y0 = pos[p]; x1, y1 = pos[q]; dx, dy = x1 - x0, y1 - y0; d = math.hypot(dx, dy); ux, uy = dx / d, dy / d
        a = (x0 + ux * sh, y0 + uy * sh); b = (x1 - ux * sh, y1 - uy * sh); h = .11; px, py = -uy, ux
        L.append(rf"\draw[{col}, line width={w}pt] {P([a, (b[0] - ux * .05, b[1] - uy * .05)])};")
        L.append(rf"\fill[{col}] {P([b, (b[0] - ux * h + px * h * .45, b[1] - uy * h + py * h * .45), (b[0] - ux * h * .7, b[1] - uy * h * .7), (b[0] - ux * h - px * h * .45, b[1] - uy * h - py * h * .45)])} -- cycle;")
        if rot:
            mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            ox, oy = {"f": (0, .13), "g": (.14, 0), "h": (-.14, 0), "k": (0, -.14)}[rot]
            L.append(rf"\node[{col}, font=\large] at ({mx + ox:.3f},{my + oy:.3f}) {{$\mathit{{{rot}}}$}};")
    seta("A", "B", "maincolor", "f"); seta("B", "D", "maincolor", "g"); seta("A", "C", "maincolor", "h"); seta("C", "D", "maincolor", "k")
    seta("A", "D", "accentcolor", "", 2.2, .22)
    for nome, (x, y) in pos.items():
        L.append(rf"\node[maincolor, font=\LARGE] at ({x:.3f},{y:.3f}) {{$\mathsf{{{nome}}}$}};")
    return L


def predatorprey():  # differential equations: closed orbits of the Lotka-Volterra system, one in the accent color
    T = lambda x, y: (-.95 + 1.9 * x / 5.6, -.95 + 1.9 * y / 5.6)
    def F(x, y): return (x * (1 - .5 * y), y * (-1 + .5 * x))
    def orbita(x0):
        x, y = x0, 2.0; pts = []; h = .004
        for _ in range(20000):
            k1 = F(x, y); k2 = F(x + h / 2 * k1[0], y + h / 2 * k1[1]); k3 = F(x + h / 2 * k2[0], y + h / 2 * k2[1]); k4 = F(x + h * k3[0], y + h * k3[1])
            x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
            pts.append(T(x, y))
            if len(pts) > 50 and abs(y - 2) < .01 and x > 2 and abs(x - x0) < .02: break
        return pts[::6]
    L = [r"\draw[maincolor!35, line width=.8pt] (-0.950,-0.950) -- (0.980,-0.950);",
         r"\draw[maincolor!35, line width=.8pt] (-0.950,-0.950) -- (-0.950,0.980);"]
    for k, x0 in enumerate((5.2, 4.5, 3.8, 3.2, 2.7, 2.3)):
        o = orbita(x0)
        L.append(rf"\filldraw[fill=maincolor!{6 + 7 * k}, draw=white, line width=2.6pt] {P(o)} -- cycle;")
        L.append(rf"\draw[{'accentcolor' if k == 2 else f'maincolor!{35 + 11 * k}'}, line width={2 if k == 2 else 1.1}pt] {P(o)} -- cycle;")
    ex, ey = T(2, 2); L.append(rf"\fill[maincolor] ({ex:.3f},{ey:.3f}) circle (.035);")
    return L


FIGURAS = {"koch": koch, "petersen": petersen, "fourier": fourier, "binomial": binomial, "lorenz": lorenz,
           "cayley": cayley, "riemann": riemann, "saddle": saddle, "pythagoras": pythagoras, "cone": cone,
           "sierpinski": sierpinski, "commutative": commutative, "predatorprey": predatorprey}

if __name__ == "__main__":
    aqui = pathlib.Path(__file__).parent
    for nome, f in FIGURAS.items():
        linhas = [f"% Generated by template/figures/make_covers.py ({nome}). Do not edit by hand.",
                  r"\begin{tikzpicture}[scale=2.4, line join=round, line cap=round]",
                  r"\useasboundingbox (-1.08,-1.08) rectangle (1.08,1.08);"] + f() + [r"\end{tikzpicture}"]
        (aqui / f"{nome}.tex").write_text("\n".join(linhas) + "\n", encoding="utf-8")
    print("ok")
