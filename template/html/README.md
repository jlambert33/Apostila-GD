# Versão HTML da apostila

O GitHub gera o HTML sozinho: a cada push na `main`, o workflow
`.github/workflows/html.yml` roda `template/html/build.py` e publica no GitHub Pages.
Você só edita o LaTeX como sempre.

## Ativar (uma vez)
1. Repositório no GitHub → **Settings → Pages → Source: GitHub Actions**.
2. Faça push na `main`. O endereço aparece em Settings → Pages
   (e na aba Actions, no job `deploy`).

## O que é compartilhado com o PDF
- `main.tex`: a ordem de `\part` e `\include` vale para os dois.
- `macros.tex`: macros e ambientes (`\R`, `\sen`, `sol`, ...). Coloque aqui
  qualquer macro nova que use em fórmulas; assim PDF e HTML enxergam a mesma.
- Figuras TikZ: compiladas com o LaTeX de verdade (mesmo preâmbulo do PDF)
  e viram SVG. Não precisa mudar nada.

## Só vale para o HTML
- `template/html/preamble.tex`: equivalentes simples dos ambientes da classe
  (`teo`, `defic`, `exem`, `exer`, `obs`...). Se criar um ambiente novo na
  `template/azulejo.cls`, declare um equivalente aqui.
- `template/html/style.css`: aparência (celular e computador).

## Rodar no seu computador
Precisa de TeX Live completo, `latexml`, `biber`, `gnuplot`, `poppler-utils`:

    python3 template/html/build.py              # tudo; resultado em site/index.html
    python3 template/html/build.py --sem-figs   # reaproveita as figuras (mais rápido)

Avisos do LaTeXML ficam em `build/web/latexml.log`.
