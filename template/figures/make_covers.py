"""Generates the cover figures template/figures/<name>.tex in TikZ.

Each figure uses only maincolor and accentcolor (mixed with white), so it follows the palette;
the website draws the same file in SVG. Run it once (python3 template/figures/make_covers.py)
if you change a figure. torus.tex and moebius.tex come from make_surfaces.py,
hyperbolic.tex from make_hyperbolic.py.
"""
import cmath, itertools, math, pathlib, random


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


def petersen():  # graph theory: Petersen graph; in the accent color a largest independent set (4 vertices, no two joined), not symmetric
    out = [cmath.exp(1j * (math.pi / 2 + 2 * math.pi * k / 5)) * .95 for k in range(5)]
    inn = [cmath.exp(1j * (math.pi / 2 + 2 * math.pi * k / 5)) * .45 for k in range(5)]
    E = ([(out[k], out[(k + 1) % 5]) for k in range(5)] + [(out[k], inn[k]) for k in range(5)]
         + [(inn[k], inn[(k + 2) % 5]) for k in range(5)])
    L = [rf"\draw[maincolor!70, line width=1.6pt] {P([(a.real, a.imag), (b.real, b.imag)])};" for a, b in E]
    for k, v in enumerate(out + inn):
        col = "accentcolor!85" if k in (0, 2, 8, 9) else "maincolor"   # outer 0 and 2, inner 3 and 4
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


def saddle():    # several variables: the saddle z = x^2 - y^2; in the accent color the saddle point and the two parabolas through it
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
    # the two parabolas through the saddle point (y = 0 and x = 0), cut in pieces that go into the depth order
    for fun in (lambda t: (t, 0.0), lambda t: (0.0, t)):
        for k in range(n * 2):
            t0, t1 = -1 + k / n, -1 + (k + 1) / n
            a3, b3 = R(*fun(t0), fun(t0)[0]**2 - fun(t0)[1]**2), R(*fun(t1), fun(t1)[0]**2 - fun(t1)[1]**2)
            Q.append(((a3[2] + b3[2]) * 2 - .02, [(a3[0], a3[1]), (b3[0], b3[1])], "linha"))
    Q.sort(key=lambda q: -q[0])
    L = []
    for _, pts, zc in Q:
        if zc == "linha":
            L.append(rf"\draw[accentcolor, line width=1.9pt] {P(pts)};")
            continue
        L.append(rf"\filldraw[fill=maincolor!{int(25 + 50 * (zc + 1) / 2)}, draw=white, line width=.4pt] {P(pts)} -- cycle;")
    o = R(0, 0, 0)
    L.append(rf"\filldraw[fill=accentcolor, draw=white, line width=.9pt] ({o[0]:.3f},{o[1]:.3f}) circle (.07);")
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



def lissajous():   # physics: Lissajous figure 3:2 over a faint 5:4
    L = []
    for a, b, d, col, w in ((5, 4, math.pi/2, "maincolor!22", .8), (3, 2, math.pi/2, "maincolor!85", 1.6)):
        pts = [(.9*math.sin(a*t + d), .9*math.sin(b*t)) for t in [2*math.pi*k/1200 for k in range(1201)]]
        L.append(rf"\draw[{col}, line width={w}pt] {P(pts)};")
    t = .35; L.append(rf"\filldraw[fill=accentcolor, draw=white, line width=1pt] ({.9*math.sin(3*t+math.pi/2):.3f},{.9*math.sin(2*t):.3f}) circle (.07);")
    return L


