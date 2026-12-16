# Instruções para assistentes de IA

Estas são as notas de aula de **Geometria Diferencial** (Jordan Lambert, UFF Volta Redonda), escritas com
o modelo **Azulejo**: os mesmos arquivos LaTeX geram o PDF (sincronizado com o Overleaf) e o site.

## Regras do autor

- Responda em português, de forma breve.
- Só faça commit ou push no `main` quando o autor pedir. Trabalhe em um branch.
- O PDF não pode quebrar: o Overleaf compila a partir do `main`.
- Antes de decidir algo visual, mostre capturas de tela (PDF e site).

## Onde editar

| Arquivo | Para |
|---|---|
| `capitulos/*.tex`, `main.tex` | o texto e a ordem das partes e aulas |
| `config.tex` | título, autor, idioma, cores, capa, padrões |
| `macros.tex` | macros usadas em fórmulas (o site também lê este arquivo) |
| `preambulo.tex` | pacotes próprios destas notas (confira se o site continua gerando) |
| `paginas_iniciais.tex`, `paginas_finais.tex` | capa, prefácio, sumário; bibliografia e apêndices |
| `html/site.json` | opções do site |

**Nunca edite `template/`.** É o modelo Azulejo, substituído a cada atualização. Uma mudança no modelo
vai para https://github.com/jlambert33/azulejo (issue ou pull request), e chega aqui pela atualização.

Não edite nem faça commit de arquivos gerados: `site/`, `build/`, `main.pdf`, `*.aux`, `*.log` etc.

## Ambientes e comandos

Os capítulos usam nomes antigos, definidos em `macros.tex` como apelidos dos ambientes do modelo:
`teo` (theorem), `prop`, `lema`, `coro`, `defic` (definition), `exem` (example), `exer` (exercise),
`obs` (remark). Use os mesmos nomes no texto novo, para manter o padrão.

    \begin{exer} enunciado \begin{hint} dica \end{hint} \begin{answer} resposta \end{answer} \end{exer}
    \begin{supplementaryexercises} ... \end{supplementaryexercises}   % fim de cada parte
    \backchapter{Título}            % capítulo sem número, em vez de \chapter*
    \defsymbol{\kappa}{curvatura}   % entrada da lista de símbolos (\printsymbols imprime a lista)
    \video{url}{título}  \geogebra{url}{título}  \link{url}{título}
    \index{termo}                   % índice remissivo, também usado na busca do site

A lista completa de opções está no apêndice "Reference: every option" do exemplo do modelo
(`chapters/reference.tex` em jlambert33/azulejo).

## O que quebra o site

- O site é gerado pelo LaTeXML. Um pacote que funciona no PDF pode não funcionar no site: depois de
  acrescentar um, gere o site e leia os avisos.
- Macros usadas em fórmulas ficam em `macros.tex`, não nos capítulos nem em `preambulo.tex`.
- Figuras TikZ viram SVG por LaTeX de verdade; gráficos com `gnuplot` (`tkz-fct`) precisam de
  `-shell-escape`.
- Não ajuste o PDF com posições absolutas, `\vspace` ou quebras de página manuais: o site os ignora.

## Gerar e conferir

    latexmk -pdf -shell-escape main.tex                # o PDF (248 páginas)
    python3 template/html/build.py --pdf main.pdf      # o site, em site/ (cerca de 20 minutos)
    python3 template/html/smoke_test.py site           # abre todas as páginas: espere 0 falhas

Cada push no `main` gera e publica o PDF e o site; se o build falhar, o site anterior continua no ar.

## Atualizar o modelo

A ação "Atualizar o modelo Azulejo" (`.github/workflows/azulejo-update.yml`) procura uma versão nova
toda segunda-feira e abre um pull request que troca `template/` e `.azulejo-version`, com o changelog
na descrição. Revise e faça o merge; não copie arquivos do modelo à mão.
