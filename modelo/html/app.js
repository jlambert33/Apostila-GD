/* Apostila de GD: tema, tamanho da fonte, busca, prévia de referências, copiar link,
   sumário no celular, retomar leitura e barra de progresso. Sem dependências. */
(function () {
  "use strict";
  /* configuração do site: o build.py troca o objeto entre os marcadores pelo de html/site.json + idioma */
  var AZ = /*AZ*/{}/*AZ*/;
  function cfgSite(k, p) { return AZ[k] != null ? AZ[k] : p; }
  /* textos da interface: o português do código é a chave; as traduções vêm de html/i18n/<idioma>.json */
  var I18N = /*I18N*/{}/*I18N*/;   /* build.py troca por {"en": {...}, ...} de modelo/html/i18n/*.json */
  var idiomaCache = null;
  function codIdioma(x) { return String(x || "").toLowerCase().split(/[-_]/)[0]; }
  function temIdioma(l) { return !!l && Object.prototype.hasOwnProperty.call(I18N, l) && !!I18N[l] && typeof I18N[l] === "object"; }
  /* idioma da interface: o escolhido pelo leitor (gd-idioma) ou o do documento; sem tradução, cai no inglês
     (ou no português, se não houver nenhuma). Calculado na primeira chamada (depois de LS existir). */
  function idiomaUI() {
    if (idiomaCache) return idiomaCache;
    var p = codIdioma(LS.get("gd-idioma")), l = p && (p === "pt" || temIdioma(p)) ? p : codIdioma(cfgSite("idioma", "en")) || "en";
    idiomaCache = l === "pt" || temIdioma(l) ? l : temIdioma("en") ? "en" : "pt";
    return idiomaCache;
  }
  function localeUI() { var l = idiomaUI(); return l === "pt" ? "pt-BR" : l; }
  function T(s, v) {
    var l = idiomaUI(), r = l === "pt" ? s : (I18N[l] && I18N[l][s]) || (temIdioma("en") && I18N.en[s]) || s;
    if (v) r = r.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v, k) ? String(v[k]) : m; });
    return r;
  }
  /* chaves salvas no navegador: no código são "gd-…"; no navegador levam o prefixo do site
     (dois sites do modelo no mesmo domínio não misturam os dados) */
  var PFX = cfgSite("prefixo", "gd") + "-", ID_APP = cfgSite("id", "apostila-gd");
  function K(k) { return /^gd-/.test(k) ? PFX + k.slice(3) : k; }
  var LS = {
    get: function (k) { try { return localStorage.getItem(K(k)); } catch (e) { return null; } },
    set: function (k, v) {
      var velho = SINC[k] ? LS.get(k) : null;
      try { localStorage.setItem(K(k), v); } catch (e) { if (SINC[k]) toast(T("Sem espaço para salvar neste navegador")); return; }
      if (SINC[k]) { try { registra(k, velho, v); } catch (e) {} if (window.__sincDepois) window.__sincDepois(); }
    }
  };

  /* ===== dados de estudo sincronizáveis =====
     Cada chave vira um conjunto de itens; cada item tem a hora da última mudança (gd-sinc-meta),
     inclusive remoções ("lápides"), para juntar dois aparelhos sem ressuscitar o que foi apagado. */
  function J(t, d) { try { var v = JSON.parse(t); return v == null ? d : v; } catch (e) { return d; } }
  function obj(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
  var SINC = {
    "gd-marc": { para: function (t) { var o = {}, l = J(t, []); (Array.isArray(l) ? l : []).forEach(function (m) { if (m && typeof m.f === "string") o[m.f + "#" + m.id] = m; }); return o; },
                 de: function (o) { return JSON.stringify(Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); })); } },
    "gd-grifos": { para: function (t) { var o = {}, g = obj(J(t, {})); Object.keys(g).forEach(function (f) { (Array.isArray(g[f]) ? g[f] : []).forEach(function (x) { if (x && typeof x === "object") o[f + "|" + x.ts] = { f: f, g: x }; }); }); return o; },
                   de: function (o) { var g = {}; Object.keys(o).forEach(function (k) { (g[o[k].f] = g[o[k].f] || []).push(o[k].g); });
                     Object.keys(g).forEach(function (f) { g[f].sort(function (a, b) { return a.ts - b.ts; }); }); return JSON.stringify(g); } },
    "gd-feitos": { para: function (t) { return obj(J(t, {})); }, de: JSON.stringify },
    "gd-dicas": { para: function (t) { return obj(J(t, {})); }, de: JSON.stringify },
    "gd-pos": { para: function (t) { return obj(J(t, {})); }, de: JSON.stringify }
  };
  function lerMeta() { return obj(J(LS.get("gd-sinc-meta"), {})); }
  /* ===== configurações por aparelho =====
     Cada aparelho tem as suas (tema, letra, fonte...). A sincronização guarda as de todos no Drive,
     mas não aplica as de um aparelho no outro. Só um aparelho "zerado" (sem nenhuma configuração mudada)
     recupera as do último aparelho do mesmo tipo (ex.: celular Android), como depois de limpar o navegador. */
  var CFG_K = ["tema", "fonte", "lh", "alin", "fig", "form", "fs"], RX_AP = /^[a-z0-9]{8,16}$/;
  function aparelhoId() { var id = LS.get("gd-aparelho"); if (!RX_AP.test(id || "")) { id = Math.random().toString(36).slice(2, 12).replace(/[^a-z0-9]/g, "x"); while (id.length < 8) id += "0"; LS.set("gd-aparelho", id); } return id; }
  function aparelhoTipo() {
    var u = navigator.userAgent;
    return (/Android/.test(u) ? "Android" : /iPhone|iPad|iPod/.test(u) ? "iPhone/iPad" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "Outro") + (/Mobi/.test(u) ? " celular" : "");
  }
  function minhasCfg() { var v = {}; CFG_K.forEach(function (k) { var x = LS.get("gd-" + k); if (x != null && x !== "") v[k] = String(x); }); return v; }
  function aparelhosDoc() {
    var todos = obj(J(LS.get("gd-aparelhos"), {})), out = {}, ts = parseInt(LS.get("gd-cfg-ts"), 10);
    Object.keys(todos).forEach(function (id) { out[id] = todos[id]; });
    if (ts > 0) out[aparelhoId()] = { tipo: aparelhoTipo(), t: ts, v: minhasCfg() };
    return out;
  }
  function juntaAparelhos(bruto) {
    if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return false;
    var eu = aparelhoId(), todos = obj(J(LS.get("gd-aparelhos"), {})), n = 0;
    Object.keys(bruto).forEach(function (id) {
      var r = bruto[id]; if (++n > 40 || id === eu || !RX_AP.test(id) || !r || typeof r !== "object" || !num(r.t) || !txt(r.tipo, 40) || !r.v || typeof r.v !== "object") return;
      var v = {}; CFG_K.forEach(function (k) { var x = r.v[k]; if (typeof x === "string" && /^[a-z0-9.]{1,12}$/.test(x)) v[k] = x; });
      if (!todos[id] || todos[id].t < r.t) todos[id] = { tipo: r.tipo, t: r.t, v: v };
    });
    try { localStorage.setItem(K("gd-aparelhos"), JSON.stringify(todos)); } catch (e) {}
    if (parseInt(LS.get("gd-cfg-ts"), 10) > 0) return false;      /* este aparelho já tem as suas */
    var tipo = aparelhoTipo(), melhor = null;
    Object.keys(todos).forEach(function (id) { var r = todos[id]; if (r.tipo === tipo && (!melhor || r.t > melhor.t)) melhor = r; });
    if (!melhor || !Object.keys(melhor.v).length) return false;
    Object.keys(melhor.v).forEach(function (k) { LS.set("gd-" + k, melhor.v[k]); });
    LS.set("gd-cfg-ts", String(melhor.t));
    return true;
  }
  /* a hora de um item nunca anda para trás (vale mesmo se outro aparelho tinha o relógio adiantado) */
  function registra(k, velho, novo) {
    var a = SINC[k].para(velho), b = SINC[k].para(novo), m = lerMeta(), agora = Date.now(), mk = m[k] = obj(m[k]);
    function hora(i) { return Math.max(agora, ((mk[i] || [0])[0] || 0) + 1); }
    Object.keys(b).forEach(function (i) { if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) mk[i] = [hora(i), 1]; });
    Object.keys(a).forEach(function (i) { if (!(i in b)) mk[i] = [hora(i), 0]; });
    try { localStorage.setItem(K("gd-sinc-meta"), JSON.stringify(m)); } catch (e) {}
  }
  /* documento portátil (Drive e exportação): { app, v, ts, dados: { chave: { item: {t, v} | {t, x: 1} } } } */
  function montaDoc() {
    var m = lerMeta(), d = {};
    Object.keys(SINC).forEach(function (k) {
      var it = SINC[k].para(LS.get(k)), mk = obj(m[k]), o = d[k] = {};
      Object.keys(it).forEach(function (i) { o[i] = { t: (mk[i] || [0])[0] || 0, v: it[i] }; });
      Object.keys(mk).forEach(function (i) { if (!mk[i][1] && !(i in it)) o[i] = { t: mk[i][0], x: 1 }; });
    });
    return { app: ID_APP, v: 1, ts: Date.now(), dados: d, aparelhos: aparelhosDoc() };
  }
  /* Um arquivo importado ou vindo do Drive é tratado como não confiável: cada item é conferido
     (nomes de página, ids, tipos e tamanhos) antes de entrar; o que não passa é ignorado. */
  var RX_ARQ = /^[A-Za-z0-9_.-]{1,40}\.html$/, RX_ID = /^[A-Za-z0-9_.:-]{0,80}$/, CORES = { amarelo: 1, verde: 1, rosa: 1 };
  function txt(v, max) { return typeof v === "string" && v.length <= max; }
  function num(v) { return typeof v === "number" && isFinite(v) && v >= 0; }
  function chaveEx(i) { var p = i.split("#"); return p.length === 2 && RX_ARQ.test(p[0]) && RX_ID.test(p[1]) && p[1] !== ""; }
  var VALIDA = {
    "gd-marc": function (i, v) { return v && RX_ARQ.test(v.f) && RX_ID.test(v.id) && i === v.f + "#" + v.id && txt(v.t, 400) && (v.c == null || txt(v.c, 300)) && (v.ts == null || num(v.ts)); },
    "gd-grifos": function (i, v) {
      var g = v && v.g;
      return v && RX_ARQ.test(v.f) && g && num(g.ts) && i === v.f + "|" + g.ts && RX_ID.test(g.id) && num(g.o) && num(g.n) && g.n <= 50000 &&
        txt(g.t, 300) && CORES[g.c] === 1 && (g.nota == null || txt(g.nota, 5000)) && (g.ch == null || txt(g.ch, 300));
    },
    "gd-feitos": function (i, v) { return chaveEx(i) && (num(v) || v === "d"); },
    "gd-dicas": function (i, v) { return chaveEx(i) && v && num(v.n) && v.n <= 50 && num(v.t); },
    "gd-pos": function (i, v) {
      if (i === "_ultimo") return typeof v === "string" && RX_ARQ.test(v);
      return RX_ARQ.test(i) && v && num(v.p) && v.p <= 1 && (v.id == null || RX_ID.test(v.id)) && (v.t == null || txt(v.t, 300)) && (v.ts == null || num(v.ts));
    }
  };
  var CHAVE_OK = {
    "gd-marc": function (i) { return /^[A-Za-z0-9_.-]{1,40}\.html#[A-Za-z0-9_.:-]{0,80}$/.test(i); },
    "gd-grifos": function (i) { return /^[A-Za-z0-9_.-]{1,40}\.html\|\d{1,16}$/.test(i); },
    "gd-feitos": chaveEx, "gd-dicas": chaveEx,
    "gd-pos": function (i) { return i === "_ultimo" || RX_ARQ.test(i); }
  };
  /* junta um documento aos dados locais: vence a mudança mais recente; empate se desfaz
     de forma igual nos dois aparelhos. Calcula tudo antes e só então grava. Devolve as chaves alteradas. */
  function junta(doc) {
    if (!doc || typeof doc !== "object" || doc.app !== ID_APP || !doc.dados || typeof doc.dados !== "object") throw new Error(T("arquivo inválido"));
    var m = lerMeta(), mud = [], gravar = [], agora = Date.now();
    Object.keys(SINC).forEach(function (k) {
      var bruto = doc.dados[k]; if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return;
      var rem = Object.create(null), n = 0;
      Object.keys(bruto).forEach(function (i) {
        var r = bruto[i]; if (++n > 20000 || !r || typeof r !== "object" || !num(r.t) || !CHAVE_OK[k](i)) return;
        /* guarda a hora como veio (a próxima edição local passa dela: ver registra), mas limita a
           1 dia no futuro, para que um relógio muito errado ou um arquivo forjado não trave o item */
        var t = Math.min(r.t, agora + 864e5);
        if (r.x) rem[i] = { t: t, x: 1 }; else if (VALIDA[k](i, r.v)) rem[i] = { t: t, v: r.v };
      });
      var it = SINC[k].para(LS.get(k)), mk = obj(m[k]), mk2 = {}, novo = {}, todos = Object.create(null);
      Object.keys(mk).forEach(function (i) { mk2[i] = mk[i]; });
      Object.keys(it).concat(Object.keys(mk), Object.keys(rem)).forEach(function (i) { todos[i] = 1; });
      Object.keys(todos).forEach(function (i) {
        var tl = (mk[i] || [0])[0] || 0, vivoL = i in it, r = rem[i], ganha = false;
        if (r) {
          if (r.t > tl) ganha = true;
          else if (r.t === tl) {  /* empate: lápide vence; entre valores, o de maior JSON */
            if (r.x) ganha = vivoL; else if (vivoL) ganha = JSON.stringify(r.v) > JSON.stringify(it[i]);
          }
        }
        if (ganha) { mk2[i] = [r.t, r.x ? 0 : 1]; if (!r.x) novo[i] = r.v; }
        else if (vivoL) novo[i] = it[i];
      });
      m[k] = mk2;
      var antes = SINC[k].de(it), depois = SINC[k].de(novo);
      if (antes !== depois) { gravar.push([k, depois]); mud.push(k); }
    });
    try {
      gravar.forEach(function (x) { localStorage.setItem(K(x[0]), x[1]); });
      localStorage.setItem(K("gd-sinc-meta"), JSON.stringify(m));
    } catch (e) { var eEsp = new Error(T("sem espaço no navegador")); eEsp.espaco = 1; throw eEsp; }
    if (juntaAparelhos(doc.aparelhos)) mud.push("cfg");
    return mud;
  }
  /* As páginas trocaram Ch3.html etc. por nomes fixos (renomeadas.json). Renomeia as marcas
     guardadas com os nomes antigos; roda ao abrir e depois de juntar dados de outro aparelho. */
  function migraNomes() {
    var m = obj(J(LS.get("gd-renomeadas"), {})), velhos = Object.keys(m).filter(function (k) { return RX_ARQ.test(k) && RX_ARQ.test(m[k]); });
    if (!velhos.length) return false;
    function nv(f) { return velhos.indexOf(f) >= 0 ? m[f] : f; }
    function chave(i) { var p = i.split("#"); return p.length === 2 ? nv(p[0]) + "#" + p[1] : i; }
    var mudou = false;
    function grava(k, novoTxt) { if (novoTxt !== LS.get(k)) { LS.set(k, novoTxt); mudou = true; } }
    ["gd-feitos", "gd-dicas"].forEach(function (k) {
      var o = obj(J(LS.get(k), {})), r = {}; Object.keys(o).forEach(function (i) { r[chave(i)] = o[i]; }); grava(k, JSON.stringify(r));
    });
    var ps = obj(J(LS.get("gd-pos"), {})), rp = {};
    Object.keys(ps).forEach(function (i) { if (i === "_ultimo") rp[i] = nv(ps[i]); else rp[nv(i)] = ps[i]; }); grava("gd-pos", JSON.stringify(rp));
    var mc = J(LS.get("gd-marc"), []); if (Array.isArray(mc)) grava("gd-marc", JSON.stringify(mc.map(function (x) { if (x && typeof x.f === "string") x.f = nv(x.f); return x; })));
    var g = obj(J(LS.get("gd-grifos"), {})), rg = {};
    Object.keys(g).forEach(function (f) { rg[nv(f)] = (rg[nv(f)] || []).concat(Array.isArray(g[f]) ? g[f] : []); }); grava("gd-grifos", JSON.stringify(rg));
    return mudou;
  }
  /* dados de cada conta separados neste aparelho: ao trocar de conta, os da anterior ficam guardados à parte */
  var LOCAIS = Object.keys(SINC).concat(["gd-sinc-meta"]);
  function guardaPerfil(id) {
    if (!id) return; var o = {};
    LOCAIS.forEach(function (k) { var v = LS.get(k); if (v != null) o[k] = v; });
    try { localStorage.setItem(K("gd-perfil-" + id), JSON.stringify(o)); } catch (e) {}
  }
  function carregaPerfil(id) {
    var o = obj(J(LS.get("gd-perfil-" + id), {}));
    LOCAIS.forEach(function (k) { try { if (typeof o[k] === "string") localStorage.setItem(K(k), o[k]); else localStorage.removeItem(K(k)); } catch (e) {} });
    try { localStorage.removeItem(K("gd-perfil-" + id)); } catch (e) {}
  }
  function apagaLocal() {
    Object.keys(SINC).concat(["gd-sinc-meta", "gd-sinc-conta", "gd-sinc-user", "gd-sinc-ult"]).forEach(function (k) { try { localStorage.removeItem(K(k)); } catch (e) {} });
  }

  /* ===== Google Drive (pasta oculta do app; escopo drive.appdata) ===== */
  var CLIENTE = cfgSite("google_client_id", "");   /* vazio: sem sincronização (o botão de conta some) */
  var ESCOPO = "https://www.googleapis.com/auth/drive.appdata", ARQ = ID_APP + ".json";
  function tok() { var t = J(LS.get("gd-tok"), null); return t && typeof t.a === "string" && t.exp > Date.now() ? t.a : null; }
  function sincLigada() { return !!CLIENTE && LS.get("gd-sinc") === "1"; }
  var gisProm = null;
  function carregaGIS() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!gisProm) gisProm = new Promise(function (ok, erro) {
      var sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
      sc.onload = ok; sc.onerror = function () { gisProm = null; erro(new Error(T("sem conexão com o Google"))); };
      document.head.appendChild(sc);
    });
    return gisProm;
  }
  /* precisa ser chamada direto do toque do usuário (abre uma janela do Google) */
  var pedindo = false;
  function pedeToken(primeira) {
    return new Promise(function (ok, erro) {
      if (pedindo) { erro(new Error(T("aguarde a janela do Google"))); return; }
      if (!(window.google && google.accounts && google.accounts.oauth2)) { carregaGIS(); erro(new Error(T("carregando… toque de novo"))); return; }
      pedindo = true;
      /* conta já usada neste aparelho: o Google pula a escolha de conta */
      var u0 = obj(J(LS.get("gd-sinc-user"), {})), dica = typeof u0.emailAddress === "string" && u0.emailAddress.indexOf("@") > 0 ? u0.emailAddress : "";
      var conf = { client_id: CLIENTE, scope: ESCOPO,
        callback: function (r) {
          pedindo = false;
          if (r.error) { erro(new Error(r.error)); return; }
          LS.set("gd-tok", JSON.stringify({ a: r.access_token, exp: Date.now() + (r.expires_in - 120) * 1000, ok: 0 }));
          LS.set("gd-sinc", "1"); ok(r.access_token);
        },
        error_callback: function (e) { pedindo = false; erro(new Error(e && e.type === "popup_closed" ? T("janela fechada") : T("não foi possível entrar"))); }
      };
      if (dica) conf.login_hint = dica;
      var c = google.accounts.oauth2.initTokenClient(conf);
      /* prompt vazio: o Google só pede o consentimento se ainda não foi dado; depois a janela abre e fecha sozinha */
      c.requestAccessToken({ prompt: "" });
    });
  }
  function api(metodo, url, corpo, tipo, cru, keep) {
    var t = tok(); if (!t) return Promise.reject(new Error("reconectar"));
    var h = { Authorization: "Bearer " + t }; if (tipo) h["Content-Type"] = tipo;
    var op = { method: metodo, headers: h, body: corpo }; if (keep && corpo && corpo.length < 60000) op.keepalive = true;
    return fetch(url, op).then(function (r) {
      if (r.status === 401) { LS.set("gd-tok", ""); throw new Error("reconectar"); }
      if (!r.ok) throw new Error(T("Drive respondeu {n}", { n: r.status }));
      return r.status === 204 ? null : cru ? r.text() : r.json();
    });
  }
  /* confere de quem é o token: se for outra conta que a usada antes neste aparelho, para e pergunta */
  function confereConta() {
    var t = J(LS.get("gd-tok"), null);
    if (t && t.ok) return Promise.resolve();
    return api("GET", "https://www.googleapis.com/drive/v3/about?fields=user(permissionId,displayName,emailAddress,photoLink)").then(function (r) {
      var u = (r && r.user) || {}, antes = LS.get("gd-sinc-conta"), antU = J(LS.get("gd-sinc-user"), {});
      if (antes && u.permissionId && antes !== u.permissionId) {
        var e = new Error("outra-conta"); e.nova = u; e.antiga = antU; throw e;
      }
      aceitaConta(u);
    });
  }
  function aceitaConta(u) {
    if (u.permissionId) LS.set("gd-sinc-conta", u.permissionId);
    LS.set("gd-sinc-user", JSON.stringify({ displayName: txt(u.displayName, 200) ? u.displayName : "", emailAddress: txt(u.emailAddress, 200) ? u.emailAddress : "", photoLink: txt(u.photoLink, 500) ? u.photoLink : "" }));
    var t = J(LS.get("gd-tok"), null); if (t) { t.ok = 1; LS.set("gd-tok", JSON.stringify(t)); }
  }
  var sincRodando = null, sujo = false;
  function sincronizar(keep) {
    if (sincRodando) { sujo = true; return sincRodando; }
    var D = "https://www.googleapis.com/drive/v3/files", U = "https://www.googleapis.com/upload/drive/v3/files", mud = [];
    root.classList.add("sincronizando");
    function cria(nome, corpo) {
      var b = "fronteira" + Date.now();
      return api("POST", U + "?uploadType=multipart", "--" + b + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify({ name: nome, parents: ["appDataFolder"] }) + "\r\n--" + b + "\r\nContent-Type: application/json\r\n\r\n" + corpo + "\r\n--" + b + "--",
        "multipart/related; boundary=" + b);
    }
    sincRodando = confereConta()
      .then(function () { return api("GET", D + "?spaces=appDataFolder&orderBy=createdTime&fields=files(id)&q=" + encodeURIComponent("name='" + ARQ + "'")); })
      .then(function (r) {
        var ids = ((r && r.files) || []).map(function (f) { return f.id; }).filter(function (x) { return typeof x === "string" && /^[\w-]+$/.test(x); });
        /* lê todos (normalmente um só); um arquivo estragado é guardado à parte e substituído */
        return ids.reduce(function (pr, id) {
          return pr.then(function () {
            return api("GET", D + "/" + id + "?alt=media", null, null, true).then(function (texto) {
              var doc = J(texto, null);
              try { mud = mud.concat(junta(doc)); if (migraNomes()) mud.push("nomes"); }
              catch (e) { if (e && e.espaco) throw e; return cria(ID_APP + ".estragado-" + Date.now() + ".json", JSON.stringify({ texto: String(texto).slice(0, 2000000) })); }
            });
          });
        }, Promise.resolve()).then(function () {
          var corpo = JSON.stringify(montaDoc());
          var envio = ids.length ? api("PATCH", U + "/" + ids[0] + "?uploadType=media", corpo, "application/json", false, keep) : cria(ARQ, corpo);
          return envio.then(function () {  /* arquivos duplicados (dois aparelhos criando ao mesmo tempo) já foram juntados: apaga */
            return Promise.all(ids.slice(1).map(function (id) { return api("DELETE", D + "/" + id).catch(function () {}); }));
          });
        });
      })
      .then(function () { LS.set("gd-sinc-ult", String(Date.now())); return mud; })
      .finally(function () {
        sincRodando = null; root.classList.remove("sincronizando");
        if (sujo) { sujo = false; if (window.__sincDepois) window.__sincDepois(); }
      });
    return sincRodando;
  }
  /* caches de dados: sobrevivem à troca de página (navegação suave) */
  var capsProm = null, resProm = null, idxProm = null, indice = null, carregando = null, resDados = null, idxDados = null, cachePag = {};
  var wl = null;   /* trava de tela do modo estudo: uma só, mesmo trocando de página */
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

  var MARC = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  function marcs() { var l = J(LS.get("gd-marc"), []); return Array.isArray(l) ? l.filter(function (m) { return m && typeof m === "object"; }) : []; }
  function temMarc(f, id) { return marcs().some(function (m) { return m.f === f && m.id === id; }); }
  function alternaMarc(f, id, t, c) {
    var a = marcs(), i = a.findIndex(function (m) { return m.f === f && m.id === id; });
    if (i >= 0) a.splice(i, 1); else a.unshift({ f: f, id: id, t: t, c: c, ts: Date.now() });
    LS.set("gd-marc", JSON.stringify(a)); return i < 0;
  }
  var TIPOS = [["definitionT", T("Definições")], ["theoremeT", T("Teoremas")], ["propT", T("Proposições")], ["lemaT", T("Lemas")], ["corollaryT", T("Corolários")], ["exampleT", T("Exemplos")], ["exerciseT", T("Exercícios")], ["obs", T("Observações")]];

  var titulo = "";

  /* estado da lateral (computador) nesta aba: vista, busca, filtros e rolagem sobrevivem à troca de página */
  function SSget(k) { try { return sessionStorage.getItem(K(k)); } catch (e) { return null; } }
  function SSset(k, v) { try { sessionStorage.setItem(K(k), v); } catch (e) {} }
  function estLado() { return obj(J(SSget("gd-lado-est"), {})); }
  function salvaEst(m) { var e = estLado(); Object.keys(m).forEach(function (k) { e[k] = m[k]; }); SSset("gd-lado-est", JSON.stringify(e)); }

  /* ===== app instalável e leitura sem internet ===== */
  var instPrompt = null, SW = "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost");
  addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); instPrompt = e; });
  addEventListener("appinstalled", function () { instPrompt = null; toast(T("{nome} instalada", { nome: cfgSite("nome_curto", "") })); });
  if (SW) addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  function instalado() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
  function ehIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function dataBR(t) {
    var d = new Date(t);
    if (idiomaUI() !== "pt") try { return d.toLocaleDateString(localeUI(), { day: "numeric", month: "short" }); } catch (e) {}
    return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2);
  }
  /* cópia offline desatualizada? compara a versão baixada com a publicada (versao.json), uma vez por sessão */
  var offVelha = false;
  function versaoSite() {
    var c = null; try { c = sessionStorage.getItem(K("gd-versao")); } catch (e) {}
    if (c) return Promise.resolve(c);
    if (!navigator.onLine) return Promise.resolve(null);
    return fetch("versao.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && typeof j.v === "string" && /^[0-9a-f]{6,40}$/.test(j.v) ? j.v : null;
      if (v) try { sessionStorage.setItem(K("gd-versao"), v); } catch (e) {}
      return v;
    }, function () { return null; });
  }
  function confereOffline() {
    if (!SW || !parseInt(LS.get("gd-offline"), 10)) return;
    versaoSite().then(function (v) {
      offVelha = !!v && LS.get("gd-offline-v") !== v;
      document.querySelectorAll(".fbtn-cfg").forEach(function (b) { b.classList.toggle("tem-aviso", offVelha); });
      var q = document.querySelector(".cfg-app"); if (q) q.outerHTML = secaoApp();
    });
  }
  function secaoApp() {
    var h = "", off = parseInt(LS.get("gd-offline"), 10);
    if (instalado()) h += '<p class="app-st">' + T("Instalada neste aparelho.") + '</p>';
    else if (instPrompt) h += '<button type="button" class="app-btn" data-app="instalar">' + T("Instalar como app") + '</button>';
    else if (ehIOS()) h += '<button type="button" class="app-btn sec" data-app="ios">' + T("Como instalar no iPhone") + '</button>';
    else h += '<p class="app-st">' + T("Para instalar, use o menu do navegador: “Instalar app” ou “Adicionar à tela inicial”.") + '</p>';
    if (SW) h += '<button type="button" class="app-btn sec" data-app="baixar">' + (off ? T("Atualizar a cópia offline") : T("Baixar tudo para ler offline")) + "</button>" +
      '<p class="app-st app-off' + (off && offVelha ? " app-velha" : "") + '">' + (!off ? T("As páginas que você abre já ficam guardadas.") :
        offVelha ? T("A apostila mudou depois do download ({data}). Toque em atualizar para ler a versão nova sem internet.", { data: dataBR(off) }) :
        T("Disponível sem internet (baixado em {data}, versão atual).", { data: dataBR(off) })) + "</p>";
    return '<div class="cfg-l cfg-app"><span>' + T("App") + '</span>' + h + "</div>";
  }
  function acaoApp(a, p) {
    var st = p.querySelector(".app-off") || p.querySelector(".app-st");
    if (a === "instalar" && instPrompt) { var ip = instPrompt; instPrompt = null; ip.prompt(); ip.userChoice.then(function () { var q = p.querySelector(".cfg-app"); if (q) q.outerHTML = secaoApp(); }); }
    else if (a === "ios") { if (st) st.innerHTML = T("No <b>Safari</b>, toque em <b>Compartilhar</b> (quadrado com seta) e depois em <b>Adicionar à Tela de Início</b>."); }
    else if (a === "baixar") {
      if (!navigator.onLine) { toast(T("Sem internet agora")); return; }
      navigator.serviceWorker.ready.then(function (reg) {
        if (st) st.textContent = T("Baixando…");
        var vBaixando = null; versaoSite().then(function (v) { vBaixando = v; });
        var ouve = function (e) {
          var m = e.data || {}, s2 = document.querySelector(".cfg-app .app-off");
          if (m.tipo === "progresso" && s2) s2.textContent = T("Baixando… {p}%", { p: Math.round(100 * m.feitos / m.total) });
          if (m.tipo === "pronto") {
            navigator.serviceWorker.removeEventListener("message", ouve);
            if (!m.falhas) { LS.set("gd-offline", String(Date.now())); if (vBaixando) LS.set("gd-offline-v", vBaixando); offVelha = false;
              document.querySelectorAll(".fbtn-cfg").forEach(function (b) { b.classList.remove("tem-aviso"); }); }
            if (s2) s2.textContent = m.falhas ? T("Faltaram {n} arquivos. Tente de novo.", { n: m.falhas }) : T("Pronto: a apostila toda está disponível sem internet.");
            toast(m.falhas ? T("Download incompleto") : T("Apostila disponível offline"));
          }
          if (m.tipo === "erro") { navigator.serviceWorker.removeEventListener("message", ouve); if (s2) s2.textContent = T("Não consegui baixar. Verifique a conexão."); }
        };
        navigator.serviceWorker.addEventListener("message", ouve);
        (reg.active || navigator.serviceWorker.controller).postMessage({ tipo: "baixar-tudo" });
      });
    }
  }

  /* tamanho das figuras: as do LaTeX saem pequenas em tela (tamanho em pontos do PDF); "Médias" acompanha a proporção do PDF */
  /* Mesma proporção do PDF: a figura ocupa na coluna de texto a mesma fração que ocupa na largura do texto
     do PDF (A5, 335 pt), nunca passando da coluna. Pequenas/Médias/Grandes multiplicam essa fração. */
  var FIG = { p: 0.8, m: 1, g: 1.25 }, LARG_PDF = 335;
  function escalaFig() {
    var cont = document.querySelector(".ltx_page_content"), W = cont ? cont.clientWidth : 0;
    var f = (FIG[LS.get("gd-fig")] || FIG.m) * (W > 0 ? W / LARG_PDF : 1.35);
    document.querySelectorAll(".ltx_page_content .ltx_graphics").forEach(function (g) {
      var w = parseFloat(g.getAttribute("width") || g.getAttribute("data-w")), h = parseFloat(g.getAttribute("height") || g.getAttribute("data-h"));
      if (!(w > 0 && h > 0)) {
        /* sem tamanho no HTML: descobre pelo próprio arquivo (SVG dentro do <object> ou imagem) e aplica depois de carregar */
        if (g.__esperando) return; g.__esperando = 1;
        var mede = function () {
          var ww = 0, hh = 0;
          try { var sv = g.contentDocument && g.contentDocument.documentElement; if (sv) { ww = parseFloat(sv.getAttribute("width")); hh = parseFloat(sv.getAttribute("height")); } } catch (e) {}
          if (!(ww > 0 && hh > 0) && g.naturalWidth) { ww = g.naturalWidth; hh = g.naturalHeight; }
          if (ww > 0 && hh > 0 && !g.getAttribute("data-w")) { g.setAttribute("data-w", ww); g.setAttribute("data-h", hh); g.removeEventListener("load", mede); escalaFig(); }
        };
        g.addEventListener("load", mede); mede();   /* já carregado: mede agora; senão, ao carregar */
        return;
      }
      g.style.width = Math.round(W > 0 ? Math.min(w * f, W) : w * f) + "px"; g.style.height = "auto"; g.style.aspectRatio = w + " / " + h;
    });
  }

  function iniciar() {
    wide = matchMedia("(min-width: 64rem)").matches;
    arquivo = location.pathname.split("/").pop() || "index.html";
    ehCapa = arquivo === "index.html";
    escalaFig();
    var tmFig; addEventListener("resize", function () { clearTimeout(tmFig); tmFig = setTimeout(escalaFig, 200); });
    titulo = ((document.querySelector("h1.ltx_title") || {}).textContent || document.title).replace(/\s+/g, " ").trim();
    /* ===== barra de ferramentas: busca, tamanho da fonte, tema ===== */
    var nav = document.querySelector(".ltx_page_navbar");
    if (nav) {
      var fer = el("div", "ferramentas");
      var bNav = el("button", "fbtn", '<svg ' + SVG + '><path d="M6 3h12v18l-6-4-6 4z"/></svg>');
      bNav.type = "button"; bNav.setAttribute("aria-label", T("Índice de resultados e marcadores"));
      var bBusca = el("button", "fbtn", '<svg ' + SVG + '><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>');
      bBusca.type = "button"; bBusca.setAttribute("aria-label", T("Buscar no texto"));
      var bEst = el("button", "fbtn", '<svg ' + SVG + '><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>');
      bEst.type = "button"; bEst.setAttribute("aria-label", T("Modo estudo"));
      var bCfg = el("button", "fbtn", '<svg ' + SVG + '><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>');
      bCfg.type = "button"; bCfg.setAttribute("aria-label", T("Configurações de leitura")); bCfg.classList.add("fbtn-cfg"); if (offVelha) bCfg.classList.add("tem-aviso"); confereOffline();
      var ICO_USER = '<svg ' + SVG + '><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
      var bConta = el("button", "fbtn fbtn-conta", ICO_USER);
      bConta.type = "button"; bConta.setAttribute("aria-label", T("Sua conta e sincronização"));
      var bFoco = el("button", "fbtn foco-btn", '<svg ' + SVG + '><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>');
      bFoco.type = "button";
      function pintaFoco() {
        var on = root.classList.contains("foco"); bFoco.setAttribute("aria-pressed", on);
        bFoco.setAttribute("aria-label", on ? T("Mostrar o índice lateral (F)") : T("Esconder o índice lateral para focar na leitura (F)")); bFoco.title = on ? T("Mostrar índice (F)") : T("Modo foco (F)");
      }
      function alternaFoco() { root.classList.toggle("foco"); LS.set("gd-foco", root.classList.contains("foco") ? "1" : "0"); pintaFoco(); }
      if (LS.get("gd-foco") === "1") root.classList.add("foco");
      bFoco.addEventListener("click", alternaFoco); pintaFoco();
      window.__alternaFoco = alternaFoco;
      var bSum = el("button", "fbtn sum-btn", '<svg ' + SVG + '><path d="M4 6h16M4 12h16M4 18h16"/></svg>');
      bSum.type = "button"; bSum.setAttribute("aria-label", T("Sumário")); bSum.title = T("Sumário");
      bNav.title = T("Índice e marcadores"); bBusca.title = T("Buscar (/)"); bEst.title = T("Estudo"); bCfg.title = T("Configurações");
      [bFoco, bSum, bNav, bBusca, bEst, bCfg, bConta].forEach(function (x) { fer.appendChild(x); });
      nav.appendChild(fer);

      /* ---- computador: trilho fixo de botões à esquerda; cada botão troca o conteúdo da lateral.
         Os botões nunca mudam de lugar; recolher esconde só a lateral. No celular, cada botão abre um balão. ---- */
      var MQ = matchMedia("(min-width: 64rem)"), vista = el("div", "lado-vista"), LADO = { sumario: null };
      var BOTS = [["sumario", bSum], ["marc", bNav], ["busca", bBusca], ["est", bEst], ["cfg", bCfg], ["conta", bConta]];
      nav.appendChild(vista);
      function pintaLado() {
        var k = root.getAttribute("data-lado"), f = root.classList.contains("foco");
        BOTS.forEach(function (x) { var on = MQ.matches && !f && x[0] === k; x[1].classList.toggle("ativo", on); if (MQ.matches) x[1].setAttribute("aria-pressed", on); else x[1].removeAttribute("aria-pressed"); });
      }
      var rolando = false, tRol;
      function rendeLado(k, args, restaura) {
        if (!LADO.hasOwnProperty(k)) k = "sumario";
        root.setAttribute("data-lado", k); LS.set("gd-lado", k);
        vista.innerHTML = "";
        nav.scrollTop = 0;
        if (args) { var r0 = obj(estLado().rol); r0[k] = 0; salvaEst({ rol: r0 }); }   /* pedido novo (atalho, filtro): começa do topo */
        if (LADO[k]) LADO[k](vista, args, restaura);
        pintaLado();
        if (!args) voltaRolagem(k);
      }
      /* devolve a rolagem da lateral; tenta de novo enquanto o conteúdo (resultados, índice) termina de carregar */
      function voltaRolagem(k) {
        var y = obj(estLado().rol)[k]; if (!num(y) || y <= 0) return;
        var mexeu = false, para = function () { mexeu = true; };
        nav.addEventListener("wheel", para, { once: true, passive: true }); nav.addEventListener("touchstart", para, { once: true, passive: true });
        [0, 120, 350, 800, 1500].forEach(function (ms) { setTimeout(function () { if (!mexeu && root.getAttribute("data-lado") === k) { rolando = true; nav.scrollTop = y; setTimeout(function () { rolando = false; }, 50); } }, ms); });
      }
      nav.addEventListener("scroll", function () {
        if (rolando || !MQ.matches) return;
        clearTimeout(tRol); tRol = setTimeout(function () { var r = obj(estLado().rol); r[root.getAttribute("data-lado") || "sumario"] = nav.scrollTop; salvaEst({ rol: r }); }, 150);
      }, { passive: true });
      function mostraLado(k, args) {
        if (root.classList.contains("foco")) { root.classList.remove("foco"); LS.set("gd-foco", "0"); pintaFoco(); }
        rendeLado(k, args);
      }
      function clicaLado(k) {
        if (root.getAttribute("data-lado") === k && !root.classList.contains("foco")) { alternaFoco(); pintaLado(); return; }
        mostraLado(k);
      }
      window.__lado = { ok: function () { return MQ.matches; }, mostra: mostraLado, rende: function () { rendeLado(root.getAttribute("data-lado") || "sumario", null, true); } };
      bSum.addEventListener("click", function (e) { e.stopPropagation(); clicaLado("sumario"); });
      var moLado = new MutationObserver(pintaLado); moLado.observe(root, { attributes: true, attributeFilter: ["class"] });
      LIMPA.push(function () { moLado.disconnect(); });
      MQ.addEventListener && MQ.addEventListener("change", function () { pintaLado(); });

      /* ---- popups da barra (um aberto por vez) ---- */
      var pops = [];
      function popup(botao, cls, monta, k) {
        var p = el("div", "pop " + cls); p.hidden = true; fer.appendChild(p); pops.push(p);
        LADO[k] = function (v) { var q = el("div", "pop-lado " + cls); v.appendChild(q); monta(q); };
        botao.addEventListener("click", function (e) {
          e.stopPropagation();
          if (MQ.matches) { pops.forEach(function (q) { q.hidden = true; }); clicaLado(k); return; }
          if (window.__fechaBalao) window.__fechaBalao();
          var abrir = p.hidden;
          pops.forEach(function (q) { q.hidden = true; });
          if (abrir) {
            monta(p);
            p.hidden = false;
          }
        });
        p.addEventListener("click", function (e) { e.stopPropagation(); });
        return p;
      }
      document.addEventListener("click", function () { pops.forEach(function (q) { q.hidden = true; }); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") pops.forEach(function (q) { q.hidden = true; }); });

      /* ---- configurações de leitura: cada uma vira um atributo data-* no <html> ---- */
      var CFG = [["tema", T("Tema"), [["claro", T("Claro")], ["sepia", T("Sépia")], ["escuro", T("Escuro")]]],
                 ["fonte", T("Fonte"), [["serif", T("Original")], ["sans", T("Sem serifa")]]],
                 ["lh", T("Linhas"), [["normal", T("Normal")], ["amplo", T("Amplo")]]],
                 ["alin", T("Alinhar"), [["esq", T("Esquerda")], ["just", T("Justificado")]]],
                 ["fig", T("Figuras"), [["p", T("Pequenas")], ["m", T("Médias")], ["g", T("Grandes")]], "m"],
                 ["form", T("Fórmulas"), [["encaixa", T("Encaixar")], ["leve", T("Reduzir pouco")], ["natural", T("Tamanho real")]]]];
      /* idioma da interface (só deste aparelho; não entra nas configurações sincronizadas): "" segue o documento */
      var IDIOMAS = [["", T("Idioma do documento")], ["pt", "Português"]].concat(Object.keys(I18N).filter(function (k) { return k !== "pt" && temIdioma(k); }).sort().map(function (k) {
        return [k, typeof I18N[k]._nome === "string" && I18N[k]._nome ? I18N[k]._nome : k]; }));
      function idiomaEscolhido() { var v = LS.get("gd-idioma") || ""; return IDIOMAS.some(function (o) { return o[0] === v; }) ? v : ""; }

      function padrao(c) { return c[3] || c[2][0][0]; }
      function cfg(k) { return LS.get("gd-" + k) || padrao(CFG.filter(function (c) { return c[0] === k; })[0]); }
      function setCfg(k, v) { LS.set("gd-" + k, v); root.setAttribute("data-" + k, v); if (k === "fig") escalaFig(); if (k === "form") dispatchEvent(new Event("gd-formulas")); }
      function fs() { var v = parseFloat(LS.get("gd-fs")); return isFinite(v) ? v : 1; }
      function setFs(v) { v = Math.max(0.82, Math.min(1.5, Math.round(v * 100) / 100)); root.style.setProperty("--fs", v); LS.set("gd-fs", v); }
      /* ---- ajuda ---- */
      function ico(path) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + path + "</svg>"; }
      var IC = { marc: ico('<path d="M6 3h12v18l-6-4-6 4z"/>'), busca: ico('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
        livro: ico('<path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/>'),
        eng: ico('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
        foco: ico('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'), user: ico('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>') };
      /* computador: a ajuda abre na lateral, com "← Voltar"; celular: tela própria com × */
      function abreAjuda(host) {
        if (!host && window.__lado && window.__lado.ok()) { window.__lado.ajuda(); return; }
        var ant = document.querySelector(".ajuda:not(.embutida)"); if (ant && !host) ant.remove();
        var antes = host ? estLado().antesAj : "";
        /* só fala do que está ligado neste site: conta Google (CLIENTE), lápis de correção (FORM) e privacidade */
        var b = el("div", "busca ajuda" + (host ? " embutida" : ""), '<div class="busca-topo">' + (host && antes ? '<button type="button" class="lp-volta aj-volta">' + T("← Voltar") + '</button>' : "") +
          '<b class="ajuda-tit">' + T("Como usar o site") + '</b>' + (host ? "" : '<button type="button" class="busca-x" aria-label="' + T("Fechar") + '">×</button>') + '</div>' +
          '<div class="busca-res ajuda-corpo">' +
          '<h3>' + T("Barra do topo") + '</h3><ul>' +
          '<li><span class="aj-b">☰</span> ' + T("sumário: aulas e seções; no topo, <b>Início</b> volta à capa.") + '</li>' +
          '<li><span class="aj-b">' + IC.marc + '</span> ' + T("seus <b>marcadores</b>, <b>grifos</b> e <b>notas</b>.") + '</li>' +
          '<li><span class="aj-b">' + IC.busca + '</span> ' + T("<b>busca</b> em definições, resultados, índice remissivo e texto; com o campo vazio, navega por tipo (todas as definições, teoremas…).") + '</li>' +
          '<li><span class="aj-b">' + IC.livro + '</span> ' + T("seu <b>estudo</b>: onde parou, <b>progresso</b> por aula, exercícios <b>pendentes</b> e com <b>dúvida</b>; e o <b>modo foco</b> (tela cheia, tela acesa, barra que some ao rolar). Com ele ligado, um botão redondo fica na borda (no computador, no canto): toque nele para sair. Sem cronômetro: o modo foco termina quando você sai ou depois de 15 minutos parado, e então mostra quanto tempo durou.") + '</li>' +
          '<li><span class="aj-b">' + IC.eng + '</span> ' + T("tamanho e tipo de letra, tema (claro, sépia, escuro), entrelinhas, alinhamento, tamanho das figuras e se as fórmulas largas encolhem para caber na tela; e esta ajuda.") + '</li>' +
          '<li><span class="aj-b">' + IC.user + '</span> ' + (CLIENTE ? T("sua conta: entre com Google para sincronizar seus dados entre aparelhos. Depois de entrar, aparece sua foto ou suas iniciais.") :
            T("seus dados: exporte e importe um arquivo para levar grifos, notas e progresso a outro aparelho.")) + '</li>' +
          '<li><span class="aj-b">' + IC.foco + '</span> ' + T("no computador, esconde o índice lateral para focar na leitura.") + '</li></ul>' +
          '<h3>' + T("No texto") + '</h3><ul>' +
          '<li>' + T("<b>Toque numa referência</b> como “Teorema 3.2” ou “(2.1)”: o enunciado abre numa caixa, sem sair do lugar.") + '</li>' +
          '<li>' + T("Toque no <b>título</b> de um teorema ou seção para copiar o link até ele; o <b>marcador</b> ao lado guarda o lugar para voltar depois.") + '</li>' +
          '<li>' + (FORM ? T("<b>Selecione um trecho</b> para: <b>Definição</b> (procura nas definições e no índice remissivo), <b>grifar</b> em três cores, escrever uma <b>Nota</b> ou tocar no <b>lápis</b> para sugerir uma correção ao autor.") :
            T("<b>Selecione um trecho</b> para: <b>Definição</b> (procura nas definições e no índice remissivo), <b>grifar</b> em três cores ou escrever uma <b>Nota</b>.")) + '</li></ul>' +
          '<h3>' + T("Exercícios") + '</h3><ul>' +
          '<li>' + T("Marque <b>Feito</b> ou <b>Dúvida</b>. As dúvidas aparecem juntas no {marc} e no {livro}, para levar à monitoria.", { marc: IC.marc, livro: IC.livro }) + '</li>' +
          '<li>' + T("Quando houver <b>dicas</b>, elas abrem uma de cada vez; a seguinte só libera depois de um tempo, e a resposta vem por último. Tente antes!") + '</li></ul>' +
          '<h3>' + T("Seus dados") + '</h3><ul>' +
          '<li>' + T("Grifos, notas, marcadores e progresso ficam salvos <b>neste navegador</b>.") + '</li>' +
          '<li>' + (CLIENTE ? T("Para tê-los em outros aparelhos: {user} → <b>Entrar com Google</b> (fica numa pasta oculta do seu Drive) ou <b>Exportar</b> e <b>Importar</b> um arquivo.", { user: IC.user }) :
            T("Para tê-los em outros aparelhos: {user} → <b>Exportar</b> e <b>Importar</b> um arquivo.", { user: IC.user })) + '</li>' +
          '<li>' + T("O PDF completo pode ser baixado na <a href=\"index.html\">capa</a>.") + '</li></ul>' +
          '<h3>' + T("Teclado (computador)") + '</h3><ul class="aj-teclas">' +
          '<li>' + T("<kbd>/</kbd> ou <kbd>Ctrl</kbd>+<kbd>K</kbd> buscar") + '</li><li>' + T("<kbd>←</kbd> <kbd>→</kbd> aula anterior e próxima") + '</li><li>' + T("<kbd>F</kbd> esconde ou mostra a lateral") + '</li><li>' + T("<kbd>Esc</kbd> fecha janelas") + '</li></ul>' +
          (cfgSite("privacidade", true) ? '<p class="aj-priv"><a href="privacidade.html">' + T("Política de privacidade") + '</a></p>' : "") + '</div>');

        if (host) {
          host.appendChild(b);
          var vb = b.querySelector(".aj-volta"); if (vb) vb.onclick = function () { rendeLado(antes, null, true); };
          return;
        }
        document.body.appendChild(b); document.body.classList.add("sem-rolagem");
        function fechar() { b.remove(); document.body.classList.remove("sem-rolagem"); }
        b._fechar = fechar;
        b.querySelector(".busca-x").onclick = fechar;
        b.addEventListener("keydown", function (e) { if (e.key === "Escape") fechar(); });
        b.querySelector(".busca-x").focus();
      }

      /* ---- seus dados: sincronização pelo Google Drive, exportar e importar ---- */
      function hora(ts) {
        var d = new Date(ts), h = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
        if (idiomaUI() !== "pt") try {
          h = d.toLocaleTimeString(localeUI(), { hour: "numeric", minute: "2-digit" });
          return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString(localeUI(), { day: "numeric", month: "short" }) + " " + h;
        } catch (e) {}
        return d.toDateString() === new Date().toDateString() ? h : ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + " " + h;
      }
      function iniciais(n) { var w = (n || "").trim().split(/\s+/); return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : "")).toUpperCase(); }
      function pintaSinc() {
        var u = sincLigada() ? J(LS.get("gd-sinc-user"), null) : null;
        bConta.classList.toggle("alerta", sincLigada() && !tok());
        bConta.classList.toggle("ok", sincLigada() && !!tok());
        bConta.classList.toggle("logado", !!u);
        if (u && !/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(u.photoLink || "")) u.photoLink = "";
        bConta.innerHTML = !u ? ICO_USER : u.photoLink ? '<img src="' + esc(u.photoLink) + '" alt="" referrerpolicy="no-referrer">' : "<span>" + esc(iniciais(u.displayName || u.emailAddress)) + "</span>";
        var est = !sincLigada() ? T("não conectado") : tok() ? T("sincronização ativa") : T("sincronização pausada, toque para reconectar");
        bConta.setAttribute("aria-label", u ? T("Conta: {nome}. {estado}", { nome: u.displayName || u.emailAddress, estado: est }) : T("Sua conta: {estado}", { estado: est }));
        bConta.title = est.charAt(0).toUpperCase() + est.slice(1);
      }
      function secaoDados() {
        var on = sincLigada(), t = tok(), ult = parseInt(LS.get("gd-sinc-ult"), 10), h = '<div class="cfg-dados">';
        if (!CLIENTE) h += '<p class="cfg-txt">' + T("Grifos, notas, marcadores e progresso ficam só neste aparelho. Use Exportar e Importar para levá-los a outro aparelho.") + '</p>';
        else if (!on) h += '<p class="cfg-txt">' + T("Grifos, notas, marcadores e progresso ficam só neste aparelho. Entre com sua conta Google para tê-los em todos os seus aparelhos (fica numa pasta oculta do seu Drive).") + '</p>' +
          '<button type="button" class="cfg-acao" data-s="entrar">' + T("Entrar com Google") + '</button>';
        else {
          var u = J(LS.get("gd-sinc-user"), null);
          if (u && !/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(u.photoLink || "")) u.photoLink = "";
          if (u) h += '<div class="cfg-user">' + (u.photoLink ? '<img src="' + esc(u.photoLink) + '" alt="" referrerpolicy="no-referrer">' : '<i>' + esc(iniciais(u.displayName || u.emailAddress)) + "</i>") +
            '<div><b>' + esc(u.displayName || T("Conta Google")) + "</b><small>" + esc(u.emailAddress || "") + "</small></div></div>";
          h += '<p class="cfg-txt cfg-status">' + (t ? '<span class="st st-ok">✓</span>' + T("Conectado · sincronização automática") : '<span class="st st-pausa">!</span>' + T("Sincronização pausada. Toque em Reconectar.")) + (ult ? " · " + T("última: {hora}", { hora: hora(ult) }) : "") + "</p>" +
          '<button type="button" class="cfg-acao" data-s="agora">' + (t ? T("Sincronizar agora") : T("Reconectar")) + '</button><button type="button" class="cfg-link" data-s="sair">' + T("Desconectar…") + '</button>';
        }
        return h + '<div class="cfg-dois"><button type="button" class="cfg-acao sec" data-s="exp">' + T("Exportar") + '</button><button type="button" class="cfg-acao sec" data-s="imp">' + T("Importar") + '</button></div>' +
          (cfgSite("privacidade", true) ? '<a class="cfg-priv" href="privacidade.html">' + T("Privacidade") + '</a>' : "") + "</div>";
      }
      function aposSinc(mud) {
        pintaSinc();
        if (mud && mud.length) { toast(T("Dados de outro aparelho carregados")); try { sessionStorage.setItem(K("gd-sinc-rec"), String(Date.now())); } catch (e) {} setTimeout(function () { location.reload(); }, 900); }
        else toast(T("Sincronizado"));
      }
      function falhaSinc(e) {
        pintaSinc();
        toast(e && e.message === "reconectar" ? T("Toque no botão da conta para reconectar") : T("Não sincronizou: {erro}", { erro: (e && e.message) || T("erro") }));
      }
      /* diálogo simples com botões; devolve a chave escolhida (ou "" ao fechar) */
      function dialogo(tit, texto, botoes) {
        return new Promise(function (ok) {
          var fundo = el("div", "dlg-fundo"), cx = el("div", "dlg"); cx.setAttribute("role", "dialog"); cx.setAttribute("aria-modal", "true");
          var h = el("b"); h.textContent = tit; var t = el("p"); t.textContent = texto; cx.appendChild(h); cx.appendChild(t);
          botoes.forEach(function (bt) {
            var b = el("button", "cfg-acao" + (bt[2] ? " " + bt[2] : "")); b.type = "button"; b.textContent = bt[1];
            b.onclick = function () { fecha(bt[0]); }; cx.appendChild(b);
          });
          function fecha(v) { fundo.remove(); cx.remove(); document.removeEventListener("keydown", esc2); ok(v); }
          function esc2(e) { if (e.key === "Escape") fecha(""); }
          fundo.onclick = function () { fecha(""); }; document.addEventListener("keydown", esc2);
          document.body.appendChild(fundo); document.body.appendChild(cx); cx.querySelector("button").focus();
        });
      }
      function nomeConta(u) { return (u && (u.emailAddress || u.displayName)) || T("outra conta"); }
      /* entrou com uma conta diferente da usada antes neste aparelho: o aluno decide */
      function trataOutraConta(e) {
        if (!e || e.message !== "outra-conta") return Promise.reject(e);
        return dialogo(T("Outra conta Google"),
          T("Este aparelho tem dados de estudo de {antiga}. Você entrou como {nova}. O que fazer?", { antiga: nomeConta(e.antiga), nova: nomeConta(e.nova) }),
          [["separar", T("Trocar de conta (os dados de {antiga} ficam guardados neste aparelho)", { antiga: nomeConta(e.antiga) })], ["juntar", T("Juntar tudo em {nova}", { nova: nomeConta(e.nova) }), "sec"], ["", T("Cancelar"), "sec"]]
        ).then(function (v) {
          if (v === "juntar") { aceitaConta(e.nova); return sincronizar(); }
          if (v === "separar") {
            guardaPerfil(LS.get("gd-sinc-conta")); apagaLocal(); carregaPerfil(e.nova.permissionId); aceitaConta(e.nova);
            return sincronizar().then(function () { return ["tudo"]; });
          }
          LS.set("gd-tok", ""); LS.set("gd-sinc", ""); pintaSinc();
          throw new Error("cancelado");
        });
      }
      function acaoDados(a, p, remonta) {
        var st = p.querySelector(".cfg-dados .cfg-txt");
        function rodando() { if (st) st.textContent = T("Sincronizando…"); }
        function fim() { if (!p.hidden) remonta(p); }
        if (a === "entrar" || a === "agora") {
          (a === "agora" && tok() ? Promise.resolve() : pedeToken(a === "entrar"))
            .then(function () { rodando(); return sincronizar().catch(trataOutraConta); })
            .then(aposSinc, function (e) { if (!e || e.message !== "cancelado") falhaSinc(e); }).then(fim);
        } else if (a === "sair") {
          dialogo(T("Desconectar"), T("A sincronização para neste aparelho. Seus dados de estudo continuam aqui e no Google Drive."),
            [["manter", T("Desconectar")], ["", T("Cancelar"), "sec"], ["apagar", T("Desconectar e apagar os dados deste aparelho…"), "perigo"]]
          ).then(function (v) {
            if (v !== "apagar") return v;
            /* apagar é irreversível neste aparelho: segunda confirmação, com Cancelar em destaque */
            return dialogo(T("Apagar os dados deste aparelho?"), T("Marcadores, grifos, notas, exercícios e posição de leitura somem deste aparelho. Isso não pode ser desfeito aqui. A cópia no Google Drive só existe se este aparelho já sincronizou."),
              [["", T("Cancelar")], ["exp", T("Exportar uma cópia antes"), "sec"], ["apagar", T("Apagar"), "perigo"]]).then(function (v2) {
                if (v2 === "exp") { acaoDados("exp", p, remonta); return ""; }
                return v2;
              });
          }).then(function (v) {
            if (!v) return;
            try { if (tok() && window.google && google.accounts) google.accounts.oauth2.revoke(tok(), function () {}); } catch (e) {}
            LS.set("gd-sinc", ""); LS.set("gd-tok", "");
            if (v === "apagar") { apagaLocal(); toast(T("Desconectado e dados apagados deste aparelho")); setTimeout(function () { location.reload(); }, 900); }
            else { LS.set("gd-sinc-user", ""); toast(T("Desconectado. Seus dados continuam neste aparelho.")); }
            pintaSinc(); fim();
          });
        } else if (a === "exp") {
          var url = URL.createObjectURL(new Blob([JSON.stringify(montaDoc())], { type: "application/json" })), l = el("a");
          l.href = url; l.download = ID_APP + "-dados-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(l); l.click(); setTimeout(function () { URL.revokeObjectURL(url); l.remove(); }, 1500);
          toast(T("Arquivo salvo nos downloads"));
        } else if (a === "imp") {
          var inp = el("input"); inp.type = "file"; inp.accept = ".json,application/json";
          inp.onchange = function () {
            var f = inp.files && inp.files[0]; if (!f) return;
            if (f.size > 5e6) { toast(T("Arquivo grande demais para ser da apostila")); return; }
            var rd = new FileReader();
            rd.onload = function () {
              try {
                var mud = junta(J(rd.result, null)); if (migraNomes()) mud.push("nomes");
                if (window.__sincDepois) window.__sincDepois();
                if (mud.length) { toast(T("Dados importados")); setTimeout(function () { location.reload(); }, 900); } else toast(T("Nada novo no arquivo"));
              } catch (e) { toast(T("Este arquivo não é da apostila")); }
            };
            rd.readAsText(f);
          };
          inp.click();
        }
      }
      /* envia mudanças locais alguns segundos depois; ao sair da página, envia logo */
      var tSinc = null;
      window.__sincDepois = function () {
        if (!sincLigada()) return;
        if (!tok()) { pintaSinc(); return; }
        clearTimeout(tSinc); tSinc = setTimeout(function () { tSinc = null; sincronizar().then(pintaSinc, falhaSinc); }, 5000);
      };
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden" && (tSinc || sujo) && tok()) { clearTimeout(tSinc); tSinc = null; sincronizar(true).catch(function () {}); }
      });
      /* ao abrir uma página: puxa o que veio de outros aparelhos */
      if (sincLigada()) {
        carregaGIS().catch(function () {});
        pintaSinc();
        if (tok()) sincronizar().then(function (mud) {
          var rec = 0; try { rec = parseInt(sessionStorage.getItem(K("gd-sinc-rec")), 10) || 0; } catch (e) {}
          if (mud.length && Date.now() - rec > 15000) aposSinc(mud); else pintaSinc();
        }, function () { pintaSinc(); });
      }

      popup(bCfg, "cfg-pop", function montaCfg(p) {
        p.innerHTML = '<div class="cfg-topo"><b>' + T("Configurações") + '</b><button type="button" class="cfg-ajuda" data-ajuda="1">' + T("? Ajuda") + '</button></div>' +
          '<div class="cfg-l"><span>' + T("Letra") + '</span><div class="seg"><button type="button" data-d="-1" aria-label="' + T("Diminuir") + '">A−</button>' +
          '<button type="button" class="aa-v" data-d="0" title="' + T("Voltar a 100%") + '">' + Math.round(fs() * 100) + '%</button><button type="button" data-d="1" aria-label="' + T("Aumentar") + '">A+</button></div></div>' +
          CFG.map(function (c) {
            return '<div class="cfg-l"><span>' + c[1] + '</span><div class="seg">' + c[2].map(function (o) {
              return '<button type="button" data-k="' + c[0] + '" data-v="' + o[0] + '" class="' + (cfg(c[0]) === o[0] ? "on" : "") + '">' + o[1] + "</button>"; }).join("") + "</div></div>";
          }).join("") +
          (IDIOMAS.length > 2 ? '<div class="cfg-l"><span>' + T("Idioma") + '</span><div class="seg">' + IDIOMAS.map(function (o) {
            return '<button type="button" data-idioma="' + esc(o[0]) + '" class="' + (idiomaEscolhido() === o[0] ? "on" : "") + '">' + esc(o[1]) + "</button>"; }).join("") + "</div></div>" : "") +
          '<button type="button" class="cfg-reset">' + T("Restaurar padrão") + '</button>' + secaoApp();
        p.onclick = function (e) {
          e.stopPropagation();
          var b = e.target.closest("button"); if (!b) return;
          if (b.hasAttribute("data-app")) { acaoApp(b.getAttribute("data-app"), p); return; }
          if (b.hasAttribute("data-idioma")) {   /* troca o idioma da interface: recarrega para refazer todos os textos */
            var vi = b.getAttribute("data-idioma");
            if (vi !== idiomaEscolhido()) { LS.set("gd-idioma", vi); location.reload(); }
            return;
          }
          if (b.hasAttribute("data-d")) { var d = parseInt(b.getAttribute("data-d"), 10); setFs(d ? fs() + 0.06 * d : 1); }
          else if (b.hasAttribute("data-k")) setCfg(b.getAttribute("data-k"), b.getAttribute("data-v"));
          else if (b.classList.contains("cfg-reset")) { setFs(1); CFG.forEach(function (c) { setCfg(c[0], padrao(c)); }); }
          else if (b.hasAttribute("data-s")) { acaoDados(b.getAttribute("data-s"), p, montaCfg); return; }
          else if (b.hasAttribute("data-ajuda")) { p.hidden = true; abreAjuda(); return; }
          LS.set("gd-cfg-ts", String(Date.now())); if (window.__sincDepois) window.__sincDepois();   /* guarda as configurações deste aparelho no Drive */
          montaCfg(p);
        };
      }, "cfg");

      /* ---- conta: entrar com Google, sincronizar, exportar e importar ---- */
      popup(bConta, "cfg-pop conta-pop", function montaConta(p) {
        p.innerHTML = '<div class="cfg-topo"><b>' + T("Seus dados de estudo") + '</b></div>' + secaoDados();
        carregaGIS().catch(function () {});
        p.onclick = function (e) {
          e.stopPropagation();
          var b = e.target.closest("button[data-s]"); if (b) acaoDados(b.getAttribute("data-s"), p, montaConta);
        };
      }, "conta");
      pintaSinc();

      /* ---- modo estudo ---- */
      function caps() { if (!capsProm) capsProm = fetch("capitulos.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }); capsProm.catch(function () { capsProm = null; }); return capsProm; }
      var LIVRO_IC = '<svg ' + SVG + '><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>';
      popup(bEst, "est-pop", function montaEst(p) {
        var s2 = lerSess(), sessHtml;
        if (s2) {
          sessHtml = '<div class="est-foco on"><span class="ef-t">' + T("Modo foco ligado") + '</span><button type="button" class="est-sair">' + T("Sair do modo foco") + '</button></div>';
        } else {
          sessHtml = '<div class="est-foco"><button type="button" class="ef-btn" data-m="0">' + LIVRO_IC + '<span><b>' + T("Entrar no modo foco") + '</b><i>' + T("Tela cheia, tela acesa e barra escondida ao rolar") + '</i></span></button>' +
            '<p class="estudo-nota">' + T("Dica: ligue também o <b>Não perturbe</b> do celular.") + '</p></div>';
        }
        p.innerHTML = '<b>' + T("Seu estudo") + '</b>' + sessHtml + '<div class="est-resumo"></div>';
        var sair = p.querySelector(".est-sair"); if (sair) sair.onclick = function () { saiEstudo(); p.hidden = true; };
        p.querySelectorAll("[data-m]").forEach(function (x) {
          x.onclick = function () {
            var ag = Date.now();
            LS.set("gd-estudo", JSON.stringify({ ini: ag, ult: ag }));
            if (!MQ.matches) p.hidden = true;   /* no computador o conteúdo fica na lateral (escondida pelo foco) */
            telaCheia(); iniciaEstudo(true);
          };
        });
        caps().then(function (cs) {
          /* sem denominadores grandes (desestimulam no começo): alvo local, total só como soma */
          var f = feitos(), fe = 0, du = 0;
          Object.keys(f).forEach(function (k) { if (typeof f[k] === "number") fe++; else if (f[k] === "d") du++; });
          /* capítulo atual (ou o último lido, fora dos capítulos) */
          var atual = cs.filter(function (c) { return c.f === arquivo; })[0] || cs.filter(function (c) { return c.f === mapa._ultimo; })[0];
          var pAtual = atual ? (atual.f === arquivo ? pct() : (mapa[atual.f] || {}).p || 0) : 0;
          var h = "";
          if (atual) {
            h += '<div class="est-l"><span>' + (atual.f === arquivo ? esc(atual.t) : T("Último: {aula}", { aula: esc(atual.t) })) + '</span><span>' + T("{p}% lido", { p: Math.round(pAtual * 100) }) + '</span></div>' +
              '<span class="pi-b"><i style="width:' + Math.round(pAtual * 100) + '%"></i></span>';
            if (atual.ex) {
              var feCap = Object.keys(f).filter(function (k) { return k.indexOf(atual.f + "#") === 0 && typeof f[k] === "number"; }).length;
              h += '<div class="est-l"><span>' + T("Exercícios desta aula") + '</span><span>' + T("{feitos} de {total}", { feitos: Math.min(feCap, atual.ex), total: atual.ex }) + "</span></div>";
            }
          }
          if (fe) h += '<div class="est-l"><span>' + T("Exercícios feitos até agora") + '</span><span>' + fe + "</span></div>";
          if (du) h += '<div class="est-l"><span>' + T("Com dúvida") + '</span><span class="prog-duv">' + du + "</span></div>";
          h += '<div class="est-links"><button type="button" data-ir="prog">' + T("Progresso") + '</button><button type="button" data-ir="pend">' + T("Pendentes") + '</button>' +
            '<button type="button" data-ir="duv">' + T("Dúvidas") + (du ? " · " + du : "") + '</button></div><div class="est-lista"></div>';
          var r = p.querySelector(".est-resumo"); if (!r) return; r.innerHTML = h;
          var lista = r.querySelector(".est-lista"), aberta = "";
          function mostra(q) {
            aberta = aberta === q ? "" : q;
            r.querySelectorAll("[data-ir]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-ir") === aberta); });
            if (!aberta) { lista.innerHTML = ""; return; }
            if (aberta === "prog") { lista.innerHTML = progressoHTML(cs); return; }
            lista.innerHTML = '<p class="busca-dica">' + T("Carregando…") + '</p>';
            carregaRes().then(function (res) {
              fz = feitos();
              var its = res.filter(function (it) { return it.tp === "exerciseT" && (aberta === "duv" ? fz[it.f + "#" + it.id] === "d" : !ehFeito(fz[it.f + "#" + it.id])); });
              if (aberta === "pend") { var aqui = its.filter(function (it) { return it.f === arquivo; }); if (aqui.length) its = aqui.concat(its.filter(function (it) { return it.f !== arquivo; })); }
              lista._itens = its;
              lista.innerHTML = its.length ? (aberta === "pend" && its.length > 40 ? '<p class="busca-dica">' + T("{n} exercícios pendentes. Os desta aula vêm primeiro.", { n: its.length }) + "</p>" : "") + its.slice(0, 80).map(linhaRes).join("")
                : '<p class="busca-dica">' + (aberta === "duv" ? T("Nenhum exercício marcado com dúvida.") : T("Nenhum exercício pendente.")) + "</p>";
            }, function () { lista.innerHTML = '<p class="busca-dica">' + T("Não consegui carregar. Verifique a conexão.") + '</p>'; });
          }
          r.querySelectorAll("[data-ir]").forEach(function (x) { x.onclick = function (e) { e.stopPropagation(); mostra(x.getAttribute("data-ir")); }; });
          lista.addEventListener("click", function (e) {
            var li = e.target.closest(".lista-item"); if (!li) return;
            var it = (lista._itens || []).find(function (x) { return x.f + "#" + x.id === li.getAttribute("data-k"); }); if (!it) return;
            if (window.__lado && window.__lado.ok()) window.__lado.previa({ href: it.f + "#" + it.id, rot: it.r + (it.n ? " · " + it.n : "") }, "est");
            else abrirResultado(it);
          });
          if (estAbrir) { var q0 = estAbrir; estAbrir = ""; mostra(q0); }
        }, function () { var r = p.querySelector(".est-resumo"); if (r) r.remove(); });
      }, "est");

      LADO.busca = function (v, a, rest) { abrirBusca(a && a[0], v, rest); };
      LADO.marc = function (v, a) { abrirPainel(a ? a[0] : null, a && a[1], v); };
      /* prévia na lateral (computador): definição, teorema, equação… com "Voltar" para a vista anterior */
      LADO.previa = function (v, a) {
        var e0 = estLado(), d = a ? a[0] : e0.previa;
        if (!d || typeof d.href !== "string" || d.href.indexOf("#") < 0) { rendeLado("sumario"); return; }
        var antes = e0.antes && e0.antes !== "previa" && LADO.hasOwnProperty(e0.antes) ? e0.antes : "";
        var cx = el("div", "lado-previa", '<div class="lp-topo">' + (antes ? '<button type="button" class="lp-volta">' + T("← Voltar") + '</button>' : "<span></span>") +
          '<a class="previa-ir" href="">' + T("Ir para ↗") + '</a></div><b class="lp-rot"></b><div class="previa-corpo lp-corpo"><p class="busca-dica">' + T("Carregando…") + '</p></div>');
        cx.querySelector(".previa-ir").setAttribute("href", d.href); cx.querySelector(".lp-rot").textContent = d.rot || "";
        if (antes) cx.querySelector(".lp-volta").onclick = function () { rendeLado(antes, null, true); };
        v.appendChild(cx);
        var i = d.href.indexOf("#"), arq = d.href.slice(0, i), id = decodeURIComponent(d.href.slice(i + 1));
        pegaPagina(arq && arq !== arquivo ? arq : "").then(function (doc) {
          var alvo = doc.getElementById(id), c = cx.querySelector(".lp-corpo");
          if (!alvo) { c.innerHTML = '<p class="busca-dica">' + T("Não encontrei este trecho.") + '</p>'; return; }
          c.innerHTML = ""; c.appendChild(clonaPrevia(alvo));
          if (c.querySelector(".ltx_title_theorem")) cx.querySelector(".lp-rot").hidden = true;   /* o próprio teorema já tem título */
        }, function () { cx.querySelector(".lp-corpo").innerHTML = '<p class="busca-dica">' + T("Não consegui carregar. Verifique a conexão.") + '</p>'; });

      };
      LADO.ajuda = function (v) { abreAjuda(v); };
      window.__lado.ajuda = function () {
        var k = root.getAttribute("data-lado");
        salvaEst({ antesAj: k && k !== "ajuda" ? k : estLado().antesAj || "cfg" });
        mostraLado("ajuda");
      };
      window.__lado.previa = function (d, antes) {
        var k = root.getAttribute("data-lado");
        salvaEst({ previa: d, antes: antes || (k && k !== "previa" ? k : estLado().antes || "") });
        mostraLado("previa", [d]);
      };
      bBusca.addEventListener("click", function (e) {
        if (MQ.matches) { e.stopPropagation(); clicaLado("busca"); return; }
        if (!document.querySelector(".busca:not(.embutida):not(.ajuda):not(.painel)")) { e.stopPropagation(); fechaBaloes(); window.__fechaBalao(); abrirBusca(); }
      });
      bNav.addEventListener("click", function (e) {
        if (MQ.matches) { e.stopPropagation(); clicaLado("marc"); return; }
        if (!document.querySelector(".painel:not(.embutida)")) { e.stopPropagation(); fechaBaloes(); window.__fechaBalao(); abrirPainel("indice"); }
      });
      function fechaBaloes() { pops.forEach(function (q) { q.hidden = true; }); }
      /* celular: o botão cujo balão está aberto fica em destaque */
      function pintaAbertos() {
        if (MQ.matches) return;
        var aberto = function (sel) { return !!document.querySelector(sel); };
        var mapa = [[bNav, aberto(".painel:not(.embutida)")], [bBusca, aberto(".busca:not(.embutida):not(.ajuda):not(.painel)")],
                    [bEst, aberto(".est-pop:not([hidden])")], [bCfg, aberto(".cfg-pop:not(.conta-pop):not([hidden])")], [bConta, aberto(".conta-pop:not([hidden])")]];
        mapa.forEach(function (x) { x[0].classList.toggle("ativo", x[1]); });
      }
      function menusAbertos() {
        return !!document.querySelector(".busca:not(.embutida), .pop:not([hidden]), .previa, .dlg, details.sumario[open]");
      }
      function fechaTudo() {
        pops.forEach(function (q) { q.hidden = true; });
        document.querySelectorAll(".busca:not(.embutida)").forEach(function (x) { if (x._fechar) x._fechar(); else x.remove(); });
        document.querySelectorAll("details.sumario[open]").forEach(function (d) { d.open = false; });
        document.querySelectorAll(".previa, .previa-fundo").forEach(function (x) { x.remove(); });
        var f = document.querySelector(".dlg-fundo"); if (f) f.click();
        document.body.classList.remove("sem-rolagem");
      }
      var estavaAberto = false;
      function vigiaMenus() {
        pintaAbertos();
        if (MQ.matches) return;
        var ab = menusAbertos();
        if (ab && !estavaAberto) menuAbriu(fechaTudo);
        else if (!ab && estavaAberto) menuFechou();
        estavaAberto = ab;
      }
      var moAb = new MutationObserver(vigiaMenus);
      document.querySelectorAll("details.sumario").forEach(function (d) { d.addEventListener("toggle", vigiaMenus); });
      moAb.observe(document.body, { childList: true }); moAb.observe(fer, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
      LIMPA.push(function () { moAb.disconnect(); });
      window.__fechaBalao = function () {
        document.querySelectorAll(".busca:not(.embutida):not(.ajuda)").forEach(function (x) { if (x._fechar) x._fechar(); });
        if (!MQ.matches) document.querySelectorAll("details.sumario[open]").forEach(function (d) { d.open = false; });
      };
      /* primeira vista da lateral: a última usada (sumário ou marcadores) */
      var kIni = LS.get("gd-lado") || "sumario";
      if (!LADO.hasOwnProperty(kIni)) kIni = "sumario";
      root.setAttribute("data-lado", kIni);
      window.__rendeIni = function () { rendeLado(kIni, null, true); };   /* no fim de iniciar(): depois do sumário rolar até a aula atual */
    }

    /* ===== sumário ===== */
    document.querySelectorAll("details.sumario").forEach(function (d) {
      if (wide) d.open = true;
      /* celular: o sumário abre com o cabeçalho da apostila (no computador ele já está no topo da lateral) */
      var toc = d.querySelector(".ltx_TOC");
      if (toc && !toc.querySelector(".toc-cab")) toc.insertBefore(el("a", "toc-cab", "<b>" + esc(cfgSite("titulo", "")) + "</b><span>" + esc(cfgSite("autor", "")) + "</span>" + (cfgSite("linha_lateral", "") ? "<span>" + esc(cfgSite("linha_lateral", "")) + "</span>" : "")), toc.firstChild).href = "./";
      d.addEventListener("click", function (e) {
        if (!wide && e.target.closest('a[href^="#"]')) d.open = false;
      });
      /* Esc fecha o sumário só no celular (no computador ele é a barra lateral fixa) */
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !matchMedia("(min-width: 64rem)").matches) d.open = false; });
      document.addEventListener("click", function (e) { if (d.open && !matchMedia("(min-width: 64rem)").matches && !d.contains(e.target)) d.open = false; });
      d.addEventListener("toggle", function () { if (d.open && !matchMedia("(min-width: 64rem)").matches) { document.querySelectorAll(".busca:not(.embutida):not(.ajuda)").forEach(function (x) { if (x._fechar) x._fechar(); }); document.querySelectorAll(".pop").forEach(function (q) { q.hidden = true; }); } });
      /* setas para abrir e fechar partes e aulas sem sair da página; o estado vale para a aba toda */
      var abertos = obj(J(SSget("gd-toc"), {}));
      d.querySelectorAll("li.ltx_tocentry_part, li.ltx_tocentry_chapter").forEach(function (li) {
        var ol = li.querySelector(":scope > ol"); if (!ol || !ol.children.length) return;
        var lk = li.querySelector(":scope > a"), k = lk ? lk.getAttribute("href") : arquivo;
        var aberto = typeof abertos[k] === "boolean" ? abertos[k] : !!li.querySelector(".ltx_ref_self");
        var bt = el("button", "toc-seta", '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>');
        bt.type = "button"; li.classList.add("tem-filhos"); li.classList.toggle("fechado", !aberto);
        function pinta() { var ab = !li.classList.contains("fechado"); bt.setAttribute("aria-expanded", ab); var nomeLi = li.firstElementChild ? li.firstElementChild.textContent.replace(/\s+/g, " ").trim() : ""; bt.setAttribute("aria-label", ab ? T("Fechar {item}", { item: nomeLi }) : T("Abrir {item}", { item: nomeLi })); }
        bt.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          li.classList.toggle("fechado"); var ab = !li.classList.contains("fechado");
          var o = obj(J(SSget("gd-toc"), {})); o[k] = ab; SSset("gd-toc", JSON.stringify(o)); pinta();
        });
        li.insertBefore(bt, li.firstChild); pinta();
      });
      var cur = d.querySelector("span.ltx_ref_self");
      if (cur && wide) cur.scrollIntoView({ block: "nearest" });   /* só rola a lateral se a aula atual estiver fora de vista */
    });

    /* ===== atalhos ===== */
    document.addEventListener("keydown", function (e) {
      var tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || e.altKey) return;
      if ((e.key === "/" && !e.ctrlKey && !e.metaKey) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); abrirBusca(); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "f" && window.__alternaFoco && matchMedia("(min-width: 64rem)").matches) { e.preventDefault(); window.__alternaFoco(); }
      else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        var a = document.querySelector('.ltx_page_footer a[rel="' + (e.key === "ArrowLeft" ? "prev" : "next") + '"]');
        if (a) irPara_(a.href);
      }
    });

    /* ===== título do ambiente/seção é o próprio link; marcador ao lado ===== */
    function copiaLink(id) {
      var url = location.href.split("#")[0] + "#" + id;
      function ok() { toast(T("Link copiado")); }
      try { history.replaceState(history.state, "", "#" + id); } catch (x) {}
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(ok, function () { prompt(T("Copie o link:"), url); });
      else { var t = el("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (x) { prompt(T("Copie o link:"), url); } t.remove(); }
    }
    document.querySelectorAll(".ltx_page_content .ltx_theorem[id]:not(.ltx_theorem_dicaT):not(.ltx_theorem_respostaT), .ltx_page_content section[id] > h2, .ltx_page_content section[id] > h3").forEach(function (alvo) {
      var teo = alvo.matches(".ltx_theorem"), cont = teo ? alvo : alvo.parentNode;
      var id = cont.id; if (!id) return;
      var alvoB = teo ? (alvo.querySelector(".ltx_title_theorem") || alvo) : alvo;
      /* o link envolve o rótulo ("Definição 3.1", "3.2 Curvatura…"); se o título já tem link dentro, só o número */
      var lk = el("a", "tit-link"); lk.href = "#" + id; lk.title = T("Copiar link para cá");
      lk.addEventListener("click", function (e) { e.preventDefault(); copiaLink(id); });
      var tag = alvoB.querySelector(".ltx_tag");
      if (!teo && !alvoB.querySelector("a")) { while (alvoB.firstChild) lk.appendChild(alvoB.firstChild); alvoB.appendChild(lk); }
      else if (tag && !tag.querySelector("a")) { tag.parentNode.insertBefore(lk, tag); lk.appendChild(tag); }
      var rotuloM = alvoB.textContent.replace(/\s+/g, " ").replace(/\.\s*$/, "").trim();
      var mk = el("button", "link-btn mk-btn" + (temMarc(arquivo, id) ? " on" : ""), MARC);
      mk.type = "button"; mk.title = T("Marcar para voltar depois"); mk.setAttribute("aria-label", T("Marcador"));
      mk.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        var novo = alternaMarc(arquivo, id, rotuloM, titulo);
        mk.classList.toggle("on", novo); toast(novo ? T("Marcador adicionado") : T("Marcador removido"));
      });
      if (teo) { alvoB.appendChild(mk); return; }
      /* marcador preso à última palavra do título: nunca desce sozinho para a linha de baixo */
      var gr = el("span", "tit-acoes"), tw = document.createTreeWalker(alvoB, NodeFilter.SHOW_TEXT), ult = null, nd;
      while ((nd = tw.nextNode())) if (nd.nodeValue.trim()) ult = nd;
      if (ult && !ult.parentNode.closest("math")) {
        var txt0 = ult.nodeValue.replace(/\s+$/, ""), i0 = txt0.search(/\S+$/);
        ult.nodeValue = txt0.slice(0, i0);
        gr.appendChild(document.createTextNode(txt0.slice(i0)));
        ult.parentNode.insertBefore(gr, ult.nextSibling);
        gr.appendChild(mk);
      } else alvoB.appendChild(mk);
    });

    /* ===== prévia de referências (teoremas, equações, bibliografia) ===== */
    function pegaPagina(arq) {
      if (!arq) return Promise.resolve(document);
      if (!cachePag[arq]) cachePag[arq] = fetch(arq).then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (t) { return new DOMParser().parseFromString(t, "text/html"); });
      cachePag[arq].catch(function () { delete cachePag[arq]; });
      return cachePag[arq];
    }
    var SECAO = /^(S\d+(\.SS\d+)*(\.SSS\d+)*|Ch\d+|A\d+|Pt\d+|part\d+|chapter\d+|appendix\d+)$/;
    function limpaSel() { try { getSelection().removeAllRanges(); } catch (e) {} if (document.activeElement && document.activeElement.blur && document.activeElement.tagName !== "INPUT") document.activeElement.blur(); }
    function fechaPrevia() { var p = document.querySelector(".previa"); if (p) p.remove(); var f = document.querySelector(".previa-fundo"); if (f) f.remove(); }
    function clonaPrevia(alvo) {
      var clone = alvo.cloneNode(true);
      clone.removeAttribute("id");   /* o próprio elemento também: senão "Ir para" achava a cópia na lateral, e não o original */
      clone.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
      clone.querySelectorAll(".tit-acoes, .link-btn, .feito-grp, .feito-btn, .dicas-bar, .ltx_theorem_dicaT, .ltx_theorem_respostaT").forEach(function (n) { n.remove(); });
      return clone;
    }
    window.__clonaPrevia = clonaPrevia; window.__pegaPagina = pegaPagina;
    function mostraPrevia(alvo, href, rotulo, voltar) {
      fechaPrevia(); limpaSel();
      /* computador: a prévia abre na lateral, com "Voltar" para o que ela mostrava antes */
      if (window.__lado && window.__lado.ok()) { window.__lado.previa({ href: href, rot: rotulo }); return; }
      var clone = clonaPrevia(alvo);
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", (voltar ? '<button type="button" class="previa-volta" aria-label="' + T("Voltar") + '">←</button>' : '') + '<span class="previa-rot"></span><a class="previa-ir" href="' + esc(href) + '">' + T("Ir para ↗") + '</a><button type="button" class="previa-x" aria-label="' + T("Fechar") + '">×</button>');
      topo.querySelector(".previa-rot").textContent = rotulo;
      var corpo = el("div", "previa-corpo"); corpo.appendChild(clone);
      p.appendChild(topo); p.appendChild(corpo);
      fundo.onclick = fechaPrevia; topo.querySelector(".previa-x").onclick = fechaPrevia;
      topo.querySelector(".previa-ir").addEventListener("click", fechaPrevia);
      if (voltar) topo.querySelector(".previa-volta").onclick = function () { fechaPrevia(); voltar(); };
      document.body.appendChild(fundo); document.body.appendChild(p);
    }
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var a = e.target.closest && e.target.closest("a.ltx_ref, a.ltx_cite, cite a");
      if (!a || a.closest(".ltx_TOC, .ltx_page_footer, .previa") || (a.closest(".ltx_page_navbar") && !a.closest(".lado-previa"))) return;
      var href = a.getAttribute("href") || ""; var i = href.indexOf("#");
      if (i < 0) return;
      var arq = href.slice(0, i), id = decodeURIComponent(href.slice(i + 1));
      if (!id || SECAO.test(id)) return;
      e.preventDefault();
      var rotulo = a.textContent.replace(/\s+/g, " ").trim();
      pegaPagina(arq && arq !== arquivo ? arq : "").then(function (doc) {
        var alvo = doc.getElementById(id);
        if (!alvo || !alvo.matches(".ltx_theorem, table.ltx_equation, table.ltx_equationgroup, li.ltx_bibitem, figure.ltx_figure, .ltx_listing, .ltx_proof")) { irPara_(href); return; }
        var tit = alvo.querySelector(".ltx_title_theorem");
        mostraPrevia(alvo, href, tit ? tit.textContent.replace(/\s+/g, " ").trim() : (alvo.matches("li") ? T("Referência") : rotulo));
      }, function () { irPara_(href); });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") fechaPrevia(); });

    /* abre um resultado (definição, teorema…) numa caixa, sem sair do lugar */
    function abrirResultado(it, voltar) {
      pegaPagina(it.f === arquivo ? "" : it.f).then(function (doc) {
        var alvo = doc.getElementById(it.id);
        if (!alvo) { irPara_(it.f + "#" + it.id); return; }
        mostraPrevia(alvo, it.f + "#" + it.id, it.r + (it.n ? " · " + it.n : ""), voltar);
      }, function () { irPara_(it.f + "#" + it.id); });
    }
    function carregaRes() {
      if (!resProm) resProm = fetch("resultados.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        j.forEach(function (x) { x.nk = (x.k || []).map(norm); x.hay = norm([x.r, x.n || ""].concat(x.k || []).join(" ")); }); resDados = j; return j; });
      resProm.catch(function () { resProm = null; });
      return resProm;
    }
    function carregaIdx() {
      if (!idxProm) idxProm = fetch("indice.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        j.forEach(function (x) { x.nk = norm(x.k); }); idxDados = j; return j; }, function () { idxProm = null; return []; });
      return idxProm;
    }
    var fz = {};
    function linhaRes(it) {
      return '<button type="button" class="lista-item" data-k="' + esc(it.f + "#" + it.id) + '"><span class="li-r">' + (ehFeito(fz[it.f + "#" + it.id]) ? "✓ " : fz[it.f + "#" + it.id] === "d" ? "? " : "") + esc(it.r) + (it.n ? ' <span class="li-n">· ' + esc(it.n) + "</span>" : "") +
        '</span><span class="li-x">' + esc(it.x.slice(0, 120)) + "…</span></button>";
    }
    function mostraLista(tit, itens, q) {
      fechaPrevia(); limpaSel();
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", '<span class="previa-rot"></span><button type="button" class="previa-x" aria-label="' + T("Fechar") + '">×</button>');
      topo.querySelector(".previa-rot").textContent = tit;
      var corpo = el("div", "previa-corpo");
      if (itens.length) corpo.innerHTML = itens.map(linhaRes).join("");
      else corpo.innerHTML = '<p class="busca-dica">' + T("Não encontrei definição nem resultado com esse nome.") + '</p><button type="button" class="lista-busca">' + T("Buscar “{q}” no texto", { q: esc(q || "") }) + '</button>';
      p.appendChild(topo); p.appendChild(corpo); document.body.appendChild(fundo); document.body.appendChild(p);
      fundo.onclick = fechaPrevia; topo.querySelector(".previa-x").onclick = fechaPrevia;
      corpo.addEventListener("click", function (e) {
        var b = e.target.closest(".lista-item");
        if (b) { var it = itens.find(function (x) { return x.f + "#" + x.id === b.getAttribute("data-k"); }); abrirResultado(it, function () { mostraLista(tit, itens, q); }); }
        if (e.target.closest(".lista-busca")) { fechaPrevia(); abrirBusca(q); }
      });
    }

    /* palavra selecionada -> definição / resultado com esse nome */
    function sig(t, min) { return norm(t).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(function (w) { return w.length >= min; }); }
    function wm(a, b) { if (a === b) return true; var m = Math.min(a.length, b.length); return m >= 5 && (a.indexOf(b) === 0 || b.indexOf(a) === 0) && Math.abs(a.length - b.length) <= 3; }
    function procuraTermo(t) {
      var sw = sig(t, 4); if (!sw.length) sw = sig(t, 3); if (!sw.length) return;
      Promise.all([carregaRes(), carregaIdx()]).then(function (rr) {
        var res = rr[0], idx = rr[1], achados = [], vistos = {};
        res.forEach(function (it) {
          var melhor = 0;
          it.nk.forEach(function (k) {
            var tw = sig(k, 4);
            if (tw.length && sw.every(function (a) { return tw.some(function (b) { return wm(a, b); }); }))
              melhor = Math.max(melhor, 10 + (tw.length === sw.length ? 5 : 0) + (it.tp === "definitionT" ? 4 : 0));
          });
          if (melhor) achados.push([melhor, it]);
        });
        achados.forEach(function (a) { vistos[a[1].f + "#" + a[1].id] = 1; });
        idx.forEach(function (e) {
          var tw = sig(e.k, 4);
          if (!tw.length || !sw.every(function (a) { return tw.some(function (b) { return wm(a, b); }); })) return;
          e.r.forEach(function (rf) {
            var h = rf[0].split("#"), chave = h[0] + "#" + (h[1] || "");
            if (!h[1] || vistos[chave]) return;
            vistos[chave] = 1;
            achados.push([5 + (tw.length === sw.length ? 2 : 0), { f: h[0], id: h[1], r: rf[1], n: e.k, x: T("Índice remissivo: {termo}", { termo: e.k }), tp: "idx", nk: [] }]);
          });
        });
        achados.sort(function (a, b) { return b[0] - a[0]; });
        var itens = achados.slice(0, 30).map(function (a) { return a[1]; });
        var defs = itens.filter(function (x) { return x.tp === "definitionT"; });
        limpaSel();
        if (defs.length === 1 || itens.length === 1) {
          var um = defs.length === 1 ? defs[0] : itens[0];
          if (window.__lado && window.__lado.ok()) { salvaEst({ q: t }); window.__lado.previa({ href: um.f + "#" + um.id, rot: um.r + (um.n ? " · " + um.n : "") }, "busca"); }
          else abrirResultado(um);
        } else abrirBusca(t);
      }, function () { toast(T("Disponível só com o site no ar")); });
    }
    var bar = null, barT, rgSel = null;
    /* perto da seleção, fora da região do menu nativo (acima) e do painel de pesquisa do Chrome (rodapé) */
    function posBar() {
      if (!bar || !rgSel) return;
      var r = rgSel.getBoundingClientRect(), vh = innerHeight, vw = innerWidth, w = bar.offsetWidth, h = bar.offsetHeight;
      var x = Math.min(Math.max(r.left + r.width / 2, w / 2 + 8), vw - w / 2 - 8);
      var y = r.bottom + 56;
      if (y + h > vh - 130) y = r.top - h - 70;
      y = Math.min(Math.max(y, 70), vh - h - 130);
      bar.style.left = x + "px"; bar.style.top = y + "px";
    }
    addEventListener("scroll", function () { posBar(); }, { passive: true });
    function tiraChip() { if (bar) { bar.remove(); bar = null; } }
    document.addEventListener("selectionchange", function () {
      clearTimeout(barT);
      barT = setTimeout(function () {
        var sel = getSelection(), t = sel ? sel.toString().replace(/\s+/g, " ").trim() : "";
        var n = sel && sel.anchorNode, ce = n && (n.nodeType === 1 ? n : n.parentNode);
        if (!t || t.length < 3 || t.length > 800 || !sel.rangeCount || !ce || !ce.closest || !ce.closest(".ltx_page_content") || ce.closest(".previa, .busca")) { tiraChip(); return; }
        tiraChip();
        rgSel = sel.getRangeAt(0).cloneRange();
        var def = t.length <= 60 && !ce.closest("math");
        bar = el("div", "sel-bar", (def ? '<button type="button" data-a="def">' + T("Definição") + '</button>' : "") +
          '<span class="sw"><button type="button" data-a="g" data-c="amarelo" class="c-amarelo" aria-label="' + T("Grifar em amarelo") + '"></button>' +
          '<button type="button" data-a="g" data-c="verde" class="c-verde" aria-label="' + T("Grifar em verde") + '"></button>' +
          '<button type="button" data-a="g" data-c="rosa" class="c-rosa" aria-label="' + T("Grifar em rosa") + '"></button></span>' +
          '<button type="button" data-a="nota">' + T("Nota") + '</button>' + (FORM ? '<button type="button" data-a="corr" class="sb-corr" aria-label="' + T("Sugerir correção") + '" title="' + T("Sugerir correção") + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21v-4l11-11 4 4-11 11z"/><path d="M13 8l4 4"/></svg></button>' : ""));
        bar.addEventListener("mousedown", function (e) { e.preventDefault(); });
        bar.addEventListener("click", function (e) {
          var b = e.target.closest("button"); if (!b) return;
          var ac = b.getAttribute("data-a"), rg = rgSel, q = t;
          tiraChip(); limpaSel();
          if (ac === "def") procuraTermo(q);
          else if (ac === "g") { if (criaGrifo(rg, b.getAttribute("data-c"))) toast(T("Grifado")); }
          else if (ac === "nota") { var g = criaGrifo(rg, "amarelo"); if (g) abrirGrifo(g, true); }
          else if (ac === "corr") sugerirCorrecao(q, rg);
        });
        document.body.appendChild(bar);
        posBar();
      }, 350);
    });

    /* ===== sugerir correção: vai para um Formulário Google do autor, sem sair da página ===== */
    var FORMC = cfgSite("formulario", null) || {}, FORM = FORMC.url || "", CAMPOS = FORMC.campos || {};   /* sem url: sem o botão */
    function localDe(rg) {
      var n = rg && rg.commonAncestorContainer; n = n && (n.nodeType === 1 ? n : n.parentNode);
      var teo = n && n.closest(".ltx_theorem[id]"), sec = n && n.closest("section[id]"), alvo = teo || sec || n && n.closest("[id]");
      var rot = teo ? (teo.querySelector(".ltx_title_theorem") || teo).textContent : sec ? (sec.querySelector("h1, h2, h3") || sec).textContent : "";
      rot = rot.replace(/\s+/g, " ").replace(/\.\s*$/, "").trim().slice(0, 120);
      var url = location.href.split("#")[0] + (alvo && alvo.id ? "#" + alvo.id : "");
      return { txt: titulo + (rot ? " · " + rot : ""), url: url };
    }
    function enviaCorr(d) {
      var corpo = new URLSearchParams(); corpo.append(CAMPOS.trecho, d.trecho); corpo.append(CAMPOS.local, d.local); corpo.append(CAMPOS.sug, d.sug); corpo.append(CAMPOS.contato, d.contato);
      return fetch(FORM, { method: "POST", mode: "no-cors", body: corpo });
    }
    function filaCorr() { var f = J(LS.get("gd-corr-fila"), []); return Array.isArray(f) ? f.filter(function (x) { return x && typeof x.sug === "string"; }) : []; }
    function esvaziaFila() {
      var f = filaCorr(); if (!f.length || !navigator.onLine) return;
      LS.set("gd-corr-fila", "[]");
      f.forEach(function (d) { enviaCorr(d).catch(function () { var g = filaCorr(); g.push(d); LS.set("gd-corr-fila", JSON.stringify(g.slice(-10))); }); });
    }
    addEventListener("online", esvaziaFila); setTimeout(esvaziaFila, 4000);
    function sugerirCorrecao(t, rg) {
      var hora = Date.now() - 3600000, env = J(LS.get("gd-corr"), []); env = (Array.isArray(env) ? env : []).filter(function (x) { return num(x) && x > hora; });
      if (env.length >= 5) { toast(T("Muitas sugestões em pouco tempo. Tente mais tarde.")); return; }
      var loc = localDe(rg);
      var fundo = el("div", "dlg-fundo"), cx = el("form", "dlg dlg-corr"); cx.setAttribute("role", "dialog"); cx.setAttribute("aria-modal", "true"); cx.noValidate = true;
      cx.innerHTML = '<b>' + T("Sugerir correção") + '</b><blockquote class="corr-trecho"></blockquote><p class="corr-loc"></p>' +
        '<label>' + T("O que está errado? Como deveria ficar?") + '<textarea rows="4" maxlength="2000" required></textarea></label>' +
        '<label>' + T("Seu nome ou e-mail <i>(opcional, para eu responder)</i>") + '<input type="text" maxlength="200" autocomplete="email"></label>' +
        '<input type="text" class="corr-isca" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<p class="corr-erro" hidden></p><button type="submit" class="cfg-acao">' + T("Enviar") + '</button><button type="button" class="cfg-acao sec corr-x">' + T("Cancelar") + '</button>';
      cx.querySelector(".corr-trecho").textContent = t.length > 300 ? t.slice(0, 300) + "…" : t;
      cx.querySelector(".corr-loc").textContent = loc.txt;
      var ta = cx.querySelector("textarea"), ct = cx.querySelector("input[autocomplete=email]"), err = cx.querySelector(".corr-erro");
      ta.addEventListener("input", function () { err.hidden = true; });
      function fecha() { fundo.remove(); cx.remove(); document.removeEventListener("keydown", esc2); }
      function esc2(e) { if (e.key === "Escape") fecha(); }
      fundo.onclick = fecha; cx.querySelector(".corr-x").onclick = fecha; document.addEventListener("keydown", esc2);
      cx.onsubmit = function (e) {
        e.preventDefault();
        var sug = ta.value.trim();
        if (sug.length < 8 || sug.split(/\s+/).length < 2) { err.textContent = T("Descreva o problema em pelo menos algumas palavras."); err.hidden = false; ta.focus(); return; }
        fecha();
        if (cx.querySelector(".corr-isca").value) { toast(T("Obrigado! Sugestão enviada.")); return; }   /* robô: descarta */
        env.push(Date.now()); LS.set("gd-corr", JSON.stringify(env));
        var d = { trecho: t.slice(0, 1500), local: loc.txt + " — " + loc.url, sug: sug.replace(/\s*\n+\s*/g, " / "), contato: ct.value.trim() };   /* campos de texto curto: sem quebras de linha */
        if (!navigator.onLine) { var f = filaCorr(); f.push(d); LS.set("gd-corr-fila", JSON.stringify(f.slice(-10))); toast(T("Sem internet: envio assim que conectar.")); return; }
        enviaCorr(d).then(function () { toast(T("Obrigado! Sugestão enviada.")); }, function () { var f = filaCorr(); f.push(d); LS.set("gd-corr-fila", JSON.stringify(f.slice(-10))); toast(T("Não consegui enviar agora; tento de novo depois.")); });
      };
      document.body.appendChild(fundo); document.body.appendChild(cx); ta.focus();
    }

    /* ===== grifos e notas ===== */
    function grifos() { var g = obj(J(LS.get("gd-grifos"), {})); Object.keys(g).forEach(function (f) { if (!Array.isArray(g[f])) delete g[f]; }); return g; }
    function salvaGrifos(o) { LS.set("gd-grifos", JSON.stringify(o)); }
    function criaGrifo(rg, cor) {
      var base = rg.commonAncestorContainer; base = base.nodeType === 1 ? base : base.parentNode;
      var cont = base.closest && base.closest("[id]");
      if (!cont || !cont.closest(".ltx_page_content")) { toast(T("Selecione dentro de uma mesma seção")); return null; }
      var pre = document.createRange(); pre.selectNodeContents(cont); pre.setEnd(rg.startContainer, rg.startOffset);
      var txt = rg.toString();
      var g = { id: cont.id, o: pre.toString().length, n: txt.length, t: txt.slice(0, 300), c: cor, nota: "", ts: Date.now(), ch: titulo };
      var all = grifos(); (all[arquivo] = all[arquivo] || []).push(g); salvaGrifos(all); renderGrifos(); return g;
    }
    function aplicaGrifo(g) {
      if (!g || typeof g.t !== "string" || !num(g.o) || !num(g.n)) return;
      var cor = CORES[g.c] === 1 ? g.c : "amarelo";
      var cont = document.getElementById(g.id), full = cont ? cont.textContent : "", o = g.o;
      var ok = cont && (g.n <= 300 ? full.substr(o, g.n) === g.t : full.substr(o, 300) === g.t);
      if (!ok) {
        var i = cont ? full.indexOf(g.t) : -1;
        /* o texto foi editado e o parágrafo mudou de número: procura o trecho no capítulo inteiro */
        if (i < 0 && g.t.length >= 12) {
          var ps = document.querySelectorAll(".ltx_page_content .ltx_para[id]");
          for (var q = 0; q < ps.length && i < 0; q++) { var k2 = ps[q].textContent.indexOf(g.t); if (k2 >= 0) { cont = ps[q]; full = cont.textContent; i = k2; } }
        }
        if (i < 0) return; o = i;
      }
      var tw = document.createTreeWalker(cont, NodeFilter.SHOW_TEXT), ns = [], pos = 0, nd;
      while ((nd = tw.nextNode())) { ns.push([nd, pos]); pos += nd.nodeValue.length; }
      var fim = o + g.n, ops = [];
      ns.forEach(function (x) {
        var len = x[0].nodeValue.length, s1 = Math.max(o, x[1]) - x[1], e1 = Math.min(fim, x[1] + len) - x[1];
        if (e1 > s1) ops.push([x[0], s1, e1]);
      });
      var ultimo = null;
      ops.forEach(function (op) {
        var nd = op[0], s1 = op[1], e1 = op[2], par = nd.parentNode, mt = par.closest && par.closest("math");
        if (mt) { mt.classList.add("grifo-m", "g-" + cor); mt.setAttribute("data-gid", g.ts); return; }
        if (!nd.nodeValue.slice(s1, e1).trim()) return;
        var mid = nd; if (e1 < nd.nodeValue.length) nd.splitText(e1); if (s1 > 0) mid = nd.splitText(s1);
        var m = document.createElement("mark"); m.className = "grifo g-" + cor; m.setAttribute("data-gid", g.ts);
        mid.parentNode.insertBefore(m, mid); m.appendChild(mid); ultimo = m;
      });
      if (g.nota && ultimo) ultimo.setAttribute("data-nota", "1");   /* o ✎ só no fim do trecho, não em cada pedaço */
    }
    function renderGrifos() {
      document.querySelectorAll("mark.grifo").forEach(function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
      document.querySelectorAll("math.grifo-m").forEach(function (m) { m.classList.remove("grifo-m", "g-amarelo", "g-verde", "g-rosa"); m.removeAttribute("data-gid"); });
      var lg = grifos()[arquivo];
      (Array.isArray(lg) ? lg : []).forEach(function (g) { try { aplicaGrifo(g); } catch (e) {} });  /* um grifo ruim não derruba os outros */
    }
    function abrirGrifo(g, foco) {
      fechaPrevia(); limpaSel();
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", '<span class="previa-rot">' + T("Grifo") + '</span><button type="button" class="previa-x" aria-label="' + T("Fechar") + '">×</button>');
      var corpo = el("div", "previa-corpo grifo-ed",
        '<blockquote class="g-cit"></blockquote><div class="g-cores"><button type="button" data-c="amarelo" class="c-amarelo"></button><button type="button" data-c="verde" class="c-verde"></button><button type="button" data-c="rosa" class="c-rosa"></button></div>' +
        '<textarea class="g-nota" rows="4" placeholder="' + T("Escreva uma nota…") + '"></textarea><div class="g-acoes"><button type="button" class="g-rem">' + T("Remover grifo") + '</button><button type="button" class="g-ok">' + T("Salvar") + '</button></div>');
      corpo.querySelector(".g-cit").textContent = g.t + (g.n > 300 ? "…" : "");
      var ta = corpo.querySelector(".g-nota"); ta.value = g.nota || "";
      p.appendChild(topo); p.appendChild(corpo); document.body.appendChild(fundo); document.body.appendChild(p);
      /* computador: um cartão junto do trecho grifado, sem escurecer a página */
      if (matchMedia("(min-width: 64rem)").matches) {
        p.classList.add("grifo-pop"); fundo.classList.add("transparente");
        var mk = document.querySelector('mark[data-gid="' + g.ts + '"], math[data-gid="' + g.ts + '"]');
        var cx = (document.querySelector(".ltx_page_main") || document.body).getBoundingClientRect();
        var r = mk ? mk.getBoundingClientRect() : { left: cx.left, top: innerHeight / 3, bottom: innerHeight / 3 };
        var w = Math.min(360, cx.width); p.style.width = w + "px";
        var ph = p.offsetHeight, left = Math.max(cx.left, Math.min(r.left, cx.right - w));
        var top = r.bottom + 8 + ph < innerHeight - 8 ? r.bottom + 8 : r.top - ph - 8 > 8 ? r.top - ph - 8 : Math.max(8, innerHeight - ph - 8);
        p.style.left = (left + scrollX) + "px"; p.style.top = (top + scrollY) + "px";
      }
      function marcaCor() { corpo.querySelectorAll(".g-cores button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-c") === g.c); }); }
      marcaCor();
      function guarda(extra) {
        var all = grifos(), l = all[arquivo] || [], i = l.findIndex(function (x) { return x.ts === g.ts; }); if (i < 0) return;
        for (var k in extra) l[i][k] = extra[k];
        g = l[i]; salvaGrifos(all); renderGrifos();
      }
      function sai() { guarda({ nota: ta.value.trim() }); fechaPrevia(); }
      corpo.querySelector(".g-cores").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { guarda({ c: b.getAttribute("data-c") }); marcaCor(); } });
      corpo.querySelector(".g-ok").onclick = function () { sai(); toast(T("Salvo")); };
      corpo.querySelector(".g-rem").onclick = function () {
        var all = grifos(); all[arquivo] = (all[arquivo] || []).filter(function (x) { return x.ts !== g.ts; }); salvaGrifos(all); renderGrifos(); fechaPrevia(); toast(T("Grifo removido"));
      };
      fundo.onclick = sai; topo.querySelector(".previa-x").onclick = sai;
      if (foco) ta.focus();
    }
    document.addEventListener("click", function (e) {
      if (e.defaultPrevented || (getSelection() && getSelection().toString())) return;
      var m = e.target.closest && e.target.closest("mark.grifo, math.grifo-m");
      if (!m || m.closest(".previa, .busca, a")) return;
      var gid = parseInt(m.getAttribute("data-gid"), 10), g = (grifos()[arquivo] || []).filter(function (x) { return x.ts === gid; })[0];
      if (g) abrirGrifo(g);
    });
    renderGrifos();

    /* ===== exercícios feitos ===== */
    function feitos() { return obj(J(LS.get("gd-feitos"), {})); }
    /* valor: número = feito (data); "d" = dúvida */
    function ehFeito(v) { return typeof v === "number"; }
    document.querySelectorAll(".ltx_page_content .ltx_theorem_exerciseT[id]").forEach(function (ex) {
      var k = arquivo + "#" + ex.id;
      var g = el("span", "feito-grp"), bf = el("button", "feito-btn"), bd = el("button", "feito-btn duvida-btn");
      bf.type = bd.type = "button"; bf.setAttribute("aria-label", T("Marcar exercício como feito")); bd.setAttribute("aria-label", T("Marcar exercício com dúvida"));
      g.appendChild(bf); g.appendChild(bd);
      function pinta() {
        var v = feitos()[k], f = ehFeito(v), d = v === "d";
        bf.classList.toggle("on", f); bd.classList.toggle("on", d); bf.setAttribute("aria-pressed", f); bd.setAttribute("aria-pressed", d);
        ex.classList.toggle("feito", f); ex.classList.toggle("duvida", d);
      }
      function alterna(alvo, e) {
        e.preventDefault(); e.stopPropagation();
        var m = feitos(), v = m[k], novo = alvo === "f" ? (ehFeito(v) ? null : Date.now()) : (v === "d" ? null : "d");
        if (novo === null) delete m[k]; else m[k] = novo;
        LS.set("gd-feitos", JSON.stringify(m)); pinta();
        toast(novo === null ? T("Marca removida") : alvo === "f" ? T("Exercício feito ✓") : T("Marcado com dúvida"));
      }
      bf.addEventListener("click", function (e) { alterna("f", e); });
      bd.addEventListener("click", function (e) { alterna("d", e); });
      pinta();
      (ex.querySelector(".ltx_title_theorem") || ex).appendChild(g);
    });


    /* ===== modo estudo: tela cheia, tela acesa e barra que some ao rolar, sem cronômetro.
       A sessão termina ao sair ou após OCIOSO parado (também vale se a página foi fechada); então mostra a duração.
       Um site não consegue silenciar as notificações do sistema: só lembramos o leitor. ===== */
    var sess = null, tSess, focoAntes = false, OCIOSO = 15 * 60000, ultGrava = 0;
    function lerSess() {
      var x = J(LS.get("gd-estudo"), null);
      if (!x || !num(x.ini)) return null;
      if (!num(x.ult)) x.ult = x.ini;   /* sessões do formato antigo (com temporizador) */
      return x;
    }
    function duracao(x) { var m = Math.round((x.ult - x.ini) / 60000); return m < 1 ? T("menos de 1 min") : T("{n} min", { n: m }); }
    function telaCheia() { var d = document.documentElement; try { if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: "hide" }).catch(function () {}); } catch (e) {} }
    function pedeWL() { try { if (navigator.wakeLock && !wl) navigator.wakeLock.request("screen").then(function (x) { wl = x; x.addEventListener("release", function () { wl = null; }); }, function () {}); } catch (e) {} }
    function atividade() {
      if (!sess) return;
      var ag = Date.now(); sess.ult = ag;
      if (ag - ultGrava > 30000) { ultGrava = ag; LS.set("gd-estudo", JSON.stringify(sess)); }
    }
    function iniciaEstudo(mostra) {
      sess = lerSess(); if (!sess) return;
      if (Date.now() - sess.ult > OCIOSO) { var velha = sess; encerra(); toast(T("Modo foco anterior: {duracao}", { duracao: duracao(velha) })); return; }
      focoAntes = root.classList.contains("foco");
      root.classList.add("estudo"); if (wide) root.classList.add("foco");
      pedeWL(); atividade();
      /* botão flutuante na borda direita (o mesmo ícone do modo estudo):
         aparece inteiro ao começar e recolhe na borda; um toque o traz de volta, outro mostra o "Sair" */
      var LIVRO = '<svg ' + SVG + '><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>';
      var aba = document.querySelector(".estudo-aba") || document.body.appendChild(el("div", "estudo-aba recolhida",
        '<div class="ea-painel"><span class="ea-t">' + T("Modo foco") + '</span><button type="button" class="ea-sair">' + T("Sair") + '</button></div>' +
        '<button type="button" class="ea-btn" aria-label="' + T("Modo estudo: sair") + '">' + LIVRO + '</button>'));
      var tFecha;
      function recolheDepois(ms) { clearTimeout(tFecha); tFecha = setTimeout(function () { aba.classList.remove("aberta"); aba.classList.add("recolhida"); }, ms); }
      aba.querySelector(".ea-btn").onclick = function () {
        if (aba.classList.contains("recolhida") && !matchMedia("(min-width: 64rem)").matches) aba.classList.remove("recolhida");
        else aba.classList.toggle("aberta");   /* no computador o botão já está inteiro: um clique mostra o "Sair" */
        recolheDepois(4000);
      };
      aba.querySelector(".ea-sair").onclick = saiEstudo;
      if (mostra) { setTimeout(function () { aba.classList.remove("recolhida"); }, 60); recolheDepois(3000); }
      clearTimeout(tSess);
      (function vigia() {
        if (!sess) return;
        if (Date.now() - sess.ult > OCIOSO) { var x = sess; encerra(); toast(T("Modo foco encerrado por inatividade: {duracao}", { duracao: duracao(x) })); return; }
        tSess = setTimeout(vigia, 60000);
        LIMPA.push(function () { clearTimeout(tSess); });
      })();
    }
    function encerra() {
      LS.set("gd-estudo", "null"); sess = null; clearTimeout(tSess);
      root.classList.remove("estudo", "nav-oculta"); if (!focoAntes) root.classList.remove("foco");
      if (window.__lado && window.__lado.ok() && window.__lado.rende) window.__lado.rende();   /* redesenha a lateral que estava escondida */
      var p = document.querySelector(".estudo-aba"); if (p) p.remove();
      try { if (wl) wl.release(); } catch (e) {}
      try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    }
    function saiEstudo() {
      if (!sess) { encerra(); return; }
      sess.ult = Date.now(); var x = sess; encerra(); toast(T("Modo foco: {duracao}", { duracao: duracao(x) }));
    }
    ["pointerdown", "keydown", "scroll", "touchstart"].forEach(function (ev) { addEventListener(ev, atividade, { passive: true }); });
    document.addEventListener("visibilitychange", function () { if (sess && document.visibilityState === "visible") pedeWL(); });
    var ultY = scrollY;
    addEventListener("scroll", function () {
      if (!sess) return;
      var y = scrollY;
      if (y > ultY + 8 && y > 80) root.classList.add("nav-oculta"); else if (y < ultY - 8) root.classList.remove("nav-oculta");
      ultY = y;
    }, { passive: true });
    /* sessão continua ao mudar de capítulo; a tela cheia volta no primeiro toque (o navegador exige um gesto) */
    if (lerSess()) {
      iniciaEstudo();
      if (sess) {
        var EVS = ["click", "pointerup", "keydown"];
        var voltaTC = function () { if (!sess) return; telaCheia(); if (document.fullscreenElement) EVS.forEach(function (ev) { document.removeEventListener(ev, voltaTC, true); }); };
        EVS.forEach(function (ev) { document.addEventListener(ev, voltaTC, true); });
        document.addEventListener("fullscreenchange", function () { if (document.fullscreenElement) EVS.forEach(function (ev) { document.removeEventListener(ev, voltaTC, true); }); });
      }
    }

    /* GeoGebra: o applet só carrega quando o leitor pede ("Abrir aqui") */
    document.querySelectorAll(".ltx_page_content .ggb").forEach(function (c) {
      var b = c.querySelector(".ggb-abrir"); if (!b) return;
      b.addEventListener("click", function () {
        var id = c.getAttribute("data-ggb"); if (!/^[A-Za-z0-9]+$/.test(id)) return;
        var f = c.querySelector("iframe");
        if (f) { f.parentNode.remove(); b.textContent = T("Abrir aqui"); return; }
        var caixa = document.createElement("div"); caixa.className = "ggb-quadro";
        f = document.createElement("iframe");
        f.src = "https://www.geogebra.org/material/iframe/id/" + id + "/sfsb/true/smb/false/stb/false/stbh/false/ai/false/asb/false/sri/true/rc/false/ld/false/sdz/true/ctl/false";
        f.title = "GeoGebra: " + (c.querySelector(".ggb-tit") || {}).textContent;
        f.setAttribute("allowfullscreen", ""); f.setAttribute("loading", "lazy");
        f.setAttribute("referrerpolicy", "no-referrer");
        caixa.appendChild(f); c.appendChild(caixa); b.textContent = T("Fechar");
      });
    });

    /* equações largas: diminuem a letra até caber (no máximo até 72%); só o que ainda não couber rola para o lado */
    function encaixaEquacoes() {
      /* Configurações → Fórmulas: encaixar (até 64%), reduzir pouco (até 85%) ou tamanho real.
         Tocar numa fórmula reduzida mostra ela no tamanho real (rolando para o lado); tocar de novo volta. */
      var modo = LS.get("gd-form") || "encaixa", encaixa = modo !== "natural", MIN = modo === "leve" ? 85 : 64;
      document.querySelectorAll(".ltx_page_content table.ltx_eqn_table").forEach(function (t) {
        t.style.fontSize = ""; t.classList.remove("rola", "aperta", "reduzida");
        var w = t.clientWidth, sw = t.scrollWidth;
        if (encaixa && w > 0 && sw > w + 1) {
          t.classList.add("aperta");              /* tira o recuo das colunas laterais antes de diminuir a letra */
          sw = t.scrollWidth;
          if (sw > w + 1 && !t.classList.contains("real")) {
            var f = Math.max(MIN, Math.floor(100 * w / sw) - 1);
            t.style.fontSize = f + "%"; t.classList.add("reduzida");
            for (var k = 0; k < 6 && f > MIN && t.scrollWidth > t.clientWidth + 1; k++) { f = Math.max(MIN, f - 2); t.style.fontSize = f + "%"; }
          }
        }
        if (t.scrollWidth > t.clientWidth + 4) t.classList.add("rola");
      });
      /* fórmula em linha mais larga que o texto: diminui até caber (no máximo até 75%) */
      document.querySelectorAll(".ltx_page_content math[display='inline']").forEach(function (m) {
        m.style.fontSize = ""; if (!encaixa) return;
        var p = m.closest(".ltx_p, .ltx_para, li"); if (!p) return;
        var w = p.clientWidth, mw = m.getBoundingClientRect().width;
        if (w > 0 && mw > w) m.style.fontSize = Math.max(modo === "leve" ? 88 : 75, Math.floor(100 * w / mw) - 2) + "%";
      });
    }
    encaixaEquacoes();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(encaixaEquacoes);
    var tmEq; addEventListener("resize", function () { clearTimeout(tmEq); tmEq = setTimeout(encaixaEquacoes, 200); });
    addEventListener("gd-formulas", encaixaEquacoes);
    document.querySelectorAll(".ltx_page_content table.ltx_eqn_table").forEach(function (t) {
      t.addEventListener("click", function (e) {
        if (e.target.closest("a, button") || (getSelection && String(getSelection()))) return;
        if (!t.classList.contains("reduzida") && !t.classList.contains("real")) return;
        t.classList.toggle("real"); encaixaEquacoes();
      });
    });
    /* equações e itens largos (com rolagem lateral) recebem foco de teclado */
    document.querySelectorAll(".ltx_page_content table.ltx_eqn_table, .ltx_page_content .ltx_item > .ltx_para, .ltx_page_content .ltx_p").forEach(function (t) {
      if (t.scrollWidth > t.clientWidth + 1) { t.tabIndex = 0; t.setAttribute("role", "region"); t.setAttribute("aria-label", T("Fórmula (role para o lado)")); }
    });

    /* ===== dicas em camadas =====
       uma camada por vez; a 1ª dica e a resposta pedem confirmação; cada camada só libera
       ESPERA ms depois da anterior. Estado em gd-dicas: { "pagina.html#Thm…": { n: abertas, t: hora da última } } */
    var ESPERA = 30000;
    function dicasSalvas() { return obj(J(LS.get("gd-dicas"), {})); }
    document.querySelectorAll(".ltx_page_content .ltx_theorem_exerciseT[id]").forEach(function (ex) {
      var cams = [].slice.call(ex.querySelectorAll(".ltx_theorem_dicaT, .ltx_theorem_respostaT"));
      if (!cams.length) return;
      var k = arquivo + "#" + ex.id, nd = 0, armado = false, tArm, tCont;
      cams.forEach(function (c) {
        c.classList.add("camada");
        if (c.classList.contains("ltx_theorem_dicaT")) { nd++; c.setAttribute("data-n", nd); }
      });
      cams.forEach(function (c) { var tg = c.querySelector(".ltx_tag_theorem"); if (tg && nd > 1 && c.getAttribute("data-n")) tg.setAttribute("data-n", c.getAttribute("data-n")); });
      var bar = el("div", "dicas-bar"), b = el("button", "dicas-btn"), info = el("span", "dicas-info");
      b.type = "button"; bar.appendChild(b); bar.appendChild(info);
      cams[cams.length - 1].parentNode.insertBefore(bar, cams[cams.length - 1].nextSibling);
      function estado() { return dicasSalvas()[k] || { n: 0, t: 0 }; }
      function rot(i) { return cams[i].classList.contains("ltx_theorem_respostaT") ? T("a resposta") : (nd > 1 ? T("a dica {n}", { n: cams[i].getAttribute("data-n") }) : T("a dica")); }
      function rotulo(t) { b.setAttribute("data-l", t); b.setAttribute("aria-label", t); }
      function pinta() {
        var e = estado();
        cams.forEach(function (c, i) { c.classList.toggle("aberta", i < e.n); });
        clearTimeout(tCont);
        if (e.n >= cams.length) { bar.hidden = true; return; }
        bar.hidden = false;
        var resta = e.n ? e.t + ESPERA - Date.now() : 0, prox = rot(e.n);
        b.disabled = resta > 0;
        b.classList.toggle("armado", armado && resta <= 0);
        if (resta > 0) {
          rotulo(T("Ver {qual} em {s} s", { qual: prox, s: Math.ceil(resta / 1000) }));
          info.setAttribute("data-l", T("Tente com o que já tem."));
          tCont = setTimeout(pinta, 1000);
        } else if (armado) {
          rotulo(e.n === 0 ? T("Já tentou? Toque de novo") : T("Toque de novo para ver {qual}", { qual: prox }));
          info.setAttribute("data-l", "");
        } else {
          rotulo(T("Ver {qual}", { qual: prox }));
          var comResp = cams.length > nd;
          info.setAttribute("data-l", e.n === 0 ? (nd ? (nd > 1 ? (comResp ? T("{n} dicas e resposta", { n: nd }) : T("{n} dicas", { n: nd })) : (comResp ? T("1 dica e resposta") : T("1 dica"))) : "") : "");

        }
      }
      b.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var e = estado(); if (e.n >= cams.length || (e.n && e.t + ESPERA > Date.now())) return;
        var precisa = e.n === 0 || cams[e.n].classList.contains("ltx_theorem_respostaT");
        if (precisa && !armado) { armado = true; clearTimeout(tArm); tArm = setTimeout(function () { armado = false; pinta(); }, 4000); pinta(); return; }
        armado = false; clearTimeout(tArm);
        var m = dicasSalvas(); m[k] = { n: e.n + 1, t: Date.now() }; LS.set("gd-dicas", JSON.stringify(m));
        pinta();
      });
      pinta();
    });

    /* ===== 🔖 meus marcadores: marcadores, grifos e notas (sem abas) ===== */
    /* host: no computador, a lateral (embutido); no celular, um balão sob a barra.
       Progresso, pendentes e dúvidas ficam no 📖; o índice de resultados, na busca. */
    function abrirPainel(aba, filtro, host) {
      if (aba === "prog" || filtro) { abrirEstudo(filtro || "prog"); return; }
      if (!host && window.__lado && window.__lado.ok()) { window.__lado.mostra("marc"); return; }
      var ant = document.querySelector(".painel:not(.embutida)"); if (ant && !host) ant.remove();
      var b = el("div", "busca painel" + (host ? " embutida" : ""),
        '<div class="busca-topo"><b class="painel-tit">' + T("Meus marcadores") + '</b><button type="button" class="busca-x" aria-label="' + T("Fechar") + '">×</button></div><div class="busca-res"></div>');
      (host || document.body).appendChild(b);
      var corpo = b.querySelector(".busca-res");
      function fechar() { if (host) return; b.remove(); document.removeEventListener("click", fora); }
      b._fechar = fechar;
      function fora(e) { if (!b.isConnected) { document.removeEventListener("click", fora); return; } if (!b.contains(e.target) && !e.target.closest(".previa, .dlg, .toast")) fechar(); }
      if (!host) setTimeout(function () { document.addEventListener("click", fora); }, 0);
      b.querySelector(".busca-x").onclick = fechar;
      b.addEventListener("keydown", function (e) { if (e.key === "Escape" && !document.querySelector(".previa")) { e.stopPropagation(); fechar(); } });
      var filtroM = (host && obj(estLado().painel).f) || "todos";

      function telaMarc() {
        var a = marcs().filter(function (m) { return m && RX_ARQ.test(m.f) && RX_ID.test(m.id || ""); });
        var gr = grifos(), lst = [];
        Object.keys(gr).forEach(function (f) { if (RX_ARQ.test(f) && Array.isArray(gr[f])) gr[f].forEach(function (g) { if (g && RX_ID.test(g.id) && typeof g.t === "string") lst.push([f, g]); }); });
        lst.sort(function (x, y) { return y[1].ts - x[1].ts; });
        var grifosN = lst.length;
        var nNotas = lst.filter(function (x) { return x[1].nota; }).length, muitos = a.length + lst.length > 8;
        if (!muitos) filtroM = "todos";
        var verM = filtroM === "todos" || filtroM === "marc", verG = filtroM === "todos" || filtroM === "grifos" || filtroM === "notas";
        if (filtroM === "notas") lst = lst.filter(function (x) { return x[1].nota; });
        corpo.innerHTML = (muitos ? '<div class="chips marc-chips">' + [["todos", T("Todos")], ["marc", T("Marcadores") + " · " + a.length], ["grifos", T("Grifos") + " · " + grifosN], ["notas", T("Notas") + " · " + nNotas]].map(function (c) {
            return '<button type="button" data-fm="' + c[0] + '" class="' + (filtroM === c[0] ? "on" : "") + '">' + c[1] + "</button>"; }).join("") + "</div>" : "") +
          (verM ? '<h4 class="sec-t">' + T("Marcadores") + '</h4><button type="button" class="marcar-aqui">' + MARC + " " + T("Marcar onde estou") + '</button>' +
          (a.length ? "" : '<p class="busca-dica">' + T("Nenhum marcador. Toque no marcador ao lado do título de um teorema ou seção, ou em “Marcar onde estou”.") + '</p>') +
          a.map(function (m, i) {
            return '<div class="marc-item"><a href="' + esc(m.f + (m.id ? "#" + m.id : "")) + '"><span class="busca-ctx">' + esc(m.c || "") + '</span><span class="busca-tit">' + esc(m.t) + '</span></a><button type="button" data-i="' + i + '" aria-label="' + T("Remover") + '">×</button></div>';
          }).join("") +
          "" : "") + (verG ? '<h4 class="sec-t">' + (filtroM === "notas" ? T("Notas") : T("Grifos e notas")) + '</h4>' +
          (lst.length ? lst.map(function (x, i) {
            return '<div class="marc-item"><a href="' + esc(x[0] + "#" + x[1].id) + '" data-f="' + esc(x[0]) + '" data-gid="' + esc(String(x[1].ts)) + '"><span class="busca-ctx">' + esc(x[1].ch || "") +
              '</span><span class="g-trecho"><mark class="grifo g-' + (CORES[x[1].c] === 1 ? x[1].c : "amarelo") + '">' + esc(x[1].t.slice(0, 140)) + '</mark></span>' + (x[1].nota ? '<span class="g-nota-t">' + esc(x[1].nota) + "</span>" : "") +
              '</a><button type="button" data-gi="' + i + '" aria-label="' + T("Remover") + '">×</button></div>';
          }).join("") : '<p class="busca-dica">' + T("Nenhum grifo. Selecione um trecho do texto e escolha uma cor ou “Nota”.") + '</p>') : "");
        corpo.querySelectorAll("[data-fm]").forEach(function (x) { x.onclick = function (e) { e.stopPropagation(); filtroM = x.getAttribute("data-fm"); if (host) salvaEst({ painel: { f: filtroM } }); telaMarc(); }; });
        corpo.querySelectorAll("button[data-gi]").forEach(function (x) {
          x.onclick = function () {
            var par = lst[parseInt(x.getAttribute("data-gi"), 10)], all = grifos();
            all[par[0]] = all[par[0]].filter(function (g) { return g.ts !== par[1].ts; }); salvaGrifos(all);
            if (par[0] === arquivo) renderGrifos(); telaMarc();
          };
        });
        corpo.querySelectorAll("a[data-gid]").forEach(function (x) {
          x.addEventListener("click", function (e) {
            if (x.getAttribute("data-f") !== arquivo) return;
            var m = document.querySelector('mark[data-gid="' + x.getAttribute("data-gid") + '"]');
            if (m) { e.preventDefault(); fechar(); m.scrollIntoView({ block: "center" }); }
          });
        });
        var ma = corpo.querySelector(".marcar-aqui"); if (ma) ma.onclick = function () {
          var id = ancora(), e = id && document.getElementById(id), h = e && (e.closest("section") || e).querySelector("h1, h2, h3");
          var rot = h ? h.textContent.replace(/\s+/g, " ").trim() : titulo;
          if (!id) { toast(T("Role um pouco antes de marcar")); return; }
          if (!temMarc(arquivo, id)) alternaMarc(arquivo, id, rot + " (" + Math.round(pct() * 100) + "%)", titulo);
          telaMarc(); toast(T("Marcador adicionado"));
        };
        corpo.querySelectorAll(".marc-item button").forEach(function (x) {
          x.onclick = function () { var alvo = a[parseInt(x.getAttribute("data-i"), 10)]; if (alvo && temMarc(alvo.f, alvo.id)) alternaMarc(alvo.f, alvo.id); telaMarc(); };
        });
        corpo.querySelectorAll(".marc-item a").forEach(function (x) { x.addEventListener("click", function () { setTimeout(fechar, 0); }); });
      }
      telaMarc();
    }
    /* abre o 📖 já mostrando o progresso, os pendentes ou as dúvidas */
    var estAbrir = "";
    function abrirEstudo(qual) {
      estAbrir = qual;
      if (window.__lado && window.__lado.ok()) window.__lado.mostra("est");
      else { var be = [].filter.call(document.querySelectorAll(".fbtn"), function (x) { return x.getAttribute("aria-label") === T("Modo estudo"); })[0]; if (be) be.click(); }
    }
    function progressoHTML(cs) {
      var f = feitos(), tot = 0, fe = 0, du = 0;
      var linhas = cs.map(function (c) {
        var feitoC = Object.keys(f).filter(function (k) { return k.indexOf(c.f + "#") === 0 && ehFeito(f[k]); }).length; feitoC = Math.min(feitoC, c.ex);
        var duC = Object.keys(f).filter(function (k) { return k.indexOf(c.f + "#") === 0 && f[k] === "d"; }).length; du += duC;
        tot += c.ex; fe += feitoC;
        var rd = mapa[c.f] ? Math.round(mapa[c.f].p * 100) : 0, pe = c.ex ? Math.round(100 * feitoC / c.ex) : 0;
        return '<a class="prog-item" href="' + esc(c.f) + '"><span class="pi-t">' + esc(c.t) + '</span>' +
          (c.ex ? '<span class="pi-b"><i style="width:' + pe + '%"></i></span>' : "") +
          '<span class="pi-n">' + (c.ex ? T("{feitos}/{total} exercícios", { feitos: feitoC, total: c.ex }) + " · " + (duC ? (duC > 1 ? T("{n} dúvidas", { n: duC }) : T("{n} dúvida", { n: duC })) + " · " : "") : "") + (rd ? T("leitura {p}%", { p: rd }) : T("não iniciado")) + "</span></a>";
      }).join("");
      return '<div class="prog-total">' + T("<b>{feitos} de {total}</b> exercícios feitos", { feitos: fe, total: tot }) + (du ? ' · <span class="prog-duv">' + (du > 1 ? T("{n} dúvidas", { n: du }) : T("{n} dúvida", { n: du })) + "</span>" : "") + '<span class="pi-b grande"><i style="width:' + (tot ? Math.round(100 * fe / tot) : 0) + '%"></i></span></div>' + linhas;
    }

    /* ===== busca ===== */
    function abrirBusca(q0, host, restaura) {
      if (host && !q0 && typeof estLado().q === "string") q0 = estLado().q;
      if (!host && window.__lado && window.__lado.ok()) { window.__lado.mostra("busca", [q0]); return; }
      if (!host && document.querySelector(".busca:not(.embutida):not(.ajuda):not(.painel)")) return;
      var b = el("div", "busca" + (host ? " embutida" : ""),
        '<div class="busca-topo"><input type="search" placeholder="' + T("Buscar…") + '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
        '<button type="button" class="busca-x" aria-label="' + T("Fechar") + '">×</button></div><div class="busca-res"></div>');
      (host || document.body).appendChild(b);
      var inp = b.querySelector("input"), res = b.querySelector(".busca-res");
      function fechar() { if (host) return; b.remove(); document.removeEventListener("click", fora); }
      b._fechar = fechar;
      function fora(e) { if (!b.isConnected) { document.removeEventListener("click", fora); return; } if (!b.contains(e.target) && !e.target.closest(".previa, .dlg, .toast")) fechar(); }
      if (!host) setTimeout(function () { document.addEventListener("click", fora); }, 0);
      b.querySelector(".busca-x").onclick = fechar;
      b.addEventListener("keydown", function (e) { if (e.key === "Escape" && !document.querySelector(".previa")) { e.stopPropagation(); fechar(); } });
      res.addEventListener("click", function (e) { if (e.target.closest("a")) setTimeout(fechar, 0); });
      function carregaBusca() {
        if (!carregando) {
          carregando = fetch("busca.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
            j.forEach(function (r) { r.n = norm(r.x); r.nt = norm(r.t); }); indice = j;
          });
          carregando.catch(function () { carregando = null; });
        }
        return carregando;
      }
      carregaBusca();
      /* busca em camadas: definições, resultados, índice remissivo e, por fim, o texto */
      var abertos = {};
      function casa(hay, tks) { var ws = hay.split(/[^a-z0-9]+/); return tks.every(function (t) { return ws.some(function (w) { return w.indexOf(t) === 0 || wm(t, w); }); }); }
      function grupo(g, tit, itens, lim, linha) {
        if (!itens.length) return "";
        var todos = abertos[g], mostra = todos ? itens : itens.slice(0, lim);
        return '<section class="bg"><h4 class="bg-t">' + tit + ' <span>' + itens.length + "</span></h4>" + mostra.map(linha).join("") +
          (itens.length > lim && !todos ? '<button type="button" class="bg-mais" data-g="' + g + '">' + T("Ver todos ({n})", { n: itens.length }) + "</button>" : "") + "</section>";
      }
      function linhaTexto(o, q, tk) {
        var r = o[1], i = r.n.indexOf(q); if (i < 0) i = r.n.indexOf(tk[0]);
        var ini = Math.max(0, i - 60), trecho = r.x.slice(ini, ini + 190), nt = r.n.slice(ini, ini + 190), mk = new Array(trecho.length + 1).fill(0);
        tk.forEach(function (t) { var p = -1; while ((p = nt.indexOf(t, p + 1)) >= 0) for (var j = p; j < p + t.length; j++) mk[j] = 1; });
        var h = "", on = false;
        for (var j = 0; j < trecho.length; j++) { if (mk[j] && !on) { h += "<mark>"; on = true; } if (!mk[j] && on) { h += "</mark>"; on = false; } h += esc(trecho[j]); }
        if (on) h += "</mark>";
        return '<a class="busca-item" href="' + esc(r.u) + '"><span class="busca-ctx">' + (r.c === r.t ? "" : esc(r.c)) + '</span><span class="busca-tit">' + esc(r.t) + '</span><span class="busca-trecho">' + (ini > 0 ? "… " : "") + h + " …</span></a>";
      }
      var ORDEM = { theoremeT: 0, propT: 1, lemaT: 2, corollaryT: 3, exampleT: 4, obs: 5, exerciseT: 6 };
      /* campo vazio: navegar por tipo (o antigo "Índice"): todas as definições, teoremas… da apostila ou só desta aula */
      var capAqui = root.getAttribute("data-tipo") === "cap" ? arquivo : "";
      var nav0 = obj(host ? estLado().nav : null), tipoN = typeof nav0.t === "string" ? nav0.t : "", soAqui = typeof nav0.c === "boolean" ? nav0.c : !!capAqui;
      function navegaTipos() {
        if (!resDados) { res.innerHTML = '<p class="busca-dica">' + T("Carregando…") + '</p>'; carregaRes().then(navegaTipos, function () { res.innerHTML = '<p class="busca-dica">' + T("Não consegui carregar. Verifique a conexão.") + '</p>'; }); return; }
        var its = tipoN ? resDados.filter(function (it) { return it.tp === tipoN && (!soAqui || !capAqui || it.f === capAqui); }) : [];
        fz = feitos();
        res.innerHTML = '<p class="busca-dica">' + T("Digite para buscar em definições, resultados, índice remissivo e texto. Ou navegue por tipo:") + '</p>' +
          '<div class="chips">' + TIPOS.map(function (t) { return '<button type="button" data-nt="' + t[0] + '" class="' + (tipoN === t[0] ? "on" : "") + '">' + t[1] + "</button>"; }).join("") + "</div>" +
          (capAqui ? '<label class="so-cap"><input type="checkbox" ' + (soAqui ? "checked" : "") + "> " + T("só esta aula") + "</label>" : "") +
          (tipoN ? (its.length ? its.map(linhaRes).join("") : '<p class="busca-dica">' + (soAqui && capAqui ? T("Nada deste tipo nesta aula.") : T("Nada deste tipo.")) + "</p>") : "");
        res._itens = its;
        var sc = res.querySelector(".so-cap input"); if (sc) sc.onchange = function () { soAqui = sc.checked; if (host) salvaEst({ nav: { t: tipoN, c: soAqui } }); navegaTipos(); };
      }
      function buscar() {
        var q = norm(inp.value).trim(); if (!q) { navegaTipos(); return; }
        if (!indice || !resDados || !idxDados) {
          res.innerHTML = '<p class="busca-dica">' + T("Carregando…") + '</p>';
          Promise.all([carregaBusca(), carregaRes(), carregaIdx()]).then(buscar, function () { res.innerHTML = '<p class="busca-dica">' + T("Não consegui carregar a busca. Verifique a conexão e tente de novo.") + '</p>'; });
          return;
        }
        var tk = q.split(/\s+/).filter(Boolean), tks = q.split(/[^a-z0-9]+/).filter(function (t) { return t.length >= 2; });
        var defs = [], rs = [], ix = [];
        if (tks.length) {
          resDados.forEach(function (it) {
            if (!casa(it.hay, tks)) return;
            var sc = (norm(it.n || "") === q ? 20 : 0) + (it.nk.some(function (k) { return k === q; }) ? 15 : 0) - (it.n || "").length / 40;
            (it.tp === "definitionT" ? defs : rs).push([sc, it]);
          });
          idxDados.forEach(function (e) { if (casa(e.nk, tks)) ix.push([(e.nk === q ? 20 : 0) - e.k.length / 40, e]); });
        }
        defs.sort(function (a, b) { return b[0] - a[0]; });
        rs.sort(function (a, b) { return (ORDEM[a[1].tp] || 9) - (ORDEM[b[1].tp] || 9) || b[0] - a[0]; });
        ix.sort(function (a, b) { return b[0] - a[0]; });
        var out = [];
        indice.forEach(function (r) {
          var sc = 0;
          for (var k = 0; k < tk.length; k++) {
            var p = r.n.indexOf(tk[k]); if (p < 0) return;
            sc += 1 + Math.min(5, (r.n.split(tk[k]).length - 1) * 0.3) + (r.nt.indexOf(tk[k]) >= 0 ? 6 : 0);
          }
          if (r.n.indexOf(q) >= 0) sc += 4;
          out.push([sc, r]);
        });
        out.sort(function (a, b) { return b[0] - a[0]; });
        fz = feitos();
        var h = grupo("def", T("Definições"), defs.map(function (x) { return x[1]; }), 5, linhaRes) +
          grupo("res", T("Resultados"), rs.map(function (x) { return x[1]; }), 5, linhaRes) +
          grupo("idx", T("Índice remissivo"), ix.map(function (x) { return x[1]; }), 5, function (e) {
            return '<div class="idx-item"><span class="idx-k">' + esc(e.k) + '</span><span class="idx-refs">' +
              e.r.map(function (rf) { return '<a href="' + esc(rf[0]) + '">' + esc(rf[1]) + "</a>"; }).join("") + "</span></div>";
          }) +
          grupo("txt", T("No texto"), out.slice(0, 60), 8, function (o) { return linhaTexto(o, q, tk); });
        res.innerHTML = h || '<p class="busca-dica">' + T("Nada encontrado.") + '</p>';
        res._itens = defs.concat(rs).map(function (x) { return x[1]; });
      }
      res.addEventListener("click", function (e) {
        var m = e.target.closest(".bg-mais"); if (m) { abertos[m.getAttribute("data-g")] = 1; buscar(); return; }
        var nt = e.target.closest("[data-nt]"); if (nt) { e.stopPropagation(); tipoN = tipoN === nt.getAttribute("data-nt") ? "" : nt.getAttribute("data-nt"); if (host) salvaEst({ nav: { t: tipoN, c: soAqui } }); navegaTipos(); return; }
        var li = e.target.closest(".lista-item"); if (!li) return;
        var it = (res._itens || []).find(function (x) { return x.f + "#" + x.id === li.getAttribute("data-k"); });
        if (!it) return;
        if (host && window.__lado) window.__lado.previa({ href: it.f + "#" + it.id, rot: it.r + (it.n ? " · " + it.n : "") }, "busca");
        else abrirResultado(it);
      });
      var tm; inp.addEventListener("input", function () { abertos = {}; clearTimeout(tm); tm = setTimeout(buscar, 120); if (host) salvaEst({ q: inp.value }); });
      if (!restaura) inp.focus();
      if (q0) { inp.value = q0; buscar(); } else buscar();
    }

    /* ===== migração dos endereços antigos (Ch3.html → nome fixo) ===== */
    if (LS.get("gd-renomeadas") === null) {
      fetch("renomeadas.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (m) {
        LS.set("gd-renomeadas", JSON.stringify(obj(m)));
        if (migraNomes()) location.reload();   /* idempotente: na segunda vez não muda nada */
      }).catch(function () {});
    }

    /* ===== barra de progresso ===== */
    var barra = el("div", "progresso"); document.body.appendChild(barra);

    /* ===== retomar leitura ===== */
    var mapa = {};
    mapa = obj(J(LS.get("gd-pos"), {}));
    function pct() { var h = root.scrollHeight - innerHeight; return h > 0 ? Math.min(1, Math.max(0, scrollY / h)) : 0; }
    function ancora() {
      var els = document.querySelectorAll(".ltx_page_content [id]"), melhor = null;
      for (var i = 0; i < els.length; i++) { if (els[i].getBoundingClientRect().top <= 90) melhor = els[i]; else break; }
      return melhor ? melhor.id : "";
    }
    function salvar() {
      var p = pct(); if (p < 0.01) return;
      /* relê o que está salvo (outra aba ou a sincronização podem ter mudado) e só altera esta página */
      mapa = J(LS.get("gd-pos"), {}); if (typeof mapa !== "object" || Array.isArray(mapa)) mapa = {};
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
    /* o aviso "Você parou em X%" só aparece na primeira página aberta na sessão (abrir o app ou um link de fora),
       se a posição salva estiver entre 10% e 95% e for de mais de 20 minutos atrás. Navegando dentro da apostila, nunca. */
    var primeiraDaSessao = !SSget("gd-sessao"); SSset("gd-sessao", "1");
    var ult = typeof mapa._ultimo === "string" && RX_ARQ.test(mapa._ultimo) && mapa[mapa._ultimo];
    if (ult && (typeof ult !== "object" || !num(ult.p) || !RX_ID.test(ult.id || ""))) ult = null;
    if (ehCapa && ult) {
      /* capa: "Continuar lendo" vira o botão principal da capa; "Começar a ler" passa a "Do início" */
      var acoes = document.querySelector(".capa-acoes"), b1 = acoes && acoes.querySelector(".btn:not(.btn-sec)");
      var slot = document.getElementById("continuar-slot"), alvo = slot || document.querySelector(".ltx_page_main .ltx_TOC");
      if (b1) {
        var bc = el("a", "btn btn-cont", '<span class="bc-rot">' + T("Continuar lendo") + '</span><span class="bc-tit"></span>');
        bc.href = mapa._ultimo + (ult.id ? "#" + ult.id : "");
        var tt = String(ult.t || ""), mA = tt.match(/^Aula (\d+)\s+(.*)$/);
        bc.querySelector(".bc-tit").textContent = (mA ? "Aula " + mA[1] + " · " + Math.round(ult.p * 100) + "% · " + mA[2] : tt + " · " + Math.round(ult.p * 100) + "%");
        /* logo abaixo do título, para aparecer sem rolar */
        var sub = document.querySelector(".capa-sub"), cx2 = el("div", "capa-acoes capa-cont"); cx2.appendChild(bc);
        if (sub) sub.parentNode.insertBefore(cx2, sub.nextSibling); else acoes.insertBefore(bc, acoes.firstChild);
        b1.textContent = T("Do início"); b1.classList.add("btn-sec");
      } else if (alvo) {
        var c = el("a", "continuar", '<span class="continuar-rot">' + T("Continuar lendo") + '</span><span class="continuar-tit"></span><span class="continuar-pct"></span>');
        c.href = mapa._ultimo + (ult.id ? "#" + ult.id : "");
        c.querySelector(".continuar-tit").textContent = String(ult.t || "");
        c.querySelector(".continuar-pct").textContent = T("{p}% da aula", { p: Math.round(ult.p * 100) });
        if (slot) slot.appendChild(c); else alvo.parentNode.insertBefore(c, alvo);
      }
    } else if (!ehCapa && primeiraDaSessao && mapa[arquivo] && !location.hash && scrollY < 50 &&
               mapa[arquivo].p > 0.10 && mapa[arquivo].p < 0.95 && Date.now() - (mapa[arquivo].ts || 0) > 20 * 60 * 1000) {
      var reg = mapa[arquivo];
      var t = el("div", "retomar", '<span>' + T("Você parou em {p}%", { p: Math.round(reg.p * 100) }) + '</span><button type="button" class="r-ir">' + T("Retomar") + '</button><button type="button" class="r-x" aria-label="' + T("Fechar") + '">×</button>');
      t.querySelector(".r-ir").onclick = function () { irPara(reg); t.remove(); };
      t.querySelector(".r-x").onclick = function () { t.remove(); };
      /* some sozinho depois de alguns segundos; a barra embaixo mostra o tempo, e pausa com o mouse ou o dedo em cima */
      t.appendChild(el("i", "r-tempo"));
      document.body.appendChild(t);
      var resta = 7000, ini0 = Date.now(), tR = setTimeout(function () { t.remove(); }, resta);
      t.addEventListener("pointerenter", function () { clearTimeout(tR); resta -= Date.now() - ini0; t.classList.add("pausa"); });
      t.addEventListener("pointerleave", function () { ini0 = Date.now(); t.classList.remove("pausa"); tR = setTimeout(function () { if (t.parentNode) t.remove(); }, Math.max(1500, resta)); });
    }
    barra.style.width = (pct() * 100) + "%";
    if (window.__rendeIni) { var ri = window.__rendeIni; window.__rendeIni = null; ri(); }
  }

  /* ===== navegação suave: troca só o conteúdo da página, sem recarregar =====
     Mantém a tela cheia, o modo estudo e a lateral. Cada página continua com seu endereço;
     se algo falhar, faz a navegação normal. Os ouvintes de window/document de cada página são
     registrados e removidos na troca, e iniciar() roda de novo sobre o conteúdo novo. */
  var REG = [], LIMPA = [], navegando = false, caminho = location.pathname;
  /* celular: com um menu aberto, o gesto/botão Voltar fecha o menu em vez de sair da página.
     Ao abrir, criamos uma entrada no histórico; ao fechar por toque, a desfazemos. */
  var menuNoHist = false, fechaMenus = null;
  function menuAbriu(fecha) { fechaMenus = fecha; if (menuNoHist) return; menuNoHist = true; try { history.pushState(Object.assign({}, history.state, { menu: 1 }), ""); } catch (e) { menuNoHist = false; } }
  function menuFechou() { if (!menuNoHist) return; menuNoHist = false; history.back(); }
  function irPara_(url) { if (window.__navega) window.__navega(url, true); else location.href = url; }
  function gravaOuvintes() {
    [window, document].forEach(function (alvo) {
      var orig = alvo.addEventListener;
      alvo.addEventListener = function (t, f, o) { REG.push([alvo, t, f, o]); return orig.call(alvo, t, f, o); };
    });
  }
  function limpaPagina() {
    REG.forEach(function (r) { try { r[0].removeEventListener(r[1], r[2], r[3]); } catch (e) {} }); REG = [];
    LIMPA.forEach(function (f) { try { f(); } catch (e) {} }); LIMPA = [];
  }
  function mesmaApostila(u) {
    var base = location.pathname.replace(/[^/]*$/, "");
    if (u.origin !== location.origin || u.pathname.indexOf(base) !== 0) return false;
    var nome = u.pathname.slice(base.length);
    return !nome || /^[\w.-]+\.html$/.test(nome);
  }
  /* sem animação: o CSS tem rolagem suave para cliques dentro da página, mas na troca de página ela fazia o texto "rolar" até o lugar */
  function pula(y) { try { scrollTo({ top: y, left: 0, behavior: "instant" }); } catch (e) { scrollTo(0, y); } }
  /* enquanto figuras e fontes terminam de carregar, a altura acima do alvo pode mudar: mantém o alvo no mesmo ponto da tela */
  function seguraAlvo(alvo) {
    if (!window.ResizeObserver) return;
    var topo = alvo.getBoundingClientRect().top, mexeu = false, fim = Date.now() + 2500;
    function para() { mexeu = true; }
    ["wheel", "touchstart", "keydown"].forEach(function (ev) { window.addEventListener(ev, para, { once: true, passive: true }); });
    var ro = new ResizeObserver(function () {
      if (mexeu || Date.now() > fim || !alvo.isConnected) { ro.disconnect(); return; }
      var d = alvo.getBoundingClientRect().top - topo; if (Math.abs(d) > 1) pula(scrollY + d);
    });
    ro.observe(document.body); setTimeout(function () { ro.disconnect(); }, 2600);
  }
  function navega(url, push) {
    var u = new URL(url, location.href);
    if (!mesmaApostila(u) || !window.fetch || !window.DOMParser) { location.href = u.href; return; }
    if (navegando) return; navegando = true;
    fetch(u.href.split("#")[0]).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (txt) {
      var d = new DOMParser().parseFromString(txt, "text/html");
      if (!d.body || d.querySelector('meta[http-equiv="refresh"], meta[http-equiv="Refresh"]') || !d.querySelector(".ltx_page_main")) throw 0;
      if (push) {
        if (menuNoHist) { menuNoHist = false; history.replaceState({ y: 0 }, "", u.href); }   /* a entrada do menu vira a página nova */
        else { try { history.replaceState({ y: scrollY }, ""); } catch (e) {} history.pushState({ y: 0 }, "", u.href); }
      }
      limpaPagina();
      document.title = d.title;
      ["data-tipo", "lang"].forEach(function (a) { var v = d.documentElement.getAttribute(a); if (v != null) root.setAttribute(a, v); else root.removeAttribute(a); });
      root.classList.remove("estudo", "nav-oculta"); root.classList.toggle("foco", LS.get("gd-foco") === "1");
      document.body.replaceWith(document.adoptNode(d.body));
      caminho = location.pathname;
      pula(0);
      try { iniciar(); } catch (e) { location.reload(); return; }
      var alvo = u.hash && document.getElementById(decodeURIComponent(u.hash.slice(1)));
      if (alvo) { alvo.scrollIntoView({ behavior: "instant" }); seguraAlvo(alvo); }
      else if (!push && history.state && num(history.state.y)) pula(history.state.y);
    }).catch(function () { location.href = u.href; }).then(function () { navegando = false; });
  }
  window.__navega = navega;
  /* links internos: ouvinte no window (roda depois dos da página, que podem cancelar o clique) */
  window.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    var u = new URL(a.href, location.href);
    if (!mesmaApostila(u)) return;
    if (u.pathname === location.pathname && u.search === location.search) return;   /* âncora na mesma página: o navegador cuida */
    e.preventDefault(); navega(u.href, true);
  });
  window.addEventListener("popstate", function () {
    if (menuNoHist) { menuNoHist = false; if (fechaMenus) fechaMenus(); return; }
    if (location.pathname !== caminho) navega(location.href, false);
  });
  try { history.scrollRestoration = "manual"; } catch (e) {}
  /* com a restauração manual, guardamos a rolagem no histórico: recarregar a página volta ao mesmo ponto */
  var tHist; window.addEventListener("scroll", function () {
    clearTimeout(tHist); tHist = setTimeout(function () { try { var st = history.state || {}; st.y = scrollY; history.replaceState(st, ""); } catch (e) {} }, 300);
  }, { passive: true });
  var yIni = history.state && num(history.state.y) && !location.hash ? history.state.y : 0;
  gravaOuvintes();
  if (yIni) window.addEventListener("load", function () { if (scrollY < 10) pula(yIni); }, { once: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
