# HTML version of the book

GitHub builds the HTML on its own: on every push to `main`, the workflow
`.github/workflows/html.yml` runs `template/html/build.py` and publishes the result to GitHub Pages.
You just edit the LaTeX as usual.

## Enable it (once)
1. On GitHub, open the repository → **Settings → Pages → Source: GitHub Actions**.
2. Push to `main`. The address appears under Settings → Pages
   (and in the Actions tab, in the `deploy` job).

## Shared with the PDF
- `main.tex`: the order of `\part` and `\include` applies to both.
- `macros.tex`: macros and environment aliases. Put any new macro you use in
  formulas here, so the PDF and the HTML both see it.
- TikZ figures: compiled with real LaTeX (same preamble as the PDF)
  and converted to SVG. Nothing to change.

## HTML only
- `template/html/preamble.tex`: simple equivalents of the class environments
  (`theorem`, `definition`, `example`, `exercise`, `remark`, ...). If you add a new environment to
  `template/azulejo.cls`, declare an equivalent here.
- `template/html/style.css`: appearance (phone and desktop).

## Run it on your computer
You need a full TeX Live, `latexml`, `biber`, `gnuplot` and `poppler-utils`:

    python3 template/html/build.py              # everything; result in site/index.html
    python3 template/html/build.py --sem-figs   # reuse the existing figures (faster)

(`--sem-figs` means "without figures": it skips recompiling them and reuses `build/figs`.)

LaTeXML warnings go to `build/web/latexml.log`.
