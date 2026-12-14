"""Gera modelo/cabecalho/toro.tex e modelo/cabecalho/moebius.tex: superfícies da capa em TikZ.

As faces usam a cor `cormodelo` misturada com branco, então mudam junto com a paleta.
Rode uma vez (python3 modelo/cabecalho/gerar_superficies.py) se mudar a forma ou o ângulo.
"""
import math, pathlib

def faces(tipo):
    R, r = 2.2, 0.9
    def X(u, v):
        if tipo == "toro":
            return ((R + r*math.cos(v))*math.cos(u), (R + r*math.cos(v))*math.sin(u), r*math.sin(v))
        s = v/math.pi - 1
        return ((2 + s*math.cos(u/2))*math.cos(u), (2 + s*math.cos(u/2))*math.sin(u), s*math.sin(u/2))
    nu, nv = (34, 15) if tipo == "toro" else (40, 6)
    a, b = (math.radians(-62), math.radians(24)) if tipo == "toro" else (math.radians(-55), math.radians(120))
    def rot(p):
        x, y, z = p
        x, y = x*math.cos(b) - y*math.sin(b), x*math.sin(b) + y*math.cos(b)
        y, z = y*math.cos(a) - z*math.sin(a), y*math.sin(a) + z*math.cos(a)
        return (x, y, z)
    L = (-.35, .55, .76); n = math.sqrt(sum(c*c for c in L)); L = tuple(c/n for c in L)
    out = []
    for i in range(nu):
        for j in range(nv):
            us = (2*math.pi*i/nu, 2*math.pi*(i+1)/nu)
            vs = (2*math.pi*j/nv, 2*math.pi*(j+1)/nv)
            P = [rot(X(us[0], vs[0])), rot(X(us[1], vs[0])), rot(X(us[1], vs[1])), rot(X(us[0], vs[1]))]
            e1 = [P[2][k]-P[0][k] for k in range(3)]; e2 = [P[3][k]-P[1][k] for k in range(3)]
            N = (e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0])
            nn = math.sqrt(sum(c*c for c in N)) or 1
            d = abs(sum(N[k]*L[k] for k in range(3))/nn)
            out.append((sum(p[2] for p in P)/4, P, d))
    out.sort(key=lambda f: f[0])
    return out

def tikz(tipo):
    F = faces(tipo)
    xs = [p[0] for f in F for p in f[1]]; ys = [p[1] for f in F for p in f[1]]
    cx, cy = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2
    linhas = [f"% Gerado por modelo/cabecalho/gerar_superficies.py ({tipo}). Não edite à mão.",
              r"\begin{tikzpicture}[line join=round, draw=cormodelo!70, line width=.25pt]"]
    for _, P, d in F:
        pct = round(90 - 78 * d ** 1.2)   # quanto de cormodelo (claro onde a luz bate)
        pts = " -- ".join(f"({p[0]-cx:.3f},{p[1]-cy:.3f})" for p in P)
        linhas.append(rf"\filldraw[fill=cormodelo!{pct}] {pts} -- cycle;")
    linhas.append(r"\end{tikzpicture}")
    return "\n".join(linhas) + "\n"

aqui = pathlib.Path(__file__).parent
for t, nome in (("toro", "toro.tex"), ("moebius", "moebius.tex")):
    (aqui / nome).write_text(tikz(t), encoding="utf-8")
print("ok")

