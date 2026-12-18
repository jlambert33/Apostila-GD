%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%
% The Legrand Orange Book
% LaTeX Class
% Version 3.1 (February 18, 2022)
%
% Authors:
% Vel (vel@latextemplates.com)
% Mathias Legrand (legrand.mathias@gmail.com)
% 
% This class originates from:
% https://www.LaTeXTemplates.com
%
% License:
% CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/)
%
% Modified by Jordan Lambert (2025-2026) as the Azulejo class. He first adapted it by hand for his
% Differential Geometry lecture notes; then he improved it (options in config.tex, languages, tile
% patterns, hints and answers) and added an HTML version with Claude (Anthropic), an AI assistant
% that wrote most of the new code under his direction and review (see template/LICENSE.md).
%
%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%

%----------------------------------------------------------------------------------------
%	CLASS CONFIGURATION
%----------------------------------------------------------------------------------------

\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{template/azulejo}[2022/01/26 The Legrand Orange Book Class v3.0]

\newif\ifaz@abnt % abnt: references (NBR 6023) and captions of figures and tables (NBR 14724) by the ABNT rules
\DeclareOption{abnt}{\az@abnttrue}
\newif\ifaz@bleed % bleed: 3 mm of bleed around every page, with crop marks, for a print shop
\DeclareOption{bleed}{\az@bleedtrue}
\newif\ifaz@draft % draft: a fast PDF to write in: no tiles or cover figures, images as empty frames
\DeclareOption{draft}{\az@drafttrue\PassOptionsToClass{draft}{book}\PassOptionsToPackage{draft}{qrcode}}
\newif\ifaz@watermark % watermark: "DRAFT" ("RASCUNHO") across every page; with or without draft
\DeclareOption{watermark}{\az@watermarktrue}
\DeclareOption*{\PassOptionsToClass{\CurrentOption}{book}} % Pass through any options to the base class
\ProcessOptions\relax % Process given options

\LoadClass{book} % Load the base class

%----------------------------------------------------------------------------------------
%	 REQUIRED PACKAGES AND CONFIGURATIONS
%----------------------------------------------------------------------------------------

\usepackage{graphicx} % Required for including pictures
\usepackage{xurl} % long links may break at any point (so they stay inside the margin)
\graphicspath{{Images/}} % Specifies the directory where pictures are stored

\usepackage{float} % Allows more precisely positioning floats e.g. \begin{figure}[H]

\usepackage[svgnames, table]{xcolor} % Required for defining and using custom colors

% Default colors (redefine them in config.tex, "COLORS" block):
%   maincolor   = titles, frames, theorem numbers   (main color)
%   accentcolor = small touches: section numbers, marks, links  (accent)
%   boxcolor    = background of the theorem boxes
%   examplecolor  = rule beside the examples
\definecolor{maincolor}{HTML}{0B2A5B}
\definecolor{accentcolor}{HTML}{C2410C}
\colorlet{boxcolor}{maincolor!12}
\definecolor{examplecolor}{HTML}{9AA3B2}