def pappus():   # projective geometry: Pappus's theorem, the three points on the accent line
    def lin(p, q, t): return (p[0] + t*(q[0] - p[0]), p[1] + t*(q[1] - p[1]))
    def inter(p1, p2, p3, p4):
        x1, y1 = p1; x2, y2 = p2; x3, y3 = p3; x4, y4 = p4
        d = (x1-x2)*(y3-y4) - (y1-y2)*(x3-x4)
        a = x1*y2 - y1*x2; b = x3*y4 - y3*x4
        return ((a*(x3-x4) - (x1-x2)*b)/d, (a*(y3-y4) - (y1-y2)*b)/d)
    l1 = ((-1, .75), (1, .45)); l2 = ((-1, -.85), (1, -.35))
    A = [lin(*l1, t) for t in (.12, .45, .85)]; B = [lin(*l2, t) for t in (.1, .5, .9)]
    X = [inter(A[0], B[1], A[1], B[0]), inter(A[0], B[2], A[2], B[0]), inter(A[1], B[2], A[2], B[1])]
    L = [rf"\draw[maincolor!45, line width=1pt] {P(l)};" for l in (l1, l2)]
    for i, j in ((0, 1), (1, 0), (0, 2), (2, 0), (1, 2), (2, 1)):
        L.append(rf"\draw[maincolor!70, line width=.8pt] {P([A[i], B[j]])};")
    e = (X[2][0] - X[0][0], X[2][1] - X[0][1]); m = math.hypot(*e); e = (e[0]/m, e[1]/m)
    L.append(rf"\draw[accentcolor, line width=1.4pt] {P([(X[0][0] - .25*e[0], X[0][1] - .25*e[1]), (X[2][0] + .25*e[0], X[2][1] + .25*e[1])])};")
    for p in A + B: L.append(rf"\filldraw[fill=maincolor, draw=white, line width=.8pt] ({p[0]:.3f},{p[1]:.3f}) circle (.055);")
    for p in X: L.append(rf"\filldraw[fill=accentcolor, draw=white, line width=.8pt] ({p[0]:.3f},{p[1]:.3f}) circle (.06);")
    return L


def voronoi():   # discrete geometry: a Voronoi diagram, two cells in the accent color
    random.seed(11); pts = []
    while len(pts) < 26:
        p = (random.uniform(-.95, .95), random.uniform(-.95, .95))
        if all(math.hypot(p[0]-q[0], p[1]-q[1]) > .25 for q in pts): pts.append(p)
    def clip(poly, a, b, c):   # keep a*x + b*y <= c
        out = []
        for i in range(len(poly)):
            p, q = poly[i], poly[(i+1) % len(poly)]
            fp, fq = a*p[0] + b*p[1] - c, a*q[0] + b*q[1] - c
            if fp <= 0: out.append(p)
            if fp*fq < 0:
                t = fp/(fp - fq); out.append((p[0] + t*(q[0]-p[0]), p[1] + t*(q[1]-p[1])))
        return out
    L = []
    for i, p in enumerate(pts):
        poly = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        for j, q in enumerate(pts):
            if i == j: continue
            a, b = q[0] - p[0], q[1] - p[1]; c = (q[0]**2 + q[1]**2 - p[0]**2 - p[1]**2)/2
            poly = clip(poly, a, b, c)
        col = "accentcolor!80" if i in (3, 17) else f"maincolor!{18 + (i*37) % 55}"
        L.append(rf"\filldraw[fill={col}, draw=white, line width=1.6pt] {P(poly)} -- cycle;")
        L.append(rf"\fill[white] ({p[0]:.3f},{p[1]:.3f}) circle (.025);")
    return L


def bst():   # computing: a binary search tree, the search path in the accent color
    L = []; nos = {}
    def pos(d, i): return (-.95 + 1.9*(i + .5)/2**d, .78 - d*.5)
    for d in range(4):
        for i in range(2**d): nos[(d, i)] = pos(d, i)
    cam = [(0, 0), (1, 1), (2, 2), (3, 5)]
    for (d, i), p in nos.items():
        if d < 3:
            for j in (2*i, 2*i + 1):
                q = nos[(d + 1, j)]; on = (d, i) in cam and (d + 1, j) in cam
                L.append(rf"\draw[{'accentcolor' if on else 'maincolor!45'}, line width={1.8 if on else 1.1}pt] {P([p, q])};")
    vals = {}
    k = [0]
    def inorder(d, i):
        if d > 3: return
        inorder(d + 1, 2*i); k[0] += 1; vals[(d, i)] = k[0]; inorder(d + 1, 2*i + 1)
    inorder(0, 0)
    for (d, i), p in nos.items():
        on = (d, i) in cam
        r = .12 if d < 3 else .105
        L.append(rf"\filldraw[fill={'accentcolor' if on else 'maincolor!' + str(85 - 12*d)}, draw=white, line width=1pt] ({p[0]:.3f},{p[1]:.3f}) circle ({r});")
        fonte = r"\scriptsize" if d < 3 else r"\tiny"
        L.append(rf"\node[white, font=\sffamily\bfseries{fonte}] at ({p[0]:.3f},{p[1]:.3f}) {{{vals[(d, i)]}}};")
    return L


