# Plano: modelo LaTeX + HTML a partir da Apostila de GD

Objetivo: transformar o visual e o gerador do site desta apostila num **modelo reutilizável**,
num repositório próprio, e fazer esta apostila **usar o modelo** e receber as atualizações dele.

Regra de trabalho: nada é publicado (push na `main` / deploy) sem o pedido do Jordan.

## 1. Primeira decisão: separar `modelo/` de `config.tex`

Antes de extrair qualquer coisa, dividir os arquivos em dois grupos.

- **`modelo/`** — tudo que é do modelo e **não é editado** na apostila:
  - a classe (`LegrandOrangeBook.cls`, renomeada);
  - `cabecalho/` (figuras, ladrilhos, toro, geradores);
  - `dicas.sty`;
  - o gerador do site (`html/`: `build.py`, `app.js`, `style.css`, `sw.js`, ícones).
- **Fora de `modelo/`** — o que é da apostila:
  - `main.tex` (só a estrutura do livro);
  - `config.tex` com todas as escolhas: cores, capa (título, sobretítulo, subtítulo, autor, logo, estilo, figura, posição), ladrilhamento das aulas, estilo das partes, ornamentos;
  - `capitulos/`, `biblio.bib`, `Images/`, `paginas_*.tex`, `macros.tex`.

**Teste da separação:** trocar a pasta `modelo/` inteira por uma versão nova não pode desfazer nada da apostila.

## 2. O que hoje está fixo e precisa virar opção (em `config.tex` ou `site.json`)

- UFF, "Notas de aula", nome e sigla do site.
- Nome do app instalável (PWA "Apostila GD"), ícones, cor do tema.
- Endereço do site (`jordan.mat.br/Apostila-GD`).
- Client ID do Google (sincronização pelo Drive) — opcional; sem ele, o botão de conta some.
- Formulário de "Sugerir correção" (id e campos do Google Form) — opcional.
- Política de privacidade (texto com o nome do autor).
- Textos da capa do site ("Como usar este site", direitos autorais).

## 3. Ligação apostila → modelo (atualizações)

- **Não usar submódulo do Git:** o Overleaf não busca submódulos; a pasta chegaria vazia.
- **Usar uma ação do GitHub** no repositório da apostila:
  - verifica, por exemplo, uma vez por semana, se há versão nova (tag) do modelo;
  - se houver, abre um **pull request** substituindo `modelo/` pela versão nova;
  - o Jordan revisa e aprova pelo celular. Nada entra sozinho.
- **Alternativa manual:**
  `git subtree pull --prefix=modelo https://github.com/jlambert33/<modelo> <tag> --squash`
- O modelo terá **versões numeradas** (1.0, 1.1…), e a atualização pega uma versão publicada, nunca o que está em andamento.

## 4. O repositório do modelo

- **Nome:** **Azulejo** (decidido em 14/12/2026). Repositório novo e público criado pelo Jordan; o antigo será arquivado.
  Nome técnico em minúsculas: repositório `azulejo`, classe `azulejo.cls`. O jogo "azul" fica no logotipo, não na grafia.
- **Licença:** CC BY-NC-SA 4.0, obrigatória por derivar do Legrand Orange Book. Dar crédito a Mathias Legrand e Goro Akechi.
- **Conteúdo:**
  - `modelo/`;
  - um documento de exemplo curto (2 aulas, todas as caixas, uma figura TikZ, exercícios com dicas);
  - `config.tex` de exemplo comentado;
  - a ação de atualização para quem usar.
- **LEIA-ME:**
  - como começar no Overleaf;
  - como publicar o site no GitHub Pages;
  - como mudar cores, capa e ladrilhamento.
- **Decidido:** site incluído, mas **opcional** — o modelo compila só o PDF no Overleaf sem tocar no site;
  o site (LaTeXML + Python + GitHub Actions) se liga com um passo a passo. O diferencial é PDF + site de estudo
  a partir do mesmo LaTeX, com a mesma identidade visual.

## 5. Ordem sugerida

1. Separar `modelo/` e `config.tex` **dentro desta apostila** (num branch), sem mudar o resultado.
   Conferir: PDF idêntico (comparar páginas renderizadas) e site passando no teste de fumaça.
2. Tirar do código tudo o que é específico (seção 2) para a configuração.
3. Criar o repositório do modelo com `modelo/` + exemplo + LEIA-ME; publicar a versão 1.0.
4. Na apostila, trocar `modelo/` pela versão do repositório e instalar a ação de atualização.
5. Testar uma atualização de ponta a ponta: mudar algo no modelo, lançar a 1.0.1, ver o pull request chegar na apostila.

## Em paralelo (outra conversa): revisão do texto

- Uma aula por vez, num branch.
- Pendências conhecidas:
  - "Curva paramentrizada" na Def. 1.1;
  - "Capítulos" no Prefácio;
  - 13 linhas largas demais (a maior, cerca de 22 pt);
  - duas caixas de exemplo que quebram mal entre páginas.