% Ready-made palettes (60-30-10: neutral background, main color, accent): \colorpalette{forest} in config.tex.
% It sets maincolor and accentcolor (and boxcolor from maincolor); the website follows them.
\newcommand{\az@pal}[3]{\@namedef{az@pal@#1}{\definecolor{maincolor}{HTML}{#2}\definecolor{accentcolor}{HTML}{#3}}}
\az@pal{azulejo}{0B2A5B}{C2410C}  % navy + orange (default)
\az@pal{forest}{1B4332}{B45309}   % dark green + amber
\az@pal{graphite}{2B2D42}{C1121F} % blue-grey + red
\az@pal{wine}{5B1A32}{0F766E}     % wine + teal
\az@pal{petrol}{0E4D64}{94600B}   % petrol blue + ochre
\az@pal{plum}{3B1F5C}{0E7490}     % plum + cyan
\az@pal{ink}{1C1917}{A16207}      % near black + gold
\az@pal{terracotta}{7C2D12}{0369A1} % terracotta + petrol blue
\newcommand{\colorpalette}[1]{%
	\@ifundefined{az@pal@#1}{\ClassError{azulejo}{Unknown palette `#1'}{Available: azulejo, forest, graphite, wine, petrol, plum, ink, terracotta.}}%
	{\@nameuse{az@pal@#1}\colorlet{boxcolor}{maincolor!12}}}


\usepackage{calc} % For simpler calculations - used for spacing the index letter headings correctly

\usepackage{changepage} % Required for temporarily indenting text blocks

\usepackage{appendix} % Required for the appendices chapters

\usepackage{etoolbox} % Required for conditional logic and easily changing commands

%----------------------------------------------------------------------------------------
%	MARGINS
%----------------------------------------------------------------------------------------

\usepackage{geometry} % Required for adjusting page dimensions and margins

\geometry{
    %paperwidth=15.24cm,
    %paperheight=22.86cm,
	top=2.0cm, % Top margin
	bottom=2.0cm, % Bottom margin
	inner=1.5cm, % Inner margin (left on odd pages, right on even or left in oneside mode)
	outer=1.5cm, % Outer margin (right on odd pages, left on even or right in oneside mode)
	headsep=10pt, % Space from the top margin to the baseline of the header
	headheight=0.68cm, % Header height
	footskip=1cm, % Space from the bottom margin to the baseline of the footer
	columnsep=.5cm, % Horizontal space between columns when in two column mode
	%showframe, % Uncomment to show how the type block is set on the page
}
\if@twoside\geometry{inner=1.8cm,outer=1.2cm}\fi % print, two-sided: wider inner margin for the binding (same line length)
\raggedbottom % pages end where the text ends (two-sided books would stretch the space between paragraphs)

%----------------------------------------------------------------------------------------
%	FONTS
%----------------------------------------------------------------------------------------


\usepackage[T1]{fontenc} % Output font encoding for international characters
\usepackage{XCharter} % Main text font

% Loads math that matches XCharter
\let\Bbbk\relax

\usepackage[xcharter]{newtxmath} 
\let\openbox\relax

\usepackage{avant} % Use the Avantgarde font for headings


\usepackage{microtype} % Improve typography
\linespread{1.1} % Slightly increases the line spacing

\usepackage[scale=.9,semibold,lf]{FiraSans} % sans for labels, titles, captions and headers (lining figures)

%----------------------------------------------------------------------------------------
%	HEADERS AND FOOTERS
%----------------------------------------------------------------------------------------

\usepackage{fancyhdr} % Required for customizing headers and footers
\pagestyle{fancy} % Enable the custom headers and footers

\renewcommand{\headrulewidth}{0pt} % no rule: the grey header already sets the text apart

\renewcommand{\chaptermark}[1]{\markboth{\thechapter.~#1}{}}
\renewcommand{\sectionmark}[1]{\markright{\thesection~#1}}
\newcommand\az@cab[1]{\sffamily\footnotesize\color{black!55}\textls[60]{\MakeUppercase{#1}}}
\newcommand\az@pag{\sffamily\footnotesize\bfseries\color{accentcolor}\thepage}

\fancyhf{} % Clear default headers and footers
\if@twoside % print: page number on the outer edge, lecture on the left page, section on the right page
  \fancyhead[LE]{\az@pag}\fancyhead[RE]{\az@cab{\leftmark}}
  \fancyhead[LO]{\az@cab{\rightmark}}\fancyhead[RO]{\az@pag}
\else % screen: lecture on the left, page on the right
  \fancyhead[L]{\az@cab{\leftmark}}\fancyhead[R]{\az@pag}
\fi

\fancypagestyle{plain}{ % Style for when a plain pagestyle is specified
	\fancyhead{} % Clear headers
	\renewcommand{\headrulewidth}{0pt} % Remove header rule
}

\usepackage{emptypage} % This package removes headers and footers on empty pages between chapters

%----------------------------------------------------------------------------------------
%	SECTION STYLING
%----------------------------------------------------------------------------------------

\setcounter{secnumdepth}{3} % Number sections down to subsubsections, a value of 2 will number to subsections only and 1 to sections only

\usepackage[
	explicit, % Specify section names explicitly in \titleformat with #1
	newparttoc, % Required for writing the part toc entry number in a standard way (overriding default LaTeX behavior) so the titletoc package can style it
]{titlesec} % Required for modifying sections

%-------------------------------------------

% Command to create and output the parts pages
% Part opening pages. Style chosen in config.tex: \renewcommand{\partstyle}{...}
%   side    : vertical band in the main color, with a large number
%   dark    : whole page in the main color, light text
%   numeral : large light numeral behind the title (as in the original), white background
%   center  : everything centered, only number and title
%   mixed   : side band + number and title centered on white
%   mixed-list : like mixed, with the list of lectures below
\newcommand{\partstyle}{mixed-list}
% mixed/mixed-list styles: width of the main-color band (0cm = rule only) and thickness of the accent rule
\newcommand{\partband}{0cm}
\newcommand{\partrulewidth}{0.05cm}
% distance of the rule from the left edge (or from the band) and inset at top and bottom
\newcommand{\partruleoffset}{1.3cm}
\newcommand{\partruleinset}{1.6cm}
\def\parte@mista{mixed}\def\parte@mistalista{mixed-list}
\def\parte@lateral{side}\def\parte@escura{dark}\def\parte@numeral{numeral}\def\parte@centro{center}
\newcommand{\parte@lista}{\printcontents[part]{l}{0}{\setcounter{tocdepth}{0}}}
\newcommand{\outputpartpage}[2]{%
	\edef\parte@x{\partstyle}%
	\begin{tikzpicture}[remember picture, overlay]
	\ifx\parte@x\parte@escura
		\fill[maincolor] (current page.south west) rectangle (current page.north east);
		\node[anchor=north west, inner sep=0pt, xshift=\Gm@lmargin, yshift=-0.16\paperheight, text width=\textwidth, align=left] at (current page.north west) {%
			{\fontsize{60pt}{60pt}\selectfont\sffamily\bfseries\color{accentcolor}#1\par}\vspace{8pt}%
			{\fontsize{26pt}{30pt}\selectfont\sffamily\bfseries\color{white}#2\par}\vspace{28pt}%
			{\color{white}\def\parte@cor{white}\hypersetup{linkcolor=white}\colorlet{maincolor}{white}\parte@lista}};
	\else\ifx\parte@x\parte@numeral
		\node[anchor=north east, inner sep=0pt, xshift=-1.1cm, yshift=-0.9cm] at (current page.north east) {\fontsize{200pt}{200pt}\selectfont\sffamily\bfseries\textcolor{maincolor!10}{#1}};
		\node[anchor=north west, inner sep=0pt, xshift=\Gm@lmargin, yshift=-0.22\paperheight, text width=\textwidth, align=left] at (current page.north west) {%
			{\fontsize{26pt}{30pt}\selectfont\sffamily\bfseries\color{maincolor}#2\par}\vspace{10pt}%
			{\color{accentcolor}\rule{\textwidth}{1pt}\par}\vspace{22pt}\parte@lista};
	\else\ifx\parte@x\parte@centro
		\node[anchor=center, inner sep=0pt, text width=0.8\paperwidth, align=center] at ([yshift=0.05\paperheight]current page.center) {%
			{\large\sffamily\bfseries\color{accentcolor}\MakeUppercase{\termpart}\par}\vspace{2pt}%
			{\fontsize{60pt}{60pt}\selectfont\sffamily\bfseries\color{maincolor}#1\par}\vspace{14pt}%
			{\color{accentcolor}\rule{1.5cm}{1.5pt}\par}\vspace{14pt}%
			{\fontsize{24pt}{29pt}\selectfont\sffamily\bfseries\color{maincolor}#2\par}};
	\else\ifx\parte@x\parte@mista \parte@mistadesenho{#1}{#2}{}%
	\else\ifx\parte@x\parte@mistalista \parte@mistadesenho{#1}{#2}{x}%
	\else % side
		\fill[maincolor] (current page.south west) rectangle ([xshift=2.6cm]current page.north west);
		\fill[accentcolor] ([xshift=2.6cm]current page.south west) rectangle ([xshift=2.75cm]current page.north west);
		\node[anchor=north, inner sep=0pt] at ([xshift=1.3cm, yshift=-0.16\paperheight]current page.north west) {\fontsize{48pt}{48pt}\selectfont\sffamily\bfseries\color{white}#1};
		\node[anchor=north west, inner sep=0pt, xshift=3.6cm, yshift=-0.16\paperheight, text width=\paperwidth-4.8cm, align=left] at (current page.north west) {%
			{\small\sffamily\bfseries\color{accentcolor}\MakeUppercase{\termpart}~#1\par}\vspace{4pt}%
			{\fontsize{24pt}{29pt}\selectfont\sffamily\bfseries\color{maincolor}#2\par}\vspace{26pt}\parte@lista};
	\fi\fi\fi\fi\fi
	\end{tikzpicture}
}
% \partruleposition (mixed/mixed-list styles): where the accent rule goes
%   vertical : vertical line on the left (uses \partband, \partruleoffset, \partruleinset)
%   under    : short stroke under the number
%   between  : text-wide line between the title and the list of lectures
%   top      : text-wide line at the top of the page, above "PART"
%   frame    : two thin lines, above "PART" and below the title
\newcommand{\partruleposition}{between}
\def\parte@w@vertical{vertical}\def\parte@w@sob{under}\def\parte@w@separa{between}\def\parte@w@topo{top}\def\parte@w@moldura{frame}
\newcommand{\parte@fio}[1]{{\color{accentcolor}\rule{#1}{\partrulewidth}\par}}
\newcommand{\parte@mistadesenho}[3]{% #3 non-empty = with list
	\edef\parte@f{\partruleposition}%
	\if\relax\detokenize{#3}\relax\def\parte@ys{0.05\paperheight}\else\def\parte@ys{0.17\paperheight}\fi
	\ifdim\partband>0pt
	\fill[maincolor] (current page.south west) rectangle ([xshift=\partband]current page.north west);
	\fi
	\ifx\parte@f\parte@w@vertical
	\fill[accentcolor] ([xshift=\partband+\partruleoffset, yshift=\partruleinset]current page.south west) rectangle ([xshift=\partband+\partruleoffset+\partrulewidth, yshift=-\partruleinset]current page.north west);
	\fi
	\ifx\parte@f\parte@w@topo
	\fill[accentcolor] ([xshift=\Gm@lmargin, yshift=-2.2cm]current page.north west) rectangle ([xshift=-\Gm@rmargin, yshift=-2.2cm-\partrulewidth]current page.north east);
	\fi
	\node[anchor=center, inner sep=0pt, text width=0.7\paperwidth, align=center] at ([xshift=0.5*\partband, yshift=\parte@ys]current page.center) {%
		\ifx\parte@f\parte@w@moldura\parte@fio{0.45\paperwidth}\vspace{16pt}\fi
		{\large\sffamily\bfseries\color{accentcolor}\MakeUppercase{\termpart}\par}\vspace{2pt}%
		{\fontsize{60pt}{60pt}\selectfont\sffamily\bfseries\color{maincolor}#1\par}\vspace{14pt}%
		\ifx\parte@f\parte@w@sob\parte@fio{2.4cm}\vspace{14pt}\else
		\ifx\parte@f\parte@w@vertical{\color{accentcolor}\rule{1.5cm}{1.5pt}\par}\vspace{14pt}\else\vspace{6pt}\fi\fi
		{\fontsize{24pt}{29pt}\selectfont\sffamily\bfseries\color{maincolor}#2\par}%
		\ifx\parte@f\parte@w@moldura\vspace{16pt}\parte@fio{0.45\paperwidth}\fi};
	\if\relax\detokenize{#3}\relax\else
	\node[anchor=south, inner sep=0pt, text width=0.62\paperwidth, align=left] at ([xshift=0.5*\partband, yshift=0.13\paperheight]current page.south) {\small\mbox{}\par\vspace*{-\baselineskip}%
		\ifx\parte@f\parte@w@separa{\centering\parte@fio{0.62\paperwidth}}\vspace{14pt}\fi
		\parte@lista};
	\fi}

\titleformat
	{\part} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\startcontents[part]\outputpartpage{\thepart}{#1}} % Format of the whole section
	{} % Format of the section label
	{0em} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

 \titleformat
	{name=\part, numberless} % Section type being modified
	[block]% Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{} % Format of the whole section
	{} % Format of the section label
	{0em} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

%-------------------------------------------

% Command to store the current chapter image to use for all future chapters, can be changed any time in the document and can be empty
\newcommand{\thechapterimage}{}
\newcommand{\chapterimage}[1]{\renewcommand{\thechapterimage}{#1}}

% Command to store the current whitespace above the chapter title box for all future chapters, can be changed at any time in the document
\newcommand{\thechapterspaceabove}{}
\newcommand{\chapterspaceabove}[1]{\renewcommand{\thechapterspaceabove}{#1}}

% Command to store the current whitespace below the chapter title box for all future chapters, can be changed at any time in the document
\newcommand{\thechapterspacebelow}{}
\newcommand{\chapterspacebelow}[1]{\renewcommand{\thechapterspacebelow}{#1}}

% Command to output the chapter title: the pattern at the top fades into the page; below it the
% number in the accent color, a thin rule, "LECTURE n" and the title. Numberless chapters: title only.
\newsavebox{\az@numbox}\newsavebox{\az@labbox}\newsavebox{\az@titbox}
\newcommand{\outputchaptertitle}[2]{%
	\sbox{\az@numbox}{\fontsize{56pt}{56pt}\selectfont\sffamily\bfseries\color{accentcolor}#1}%
	% (boxes made here: inside the picture text would be set in \nullfont)
	\sbox{\az@labbox}{\small\sffamily\bfseries\color{maincolor!65}\MakeUppercase{\@chapapp}~#1}%
	\sbox{\az@titbox}{\parbox[b]{\dimexpr\linewidth-\wd\az@numbox-16pt}{\LARGE\sffamily\bfseries\color{maincolor}\raggedright #2}}%
	\begin{tikzpicture}[remember picture, overlay]
		\begin{scope}
			\clip (current page.north west) rectangle ([yshift=-3.4cm]current page.north east);
			\chapteropening{\thechapterimage}
		\end{scope}
		\fill[white, path fading=north] ([yshift=-1.4cm]current page.north west) rectangle ([yshift=-3.45cm]current page.north east);
		\ifstrequal{#1}{}{%
		\node[anchor=north west, inner sep=0pt, text width=\linewidth, align=left] at ([xshift=\Gm@lmargin, yshift=-3.65cm]current page.north west)
			{\LARGE\sffamily\bfseries\color{maincolor}\raggedright\strut #2\par};
		}{%
		\node[anchor=north west, inner sep=0pt] (az@n) at ([xshift=\Gm@lmargin, yshift=-3.5cm]current page.north west) {\usebox{\az@numbox}};
		\draw[maincolor, line width=1.2pt] ([xshift=7pt]az@n.north east) -- ([xshift=7pt]az@n.south east);
		% the label lines up with the top of the number and the title with its foot; a long title stacks below the label
		\ifdim\dimexpr\ht\az@labbox+\ht\az@titbox+6pt\relax<\ht\az@numbox
			\node[anchor=north west, inner sep=0pt] at ([xshift=16pt]az@n.north east) {\usebox{\az@labbox}};
			\node[anchor=base west, inner sep=0pt] at ([xshift=16pt, yshift=2.5pt]az@n.base east) {\usebox{\az@titbox}};% a little above the foot of the number: it looks level
		\else
			\node[anchor=north west, inner sep=0pt, text width=\linewidth-\wd\az@numbox-16pt, align=left] at ([xshift=16pt, yshift=-1pt]az@n.north east)
				{{\usebox{\az@labbox}\par}\vspace{4pt}%
				 {\LARGE\sffamily\bfseries\color{maincolor}\raggedright #2\par}};
		\fi
		}
	\end{tikzpicture}%
}

% Numbered chapters
\titleformat
	{\chapter} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\outputchaptertitle{\thechapter}{#1}} % Format of the whole section
	{} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

% Unnumbered chapters
\titleformat
	{name=\chapter, numberless} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\outputchaptertitle{}{#1}} % Format of the whole section
	{} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

\titlespacing*{\chapter}{0pt}{0pt}{3.5cm} % Spacing around section titles, the order is: left, before and after

%-------------------------------------------

\titleformat
	{\section} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily\Large} % Format of the whole section
	{{\textcolor{accentcolor}{\thesection}\hspace{.4em}}#1} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label
	
\titleformat
	{name=\section, numberless} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily\Large} % Format of the whole section
	{#1} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

\titlespacing*{\section}{0pt}{12pt}{6pt} % Spacing around section titles, the order is: left, before and after

%-------------------------------------------

\titleformat
	{\subsection} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily\large} % Format of the whole section
	{{\textcolor{accentcolor}{\thesubsection}\hspace{.4em}}#1} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label
	
\titleformat
	{name=\subsection, numberless} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily\large} % Format of the whole section
	{#1} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

\titlespacing*{\subsection}{0pt}{12pt}{4pt} % Spacing around section titles, the order is: left, before and after

%-------------------------------------------

\titleformat
	{\subsubsection} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily} % Format of the whole section
	{{{\thesubsubsection}\hspace{1em}}#1} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label
	
\titleformat
	{name=\subsubsection, numberless} % Section type being modified
	[block] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily} % Format of the whole section
	{#1} % Format of the section label
	{0cm} % Space between the title and label
	{} % Code before the label
	[] % Code after the label

\titlespacing*{\subsubsection}{0pt}{8pt}{4pt} % Spacing around section titles, the order is: left, before and after

%-------------------------------------------

\titleformat
	{\paragraph} % Section type being modified
	[runin] % Shape type, can be: hang, block, display, runin, leftmargin, rightmargin, drop, wrap, frame
	{\bfseries\sffamily} % Format of the whole section
	{} % Format of the section label
	{0cm} % Space between the title and label
	{#1} % Code before the label
	[] % Code after the label

\titlespacing*{\paragraph}{0pt}{0pt}{6pt} % Spacing around section titles, the order is: left, before and after

%----------------------------------------------------------------------------------------
%	TABLE OF CONTENTS
%----------------------------------------------------------------------------------------

\usepackage{titletoc} % Required for manipulating the table of contents

\setcounter{tocdepth}{0} % Display down to subsections in the table of contents

\contentsmargin{0cm} % Removes the default right margin

%------------------------------------------------

% Styling of numbered parts in the table of contents
\newcommand{\tocentrypartnumbered}[1]{%
	\setlength\fboxsep{0pt}% Remove box padding
	\contentslabel[%
		% Part number box
		\colorbox{maincolor!20}{% Background color
			\strut\parbox[c][.7cm]{1.1cm}{% Box size
				\color{maincolor!70}\Large\sffamily\bfseries\centering\thecontentslabel% Part number
			}%
		}%
		\hspace{4pt}%
		% Part title box
		\colorbox{maincolor!40}{% Background color
			\strut\parbox[c][.7cm]{\linewidth-1.25cm}{% Box size
				\centering\Large\sffamily #1% Part title
			}%
		}%
	]{1.25cm}
}

% Styling of unnumbered parts in the table of contents
\newcommand{\tocentrypartunnumbered}[1]{%
	\setlength\fboxsep{0pt}% Remove box padding
	\contentslabel[%
		% Part title box
		\colorbox{maincolor!40}{% Background color
			\strut\parbox[c][.7cm]{\linewidth}{% Box size
				\centering\Large\sffamily #1% Part title
			}%
		}%
	]{1.25cm}
}

% Contents style, chosen in config.tex: \renewcommand{\contentsstyle}{...}
%   part  : like the list on the part pages ("PART I", title, accent rule as in \partruleposition)
%   boxes : part number and title in shaded boxes, large chapter numbers (Legrand Orange Book)
\newcommand{\contentsstyle}{part}
\def\az@w@boxes{boxes}
\newcommand{\az@tocboxes}{%
\titlecontents{part} % Section type being modified
	[1.25cm] % Left indentation
	{\addvspace{20pt}\Large\sffamily\bfseries\hypersetup{linkcolor=black}} % Before code
	{\tocentrypartnumbered} % Formatting of numbered sections of this type
	{\tocentrypartunnumbered} % Formatting of numberless sections of this type
	{} % Formatting of the filler to the right of the heading and the page number
	[] % After code

%------------------------------------------------

\titlecontents{chapter} % Section type being modified
	[1.25cm] % Left indentation
	{\addvspace{12pt}\large\sffamily\bfseries\hypersetup{linkcolor=maincolor}} % Before code
	{\color{maincolor}\contentslabel[\Large\thecontentslabel]{1.25cm}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{\color{maincolor!60}\normalsize\;\titlerule*[6pt]{.}\;\color{maincolor}\thecontentspage} % Formatting of the filler to the right of the heading and the page number
	[] % After code
}
\newcommand{\az@tocrule}[1]{{\color{accentcolor}\rule{#1}{\partrulewidth}}\par}
\newcommand{\az@tocpart}[2]{% #1 = number (may be empty), #2 = title
	\edef\parte@f{\partruleposition}%
	\parbox{\linewidth}{\raggedright
		\ifx\parte@f\parte@w@topo\az@tocrule{\linewidth}\vspace{6pt}\fi
		\ifx\parte@f\parte@w@moldura\az@tocrule{\linewidth}\vspace{6pt}\fi
		\if\relax\detokenize{#1}\relax\else{\small\color{accentcolor}\MakeUppercase{\termpart}~#1\par}\vspace{2pt}\fi
		{\Large\color{maincolor}#2\par}\vspace{6pt}%
		\ifx\parte@f\parte@w@separa\az@tocrule{\linewidth}\fi
		\ifx\parte@f\parte@w@moldura\az@tocrule{\linewidth}\fi
		\ifx\parte@f\parte@w@sob\az@tocrule{2.4cm}\fi
		\ifx\parte@f\parte@w@vertical\az@tocrule{2.4cm}\fi}}
\newcommand{\az@tocpartstyle}{%
\titlecontents{part}[0cm]
	{\addvspace{20pt}\sffamily\bfseries\hypersetup{linkcolor=maincolor}}
	{\az@tocpart{\thecontentslabel}}
	{\az@tocpart{}}
	{}[\vspace{2pt}]%
\titlecontents{chapter}[1cm]
	{\addvspace{7pt}\normalsize\sffamily\hypersetup{linkcolor=maincolor}}
	{\color{maincolor}\contentslabel[\bfseries\thecontentslabel]{1cm}}
	{\color{maincolor}}
	{~\color{black!25}\titlerule*[6pt]{.}~\color{black!55}\thecontentspage}[]%
}
\AtBeginDocument{\edef\az@c{\contentsstyle}\ifx\az@c\az@w@boxes\az@tocboxes\else\az@tocpartstyle\fi}

%------------------------------------------------

\titlecontents{section} % Section type being modified
	[1.25cm] % Left indentation
	{\addvspace{3pt}\sffamily\bfseries} % Before code
	{\contentslabel[\thecontentslabel]{1.25cm}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~{\normalfont\titlerule*[6pt]{.}}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number
	[] % After code

%------------------------------------------------

\titlecontents{subsection} % Section type being modified
	[1.25cm] % Left indentation
	{\addvspace{1pt}\sffamily\small} % Before code
	{\contentslabel[\thecontentslabel]{1.25cm}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~\titlerule*[6pt]{.}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number
	[] % After code
	
%------------------------------------------------

\titlecontents{subsubsection} % Section type being modified
	[1.75cm] % Left indentation
	{\sffamily\small} % Before code
	{\contentslabel[\thecontentslabel]{1.75cm}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~\titlerule*[6pt]{.}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number
	[] % After code

%------------------------------------------------

% List of figures entries
\titlecontents{figure} % Section type being modified
	[0cm] % Left indentation
	{\addvspace{2pt}\sffamily\small} % Before code
	{\thecontentslabel\hspace*{1em}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~\titlerule*[6pt]{.}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number
	[] % After code

%------------------------------------------------

% List of tables entries
\titlecontents{table} % Section type being modified
	[0cm] % Left indentation
	{\addvspace{2pt}\sffamily\small} % Before code
	{\thecontentslabel\hspace*{1em}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~\titlerule*[6pt]{.}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number
	[] % After code

%------------------------------------------------

\titlecontents{lchapter} % Chapter headings on part pages
	[1cm] % Left indentation (the number stays inside the margin)
	{\addvspace{7pt}\normalsize\sffamily\hypersetup{linkcolor=maincolor}} % Before code
	{\color{maincolor}\contentslabel[\bfseries\thecontentslabel]{1cm}} % Formatting of numbered sections of this type
	{\color{maincolor}} % Formatting of numberless sections of this type
	{~\color{black!25}\titlerule*[6pt]{.}~\color{black!55}\thecontentspage} % Formatting of the filler to the right of the heading and the page number

%------------------------------------------------

\titlecontents{lsection} % Section headings on part pages
	[0cm] % Left indentation
	{\sffamily\small} % Before code
	{\contentslabel[\thecontentslabel]{1.25cm}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~{\normalfont\titlerule*[6pt]{.}}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number

%------------------------------------------------

\titlecontents{lsubsection} % Subsection headings on part pages
	[0cm] % Left indentation
	{\sffamily\footnotesize} % Before code
	{\contentslabel[\thecontentslabel]{1.25cm}\hspace{0.5cm}} % Formatting of numbered sections of this type
	{} % Formatting of numberless sections of this type
	{~{\normalfont\titlerule*[6pt]{.}}~\thecontentspage} % Formatting of the filler to the right of the heading and the page number

%----------------------------------------------------------------------------------------
%	BIBLIOGRAPHY
%----------------------------------------------------------------------------------------

% abnt: NBR 6023 references; otherwise numeric, with the pages where each one is cited
\ifaz@abnt\PassOptionsToPackage{style=abnt-numeric,backref=false,abbreviate=true}{biblatex}\else\PassOptionsToPackage{bibstyle=numeric,citestyle=numeric,backref=true,abbreviate=false}{biblatex}\fi
\usepackage[
	backend=biber, % Use the biber engine for compiling the bibliography
	sorting=nyt, % Sort references in the bibliography by name, then year, then title
	sortcites=true, % If multiple citekeys are passed to a citation command, sort them in the citation
	defernumbers=true,
]{biblatex}

\defbibheading{bibempty}{} % Suppress default bibliography headings
\ifaz@abnt % NBR 6023 writes [S. l.] and [s. n.] with a space
  \DefineBibliographyStrings{brazilian}{sineloco={s\adddot\addabbrvspace l\adddot},sinenomine={s\adddot\addabbrvspace n\adddot}}
  \DefineBibliographyStrings{brazil}{sineloco={s\adddot\addabbrvspace l\adddot},sinenomine={s\adddot\addabbrvspace n\adddot}}
\fi
\DeclareFieldFormat{labelnumberwidth}{{\sffamily\small\color{maincolor}\mkbibbrackets{#1}}} % reference numbers in sans, in the main color

%----------------------------------------------------------------------------------------
%	INDEX
%----------------------------------------------------------------------------------------

\usepackage{makeidx} % Required to make an index

\makeindex % Tells LaTeX to create the files required for indexing

% Modify the command to output the index to output the correctly styled Index name to the page headers
\patchcmd{\theindex}
	{\MakeUppercase\indexname} % Find
	{\sffamily\normalsize\bfseries\indexname} % Replace
	{}
	{}

%----------------------------------------------------------------------------------------
%	 TABLES
%----------------------------------------------------------------------------------------

\usepackage{array} % Required for manipulating table elements

\newcolumntype{R}[1]{>{\raggedleft\arraybackslash}p{#1}} % Define a new right-aligned paragraph column type
\newcolumntype{L}[1]{>{\raggedright\arraybackslash}p{#1}} % Define a new left-aligned (no justification) paragraph column type
\newcolumntype{C}[1]{>{\centering\arraybackslash}p{#1}} % Define a new centered paragraph column type

\usepackage{booktabs} % Required for high quality horizontal rules in tables

%----------------------------------------------------------------------------------------
%	BOOKMARKS
%----------------------------------------------------------------------------------------

\usepackage{bookmark} % Required for customizing PDF bookmarks

\bookmarksetup{
	open, % Open all bookmark drawers automatically
	numbered, % Add section numbers to bookmarks
	addtohook={%
		\ifnum\bookmarkget{level}=-1 % Customize part bookmarks
			\bookmarksetup{color=maincolor, bold}% Bold and colored
		\fi
		\ifnum\bookmarkget{level}=0 % Customize chapter bookmarks
			\bookmarksetup{bold}% Bold
		\fi
	}
}

%----------------------------------------------------------------------------------------
%	TITLE PAGE
%----------------------------------------------------------------------------------------

\renewcommand{\titlepage}[2]{
	\thispagestyle{empty} % Suppress headers and footers on the title page

	\begin{tikzpicture}[remember picture, overlay]
		\node [inner sep=0pt] at (current page.center) {#1}; % Background image
		\node [anchor=center, inner sep=1.25cm, rectangle, fill=maincolor!00!white, fill opacity=0.6, text opacity=1, minimum height=0.2\paperheight, minimum width=\paperwidth, text width=0.8\paperwidth] at (current page.center) {#2}; % Title highlight box with title(s) and author(s)
	\end{tikzpicture}
	
	\newpage
}

%----------------------------------------------------------------------------------------
%	THEOREM STYLES
%----------------------------------------------------------------------------------------

\usepackage{amsmath, amsthm} % For math equations, theorems, symbols, etc

\renewcommand{\qedsymbol}{\textcolor{accentcolor}{\scriptsize$\blacksquare$}} % the end of a proof, in the accent color
% proof: title in sans like the boxes (editable: \begin{proof}[Sketch]); \qedhere puts the mark at the right of a display
\renewenvironment{proof}[1][\proofname]{\par\pushQED{\qed}\normalfont\topsep6pt\relax\trivlist\item[\hskip\labelsep{\sffamily\bfseries\small\color{maincolor}#1.}]\ignorespaces}{\popQED\endtrivlist\@endpefalse}

%------------------------------------------------

% Orange theorem number and optional black title with padding above and below
\newtheoremstyle{cormodelonum} % Theorem style name
	{6pt} % Space above
	{6pt} % Space below
	{\normalfont} % Body font
	{} % Indent amount
	{} % Theorem head font
	{} % Punctuation after theorem head
	{0.25em} % Space after theorem head
	{\small\sffamily\bfseries\color{maincolor}\thmname{#1}~\thmnumber{\@ifnotempty{#1}{}\@upn{#2}} % Theorem text (e.g. Theorem 2.1)
	\thmnote{\the\thm@notefont\sffamily\bfseries\color{maincolor}(#3)\hspace{0.25em}}} % Optional theorem note

%------------------------------------------------

% Black theorem number and optional black title no padding above and below
\newtheoremstyle{blacknumex} % Theorem style name
	{6pt} % Space above
	{6pt} % Space below
	{\normalfont} % Body font
	{} % Indent amount
	{} % Theorem head font
	{} % Punctuation after theorem head
	{0.25em} % Space after theorem head
	{\small\sffamily\bfseries{\color{accentcolor}\raisebox{1.25pt}{\tiny\ensuremath{\blacksquare}}}~\thmname{#1}~\thmnumber{\@ifnotempty{#1}{}\@upn{#2}} % Theorem text (e.g. Theorem 2.1)
	\thmnote{\the\thm@notefont\sffamily\bfseries---~#3.\hspace{0.25em}}} % Optional theorem note

%------------------------------------------------

% Black theorem number and optional black title padding above and below
\newtheoremstyle{blacknumbox} % Theorem style name
	{0pt} % Space above
	{0pt} % Space below
	{\normalfont} % Body font
	{} % Indent amount
	{} % Theorem head font
	{} % Punctuation after theorem head
	{0.25em} % Space after theorem head
	{\small\sffamily\bfseries\thmname{#1}~\thmnumber{\@ifnotempty{#1}{}\@upn{#2}} % Theorem text (e.g. Theorem 2.1)
	\thmnote{\the\thm@notefont\sffamily\bfseries---~#3.\hspace{0.25em}}} % Optional theorem note

%------------------------------------------------


% Set the theorem style for each type of theorem-like environment by placing it under the theorem style you would like to use for it

% Orange theorem number and optional black title with padding above and below
\theoremstyle{cormodelonum}

% Orange theorem number and optional black title with no padding above and below
\newtheorem{theoremeT}{\termtheorem}[chapter] % Theorems, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)
\newtheorem{propT}[theoremeT]{\termproposition}%[chapter] % Propositions, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)
\newtheorem{lemaT}[theoremeT]{\termlemma}%[chapter] % Propositions, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)
\newtheorem{exerciseT}{}[chapter] % Exercises, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)
\newtheorem{corollaryT}[theoremeT]{\termcorollary}%[chapter] % Corollaries, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)
% Black theorem number and optional black title no padding above and below
\theoremstyle{blacknumex}
\newtheorem{exampleT}{\termexample}[chapter] % Examples, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)

% Black theorem number and optional black title with padding above and below
\theoremstyle{blacknumbox}
\newtheorem{definitionT}{\termdefinition}[chapter] % Definitions, the first argument is the theorem name, the second the theorem title used before the number and the third optional argument is whether to number under chapters (e.g. 2.1) or sections (e.g. 2.1.1)
\newtheorem{ferramentaT}{\termtool}[chapter]

% notation and vocabulary: no box; the label in sans, like the proof
\newtheoremstyle{azplain}{6pt}{6pt}{\normalfont}{}{\sffamily\bfseries\small\color{maincolor}}{.}{.5em}{}
\theoremstyle{azplain}
\newtheorem{notation}{\termnotation}[chapter]
\newtheorem{vocabulary}{\termvocabulary}[chapter]
% problem: no box; the label in the accent color, as the exercises
\newtheoremstyle{azproblem}{8pt}{8pt}{\normalfont}{}{\sffamily\bfseries\small\color{accentcolor}}{.}{.5em}{}
\theoremstyle{azproblem}
\newtheorem{problem}{\termproblem}[chapter]

%----------------------------------------------------------------------------------------
%	COLORED THEOREM BOXES
%----------------------------------------------------------------------------------------

\RequirePackage{tcolorbox}\tcbuselibrary{skins,breakable}\tcbset{shield externalize} % only these libraries: "most" fills TeX's memory with the cover figure samples
% (shield externalize: the boxes are drawn with TikZ; without it the website's figure build breaks)
% one box system, as on the website: rounded corners, a soft fill and a bar on the left in the color of the kind
\tcbset{azbox/.style={enhanced,breakable,arc=4pt,boxrule=0pt,leftrule=3pt,frame hidden,
  borderline west={3pt}{0pt}{#1},left=9pt,right=9pt,top=6pt,bottom=6pt,before skip=10pt,after skip=10pt}}


%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%
%%%% Exercises and Answers %%%%
\usepackage[answerdelayed,lastexercise]{exercise}
\usepackage{chngcntr}
\counterwithin{Exercise}{chapter}
\counterwithin{Answer}{chapter}

\renewcommand{\ExerciseHeaderTitle}{({\it \ExerciseTitle})}
\renewcommand{\ExerciseName}{}
\renewcommand{\ExerciseHeader}{}
\setlength{\ExerciseSkipBefore}{0pt}\setlength{\ExerciseSkipAfter}{0pt}

% change font for answers header
\renewcommand{\AnswerHeader}{\scriptsize\sffamily\bfseries\color{maincolor}{\ExerciseHeaderNB.}\smallskip}
%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%

\usepackage{totcount}
\newtotcounter{totalexercises}
\newtotcounter{totalexamples}

% Creates an environment for each type of theorem and assigns it a theorem text style from the THEOREM STYLES block above and a colored box from above
% theorems: bar in the main color, fill boxcolor; definition: accent bar, almost white (they differ in grey too)
\newenvironment{theorem}{\begin{tcolorbox}[azbox=maincolor,colback=boxcolor]\begin{theoremeT}}{\end{theoremeT}\end{tcolorbox}}
\newenvironment{proposition}{\begin{tcolorbox}[azbox=maincolor,colback=boxcolor]\begin{propT}}{\end{propT}\end{tcolorbox}}
\newenvironment{lemma}{\begin{tcolorbox}[azbox=maincolor,colback=boxcolor]\begin{lemaT}}{\end{lemaT}\end{tcolorbox}}
\newenvironment{corollary}{\begin{tcolorbox}[azbox=maincolor,colback=boxcolor]\begin{corollaryT}}{\end{corollaryT}\end{tcolorbox}}
\newenvironment{definition}{\begin{tcolorbox}[azbox=accentcolor,colback=accentcolor!3]\begin{definitionT}}{\end{definitionT}\end{tcolorbox}}
% example: a thin grey bar, no fill
\newenvironment{example}{\stepcounter{totalexamples}\begin{tcolorbox}[azbox=examplecolor,colback=white,borderline west={1.5pt}{0pt}{examplecolor},top=2pt,bottom=2pt]\begin{exampleT}}{\hfill{}\end{exampleT}\end{tcolorbox}}
% tool: bar in a soft main color, no fill (a technique to keep at hand)
\newenvironment{tool}{\begin{tcolorbox}[azbox=maincolor!45,colback=white]\begin{ferramentaT}}{\end{ferramentaT}\end{tcolorbox}}

% exercise: no box; the number hangs in the margin of the text, in sans and the accent color
\newcommand\az@exlista[1]{\stepcounter{totalexercises}\begin{Exercise}\end{Exercise}\refstepcounter{exerciseT}%
  \begin{list}{}{\setlength\leftmargin{2.3em}\setlength\labelwidth{2.1em}\setlength\labelsep{.4em}%
  \setlength\topsep{3pt plus 1pt}\setlength\partopsep{0pt}\setlength\itemsep{0pt}\setlength\parsep{0pt}}\item[{#1}]\small}
\def\az@exword{word}
\AtBeginDocument{\edef\az@exl{\exerciselabel}\def\az@exnum{number}%
  \ifx\az@exl\az@exword\else\ifx\az@exl\az@exnum\else
    \ClassWarningNoLine{azulejo}{\string\exerciselabel\space is `\exerciselabel'; use number or word (number is used)}\fi\fi}
\newenvironment{exercise}{\edef\az@exl{\exerciselabel}\ifx\az@exl\az@exword
    \stepcounter{totalexercises}\begin{Exercise}\end{Exercise}\refstepcounter{exerciseT}%
    \begin{list}{}{\setlength\leftmargin{0pt}\setlength\labelwidth{0pt}\setlength\labelsep{0pt}\setlength\itemindent{0pt}%
    \setlength\topsep{3pt plus 1pt}\setlength\partopsep{0pt}\setlength\itemsep{0pt}\setlength\parsep{0pt}}%
    \small\item[]{\sffamily\bfseries\color{accentcolor}\termexercise~\theexerciseT.}\enspace\ignorespaces
  \else\az@exlista{{\sffamily\bfseries\small\color{accentcolor}\theexerciseT}}\fi}{\end{list}}
% lists inside an exercise: tight
\AtBeginEnvironment{exercise}{\def\@listii{\leftmargin\leftmarginii\labelwidth\leftmarginii\advance\labelwidth-\labelsep\topsep2pt\partopsep0pt\parsep0pt\itemsep1pt}}
% \begin{exercises}[2] ... \end{exercises}: short exercises in 2 (or 3) columns
\usepackage{multicol}
\newenvironment{exercises}[1][2]{\par\setlength{\columnsep}{1.2em}\setlength{\premulticols}{3\baselineskip}\begin{multicols}{#1}\raggedcolumns\raggedright}{\end{multicols}}

% \closeparts: the last part ends here; what follows (references, appendix, index) is not
% listed on its part page. Put it before the back matter.
\newcommand{\closeparts}{\ifcsname c@ttl@toc@part\endcsname\stopcontents[part]\fi}% nothing to close in a book without \part

% Supplementary exercises at the end of a part: an unnumbered chapter "Supplementary exercises I"
% (the part numeral), in the contents, with the exercises numbered I.1, I.2...
%   \begin{supplementaryexercises} ... \end{supplementaryexercises}
%   \begin{supplementaryexercises}[Problems for Part I] ... (another title)
\newenvironment{supplementaryexercises}[1][\termsupplementary~\thepart]{%
  \backchapter{#1}%
  \setcounter{exerciseT}{0}\renewcommand{\theexerciseT}{\thepart.\arabic{exerciseT}}%
}{\par}

%----------------------------------------------------------------------------------------
%	REMARK ENVIRONMENT
%----------------------------------------------------------------------------------------

% \begin{remark} ... : a grey box opened by the word "Remark" (\termremark), as on the website
% \begin{remark}[question]: a theme (question, warning, tip, history, application), with its icon and color
% \begin{remark}[Free title]: the grey box with another title; \begin{remark}[warning][Mind the sign]: a theme, another title
\usepackage{fontawesome5}
% \remarktheme{key}{bar}{fill}{title color}{icon}{title}: a new theme, or another look for one of these
\newcommand\remarktheme[6]{\@namedef{az@rm@#1}{\def\az@rmbar{#2}\def\az@rmbg{#3}\def\az@rmcor{#4}\def\az@rmicon{#5}\def\az@rmtit{#6}}}
\remarktheme{remark}{black!35}{black!4}{maincolor}{}{\termremark}
\remarktheme{question}{maincolor}{maincolor!5}{maincolor}{\faQuestionCircle[regular]}{\termquestion}
\remarktheme{warning}{accentcolor}{accentcolor!6}{accentcolor!85!black}{\faExclamationTriangle}{\termwarning}
\remarktheme{tip}{maincolor!45}{maincolor!3}{maincolor}{\faLightbulb[regular]}{\termtip}
\remarktheme{history}{examplecolor}{white}{black!65}{\faFeather*}{\termhistory}
\remarktheme{application}{accentcolor!45}{maincolor!2}{maincolor}{\faCogs}{\termapplication}
\NewDocumentEnvironment{remark}{O{} o}{%
  \ifcsname az@rm@\detokenize{#1}\endcsname\csname az@rm@\detokenize{#1}\endcsname
  \else\csname az@rm@remark\endcsname\if\relax\detokenize{#1}\relax\else\def\az@rmtit{#1}\fi\fi
  \IfValueT{#2}{\def\az@rmtit{#2}}%
  \begin{tcolorbox}[azbox=\az@rmbar,colback=\az@rmbg]\noindent
  {\sffamily\bfseries\small\color{\az@rmcor}\ifx\az@rmicon\@empty\else{\az@rmicon}\hspace{.35em}\fi\az@rmtit}\hspace{.45em}\ignorespaces}
  {\end{tcolorbox}}


\usepackage{qrcode}

% \nosummary: no "Lecture summary" at the end of this lecture on the website (nothing in the PDF)
\newcommand{\nosummary}{}

% \link, \video, \geogebra, \colab: a box with the QR code of the address and, beside it, the title
% (the title wraps beside the QR code, never under it)
\newcommand{\az@caixalink}[3]{% address, icon, title: a rounded box without border, as on the website
  \begin{tcolorbox}[enhanced,colback=maincolor!4,boxrule=0pt,frame hidden,arc=5pt,left=8pt,right=8pt,top=7pt,bottom=7pt,before skip=10pt,after skip=10pt,unbreakable]
  \begin{minipage}[c]{1.4cm}\qrcode[hyperlink,height=1.4cm]{#1}\end{minipage}\hspace{10pt}%
  \begin{minipage}[c]{\dimexpr\linewidth-1.4cm-10pt\relax}\raggedright\sffamily\bfseries #2#3\end{minipage}
  \end{tcolorbox}}

\newcommand{\video}[2]{\az@caixalink{#1}{\raisebox{-.25\height}{\az@iconevideo}\hspace{6pt}}{#2}}
\newcommand{\az@iconevideo}{%
    \begin{tikzpicture}[x=0.75pt,y=.75pt,yscale=-.5,xscale=.5]
    \draw  [fill={rgb, 255:red, 255; green, 70; blue, 70 }  , fill opacity=1 ][blur shadow={shadow xshift=0.75pt,shadow yshift=-0.75pt, shadow blur radius=0.75pt, shadow blur steps=4 ,shadow opacity=100}] (0,6) .. controls (0,2.69) and (2.69,0) .. (6,0) -- (34,0) .. controls (37.31,0) and (40,2.69) .. (40,6) -- (40,24) .. controls (40,27.31) and (37.31,30) .. (34,30) -- (6,30) .. controls (2.69,30) and (0,27.31) .. (0,24) -- cycle ;
    %Shape: Triangle [id:dp8628339000818188] 
    \draw  [color={rgb, 255:red, 125; green, 3; blue, 19 }  ,draw opacity=1 ][fill={rgb, 255:red, 255; green, 255; blue, 255 }  ,fill opacity=1 ] (30.21,15.2) -- (14.18,22.57) -- (14.18,7.82) -- cycle ;
    \end{tikzpicture}}

\newcommand{\geogebra}[2]{\az@caixalink{#1}{\raisebox{-.3\height}{\includegraphics[height=1.4em]{template/images/geogebra.pdf}}\hspace{6pt}}{#2}}

\newcommand{\link}[2]{\az@caixalink{#1}{}{#2}}

% \colab{notebook}{title}: a Jupyter notebook that opens in Google Colab.
% notebook = a path in the repository named by \colabrepo (e.g. notebooks/curves.ipynb),
% or a full address (a Colab link, or any page). The repository must be public.
\newcommand{\colabrepo}[1]{\gdef\az@colabrepo{#1}}     % e.g. \colabrepo{your-user/your-book}
\newcommand{\colabbranch}[1]{\gdef\az@colabbranch{#1}} % default: main
\def\az@colabrepo{}\def\az@colabbranch{main}
\newcommand{\colab}[2]{%
  \in@{://}{#1}%
  \ifin@\def\az@colaburl{#1}\else
    \ifx\az@colabrepo\@empty\ClassWarning{azulejo}{\string\colab{#1}: set \string\colabrepo{user/repository} in config.tex}\fi
    \edef\az@colaburl{https://colab.research.google.com/github/\az@colabrepo/blob/\az@colabbranch/\detokenize{#1}}\fi
  \expandafter\az@colabbox\expandafter{\az@colaburl}{#2}}
\newcommand{\az@colabbox}[2]{\az@caixalink{#1}{{\color{maincolor}\termnotebook:}\hspace{.35em}}{#2}}

% \backchapter{Title}: an unnumbered chapter for the back matter (references,
% glossary, notation...): no tile pattern, less space above the title, an entry
% in the contents and the title in the page headers. The chapter settings in
% force before it (pattern and spacing) come back for the next chapters.
\newcommand{\backchapter}[1]{%
  \let\az@bk@img\thechapterimage
  \let\az@bk@above\thechapterspaceabove
  \let\az@bk@below\thechapterspacebelow
  \chapterimage{}\chapterspaceabove{2.5cm}\chapterspacebelow{2cm}%
  \chapter*{#1}\addcontentsline{toc}{chapter}{#1}%
  \markboth{\sffamily\normalsize\bfseries #1}{\sffamily\normalsize\bfseries #1}%
  \let\thechapterimage\az@bk@img
  \let\thechapterspaceabove\az@bk@above
  \let\thechapterspacebelow\az@bk@below}
\let\chapterclear\backchapter % the name used in version 1.0

% \defsymbol{symbol}{meaning}: defines a symbol where it is introduced (best inside the
% definition). It prints nothing there; \printsymbols, at the end of the book, lists
% every symbol with its meaning and page (unnumbered chapter, in order of appearance).
% On the website the symbols go to the search (type "α") and to a page of their own.
\newcounter{az@not}
\gdef\az@notlist{}
\newcommand{\defsymbol}[2]{%
  \stepcounter{az@not}\phantomsection\label{az@not:\arabic{az@not}}%
  \expandafter\gdef\csname az@not@s\arabic{az@not}\endcsname{#1}%
  \expandafter\gdef\csname az@not@m\arabic{az@not}\endcsname{#2}%
  \begingroup\edef\x{\endgroup\noexpand\g@addto@macro\noexpand\az@notlist{\noexpand\az@notrow{\arabic{az@not}}}}\x
  \ignorespaces}
\newcommand{\az@notrow}[1]{%
  \par\noindent\makebox[.2\linewidth][l]{$\csname az@not@s#1\endcsname$}%
  \parbox[t]{.66\linewidth}{\raggedright\csname az@not@m#1\endcsname}%
  \hfill\hyperref[az@not:#1]{\pageref*{az@not:#1}}\par\smallskip}
\newcommand{\printsymbols}{%
  \ifx\az@notlist\@empty\else
    \backchapter{\termsymbollist}%
    \begingroup\setlength{\parindent}{0pt}\az@notlist\endgroup
  \fi}

\RequirePackage{letltxmacro}
% \printindex gets the same look by itself (no pattern, less space, headers)
\AtBeginDocument{\@ifundefined{printindex}{}{%
  \LetLtxMacro\az@printindex\printindex
  \renewcommand*{\printindex}[1][\jobname]{\begingroup
    \chapterimage{}\chapterspaceabove{2.5cm}\chapterspacebelow{2cm}%
    \markboth{\sffamily\normalsize\bfseries\termindex}{\sffamily\normalsize\bfseries\termindex}%
    \az@printindex[#1]\endgroup}}}

%----------------------------------------------------------------------------------------
%	 LOAD PACKAGES THAT CLASH WITH OTHER PACKAGES
%----------------------------------------------------------------------------------------

\usepackage{tikz} % Required for drawing custom shapes and positioning elements absolutely on the page
\usetikzlibrary{shadows.blur} % shadow of the video and GeoGebra buttons
\usetikzlibrary{fadings} % chapter openings: the pattern fades into the page

% Cover and lecture-opening figures (redefine them in config.tex; see template/figures/figures.tex):
%   cover (background): triangles | band | none | <file.pdf>
%   lectures:  triangles | band | none | <file.pdf>
% Document language (terms in template/languages/<code>.tex; choose it in config.tex)
\newcommand{\doclanguage}[1]{\def\thedoclanguage{#1}}
\def\thedoclanguage{en}
% Kind of book: lectures (each chapter is a "Lecture") or book (each chapter is a "Chapter")
\newcommand{\booktype}{lectures}
\newcommand{\exerciselabel}{number} % label of an exercise: number ("2.1", hanging in the margin) | word ("Exercise 2.1.", run in)
\newcommand{\exercisehints}{mark} % hints and answers of an exercise: mark (a small link at the end) | pages ("Hints, p. 16")
\newcommand{\coverpattern}{triangles}
\newcommand{\chapterpattern}{triangles}
\newcommand{\coverfigure}{none}
\newcommand{\chapterendfigure}{none}
\newcommand{\supertitle}{}
\newcommand{\booktitle}{Title}
\newcommand{\booksubtitle}{}
\newcommand{\bookauthor}{}
\newcommand{\bookversion}{date} % line under the author: date ("Version: <today>") | none | any text, e.g. 2nd edition, 2026
\newcommand{\coverlogo}{}
\newcommand{\coverlogosize}{1.3cm} % height of the logo (footer cover); width on the classic cover: 19/13 of this
\input{template/figures/figures}

%----------------------------------------------------------------------------------------
%	CODE, CAPTIONS, NUMBERS, SOURCES
%----------------------------------------------------------------------------------------

% code: a soft rounded background, straight quotes (code copied from the PDF works)
\BeforeBeginEnvironment{verbatim}{\begin{tcolorbox}[enhanced,breakable,colback=black!4,boxrule=0pt,frame hidden,arc=4pt,left=8pt,right=8pt,top=5pt,bottom=5pt,before skip=8pt,after skip=8pt,fontupper=\small]}
\AfterEndEnvironment{verbatim}{\end{tcolorbox}}
\usepackage{upquote}
% captions: label in sans, in the main color; with abnt, above figures and tables: "Figura 2.1 – Title"
\usepackage{caption}\DeclareCaptionFont{azmain}{\color{maincolor}}\captionsetup{font=small,labelfont={sf,bf,azmain}}
\ifaz@abnt
  \floatstyle{plaintop}\restylefloat{figure}\restylefloat{table}% the caption goes on top wherever it is in the source
  \captionsetup{labelsep=endash}
\fi
% \source{...}: "Source: ..." under a figure or table
\newcommand\source[1]{\par\smallskip{\footnotesize\termsource: #1\par}}
% \num{3.14} gives 3,14 in Portuguese and 3.14 in English; \qty{9.8}{m/s^2} with units.
% A comma typed in a formula stays a list comma: (0,1) is a pair.
\usepackage{siunitx}
\AtEndPreamble{\edef\az@lang{\babellanguage}\def\az@brazil{brazil}\ifx\az@lang\az@brazil\sisetup{output-decimal-marker={,}}\fi}
% a section title never stays alone at the foot of a page: with less than 15% of the page left, it moves to the next
\renewcommand\bottomtitlespace{.15\textheight}
% index: letter headings in sans, in the accent color (template/index.ist)
\newcommand\azindexletter{\sffamily\bfseries\color{accentcolor}}