def _primo(k): return k > 1 and all(k % d for d in range(2, int(k**.5) + 1))


def _espiral(N):
    grid = {(0, 0): 1}; x = y = 0; k = 1; dx, dy = 1, 0; passo = 1
    while k < N*N:
        for _ in range(2):
            for _ in range(passo):
                x += dx; y += dy; k += 1; grid[(x, y)] = k
            dx, dy = -dy, dx
        passo += 1
    return grid


def ulam():   # number theory: the Ulam spiral of primes; in the accent color the diagonal of Euler's n^2 + n + 41 (spiral starting at 41)
    N = 25; c = N//2; g = _espiral(N); s = 1.9/N; L = []
    for (x, y), k in g.items():
        if abs(x) > c or abs(y) > c: continue
        v = k + 40; X, Y = x*s, y*s
        euler = x == y and x <= 0 or x == -y + 1 and x > 0   # where n^2+n+41 falls
        if _primo(v):
            col = "accentcolor!90" if euler else "maincolor!80"
        else:
            col = "maincolor!8"
        L.append(rf"\fill[{col}] ({X-s*.42:.3f},{Y-s*.42:.3f}) rectangle ({X+s*.42:.3f},{Y+s*.42:.3f});")
    return L


def trefoil():   # topology: the trefoil knot, drawn back to front so the crossings show; its three arcs
                 # (from one under-crossing to the next) in three colors, as in a 3-coloring of the knot
    def p(t): return (-(math.sin(t) + 2*math.sin(2*t)), -(math.cos(t) - 2*math.cos(2*t)), -math.sin(3*t))
    n = 600; Q = [p(2*math.pi*k/n) for k in range(n + 1)]; sc = .3; segs = []
    for i in range(n):
        a, b = Q[i], Q[i+1]
        segs.append(((a[2] + b[2])/2, i, (sc*a[0], sc*a[1] - .05), (sc*b[0], sc*b[1] - .05)))
    L = []
    for z, i, a, b in sorted(segs):
        arco = 0 if 25 <= i < 225 else 1 if 225 <= i < 425 else 2   # the under-crossings are at i = 25, 225, 425 (n = 600)
        col = ("accentcolor!88", "maincolor", "maincolor!45")[arco]
        L.append(rf"\draw[white, line width=7pt, line cap=butt] {P([a, b])};")
        L.append(rf"\draw[{col}, line width=4.6pt, line cap=round] {P([a, b])};")
    return L


