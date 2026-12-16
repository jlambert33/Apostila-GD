# Plano: modelo LaTeX + HTML a partir das notas de aula de Geometria Diferencial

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

## 2b. Idioma (padrão: inglês)

- **Quem decide:** os dois, cada um uma parte.
  - **O autor** define o idioma do documento em `config.tex` (`\idioma{en}`, padrão `en`; também `pt`, `es`...).
    Isso vale para o PDF e o site: "Theorem/Teorema", "Lecture/Aula", "Proof/Demonstração", "Exercises", "Contents",
    datas, hifenização (babel) e o idioma padrão da interface do site.
  - **O leitor** pode trocar só a **interface do app** (menus, Configurações, ajuda, avisos) em Configurações → Idioma.
    O texto do livro continua no idioma do autor.
- **Como:**
  - LaTeX: um arquivo de termos por idioma (`modelo/idiomas/en.tex`, `pt.tex`), carregado por `\idioma`.
  - Site: todos os textos do `app.js` saem para `modelo/html/i18n/en.json`, `pt.json`; o `build.py` lê `\idioma` e
    grava o padrão; o app escolhe: preferência do leitor → idioma do autor → inglês.
  - Começar com inglês e português; outro idioma = um `.tex` + um `.json` novos (contribuição fácil).
- **Teste:** compilar o exemplo em `en` e em `pt` e conferir que nenhum texto fixo sobrou (busca por palavras em português no `app.js`).

## 2a. Feito no passo 2 (15/12/2026)

- **Tudo o que o autor vê está em inglês** (decisão de 15/12/2026): a pasta `modelo/` virou `template/`
  (`azulejo.cls`, `preamble.tex`, `hints.sty`, `index.ist`, `languages/`, `figures/`, `images/`, `html/`);
  comandos do `config.tex` (`\doclanguage`, `\booktitle`, `\supertitle`, `\booksubtitle`, `\bookauthor`,
  `\coverlogo`, `\coverpattern`, `\coverstyle`, `\coverfigure`, `\chapterpattern`, `\partstyle`...), valores
  das opções (`triangles | hat | penrose | hexagons | band | none`, `torus | moebius`, `classic | footer`,
  `above | below`, `mixed-list | mixed | side | dark | numeral | center`), cores (`maincolor`, `accentcolor`,
  `boxcolor`, `examplecolor`), chaves do `html/site.json`, comentários e mensagens. Os nomes internos do
  código (variáveis do `build.py`/`app.js`, classes CSS, chaves `gd-` do navegador) ficaram como estavam.
- **Ambientes do modelo em inglês:** `theorem`, `proposition`, `lemma`, `corollary`, `definition`, `example`,
  `exercise`, `remark`, `hint`, `answer`. A apostila mantém `teo`, `prop`, `lema`, `coro`, `defic`, `exem`,
  `exer`, `obs` como apelidos em `macros.tex` (vale para o PDF e o site); os capítulos não mudaram.
- **Idioma:** `\doclanguage{pt}` no `config.tex`; termos em `template/languages/<código>.tex` (`\termlecture`...),
  que o `config.tex` pode sobrescrever. Interface do site: textos-fonte em inglês no código, traduções em
  `template/html/i18n/<código>.json` (hoje `pt.json`); o leitor troca em Configurações → Idioma (botões com a sigla: EN, PT...; ao abrir, vale o idioma do documento).
  `python3 template/html/i18n/check_i18n.py` confere se falta tradução.
- **Site configurável** em `html/site.json`: nome do app, linha da lateral, créditos, nota da licença, logo,
  cor do tema, nome do PDF, prefixo dos dados no navegador (`storage_prefix`; um por site no mesmo domínio),
  `id` (Drive/backup/cache), `google_client_id` e `correction_form` (opcionais: sem eles somem o login e o lápis),
  `privacy_page` (sem o arquivo, some a página e o link). O endereço do site não aparece no código.
  Diferença do plano: sem Client ID, o botão de conta **fica**, só com exportar/importar dados.
