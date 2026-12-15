#!/usr/bin/env python3
"""Confere as traduções da interface (html/app.js) com os arquivos html/i18n/*.json.

- extrai as chaves: o texto literal de cada T("...") / T('...') em app.js;
- para cada <idioma>.json, lista chaves que faltam (erro) e chaves que sobram (aviso);
- lista textos literais em português fora de T() e fora de comentários, para revisão humana
  (não é erro: regex, chaves de dados e afins também aparecem aqui).

Uso: python3 modelo/html/i18n/verifica.py      (sai com 1 se faltar alguma chave)
"""
import json
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
APP = AQUI.parent / "app.js"

ESC = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", "v": "\v", "0": "\0"}


def decodifica(corpo):
    """Decodifica os escapes de uma string JS (sem as aspas)."""
    out, i = [], 0
    while i < len(corpo):
        c = corpo[i]
        if c != "\\":
            out.append(c); i += 1; continue
        i += 1
        if i >= len(corpo):
            break
        c = corpo[i]
        if c == "u" and corpo[i + 1:i + 2] == "{":
            j = corpo.index("}", i); out.append(chr(int(corpo[i + 2:j], 16))); i = j + 1
        elif c == "u":
            out.append(chr(int(corpo[i + 1:i + 5], 16))); i += 5
        elif c == "x":
            out.append(chr(int(corpo[i + 1:i + 3], 16))); i += 3
        elif c == "\n":
            i += 1                                   # continuação de linha
        else:
            out.append(ESC.get(c, c)); i += 1
    return "".join(out)


ANTES_REGEX = set("(,=:[!&|?{};+-*%<>~^")
PALAVRAS_REGEX = {"return", "typeof", "case", "in", "of", "void", "delete", "new"}


def tokens(js):
    """Strings literais de um JS (ES5), fora de comentários e de regex.
    Devolve (linha, texto decodificado, dentro_de_T)."""
    res, i, n, linha = [], 0, len(js), 1
    ultimo = ""          # último caractere significativo
    palavra = ""         # última palavra (para "return /re/")
    while i < n:
        c = js[i]
        if c == "\n":
            linha += 1; i += 1; continue
        if c.isspace():
            i += 1; continue
        if js.startswith("//", i):
            j = js.find("\n", i); i = n if j < 0 else j; continue
        if js.startswith("/*", i):
            j = js.find("*/", i + 2); j = n if j < 0 else j + 2
            linha += js.count("\n", i, j); i = j; continue
        if c in "\"'":
            j = i + 1
            while j < n and js[j] != c:
                j += 2 if js[j] == "\\" else 1
            corpo = js[i + 1:j]
            # dentro de T( ... : o que vem antes (ignorando espaços) é "T(" com T isolado
            k = i - 1
            while k >= 0 and js[k].isspace():
                k -= 1
            emT = k >= 1 and js[k] == "(" and js[k - 1] == "T" and (k < 2 or not (js[k - 2].isalnum() or js[k - 2] in "_$."))
            res.append((linha, decodifica(corpo), emT))
            linha += corpo.count("\n"); i = j + 1; ultimo = c; palavra = ""; continue
        if c == "/" and (ultimo == "" or ultimo in ANTES_REGEX or palavra in PALAVRAS_REGEX):
            j, classe = i + 1, False                 # regex literal: pula até a barra final
            while j < n:
                d = js[j]
                if d == "\\":
                    j += 2; continue
                if d == "[":
                    classe = True
                elif d == "]":
                    classe = False
                elif d == "/" and not classe:
                    break
                elif d == "\n":
                    break
                j += 1
            j += 1
            while j < n and js[j].isalpha():
                j += 1
            i = j; ultimo = "/"; palavra = ""; continue
        if c.isalnum() or c in "_$":
            j = i
            while j < n and (js[j].isalnum() or js[j] in "_$"):
                j += 1
            palavra = js[i:j]; ultimo = js[j - 1]; i = j; continue
        ultimo = c; palavra = ""; i += 1
    return res


RX_PT = re.compile(r"[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]|\b(?:de|para|não|você|seu|sua)\b")


def main():
    js = APP.read_text(encoding="utf-8")
    toks = tokens(js)
    chaves = []
    for _, s, emT in toks:
        if emT and s not in chaves:
            chaves.append(s)
    print(f"{len(chaves)} chaves em T() no app.js")

    falta_algo = False
    for arq in sorted(AQUI.glob("*.json")):
        try:
            tr = json.loads(arq.read_text(encoding="utf-8"))
        except ValueError as e:
            print(f"\n{arq.name}: JSON inválido: {e}"); falta_algo = True; continue
        faltam = [k for k in chaves if k not in tr]
        sobram = [k for k in tr if not k.startswith("_") and k not in chaves]
        ruins = [k for k in chaves if k in tr and sorted(re.findall(r"\{\w+\}", k)) != sorted(re.findall(r"\{\w+\}", str(tr[k])))]
        print(f"\n{arq.name}: {len(tr)} entradas; {len(faltam)} faltam, {len(sobram)} sem uso, {len(ruins)} com marcadores {{...}} diferentes")
        for k in faltam:
            print("  FALTA:", json.dumps(k, ensure_ascii=False))
        for k in sobram:
            print("  sem uso:", json.dumps(k, ensure_ascii=False))
        for k in ruins:
            print("  marcadores:", json.dumps(k, ensure_ascii=False))
        if faltam or ruins:
            falta_algo = True

    sobras = [(l, s) for l, s, emT in toks if not emT and RX_PT.search(s)]
    print(f"\nTextos em português fora de T() (revisar; não é erro): {len(sobras)}")
    for l, s in sobras:
        print(f"  linha {l}: {json.dumps(s, ensure_ascii=False)[:140]}")
    return 1 if falta_algo else 0


if __name__ == "__main__":
    sys.exit(main())