def hilbert():   # fractals: the Hilbert curve; one of the 16 repeated blocks, on a light square, in the accent color
    def d2xy(n, d):
        x = y = 0; s = 1; t = d
        while s < n:
            rx = 1 & (t // 2); ry = 1 & (t ^ rx)
            if ry == 0:
                if rx == 1: x, y = s - 1 - x, s - 1 - y
                x, y = y, x
            x += s*rx; y += s*ry; t //= 4; s *= 2
        return x, y
    n = 16; pts = [d2xy(n, d) for d in range(n*n)]; f = lambda x, y: (-.9 + 1.8*(x + .5)/n, -.9 + 1.8*(y + .5)/n)
    q = [f(*p) for p in pts]; B = 6   # block index
    xs = [pts[k][0] for k in range(16*B, 16*B + 16)]; ys = [pts[k][1] for k in range(16*B, 16*B + 16)]
    a0, b0 = f(min(xs) - .5, min(ys) - .5); a1, b1 = f(max(xs) + .5, max(ys) + .5)
    L = [rf"\fill[accentcolor!14] ({a0:.3f},{b0:.3f}) rectangle ({a1:.3f},{b1:.3f});",
         rf"\draw[maincolor!75, line width=1.5pt] {P(q[:16*B + 1])};",
         rf"\draw[maincolor!75, line width=1.5pt] {P(q[16*B + 15:])};",
         rf"\draw[accentcolor, line width=1.9pt] {P(q[16*B:16*B + 16])};"]
    return L


def spacetime():   # physics: a heavy star bends the sheet; a planet makes its own small dent; the orbit is a level circle around the well
    Mx, My, mR = .82*math.cos(-.35), .82*math.sin(-.35), .82
    def z(x, y): return -1.0/(1 + 3*(x*x + y*y)) - .22/(1 + 45*((x - Mx)**2 + (y - My)**2))
    a, b = math.radians(25), math.radians(47); sc = .8
    def V(x, y, zz):
        X = x*math.cos(a) - y*math.sin(a); Y = x*math.sin(a) + y*math.cos(a)
        return (X*sc, (Y*math.cos(b) + zz*math.sin(b))*sc + .2), Y*math.sin(b) - zz*math.cos(b)
    N = 30; M = 1.3; h = 2*M/N; objs = []
    for i in range(N):
        for j in range(N):
            x0, y0 = -M + i*h, -M + j*h
            pr = [V(x, y, z(x, y)) for x, y in ((x0, y0), (x0 + h, y0), (x0 + h, y0 + h), (x0, y0 + h))]
            r = math.hypot(x0 + h/2, y0 + h/2)
            objs.append((sum(p[1] for p in pr)/4, rf"\filldraw[fill=white, draw=maincolor!{int(24 + 36*max(0, 1 - r/M))}, line width=.4pt] {P([p[0] for p in pr])} -- cycle;"))
    r3 = .27; c, dc = V(0, 0, -1.0 + r3*.92)
    R = r3*sc
    objs.append((dc + .03, rf"\fill[accentcolor] ({c[0]:.3f},{c[1]:.3f}) circle ({R:.3f});"))
    # orbit: drawn just above the sheet, in pieces so the near side passes in front of the star
    K = 240
    for k in range(K):
        t0, t1 = 2*math.pi*k/K, 2*math.pi*(k + 1)/K
        p0, d0 = V(mR*math.cos(t0), mR*math.sin(t0), z(mR*math.cos(t0), mR*math.sin(t0)) + .02)
        p1, d1 = V(mR*math.cos(t1), mR*math.sin(t1), z(mR*math.cos(t1), mR*math.sin(t1)) + .02)
        objs.append(((d0 + d1)/2 - .005, rf"\draw[accentcolor!70, line width=1pt] {P([p0, p1])};"))
    # arrowhead showing the direction of motion, a little ahead of the planet
    t = -.35 + .55; p0, d0 = V(mR*math.cos(t), mR*math.sin(t), z(mR*math.cos(t), mR*math.sin(t)) + .02)
    p1, _ = V(mR*math.cos(t + .08), mR*math.sin(t + .08), z(mR*math.cos(t + .08), mR*math.sin(t + .08)) + .02)
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]; m = math.hypot(dx, dy); dx, dy = dx/m, dy/m
    tip = (p0[0] + .07*dx, p0[1] + .07*dy)
    tri = [tip, (p0[0] - .03*dy, p0[1] + .03*dx), (p0[0] + .03*dy, p0[1] - .03*dx)]
    objs.append((d0 - .01, rf"\fill[accentcolor!70] {P(tri)} -- cycle;"))
    q, dq = V(Mx, My, z(Mx, My) + .06)
    objs.append((dq - .02, rf"\filldraw[fill=maincolor, draw=white, line width=.8pt] ({q[0]:.3f},{q[1]:.3f}) circle (.06);"))
    return [o for _, o in sorted(objs, key=lambda o: -o[0])]


