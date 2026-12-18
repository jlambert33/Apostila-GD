# Licenses

Azulejo, by Jordan Lambert, has two parts with different licenses.

Jordan Lambert first adapted *The Legrand Orange Book* by hand; he then improved the class and wrote the
website generator with Claude (Anthropic), an AI assistant, which wrote most of the new code under his
direction and review.

| Part | Files | License |
|---|---|---|
| LaTeX class and PDF layout | `azulejo.cls`, `preamble.tex`, `hints.sty`, `index.ist`, `languages/`, `figures/*.tex`, `images/` | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| Site generator | everything in `html/` (except `html/fonts/`), `figures/*.py` | [MIT](html/LICENSE) |
| Web fonts | `html/fonts/` | their own licenses, in `html/fonts/LICENSE-*` and `OFL-*` |
| Icons of the remark themes | `fontawesome5` (PDF), icons in `html/style.css` (website) | Font Awesome Free 5, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

**Why two licenses.** The class derives from *The Legrand Orange Book* (version 3.1) by Vel
(LaTeXTemplates.com) and Mathias Legrand, released under CC BY-NC-SA 4.0. Derived work must keep that
license: you may share and adapt it, with credit, for non-commercial purposes, under the same license.
The site generator is new code and uses the more permissive MIT license.

**Your own document** (chapters, `config.tex`, figures you draw) is yours: choose any license you like.
