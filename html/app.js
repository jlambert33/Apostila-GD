/* Apostila de GD: tema, tamanho da fonte, busca, prévia de referências, copiar link,
   sumário no celular, retomar leitura e barra de progresso. Sem dependências. */
(function () {
  "use strict";
  var LS = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var root = document.documentElement;
  var wide = matchMedia("(min-width: 64rem)").matches;
  var arquivo = location.pathname.split("/").pop() || "index.html";
  var ehCapa = arquivo === "index.html";
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  var toastT;
  function toast(msg) {
    var t = document.querySelector(".toast") || document.body.appendChild(el("div", "toast"));
    t.textContent = msg; t.classList.add("on"); clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("on"); }, 1800);
  }
  var SVG = 'width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

  function iniciar() {
    /* ===== barra de ferramentas: busca, tamanho da fonte, tema ===== */
    var nav = document.querySelector(".ltx_page_navbar");
    if (nav) {
      var fer = el("div", "ferramentas");
      var bBusca = el("button", "fbtn", '<svg ' + SVG + '><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>');
      bBusca.type = "button"; bBusca.setAttribute("aria-label", "Buscar no texto");
      var bAa = el("button", "fbtn fbtn-aa", '<span>A<small>a</small></span>');
      bAa.type = "button"; bAa.setAttribute("aria-label", "Tamanho da letra");
      var bTema = el("button", "fbtn",
        '<svg class="ico-lua" ' + SVG + '><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' +
        '<svg class="ico-sol" ' + SVG + '><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>');
      bTema.type = "button"; bTema.setAttribute("aria-label", "Alternar modo claro e escuro");
      fer.appendChild(bBusca); fer.appendChild(bAa); fer.appendChild(bTema);

      var pop = el("div", "aa-pop", '<button type="button" data-d="-1" aria-label="Diminuir">A−</button><span class="aa-v"></span><button type="button" data-d="1" aria-label="Aumentar">A+</button>');
      pop.hidden = true; fer.appendChild(pop);
      nav.appendChild(fer);

      bTema.addEventListener("click", function () {
        var novo = root.getAttribute("data-tema") === "escuro" ? "claro" : "escuro";
        root.setAttribute("data-tema", novo); LS.set("gd-tema", novo);
      });

      /* tamanho da letra: gd-fs = fator (1 = padrão), passos de 6% */
      function fs() { var v = parseFloat(LS.get("gd-fs")); return isFinite(v) ? v : 1; }
      function setFs(v) {
        v = Math.max(0.82, Math.min(1.5, Math.round(v * 100) / 100));
        root.style.setProperty("--fs", v); LS.set("gd-fs", v);
        pop.querySelector(".aa-v").textContent = Math.round(v * 100) + "%";
      }
      pop.querySelector(".aa-v").textContent = Math.round(fs() * 100) + "%";
      pop.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-d]"); if (b) setFs(fs() + 0.06 * parseInt(b.getAttribute("data-d"), 10));
        if (e.target.classList.contains("aa-v")) setFs(1);
      });
      bAa.addEventListener("click", function (e) { e.stopPropagation(); pop.hidden = !pop.hidden; });
      document.addEventListener("click", function (e) { if (!pop.hidden && !pop.contains(e.target)) pop.hidden = true; });

      bBusca.addEventListener("click", abrirBusca);
    }

    /* ===== sumário ===== */
    document.querySelectorAll("details.sumario").forEach(function (d) {
      if (wide) d.open = true;
      d.addEventListener("click", function (e) {
        if (!wide && e.target.closest('a[href^="#"]')) d.open = false;
      });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") d.open = false; });
      var cur = d.querySelector("span.ltx_ref_self");
      if (cur && wide) cur.scrollIntoView({ block: "center" });
    });

    /* ===== atalhos ===== */
    document.addEventListener("keydown", function (e) {
      var tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.altKey) return;
      if ((e.key === "/" && !e.ctrlKey && !e.metaKey) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); abrirBusca(); }
      else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        var a = document.querySelector('.ltx_page_footer a[rel="' + (e.key === "ArrowLeft" ? "prev" : "next") + '"]');
        if (a) location.href = a.href;
      }
    });

    /* ===== copiar link de teoremas e seções ===== */
    document.querySelectorAll(".ltx_page_content .ltx_theorem[id], .ltx_page_content section[id] > h2, .ltx_page_content section[id] > h3").forEach(function (alvo) {
      var cont = alvo.matches(".ltx_theorem") ? alvo : alvo.parentNode;
      var id = cont.id; if (!id) return;
      var b = el("button", "link-btn", '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.2 1.2"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.2-1.2"/></svg>');
      b.type = "button"; b.title = "Copiar link"; b.setAttribute("aria-label", "Copiar link");
      b.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        var url = location.href.split("#")[0] + "#" + id;
        function ok() { toast("Link copiado"); }
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(ok, function () { prompt("Copie o link:", url); });
        else { var t = el("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (x) { prompt("Copie o link:", url); } t.remove(); }
      });
      if (alvo.matches(".ltx_theorem")) {
        var tit = alvo.querySelector(".ltx_title_theorem"); (tit || alvo).appendChild(b);
      } else alvo.appendChild(b);
    });

    /* ===== prévia de referências (teoremas, equações, bibliografia) ===== */
    var cachePag = {};
    function pegaPagina(arq) {
      if (!arq) return Promise.resolve(document);
      if (!cachePag[arq]) cachePag[arq] = fetch(arq).then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (t) { return new DOMParser().parseFromString(t, "text/html"); });
      return cachePag[arq];
    }
    var SECAO = /^(S\d+(\.SS\d+)*(\.SSS\d+)*|Ch\d+|A\d+|Pt\d+|part\d+|chapter\d+|appendix\d+)$/;
    function fechaPrevia() { var p = document.querySelector(".previa"); if (p) p.remove(); var f = document.querySelector(".previa-fundo"); if (f) f.remove(); }
    function mostraPrevia(alvo, href, rotulo) {
      fechaPrevia();
      var clone = alvo.cloneNode(true);
      clone.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
      clone.querySelectorAll(".link-btn").forEach(function (n) { n.remove(); });
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", '<span class="previa-rot"></span><a class="previa-ir" href="' + esc(href) + '">Ir para ↗</a><button type="button" class="previa-x" aria-label="Fechar">×</button>');
      topo.querySelector(".previa-rot").textContent = rotulo;
      var corpo = el("div", "previa-corpo"); corpo.appendChild(clone);
      p.appendChild(topo); p.appendChild(corpo);
      fundo.onclick = fechaPrevia; topo.querySelector(".previa-x").onclick = fechaPrevia;
      topo.querySelector(".previa-ir").addEventListener("click", fechaPrevia);
      document.body.appendChild(fundo); document.body.appendChild(p);
    }
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var a = e.target.closest && e.target.closest("a.ltx_ref, a.ltx_cite, cite a");
      if (!a || a.closest(".ltx_TOC, .ltx_page_navbar, .ltx_page_footer, .previa")) return;
      var href = a.getAttribute("href") || ""; var i = href.indexOf("#");
      if (i < 0) return;
      var arq = href.slice(0, i), id = decodeURIComponent(href.slice(i + 1));
      if (!id || SECAO.test(id)) return;
      e.preventDefault();
      var rotulo = a.textContent.replace(/\s+/g, " ").trim();
      pegaPagina(arq && arq !== arquivo ? arq : "").then(function (doc) {
        var alvo = doc.getElementById(id);
        if (!alvo || !alvo.matches(".ltx_theorem, table.ltx_equation, table.ltx_equationgroup, li.ltx_bibitem, figure.ltx_figure, .ltx_listing, .ltx_proof")) { location.href = href; return; }
        var tit = alvo.querySelector(".ltx_title_theorem");
        mostraPrevia(alvo, href, tit ? tit.textContent.replace(/\s+/g, " ").trim() : (alvo.matches("li") ? "Referência" : rotulo));
      }, function () { location.href = href; });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") fechaPrevia(); });

    /* ===== busca ===== */
    var indice = null, carregando = null;
    function abrirBusca() {
      if (document.querySelector(".busca")) return;
      var b = el("div", "busca",
        '<div class="busca-topo"><input type="search" placeholder="Buscar no texto…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
        '<button type="button" class="busca-x" aria-label="Fechar">×</button></div><div class="busca-res"></div>');
      document.body.appendChild(b); document.body.classList.add("sem-rolagem");
      var inp = b.querySelector("input"), res = b.querySelector(".busca-res");
      function fechar() { b.remove(); document.body.classList.remove("sem-rolagem"); }
      b.querySelector(".busca-x").onclick = fechar;
      b.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); fechar(); } });
      res.addEventListener("click", function (e) { if (e.target.closest("a")) setTimeout(fechar, 0); });
      res.innerHTML = '<p class="busca-dica">Digite uma ou mais palavras (ex.: “curvatura gaussiana”, “Frenet”). Atalho: tecla /</p>';
      if (!carregando) carregando = fetch("busca.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        j.forEach(function (r) { r.n = norm(r.x); r.nt = norm(r.t); }); indice = j;
      });
      function buscar() {
        var q = norm(inp.value).trim(); if (!q) { return; }
        if (!indice) { res.innerHTML = '<p class="busca-dica">Carregando índice…</p>'; carregando.then(buscar, function () { res.innerHTML = '<p class="busca-dica">A busca precisa do site no ar (não funciona abrindo o arquivo direto).</p>'; }); return; }
        var tk = q.split(/\s+/).filter(Boolean), out = [];
        indice.forEach(function (r) {
          var s = 0;
          for (var k = 0; k < tk.length; k++) {
            var p = r.n.indexOf(tk[k]); if (p < 0) return;
            s += 1 + Math.min(5, (r.n.split(tk[k]).length - 1) * 0.3) + (r.nt.indexOf(tk[k]) >= 0 ? 6 : 0);
          }
          if (r.n.indexOf(q) >= 0) s += 4;
          out.push([s, r]);
        });
        out.sort(function (a, b) { return b[0] - a[0]; });
        if (!out.length) { res.innerHTML = '<p class="busca-dica">Nada encontrado.</p>'; return; }
        res.innerHTML = out.slice(0, 40).map(function (o) {
          var r = o[1], i = r.n.indexOf(q); if (i < 0) i = r.n.indexOf(tk[0]);
          var ini = Math.max(0, i - 60), trecho = r.x.slice(ini, ini + 190), nt = r.n.slice(ini, ini + 190), mk = new Array(trecho.length + 1).fill(0);
          tk.forEach(function (t) { var p = -1; while ((p = nt.indexOf(t, p + 1)) >= 0) for (var j = p; j < p + t.length; j++) mk[j] = 1; });
          var h = "", on = false;
          for (var j = 0; j < trecho.length; j++) { if (mk[j] && !on) { h += "<mark>"; on = true; } if (!mk[j] && on) { h += "</mark>"; on = false; } h += esc(trecho[j]); }
          if (on) h += "</mark>";
          return '<a class="busca-item" href="' + esc(r.u) + '"><span class="busca-ctx">' + (r.c === r.t ? "" : esc(r.c)) + '</span><span class="busca-tit">' + esc(r.t) + '</span><span class="busca-trecho">' + (ini > 0 ? "… " : "") + h + " …</span></a>";
        }).join("");
      }
      var tm; inp.addEventListener("input", function () { clearTimeout(tm); tm = setTimeout(buscar, 120); });
      inp.focus();
    }

    /* ===== barra de progresso ===== */
    var barra = el("div", "progresso"); document.body.appendChild(barra);

    /* ===== retomar leitura ===== */
    var mapa = {};
    try { mapa = JSON.parse(LS.get("gd-pos") || "{}"); } catch (e) { mapa = {}; }
    var titulo = (document.querySelector("h1.ltx_title") || {}).textContent || document.title;
    titulo = titulo.replace(/\s+/g, " ").trim();
    function pct() { var h = root.scrollHeight - innerHeight; return h > 0 ? Math.min(1, Math.max(0, scrollY / h)) : 0; }
    function ancora() {
      var els = document.querySelectorAll(".ltx_page_content [id]"), melhor = null;
      for (var i = 0; i < els.length; i++) { if (els[i].getBoundingClientRect().top <= 90) melhor = els[i]; else break; }
      return melhor ? melhor.id : "";
    }
    function salvar() {
      var p = pct(); if (p < 0.01) return;
      mapa[arquivo] = { id: ancora(), p: Math.round(p * 1000) / 1000, t: titulo, ts: Date.now() };
      mapa._ultimo = arquivo; LS.set("gd-pos", JSON.stringify(mapa));
    }
    var tm2 = null;
    addEventListener("scroll", function () {
      barra.style.width = (pct() * 100) + "%";
      if (tm2) return;
      tm2 = setTimeout(function () { tm2 = null; if (!ehCapa) salvar(); }, 500);
    }, { passive: true });
    function irPara(reg) {
      var e = reg.id && document.getElementById(reg.id);
      if (e) e.scrollIntoView(); else scrollTo(0, reg.p * (root.scrollHeight - innerHeight));
    }
    var ult = mapa._ultimo && mapa[mapa._ultimo];
    if (ehCapa && ult) {
      var alvo = document.querySelector(".ltx_page_main .ltx_TOC");
      if (alvo) {
        var c = el("a", "continuar", '<span class="continuar-rot">Continuar lendo</span><span class="continuar-tit"></span><span class="continuar-pct"></span>');
        c.href = mapa._ultimo + (ult.id ? "#" + ult.id : "");
        c.querySelector(".continuar-tit").textContent = ult.t;
        c.querySelector(".continuar-pct").textContent = Math.round(ult.p * 100) + "% do capítulo";
        alvo.parentNode.insertBefore(c, alvo);
      }
    } else if (!ehCapa && mapa[arquivo] && !location.hash && mapa[arquivo].p > 0.03 && scrollY < 50) {
      var reg = mapa[arquivo];
      var t = el("div", "retomar", '<span>Você parou em ' + Math.round(reg.p * 100) + '%</span><button type="button" class="r-ir">Retomar</button><button type="button" class="r-x" aria-label="Fechar">×</button>');
      t.querySelector(".r-ir").onclick = function () { irPara(reg); t.remove(); };
      t.querySelector(".r-x").onclick = function () { t.remove(); };
      document.body.appendChild(t);
      setTimeout(function () { if (t.parentNode) t.remove(); }, 15000);
    }
    barra.style.width = (pct() * 100) + "%";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