def zsquared():   # complex analysis: the image of a square grid under w = z^2; the curves still meet at right angles
    S = 1.2; n = 12; sc = .68; dy = -.98
    def w(x, y): return (sc*(x*x - y*y), sc*2*x*y + dy)
    L = []
    def curva(fun, col, lw):
        pts = [w(*fun(t)) for t in [S*k/120 for k in range(121)]]
        L.append(rf"\draw[{col}, line width={lw}pt] {P(pts)};")
    ca, cb = 8, 5   # the two accent curves: x = 8/12*S and y = 5/12*S
    x0, y0 = ca*S/n, cb*S/n; d = 2*S/n
    cel = [w(x0, y0), w(x0 + d, y0), w(x0 + d, y0 + d), w(x0, y0 + d)]
    pts = [w(x0 + d*t, y0) for t in (0, .5, 1)] + [w(x0 + d, y0 + d*t) for t in (.5, 1)] + [w(x0 + d*(1 - t), y0 + d) for t in (.5, 1)] + [w(x0, y0 + d*(1 - t)) for t in (.5,)]
    L.append(rf"\fill[accentcolor!25] {P(pts)} -- cycle;")
    for k in range(n + 1):
        c = S*k/n
        curva(lambda t, c=c: (c, t), "maincolor!" + str(30 + 40*k//n), .7)
        curva(lambda t, c=c: (t, c), "maincolor!" + str(30 + 40*k//n), .7)
    curva(lambda t: (x0, t), "accentcolor", 1.4); curva(lambda t: (t, y0), "accentcolor", 1.4)
    p = w(x0, y0); L.append(rf"\filldraw[fill=accentcolor, draw=white, line width=.8pt] ({p[0]:.3f},{p[1]:.3f}) circle (.045);")
    return L


def zeta():   # number theory: zeta(1/2 + it) in the complex plane, 0 <= t <= 40; it passes through 0 at each zero
    import mpmath   # only needed to regenerate this figure
    T = 40; n = 1600; pts = []
    for k in range(n + 1):
        z = mpmath.zeta(mpmath.mpc(.5, T*k/n)); pts.append((float(z.real), float(z.imag)))
    sc = .36; cx = -.25; Q = [(cx + sc*x, sc*y) for x, y in pts]
    L = [r"\draw[maincolor!25, line width=.5pt] (-1,0) -- (1,0);", r"\draw[maincolor!25, line width=.5pt] (-.25,-1) -- (-.25,1);"]
    m = len(Q)
    for i in range(0, m - 1, 40):
        L.append(rf"\draw[maincolor!{int(30 + 55*i/m)}, line width={.6 + .7*i/m:.2f}pt] {P(Q[i:i + 41])};")
    L.append(r"\filldraw[fill=accentcolor, draw=white, line width=.8pt] (-.25,0) circle (.05);")
    return L


def _cena(objs3, a=35, b=62, sc=.62, dy=0):
    a, b = math.radians(a), math.radians(b)
    def V(p):
        x, y, z = p; X = x*math.cos(a) - y*math.sin(a); Y = x*math.sin(a) + y*math.cos(a)
        return (sc*X, sc*(Y*math.cos(b) + z*math.sin(b)) + dy), Y*math.sin(b) - z*math.cos(b)
    out = []
    for kind, pts, style in objs3:
        pr = [V(p) for p in pts]; d = sum(q[1] for q in pr)/len(pr)
        if kind == "poly": out.append((d, rf"\filldraw[{style}] {P([q[0] for q in pr])} -- cycle;"))
        else: out.append((d - .06, rf"\draw[{style}] {P([q[0] for q in pr])};"))
    return [s for _, s in sorted(out, key=lambda o: -o[0])]


def _plano(o, u, v, n, style):   # parallelogram o + s u + t v, 0<=s,t<=1, cut in n x n pieces
    out = []
    for i in range(n):
        for j in range(n):
            q = [tuple(o[k] + (i + di)/n*u[k] + (j + dj)/n*v[k] for k in range(3)) for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1))]
            out.append(("poly", q, style))
    return out


def _reta(p, q, n, style):
    return [("line", [tuple(p[k] + (q[k] - p[k])*i/n for k in range(3)), tuple(p[k] + (q[k] - p[k])*(i + 1)/n for k in range(3))], style) for i in range(n)]


def skewlines():   # analytic geometry: skew lines and their common perpendicular
    o = []; S = 1.1
    p1, d1 = (0, 0, -.45), (1, .35, 0); p2, d2 = (0, 0, .45), (-.3, 1, 0)
    # the plane through the first line, centered at the foot of the common perpendicular
    plano = _plano((p1[0] - S, p1[1] - S, p1[2]), (2*S, 0, 0), (0, 2*S, 0), 10, "fill=maincolor!8, draw=maincolor!8, line width=.3pt")
    o += _reta(tuple(p1[k] - 1.25*d1[k] for k in range(3)), tuple(p1[k] + 1.25*d1[k] for k in range(3)), 30, "maincolor, line width=1.6pt")
    o += _reta(tuple(p2[k] - 1.15*d2[k] for k in range(3)), tuple(p2[k] + 1.15*d2[k] for k in range(3)), 30, "maincolor!55, line width=1.6pt")
    o += _reta(p1, p2, 6, "accentcolor, line width=1.4pt")
    # seen from above, the plane is under everything: drawn first, so the line on it is not cut
    out = _cena(plano, a=30, b=60, sc=.62, dy=.05) + _cena(o, a=30, b=60, sc=.62, dy=.05)
    a, b = math.radians(30), math.radians(60)
    for p in (p1, p2):
        x, y, z = p; Yv = x*math.sin(a) + y*math.cos(a)
        out.append(rf"\filldraw[fill=accentcolor, draw=white, line width=.8pt] (0,{.62*(Yv*math.cos(b) + z*math.sin(b)) + .05:.3f}) circle (.045);")
    return out


def golden():    # basic mathematics: Euclid's extreme and mean ratio; the golden rectangle and its spiral
    phi = (1 + 5 ** .5) / 2
    k = 1.9 / phi
    T = lambda x, y: ((x - phi / 2) * k, (y - .5) * k)
    x0, y0, x1, y1 = 0.0, 0.0, phi, 1.0      # the rectangle still to be cut
    L, arcos = [], []
    for i in range(10):
        lado = ["left", "top", "right", "bottom"][i % 4]
        if lado == "left":
            s = y1 - y0; q = (x0, y0, x0 + s, y1); x0 += s; c, a = (q[2], q[1]), 180
        elif lado == "top":
            s = x1 - x0; q = (x0, y1 - s, x1, y1); y1 -= s; c, a = (q[0], q[1]), 90
        elif lado == "right":
            s = y1 - y0; q = (x1 - s, y0, x1, y1); x1 -= s; c, a = (q[0], q[3]), 0
        else:
            s = x1 - x0; q = (x0, y0, x1, y0 + s); y0 += s; c, a = (q[2], q[3]), -90
        tinta = min(8 + 11 * i, 85)
        L.append(rf"\filldraw[fill=maincolor!{tinta}, draw=white, line width={max(1.4 - .12 * i, .4):.2f}pt] "
                 + P([T(q[0], q[1]), T(q[2], q[1]), T(q[2], q[3]), T(q[0], q[3])]) + " -- cycle;")
        cx, cy = T(*c)
        # the quarter circle, sampled (the site converter reads points, not arcs)
        n = max(4, int(40 * s))
        for j in range(0 if not arcos else 1, n + 1):
            t = math.radians(a - 90 * j / n)
            arcos.append((cx + s * k * math.cos(t), cy + s * k * math.sin(t)))
    L.append(r"\draw[accentcolor, line width=1.6pt] " + P(arcos) + ";")   # one path: the arcs join smoothly
    return L


FIGURAS = {"koch": koch, "petersen": petersen, "fourier": fourier, "binomial": binomial, "lorenz": lorenz,
           "cayley": cayley, "riemann": riemann, "saddle": saddle, "pythagoras": pythagoras, "cone": cone,
           "sierpinski": sierpinski, "commutative": commutative, "predatorprey": predatorprey,
           "bst": bst, "lissajous": lissajous, "spacetime": spacetime, "hilbert": hilbert, "ulam": ulam, "trefoil": trefoil,
           "pappus": pappus, "voronoi": voronoi, "zsquared": zsquared, "zeta": zeta, "skewlines": skewlines,
           "golden": golden}

if __name__ == "__main__":
    import sys
    aqui = pathlib.Path(__file__).parent
    so = sys.argv[1:]   # optional: only these figures
    for nome, f in FIGURAS.items():
        if so and nome not in so:
            continue
        linhas = [f"% Generated by template/figures/make_covers.py ({nome}). Do not edit by hand.",
                  r"\begin{tikzpicture}[scale=2.4, line join=round, line cap=round]",
                  r"\useasboundingbox (-1.08,-1.08) rectangle (1.08,1.08);"] + f() + [r"\end{tikzpicture}"]
        (aqui / f"{nome}.tex").write_text("\n".join(linhas) + "\n", encoding="utf-8")
    print("ok")
