#!/usr/bin/env python3
"""Checks the interface translations against the i18n/<language>.json files.

- keys: the literal English text of every T("...") in app.js and build.py;
- for each <language>.json, lists missing keys (error), unused keys (warning) and
  translations whose {placeholders} differ from the key's (error);
- lists literals with Portuguese words outside T() in app.js, for human review
  (not an error: regexes, stored data and the like also show up).

Usage: python3 template/html/i18n/check_i18n.py      (exits 1 if anything is missing)
"""
import ast
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = HERE.parent / "app.js"
BUILD = HERE.parent / "build.py"

ESC = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", "v": "\v", "0": "\0"}


def decode(body):
    """Decode the escapes of a JS string (without the quotes)."""
    out, i = [], 0
    while i < len(body):
        c = body[i]
        if c != "\\":
            out.append(c); i += 1; continue
        i += 1
        if i >= len(body):
            break
        c = body[i]
        if c == "u" and body[i + 1:i + 2] == "{":
            j = body.index("}", i); out.append(chr(int(body[i + 2:j], 16))); i = j + 1
        elif c == "u":
            out.append(chr(int(body[i + 1:i + 5], 16))); i += 5
        elif c == "x":
            out.append(chr(int(body[i + 1:i + 3], 16))); i += 3
        elif c == "\n":
            i += 1                                   # line continuation
        else:
            out.append(ESC.get(c, c)); i += 1
    return "".join(out)


BEFORE_REGEX = set("(,=:[!&|?{};+-*%<>~^")
REGEX_WORDS = {"return", "typeof", "case", "in", "of", "void", "delete", "new"}


def tokens(js):
    """String literals of an ES5 file, outside comments and regexes.
    Returns (line, decoded text, inside_T)."""
    res, i, n, line = [], 0, len(js), 1
    last = ""          # last significant character
    word = ""         # last word (for "return /re/")
    while i < n:
        c = js[i]
        if c == "\n":
            line += 1; i += 1; continue
        if c.isspace():
            i += 1; continue
        if js.startswith("//", i):
            j = js.find("\n", i); i = n if j < 0 else j; continue
        if js.startswith("/*", i):
            j = js.find("*/", i + 2); j = n if j < 0 else j + 2
            line += js.count("\n", i, j); i = j; continue
        if c in "\"'":
            j = i + 1
            while j < n and js[j] != c:
                j += 2 if js[j] == "\\" else 1
            body = js[i + 1:j]
            # inside T( ... : what comes before (ignoring spaces) is "T(" with a standalone T
            k = i - 1
            while k >= 0 and js[k].isspace():
                k -= 1
            in_t = k >= 1 and js[k] == "(" and js[k - 1] == "T" and (k < 2 or not (js[k - 2].isalnum() or js[k - 2] in "_$."))
            res.append((line, decode(body), in_t))
            line += body.count("\n"); i = j + 1; last = c; word = ""; continue
        if c == "/" and (last == "" or last in BEFORE_REGEX or word in REGEX_WORDS):
            j, cls = i + 1, False                 # regex literal: skip to the closing slash
            while j < n:
                d = js[j]
                if d == "\\":
                    j += 2; continue
                if d == "[":
                    cls = True
                elif d == "]":
                    cls = False
                elif d == "/" and not cls:
                    break
                elif d == "\n":
                    break
                j += 1
            j += 1
            while j < n and js[j].isalpha():
                j += 1
            i = j; last = "/"; word = ""; continue
        if c.isalnum() or c in "_$":
            j = i
            while j < n and (js[j].isalnum() or js[j] in "_$"):
                j += 1
            word = js[i:j]; last = js[j - 1]; i = j; continue
        last = c; word = ""; i += 1
    return res


RX_PT = re.compile(r"[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]|\b(?:de|para|não|você|seu|sua)\b")


def build_keys():
    """Literal first argument of every T(...) and TT(...) call in build.py (both sides of a conditional)."""
    def literais(a):                                  # "x", or both sides of  "x" if n == 1 else "xs"
        if isinstance(a, ast.Constant) and isinstance(a.value, str):
            return [a.value]
        if isinstance(a, ast.IfExp):
            return literais(a.body) + literais(a.orelse)
        return []
    keys = []
    for node in ast.walk(ast.parse(BUILD.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("T", "TT") and node.args:
            keys += literais(node.args[0])
    return keys


def main():
    js = APP.read_text(encoding="utf-8")
    toks = tokens(js)
    keys = []
    for _, s, in_t in toks:
        if in_t and s not in keys:
            keys.append(s)
    n_app = len(keys)
    for k in build_keys():
        if k not in keys:
            keys.append(k)
    print(f"{n_app} keys in app.js, {len(keys) - n_app} more in build.py")

    bad = False
    for f in sorted(HERE.glob("*.json")):
        try:
            tr = json.loads(f.read_text(encoding="utf-8"))
        except ValueError as e:
            print(f"\n{f.name}: invalid JSON: {e}"); bad = True; continue
        missing = [k for k in keys if k not in tr]
        unused = [k for k in tr if not k.startswith("_") and k not in keys]
        wrong = [k for k in keys if k in tr and sorted(re.findall(r"\{\w+\}", k)) != sorted(re.findall(r"\{\w+\}", str(tr[k])))]
        print(f"\n{f.name}: {len(tr)} entries; {len(missing)} missing, {len(unused)} unused, {len(wrong)} with different {{...}} placeholders")
        for k in missing:
            print("  MISSING:", json.dumps(k, ensure_ascii=False))
        for k in unused:
            print("  unused:", json.dumps(k, ensure_ascii=False))
        for k in wrong:
            print("  placeholders:", json.dumps(k, ensure_ascii=False))
        if missing or wrong:
            bad = True

    left = [(l, s) for l, s, in_t in toks if not in_t and RX_PT.search(s)]
    print(f"\nPortuguese-looking literals outside T() in app.js (review; not an error): {len(left)}")
    for l, s in left:
        print(f"  line {l}: {json.dumps(s, ensure_ascii=False)[:140]}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