- Conferido: PDF em português idêntico (248 páginas, pixel a pixel), páginas HTML idênticas fora o caminho dos
  ícones, capturas do site iguais, teste de fumaça e de suavidade sem falhas; PDF e site compilados também em inglês.

## 2c. O que já existe parecido (busca feita em 14/12/2026)

- **BookML** (V. L. Mantova, Leeds): o mais próximo. LaTeX → HTML pelo LaTeXML, modelo no Overleaf, GitHub,
  visual estilo GitBook, pacote SCORM para Moodle. Não tem identidade visual comum com o PDF nem ferramentas de estudo.
  **Testar antes da 1.0** para ver o que dá para reaproveitar ou citar.
- **lwarp** e **tex4ht/make4ht:** convertem LaTeX em HTML usando o próprio TeX; exigem instalação local e ajustes.
- **PreTeXt:** PDF + HTML + EPUB muito completo, mas o texto é escrito em XML, não em LaTeX.
- **Ximera:** cursos interativos a partir de LaTeX; exige servidor próprio.
- **Quarto / bookdown / Jupyter Book** e o fluxo de McMillan e Boyden (arXiv 2603.28494, Obsidian + Quartz): escritos em Markdown.
- **Diferencial do Azulejo:** LaTeX comum (funciona no Overleaf), **mesmo visual no PDF e no site**, site de **estudo**
  (marcadores, grifos, progresso, exercícios feitos/dúvida, sincronização pelo Drive, leitura offline, app instalável)
  e publicação sem instalar nada (GitHub Actions).

## 2d. Teste do BookML (15/12/2026)

- Compilado o mesmo `web.tex` do nosso site (aulas, figuras já em SVG) com o BookML (última versão), só
  acrescentando `\usepackage{bookml/bookml}`. Funcionou sem mudar os capítulos; 94 páginas (corta por seção).
- **Faz parecido:** LaTeXML, visual GitBook, busca, tamanho da letra/tema, menu para baixar o PDF.
- **Tem e nós não:** pacote SCORM para Moodle; texto alternativo de figuras (`\bmlDescription`); compila só o que
  mudou (make); TikZ em SVG automático por `\bmlImageEnvironment` (nós fazemos o mesmo no `build.py`).
- **Não tem:** visual do PDF (caixas, cores, fontes), marcadores, grifos, progresso, exercícios feito/dúvida,
  sincronização, leitura offline. Carrega jQuery e Fuse.js de CDN: sem internet, menu e busca não funcionam.
- **Licença GPLv3:** não dá para copiar código dele para o modelo sem o modelo virar GPL. Dá para citar e
  reimplementar ideias (SCORM, texto alternativo).
- **Decisão sugerida:** não depender do BookML; citar no LEIA-ME como alternativa; considerar SCORM e texto
  alternativo como itens futuros do Azulejo.

## 3. Ligação apostila → modelo (atualizações)

- **Não usar submódulo do Git:** o Overleaf não busca submódulos; a pasta chegaria vazia.
- **Usar uma ação do GitHub** no repositório da apostila:
  - verifica, por exemplo, uma vez por semana, se há versão nova (tag) do modelo;
  - se houver, abre um **pull request** substituindo `template/` pela versão nova;
  - o Jordan revisa e aprova pelo celular. Nada entra sozinho.
- **Alternativa manual:**
  `git subtree pull --prefix=template https://github.com/jlambert33/<modelo> <tag> --squash`
- O modelo terá **versões numeradas** (1.0, 1.1…), e a atualização pega uma versão publicada, nunca o que está em andamento.

## 3a. Feito no passo 5 (15/12/2026)

- `jlambert33/azulejo` publicado (v1.0.0); a pasta `template/` da apostila é idêntica à da versão.
- `.azulejo-version` registra a versão instalada; `.github/workflows/azulejo-update.yml` verifica toda
  segunda (ou pela aba Actions) e, se houver versão nova, abre um pull request trocando `template/`.
