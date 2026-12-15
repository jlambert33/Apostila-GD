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


def riemann():   # calculus: Riemann sums under a curve
    f = lambda x: .35 + .45 * math.sin(2.2 * x) * math.exp(-.2 * x * x) + .15 * x
    L = []; n = 12; a, b = -.9, .9; w = (b - a) / n
    for k in range(n):
        x0 = a + k * w; h = f(x0 + w / 2)
        L.append(rf"\filldraw[fill=maincolor!{35 + 4 * k}, draw=white, line width=.8pt] "
                 rf"{P([(x0, -.8), (x0 + w, -.8), (x0 + w, -.8 + h), (x0, -.8 + h)])} -- cycle;")
    L.append(rf"\draw[accentcolor, line width=1.8pt] {P([(-1 + 2 * k / 200, -.8 + f(-1 + 2 * k / 200)) for k in range(201)])};")
    L.append(r"\draw[maincolor, line width=.8pt] (-1.000,-0.800) -- (1.000,-0.800);")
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
    def R(x, y, z, a=0.0, b=.42, s=.46):
        X = x * math.cos(a) - y * math.sin(a); Y = x * math.sin(a) + y * math.cos(a)
        return (X * s, (z * math.cos(b) + Y * math.sin(b)) * s, Y * math.cos(b) - z * math.sin(b))
    h, k, a, c = 1.7, .7, .42, -.95                  # cone x^2 + y^2 = (k z)^2, plane z = a x + c
    X0, X1, Y0, Y1 = -1.75, 1.75, -1.35, 1.35
    plano = [R(x, y, a * x + c)[:2] for x, y in ((X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1))]
    Lt = (-.35, .55, .76); nl = math.sqrt(sum(v * v for v in Lt)); Lt = [v / nl for v in Lt]
    nr, n = 20, 40
    baixo, cima = [], []
    for zs in (-1, 1):
        for m in range(nr):
            for i in range(n):
                t0, t1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; tm = (t0 + t1) / 2
                z0, z1 = h * m / nr, h * (m + 1) / nr
                q = [(k * z0 * math.cos(t0), k * z0 * math.sin(t0), zs * z0), (k * z0 * math.cos(t1), k * z0 * math.sin(t1), zs * z0),
                     (k * z1 * math.cos(t1), k * z1 * math.sin(t1), zs * z1), (k * z1 * math.cos(t0), k * z1 * math.sin(t0), zs * z1)]
                N = (math.cos(tm), math.sin(tm), -zs * k); nn = math.sqrt(sum(v * v for v in N))
                pct = int(85 - 65 * (abs(sum(N[j] * Lt[j] for j in range(3))) / nn) ** 1.1)
                pr = [R(*p) for p in q]
                xm = sum(p[0] for p in q) / 4; zm = sum(p[2] for p in q) / 4
                (baixo if zm < a * xm + c else cima).append((sum(p[2] for p in pr) / 4, [p[:2] for p in pr], pct))
    # the plane; the cone below it, seen through it (faded); the plane's edge; the cone above it
    L = [rf"\fill[maincolor!8] {P(plano)} -- cycle;"]
    for _, pts, pct in sorted(baixo, key=lambda f: -f[0]):
        L.append(rf"\filldraw[fill=maincolor!{int(pct * .35)}, draw=maincolor!{int(pct * .35)}, line width=.15pt] {P(pts)} -- cycle;")
    L.append(rf"\draw[maincolor!45, line width=.8pt] {P(plano)} -- cycle;")
    for _, pts, pct in sorted(cima, key=lambda f: -f[0]):
        L.append(rf"\filldraw[fill=maincolor!{pct}, draw=maincolor!{pct}, line width=.15pt] {P(pts)} -- cycle;")
    E = []
    for i in range(241):
        t = 2 * math.pi * i / 240; r = -c / (1 / k + a * math.cos(t)); E.append(R(r * math.cos(t), r * math.sin(t), -r / k)[:2])
    L.append(rf"\draw[accentcolor, line width=2.2pt] {P(E)};")
    return L


FIGURAS = {"koch": koch, "petersen": petersen, "fourier": fourier, "binomial": binomial, "lorenz": lorenz,
           "cayley": cayley, "riemann": riemann, "saddle": saddle, "pythagoras": pythagoras, "cone": cone}

if __name__ == "__main__":
    aqui = pathlib.Path(__file__).parent
    for nome, f in FIGURAS.items():
        linhas = [f"% Generated by template/figures/make_covers.py ({nome}). Do not edit by hand.",
                  r"\begin{tikzpicture}[scale=2.4, line join=round, line cap=round]",
                  r"\useasboundingbox (-1.08,-1.08) rectangle (1.08,1.08);"] + f() + [r"\end{tikzpicture}"]
        (aqui / f"{nome}.tex").write_text("\n".join(linhas) + "\n", encoding="utf-8")
    print("ok")
