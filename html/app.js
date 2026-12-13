/* Apostila de GD: tema claro/escuro, sumário no celular, retomar leitura e barra de progresso. */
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

  /* ---- tema ---- */
  function aplicaTema(t) { if (t) root.setAttribute("data-tema", t); else root.removeAttribute("data-tema"); }
  function iniciar() {
    var nav = document.querySelector(".ltx_page_navbar");
    if (nav) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "tema-btn";
      b.setAttribute("aria-label", "Alternar modo claro e escuro");
      b.innerHTML =
        '<svg class="ico-lua" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' +
        '<svg class="ico-sol" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
      b.addEventListener("click", function () {
        var novo = root.getAttribute("data-tema") === "escuro" ? "claro" : "escuro";
        aplicaTema(novo); LS.set("gd-tema", novo);
      });
      nav.appendChild(b);
    }

    /* ---- sumário ---- */
    document.querySelectorAll("details.sumario").forEach(function (d) {
      if (wide) d.open = true;
      d.addEventListener("click", function (e) {
        if (!wide && e.target.closest('a[href^="#"]')) d.open = false;
      });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") d.open = false; });
      var cur = d.querySelector("span.ltx_ref_self");
      if (cur && wide) cur.scrollIntoView({ block: "center" });
    });

    /* ---- barra de progresso ---- */
    var barra = document.createElement("div");
    barra.className = "progresso"; document.body.appendChild(barra);

    /* ---- retomar leitura ---- */
    var mapa = {};
    try { mapa = JSON.parse(LS.get("gd-pos") || "{}"); } catch (e) { mapa = {}; }
    var titulo = (document.querySelector("h1.ltx_title") || {}).textContent || document.title;
    titulo = titulo.replace(/\s+/g, " ").trim();

    function pct() {
      var h = root.scrollHeight - innerHeight;
      return h > 0 ? Math.min(1, Math.max(0, scrollY / h)) : 0;
    }
    function ancora() {
      var els = document.querySelectorAll(".ltx_page_content [id]"), melhor = null;
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect();
        if (r.top <= 90) melhor = els[i]; else break;
      }
      return melhor ? melhor.id : "";
    }
    function salvar() {
      var p = pct();
      if (p < 0.01) return;
      var reg = { id: ancora(), p: Math.round(p * 1000) / 1000, t: titulo, ts: Date.now() };
      mapa[arquivo] = reg; mapa._ultimo = arquivo; // _ultimo: última página lida
      LS.set("gd-pos", JSON.stringify(mapa));
    }
    var tm = null;
    addEventListener("scroll", function () {
      barra.style.width = (pct() * 100) + "%";
      if (tm) return;
      tm = setTimeout(function () { tm = null; if (!ehCapa) salvar(); }, 500);
    }, { passive: true });

    function irPara(reg) {
      var el = reg.id && document.getElementById(reg.id);
      if (el) el.scrollIntoView(); else scrollTo(0, reg.p * (root.scrollHeight - innerHeight));
    }
    var ult = mapa._ultimo && mapa[mapa._ultimo];

    if (ehCapa && ult) {
      var alvo = document.querySelector(".ltx_page_main .ltx_TOC");
      if (alvo) {
        var c = document.createElement("a");
        c.className = "continuar";
        c.href = mapa._ultimo + (ult.id ? "#" + ult.id : "");
        c.innerHTML = '<span class="continuar-rot">Continuar lendo</span><span class="continuar-tit"></span><span class="continuar-pct"></span>';
        c.querySelector(".continuar-tit").textContent = ult.t;
        c.querySelector(".continuar-pct").textContent = Math.round(ult.p * 100) + "% do capítulo";
        alvo.parentNode.insertBefore(c, alvo);
      }
    } else if (!ehCapa && mapa[arquivo] && !location.hash && mapa[arquivo].p > 0.03 && scrollY < 50) {
      var reg = mapa[arquivo];
      var t = document.createElement("div");
      t.className = "retomar";
      t.innerHTML = '<span>Você parou em ' + Math.round(reg.p * 100) + '%</span><button type="button" class="r-ir">Retomar</button><button type="button" class="r-x" aria-label="Fechar">×</button>';
      t.querySelector(".r-ir").onclick = function () { irPara(reg); t.remove(); };
      t.querySelector(".r-x").onclick = function () { t.remove(); };
      document.body.appendChild(t);
      setTimeout(function () { if (t.parentNode) t.remove(); }, 15000);
    }
    barra.style.width = (pct() * 100) + "%";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