- Regra: mudanças no modelo são feitas no `azulejo` e lançadas como versão; edições diretas em `template/`
  da apostila são substituídas na atualização seguinte.

## 4. O repositório do modelo

- **Nome:** **Azulejo** (decidido em 14/12/2026). Repositório novo e público criado pelo Jordan; o antigo será arquivado.
  Nome técnico em minúsculas: repositório `azulejo`, classe `azulejo.cls`. O jogo "azul" fica no logotipo, não na grafia.
- **Licença:** CC BY-NC-SA 4.0, obrigatória por derivar do Legrand Orange Book. Dar crédito a Mathias Legrand e Goro Akechi.
- **Conteúdo:**
  - `template/`;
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

## 4b. Outros itens que não podem faltar

- **Licenças separadas:** a classe deriva do Legrand Orange Book (CC BY-NC-SA 4.0, obrigatório); o gerador do site
  (`build.py`, `app.js`, `style.css`, `sw.js`) é código novo e pode ter licença de software (ex.: MIT), o que facilita
  contribuições. **Decidido em 15/12/2026:** classe CC BY-NC-SA 4.0, gerador do site MIT (`template/LICENSE.md`, `template/html/LICENSE`).
- **Fontes e créditos:** listar Charis SIL (OFL), STIX Two (OFL), XCharter (Bitstream/LPPL), Latin Modern (GUST)
  e o pacote do ladrilhamento chapéu (só para regenerar).
- **Pacotes próprios no LaTeXML:** o que o LaTeXML não entende (ex.: `dicas.sty`) precisa de um arquivo `.ltxml`
  ou de `\iflatexml`. Documentar como o autor adiciona macros próprias sem quebrar o site.
- **Exemplo de demonstração publicado** (site + PDF) no próprio repositório, para mostrar o resultado.
- **Teste automático no modelo:** o teste de fumaça roda a cada versão (links, figuras, LaTeX vazado, fórmulas).
- **Partes opcionais do site:** sincronização pelo Google (precisa de Client ID próprio), formulário de correção,
  política de privacidade; sem configuração, somem sem erro.
- **Acessibilidade:** MathML, texto alternativo das figuras, contraste dos temas; citar como vantagem.
- **Registro de mudanças** (CHANGELOG) e versões numeradas, para a ação de atualização.

## 5. Ordem sugerida

1. Separar `template/` e `config.tex` **dentro desta apostila** (num branch), sem mudar o resultado.
   Conferir: PDF idêntico (comparar páginas renderizadas) e site passando no teste de fumaça.
2. Tirar do código tudo o que é específico (seção 2) para a configuração, e os textos da interface para os
   arquivos de idioma (seção 2b), com inglês como padrão.
3. Testar o BookML (seção 2c) e decidir as licenças (seção 4b).
4. Criar o repositório do modelo com `template/` + exemplo + LEIA-ME; publicar a versão 1.0.
5. Na apostila, trocar `template/` pela versão do repositório e instalar a ação de atualização.
6. Testar uma atualização de ponta a ponta: mudar algo no modelo, lançar a 1.0.1, ver o pull request chegar na apostila.

## 6. Itens futuros: texto alternativo das figuras e pacote SCORM (plano, 15/12/2026)

Ordem: primeiro o texto alternativo (pequeno, útil para todos), depois o SCORM (maior, só para quem usa Moodle).
Os dois entram numa versão do modelo (1.2.0) e chegam à apostila pelo pull request de atualização.

### 6.1 Texto alternativo das figuras

- **Hoje:** cada figura do site vira `<object role="img" aria-label="Figure">`; o leitor de tela só diz "Figura".
  O PDF não tem descrição nenhuma.
- **Como o autor escreve:** `\figdescription{Parábola com o vetor tangente em um ponto}` logo antes do
  `tikzpicture` ou do `\includegraphics` (ideia do `\bmlDescription` do BookML, escrita de novo, sem copiar código GPL).
  Sem a descrição, o site usa a legenda (`\caption`) e, sem legenda, continua "Figure".
- **PDF:** o comando não imprime nada. Opcional, mais tarde: `\pdftooltip` ou o texto como `/Alt` quando o
  LaTeX marcado (tagpdf) estiver estável no Overleaf.
- **Site:** o `build.py` lê a descrição junto com a figura (já numera cada `tikzpicture`) e põe no
  `aria-label` e num `<title>` dentro do SVG.
- **Verificação:** teste de fumaça novo: toda figura tem `aria-label` diferente de "Figure" quando há descrição;
  o PDF não muda (comparar páginas). Na apostila: escrever as descrições das ~45 figuras é trabalho de texto
  (pode ser feito aos poucos; sem descrição nada quebra).
- **Esforço:** pequeno (1 sessão), mais o tempo de escrever as descrições.

### 6.2 Pacote SCORM para Moodle

- **Objetivo:** um arquivo `.zip` que o professor sobe no Moodle como atividade SCORM; o aluno lê o site dentro
  do Moodle, e o Moodle registra que ele abriu e o progresso. Para quem não usa Moodle, nada muda.
- **Formato:** SCORM 1.2 (o mais bem suportado pelo Moodle). Um único SCO: o livro inteiro.
- **Como gerar:** `python3 template/html/build.py --scorm` (e um passo opcional no workflow) gera
  `site-scorm.zip` com o site e um `imsmanifest.xml` na raiz (título, um item com o livro, a lista de arquivos).
- **Comunicação com o Moodle:** uma página de entrada `scorm.html` encontra a API do Moodle (`LMSInitialize`,
  `LMSSetValue`, `LMSCommit`, `LMSFinish`) e abre o livro num quadro interno. Assim a sessão é aberta uma vez
  só, mesmo com o aluno passando de uma aula para outra (cada página nova do site não reabre a sessão).
  O `app.js`, quando está dentro do pacote, avisa a página de entrada a cada mudança de progresso.
- **O que o Moodle recebe:**
  - `cmi.core.lesson_status`: `incomplete` ao abrir; `completed` quando todas as aulas foram lidas
    (o site já mede leitura por aula);
  - `cmi.core.score.raw`: porcentagem de exercícios marcados como feitos (opcional, configurável);
  - `cmi.core.lesson_location`: a página onde o aluno parou (o Moodle reabre nela);
  - `cmi.suspend_data` (limite de 4096 caracteres no 1.2): só o essencial do progresso; marcadores, grifos e
    notas continuam no navegador.
- **O que muda dentro do Moodle:** sem leitura offline (o service worker não funciona nos endereços do Moodle),
  sem botão "instalar", sem sincronização com o Google (o login não funciona dentro do Moodle) e sem o
  formulário de correções se o Moodle bloquear. Busca, dicas, temas e progresso continuam.
- **Opções em `site.json`:** `"scorm": {"completion": "all-lectures" | "opened", "score": "exercises" | "none"}`.
- **Verificação:**
  1. teste automático com uma API SCORM falsa (página de teste no Playwright que imita o Moodle e registra as
     chamadas): abrir, ler duas aulas, marcar um exercício, fechar; conferir os valores enviados;
  2. validar o `imsmanifest.xml` contra o esquema SCORM 1.2;
  3. teste real no Moodle de vocês (eu não tenho um Moodle aqui): subir o `.zip` numa disciplina de teste,
     abrir como aluno, ver o relatório de notas e a conclusão.
- **Riscos:** cada Moodle tem configurações diferentes (abrir na mesma janela ou em janela nova, tamanho do
  quadro); páginas grandes dentro do quadro do Moodle no celular. Por isso o teste real (item 3) decide a versão.
- **Esforço:** médio (2–3 sessões), mais o teste no Moodle.

## Em paralelo (outra conversa): revisão do texto

- Uma aula por vez, num branch.
- Pendências conhecidas:
  - "Curva paramentrizada" na Def. 1.1;
  - "Capítulos" no Prefácio;
  - 13 linhas largas demais (a maior, cerca de 22 pt);
  - duas caixas de exemplo que quebram mal entre páginas.
