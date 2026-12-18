/* Book site: theme, font size, search, reference previews, copy link,
   contents on the phone, resume reading and progress bar. No dependencies. */
(function () {
  "use strict";
  /* site configuration: build.py replaces the object between the markers with the one from html/site.json + language */
  var AZ = /*AZ*/{}/*AZ*/;
  function cfgSite(k, p) { return AZ[k] != null ? AZ[k] : p; }
  /* interface texts: the English text in the code is the key; translations come from template/html/i18n/<language>.json */
  var I18N = /*I18N*/{}/*I18N*/;   /* build.py replaces this with {"pt": {...}, ...} from the i18n/*.json files */
  var idiomaCache = null;
  function codIdioma(x) { return String(x || "").toLowerCase().split(/[-_]/)[0]; }
  function temIdioma(l) { return !!l && Object.prototype.hasOwnProperty.call(I18N, l) && !!I18N[l] && typeof I18N[l] === "object"; }
  /* interface language: the reader's choice (gd-idioma) or the document's; without a translation, English.
     Computed on the first call (after LS exists). */
  function idiomaUI() {
    if (idiomaCache) return idiomaCache;
    var p = codIdioma(LS.get("gd-idioma")), l = p && (p === "en" || temIdioma(p)) ? p : codIdioma(cfgSite("language", "en")) || "en";
    idiomaCache = l === "en" || temIdioma(l) ? l : "en";
    return idiomaCache;
  }
  function localeUI() { var l = idiomaUI(); return l === "pt" ? "pt-BR" : l; }
  function T(s, v) {
    var l = idiomaUI(), r = l === "en" ? s : (I18N[l] && I18N[l][s]) || s;
    if (v) r = r.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v, k) ? String(v[k]) : m; });
    return r;
  }
  /* keys saved in the browser: in the code they are "gd-…"; in the browser they get the site prefix
     (two sites built from the template on the same domain don't mix their data) */
  /* \booktype{book}: the interface says "chapter" instead of "lecture" */
  var LIVRO = cfgSite("booktype", "lectures") === "book";
  var PFX = cfgSite("storage_prefix", "book") + "-", ID_APP = cfgSite("id", "book");
  function K(k) { return /^gd-/.test(k) ? PFX + k.slice(3) : k; }
  var LS = {
    get: function (k) { try { return localStorage.getItem(K(k)); } catch (e) { return null; } },
    set: function (k, v) {
      var velho = SINC[k] ? LS.get(k) : null;
      try { localStorage.setItem(K(k), v); } catch (e) { if (SINC[k]) toast(T("Not enough space to save in this browser")); return; }
      if (SINC[k]) { try { registra(k, velho, v); } catch (e) {} if (window.__sincDepois) window.__sincDepois(); }
      if (SINC[k] && k !== "gd-pos" && window.__dadosMudaram) window.__dadosMudaram();
    }
  };

  /* ===== syncable study data =====
     Each key becomes a set of items; each item records the time of its last change (gd-sinc-meta),
     including removals ("tombstones"), so two devices can be merged without resurrecting what was deleted. */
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
    "gd-pos": { para: function (t) { return obj(J(t, {})); }, de: JSON.stringify },
    /* interface language chosen by the reader ("" = follow the document): the same on every device */
    "gd-idioma": { para: function (t) { return typeof t === "string" && /^[a-z]{2,3}$/.test(t) ? { v: t } : {}; },
                   de: function (o) { return typeof o.v === "string" ? o.v : ""; } }
  };
  function lerMeta() { return obj(J(LS.get("gd-sinc-meta"), {})); }
  /* ===== per-device settings =====
     Each device has its own (theme, text size, font...). Sync stores those of every device in Drive,
     but does not apply one device's settings on another. Only a "blank" device (no setting changed)
     recovers those of the last device of the same kind (e.g. Android phone), as after clearing the browser. */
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
    if (parseInt(LS.get("gd-cfg-ts"), 10) > 0) return false;      /* this device already has its own */
    var tipo = aparelhoTipo(), melhor = null;
    Object.keys(todos).forEach(function (id) { var r = todos[id]; if (r.tipo === tipo && (!melhor || r.t > melhor.t)) melhor = r; });
    if (!melhor || !Object.keys(melhor.v).length) return false;
    Object.keys(melhor.v).forEach(function (k) { LS.set("gd-" + k, melhor.v[k]); });
    LS.set("gd-cfg-ts", String(melhor.t));
    return true;
  }
  /* an item's time never goes backwards (holds even if another device's clock was ahead) */
  function registra(k, velho, novo) {
    var a = SINC[k].para(velho), b = SINC[k].para(novo), m = lerMeta(), agora = Date.now(), mk = m[k] = obj(m[k]);
    function hora(i) { return Math.max(agora, ((mk[i] || [0])[0] || 0) + 1); }
    Object.keys(b).forEach(function (i) { if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) mk[i] = [hora(i), 1]; });
    Object.keys(a).forEach(function (i) { if (!(i in b)) mk[i] = [hora(i), 0]; });
    try { localStorage.setItem(K("gd-sinc-meta"), JSON.stringify(m)); } catch (e) {}
  }
  /* portable document (Drive and export): { app, v, ts, dados: { chave: { item: {t, v} | {t, x: 1} } } } */
  function montaDoc() {
    var m = lerMeta(), d = {};
    Object.keys(SINC).forEach(function (k) {
      var it = SINC[k].para(LS.get(k)), mk = obj(m[k]), o = d[k] = {};
      Object.keys(it).forEach(function (i) { o[i] = { t: (mk[i] || [0])[0] || 0, v: it[i] }; });
      Object.keys(mk).forEach(function (i) { if (!mk[i][1] && !(i in it)) o[i] = { t: mk[i][0], x: 1 }; });
    });
    return { app: ID_APP, v: 1, ts: Date.now(), dados: d, aparelhos: aparelhosDoc() };
  }
  /* A file imported or coming from Drive is treated as untrusted: each item is checked
     (page names, ids, types and sizes) before it gets in; whatever fails is ignored. */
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
    },
    "gd-idioma": function (i, v) { return i === "v" && typeof v === "string" && /^[a-z]{2,3}$/.test(v); }
  };
  var CHAVE_OK = {
    "gd-marc": function (i) { return /^[A-Za-z0-9_.-]{1,40}\.html#[A-Za-z0-9_.:-]{0,80}$/.test(i); },
    "gd-grifos": function (i) { return /^[A-Za-z0-9_.-]{1,40}\.html\|\d{1,16}$/.test(i); },
    "gd-feitos": chaveEx, "gd-dicas": chaveEx,
    "gd-pos": function (i) { return i === "_ultimo" || RX_ARQ.test(i); },
    "gd-idioma": function (i) { return i === "v"; }
  };
  /* merges a document into the local data: the most recent change wins; ties are broken
     the same way on both devices. Computes everything first and only then writes. Returns the changed keys. */
  function junta(doc) {
    if (!doc || typeof doc !== "object" || doc.app !== ID_APP || !doc.dados || typeof doc.dados !== "object") throw new Error(T("invalid file"));
    var m = lerMeta(), mud = [], gravar = [], agora = Date.now();
    Object.keys(SINC).forEach(function (k) {
      var bruto = doc.dados[k]; if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return;
      var rem = Object.create(null), n = 0;
      Object.keys(bruto).forEach(function (i) {
        var r = bruto[i]; if (++n > 20000 || !r || typeof r !== "object" || !num(r.t) || !CHAVE_OK[k](i)) return;
        /* keep the time as received (the next local edit goes past it: see registra), but cap it at
           1 day in the future, so a badly wrong clock or a forged file can't lock the item */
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
          else if (r.t === tl) {  /* tie: tombstone wins; between values, the one with the larger JSON */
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
      if (gravar.length && window.__dadosMudaram) window.__dadosMudaram();
    } catch (e) { var eEsp = new Error(T("no space left in the browser")); eEsp.espaco = 1; throw eEsp; }
    if (juntaAparelhos(doc.aparelhos)) mud.push("cfg");
    return mud;
  }
  /* Pages replaced Ch3.html etc. with fixed names (renamed.json). Renames the marks
     saved under the old names; runs on open and after merging data from another device. */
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
  /* each account's data kept separate on this device: when switching accounts, the previous one's is stored aside */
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

  /* ===== Google Drive (hidden app folder; drive.appdata scope) ===== */
  var CLIENTE = cfgSite("google_client_id", "");   /* empty: no sync */
  /* site.json "account": "sync" (default) shows the account button only when sync exists; "always" keeps it.
     Without the button, Export and Import live in Settings. */
  var CONTA = !!CLIENTE || cfgSite("account", "sync") === "always";
  var ESCOPO = "https://www.googleapis.com/auth/drive.appdata", ARQ = ID_APP + ".json";
  function tok() { var t = J(LS.get("gd-tok"), null); return t && typeof t.a === "string" && t.exp > Date.now() ? t.a : null; }
  function sincLigada() { return !!CLIENTE && LS.get("gd-sinc") === "1"; }
  var gisProm = null;
  function carregaGIS() {
    if (!CLIENTE) return Promise.reject(new Error("no google_client_id"));   /* sync off: never load Google's script */
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!gisProm) gisProm = new Promise(function (ok, erro) {
      var sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
      sc.onload = ok; sc.onerror = function () { gisProm = null; erro(new Error(T("no connection to Google"))); };
      document.head.appendChild(sc);
    });
    return gisProm;
  }
  /* must be called directly from the user's tap (opens a Google window) */
  var pedindo = false;
  function pedeToken(primeira) {
    return new Promise(function (ok, erro) {
      if (pedindo) { erro(new Error(T("wait for the Google window"))); return; }
      if (!(window.google && google.accounts && google.accounts.oauth2)) { carregaGIS(); erro(new Error(T("loading… tap again"))); return; }
      pedindo = true;
      /* account already used on this device: Google skips the account chooser */
      var u0 = obj(J(LS.get("gd-sinc-user"), {})), dica = typeof u0.emailAddress === "string" && u0.emailAddress.indexOf("@") > 0 ? u0.emailAddress : "";
      var conf = { client_id: CLIENTE, scope: ESCOPO,
        callback: function (r) {
          pedindo = false;
          if (r.error) { erro(new Error(r.error)); return; }
          LS.set("gd-tok", JSON.stringify({ a: r.access_token, exp: Date.now() + (r.expires_in - 120) * 1000, ok: 0 }));
          LS.set("gd-sinc", "1"); ok(r.access_token);
        },
        error_callback: function (e) { pedindo = false; erro(new Error(e && e.type === "popup_closed" ? T("window closed") : T("could not sign in"))); }
      };
      if (dica) conf.login_hint = dica;
      var c = google.accounts.oauth2.initTokenClient(conf);
      /* empty prompt: Google only asks for consent if not yet given; afterwards the window opens and closes by itself */
      c.requestAccessToken({ prompt: "" });
    });
  }
  function api(metodo, url, corpo, tipo, cru, keep) {
    var t = tok(); if (!t) return Promise.reject(new Error("reconectar"));
    var h = { Authorization: "Bearer " + t }; if (tipo) h["Content-Type"] = tipo;
    var op = { method: metodo, headers: h, body: corpo }; if (keep && corpo && corpo.length < 60000) op.keepalive = true;
    return fetch(url, op).then(function (r) {
      if (r.status === 401) { LS.set("gd-tok", ""); throw new Error("reconectar"); }
      if (!r.ok) throw new Error(T("Drive responded {n}", { n: r.status }));
      return r.status === 204 ? null : cru ? r.text() : r.json();
    });
  }
  /* checks whose token it is: if it's a different account from the one used before on this device, stop and ask */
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
        /* reads them all (normally just one); a corrupted file is set aside and replaced */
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
          return envio.then(function () {  /* duplicate files (two devices creating at the same time) have already been merged: delete */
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
  /* data caches: survive page changes (smooth navigation) */
  var capsProm = null, resProm = null, idxProm = null, indice = null, carregando = null, resDados = null, idxDados = null, cachePag = {};
  var wl = null;   /* focus mode screen wake lock: just one, even across page changes */
  var root = document.documentElement;
  /* labels drawn by style.css: follow the interface language chosen by the reader */
  [["--t-prev", T("Previous")], ["--t-next", T("Next")], ["--t-done", T("Done")], ["--t-question", T("Question")], ["--t-has-question", T("Has a question")]].forEach(function (x) {
    root.style.setProperty(x[0], JSON.stringify(x[1]));
  });
  var wide = matchMedia("(min-width: 64rem)").matches;
  var arquivo = location.pathname.split("/").pop() || "index.html";
  var ehCapa = arquivo === "index.html";
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  var toastT;
  function toast(msg) {
    var t = document.querySelector(".toast") || document.body.appendChild(el("div", "toast"));
    t.textContent = msg; t.classList.add("on"); clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("on"); }, Math.max(1800, msg.length * 55));   /* long messages stay long enough to read */
  }
  var SVG = 'width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

  var MARC = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  function marcs() { var l = J(LS.get("gd-marc"), []); return Array.isArray(l) ? l.filter(function (m) { return m && typeof m === "object"; }) : []; }
  function temMarc(f, id) { return marcs().some(function (m) { return m.f === f && m.id === id; }); }
  function alternaMarc(f, id, t, c) {
    var a = marcs(), i = a.findIndex(function (m) { return m.f === f && m.id === id; });
    if (i >= 0) a.splice(i, 1); else a.unshift({ f: f, id: id, t: String(t).slice(0, 400), c: c == null ? c : String(c).slice(0, 300), ts: Date.now() });   /* sizes as in VALIDA */
    LS.set("gd-marc", JSON.stringify(a)); pintaMarcas(); return i < 0;
  }
  /* the bookmark buttons of this page follow the list, wherever it changed (panel, title, another tab) */
  function pintaMarcas() { document.querySelectorAll(".mk-btn[data-mk]").forEach(function (b) { b.classList.toggle("on", temMarc(arquivo, b.getAttribute("data-mk"))); }); }
  var TIPOS = [["symbol", "α"], ["definitionT", T("Definitions")], ["theoremeT", T("Theorems")], ["propT", T("Propositions")], ["lemaT", T("Lemmas")], ["corollaryT", T("Corollaries")], ["exampleT", T("Examples")], ["exerciseT", T("Exercises")], ["obs", T("Remarks")]];

  var titulo = "";

  /* sidebar state (computer) in this tab: view, search, filters and scroll survive page changes */
  function SSget(k) { try { return sessionStorage.getItem(K(k)); } catch (e) { return null; } }
  function SSset(k, v) { try { sessionStorage.setItem(K(k), v); } catch (e) {} }
  function estLado() { return obj(J(SSget("gd-lado-est"), {})); }
  function salvaEst(m) { var e = estLado(); Object.keys(m).forEach(function (k) { e[k] = m[k]; }); SSset("gd-lado-est", JSON.stringify(e)); }

  /* ===== installable app and offline reading ===== */
  var instPrompt = null, SW = "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost");
  addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); instPrompt = e; });
  addEventListener("appinstalled", function () { instPrompt = null; toast(T("{nome} installed", { nome: cfgSite("short_name", "") })); });
  if (SW) addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  function instalado() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; }
  function ehIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function dataBR(t) {
    var d = new Date(t);
    if (idiomaUI() !== "pt") try { return d.toLocaleDateString(localeUI(), { day: "numeric", month: "short" }); } catch (e) {}
    return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2);
  }
  /* outdated offline copy? compares the downloaded version with the published one (versao.json), once per session */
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
    if (instalado()) h += '<p class="app-st">' + T("Installed on this device.") + '</p>';
    else if (instPrompt) h += '<button type="button" class="app-btn" data-app="instalar">' + T("Install as an app") + '</button>';
    else if (ehIOS()) h += '<button type="button" class="app-btn sec" data-app="ios">' + T("How to install on iPhone") + '</button>';
    else h += '<p class="app-st">' + T("To install, use the browser menu: “Install app” or “Add to Home screen”.") + '</p>';
    if (SW) h += '<button type="button" class="app-btn sec" data-app="baixar">' + (off ? T("Update the offline copy") : T("Download everything to read offline")) + "</button>" +
      '<p class="app-st app-off' + (off && offVelha ? " app-velha" : "") + '">' + (!off ? T("Pages you open are already saved.") :
        offVelha ? T("The book has changed since the download ({data}). Tap update to read the new version offline.", { data: dataBR(off) }) :
        T("Available offline (downloaded on {data}, current version).", { data: dataBR(off) })) + "</p>";
    return '<div class="cfg-l cfg-app"><span>' + T("App") + '</span>' + h + "</div>";
  }
  function acaoApp(a, p) {
    var st = p.querySelector(".app-off") || p.querySelector(".app-st");
    if (a === "instalar" && instPrompt) { var ip = instPrompt; instPrompt = null; ip.prompt(); ip.userChoice.then(function () { var q = p.querySelector(".cfg-app"); if (q) q.outerHTML = secaoApp(); }); }
    else if (a === "ios") { if (st) st.innerHTML = T("In <b>Safari</b>, tap <b>Share</b> (square with an arrow) and then <b>Add to Home Screen</b>."); }
    else if (a === "baixar") {
      if (!navigator.onLine) { toast(T("No internet right now")); return; }
      navigator.serviceWorker.ready.then(function (reg) {
        if (st) st.textContent = T("Downloading…");
        var vBaixando = null; versaoSite().then(function (v) { vBaixando = v; });
        var ouve = function (e) {
          var m = e.data || {}, s2 = document.querySelector(".cfg-app .app-off");
          if (m.tipo === "progresso" && s2) s2.textContent = T("Downloading… {p}%", { p: Math.round(100 * m.feitos / m.total) });
          if (m.tipo === "pronto") {
            navigator.serviceWorker.removeEventListener("message", ouve);
            if (!m.falhas) { LS.set("gd-offline", String(Date.now())); if (vBaixando) LS.set("gd-offline-v", vBaixando); offVelha = false;
              document.querySelectorAll(".fbtn-cfg").forEach(function (b) { b.classList.remove("tem-aviso"); }); }
            if (s2) s2.textContent = m.falhas ? T("{n} files are missing. Try again.", { n: m.falhas }) : T("Done: the whole book is available offline.");
            toast(m.falhas ? T("Download incomplete") : T("Book available offline"));
          }
          if (m.tipo === "erro") { navigator.serviceWorker.removeEventListener("message", ouve); if (s2) s2.textContent = T("Could not download. Check your connection."); }
        };
        navigator.serviceWorker.addEventListener("message", ouve);
        (reg.active || navigator.serviceWorker.controller).postMessage({ tipo: "baixar-tudo" });
      });
    }
  }

  /* Same proportion as the PDF: the figure takes the same fraction of the text column as it takes of the text width
     in the PDF (A5, 335 pt), never wider than the column. Small/Medium/Large multiply that fraction. */
  /* Settings → Figures: − 100% + (100%: as in the PDF). Old choices: Small, Medium, Large */
  var FIG_ANT = { p: 0.8, m: 1, g: 1.25 }, LARG_PDF = 335;
  function figK() { var v = LS.get("gd-fig"); if (FIG_ANT[v]) return FIG_ANT[v]; v = parseFloat(v); return isFinite(v) ? Math.max(0.7, Math.min(1.5, v)) : 1; }
  function escalaFig() {
    var cont = document.querySelector(".ltx_page_content"), W = cont ? cont.clientWidth : 0;
    var f = figK() * (W > 0 ? W / LARG_PDF : 1.35);
    document.querySelectorAll(".ltx_page_content .ltx_graphics").forEach(function (g) {
      pincaFig(g);
      var w = parseFloat(g.getAttribute("width") || g.getAttribute("data-w")), h = parseFloat(g.getAttribute("height") || g.getAttribute("data-h"));
      if (!(w > 0 && h > 0)) {
        /* no size in the HTML: find it from the file itself (SVG inside the <object> or image) and apply after loading */
        if (g.__esperando) return; g.__esperando = 1;
        var mede = function () {
          var ww = 0, hh = 0;
          try { var sv = g.contentDocument && g.contentDocument.documentElement; if (sv) { ww = parseFloat(sv.getAttribute("width")); hh = parseFloat(sv.getAttribute("height")); } } catch (e) {}
          if (!(ww > 0 && hh > 0) && g.naturalWidth) { ww = g.naturalWidth; hh = g.naturalHeight; }
          if (ww > 0 && hh > 0 && !g.getAttribute("data-w")) { g.setAttribute("data-w", ww); g.setAttribute("data-h", hh); g.removeEventListener("load", mede); escalaFig(); }
        };
        g.addEventListener("load", mede); mede();   /* already loaded: measure now; otherwise, on load */
        return;
      }
      var z = g.__zoom || 1;
      g.style.width = Math.round((W > 0 ? Math.min(w * f, W) : w * f) * z) + "px"; g.style.height = "auto"; g.style.aspectRatio = w + " / " + h;
      if (g.parentElement.__esm) g.parentElement.__esm();
    });
  }
  /* pinching a figure resizes only that figure (the page itself does not zoom); wider than the column, it slides
     sideways with faded edges, like the tables; a tap brings it back. On the computer: Ctrl + wheel (trackpad pinch) */
  function pincaFig(g) {
    if (g.__pinca) return; g.__pinca = 1;
    var r = document.createElement("span"); r.className = "fig-rolo" + (g.classList.contains("ltx_centering") ? " centro" : ""); g.before(r); r.appendChild(g); esmaece(r);
    var d0 = 0, z0 = 1, ultima = 0;
    var dist = function (t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); };
    var zoom = function (z, cx) {
      z = Math.max(0.5, Math.min(4, z)); var a = g.__zoom || 1; if (Math.abs(z - a) < 0.005) return;
      var x = r.scrollLeft + (cx == null ? r.clientWidth / 2 : cx - r.getBoundingClientRect().left);
      g.__zoom = z; r.classList.toggle("ampliada", z !== 1); escalaFig();
      r.scrollLeft = x * z / a - (cx == null ? r.clientWidth / 2 : cx - r.getBoundingClientRect().left);   /* keeps the point under the fingers */
    };
    r.addEventListener("touchstart", function (e) { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = g.__zoom || 1; } }, { passive: true });
    r.addEventListener("touchmove", function (e) {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault(); ultima = Date.now();
      zoom(z0 * dist(e.touches) / d0, (e.touches[0].clientX + e.touches[1].clientX) / 2);
    }, { passive: false });
    r.addEventListener("touchend", function (e) { if (e.touches.length < 2) d0 = 0; }, { passive: true });
    r.addEventListener("gesturestart", function (e) { e.preventDefault(); }, { passive: false });   /* Safari: no page zoom from here */
    r.addEventListener("wheel", function (e) {
      if (!e.ctrlKey) return; e.preventDefault(); ultima = Date.now();
      zoom((g.__zoom || 1) * Math.exp(-e.deltaY / 200), e.clientX);
    }, { passive: false });
    r.addEventListener("click", function () { if ((g.__zoom || 1) !== 1 && Date.now() - ultima > 400) { g.__zoom = 1; r.classList.remove("ampliada"); r.scrollLeft = 0; escalaFig(); } });
  }

  /* wide tables keep the size of the text and slide sideways; a fade on the edge shows there is more */
  function rolaTabelas() {
    document.querySelectorAll(".ltx_page_content table.ltx_tabular").forEach(function (t) {
      if (t.parentElement.closest(".tab-rolo, table.ltx_tabular")) return;
      var d = document.createElement("div"); d.className = "tab-rolo"; t.before(d); d.appendChild(t);
      esmaece(d);
    });
  }
  /* anything that scrolls sideways (table, formula, long line) fades on the side where there is more */
  function esmaece(d) {
    if (d.__esm) { d.__esm(); return; }
    var f = d.__esm = function () {
      var sobra = d.scrollWidth - d.clientWidth > 4;
      d.classList.toggle("mais-d", sobra && d.scrollLeft + d.clientWidth < d.scrollWidth - 1);
      d.classList.toggle("mais-e", sobra && d.scrollLeft > 1);
    };
    d.addEventListener("scroll", f, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(f).observe(d);
    f();
  }

  function iniciar() {
    wide = matchMedia("(min-width: 64rem)").matches;
    arquivo = location.pathname.split("/").pop() || "index.html";
    ehCapa = arquivo === "index.html";
    escalaFig();
    rolaTabelas();
    if (ehCapa && /[?&]offline=1/.test(location.search)) {   /* the service worker sent here a page not saved offline */
      history.replaceState(history.state, "", location.pathname);
      setTimeout(function () { toast(T("That page is not saved on this device. Connect to the internet, or choose “Download everything to read offline” in Settings.")); }, 400);
    }
    var tmFig; addEventListener("resize", function () { clearTimeout(tmFig); tmFig = setTimeout(escalaFig, 200); });
    titulo = ((document.querySelector("h1.ltx_title") || {}).textContent || document.title).replace(/\s+/g, " ").trim();
    /* accessibility: "Skip to content" and names for the navigation regions */
    if (document.getElementById("conteudo") && !document.querySelector(".pular")) {
      var pular = el("a", "pular", esc(T("Skip to content"))); pular.href = "#conteudo";
      pular.addEventListener("click", function (e) { e.preventDefault(); var c = document.getElementById("conteudo"); c.focus({ preventScroll: true }); c.scrollIntoView(); });
      document.body.insertBefore(pular, document.body.firstChild);
    }
    var navLat = document.querySelector(".ltx_page_navbar");
    if (navLat) {
      navLat.setAttribute("aria-label", T("Book navigation"));
      navLat.querySelectorAll("nav.ltx_TOC").forEach(function (t) { t.setAttribute("role", "presentation"); });
    }
    document.querySelectorAll(".ltx_page_main nav.ltx_TOC").forEach(function (t) { t.setAttribute("aria-label", T("Contents")); });
    /* ===== toolbar: search, font size, theme ===== */
    var nav = document.querySelector(".ltx_page_navbar");
    if (nav) {
      var fer = el("div", "ferramentas");
      var bNav = el("button", "fbtn", '<svg ' + SVG + '><path d="M6 3h12v18l-6-4-6 4z"/></svg>');
      bNav.type = "button"; bNav.setAttribute("aria-label", T("Index of results and bookmarks"));
      var bBusca = el("button", "fbtn", '<svg ' + SVG + '><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>');
      bBusca.type = "button"; bBusca.setAttribute("aria-label", T("Search the text"));
      var bEst = el("button", "fbtn", '<svg ' + SVG + '><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>');
      bEst.type = "button"; bEst.setAttribute("aria-label", T("Study mode"));
      var bCfg = el("button", "fbtn", '<svg ' + SVG + '><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>');
      bCfg.type = "button"; bCfg.setAttribute("aria-label", T("Reading settings")); bCfg.classList.add("fbtn-cfg"); if (offVelha) bCfg.classList.add("tem-aviso"); confereOffline();
      var ICO_USER = '<svg ' + SVG + '><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
      var bConta = el("button", "fbtn fbtn-conta", ICO_USER);
      bConta.type = "button"; bConta.setAttribute("aria-label", T("Your account and sync"));
      var bFoco = el("button", "fbtn foco-btn", '<svg ' + SVG + '><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>');
      bFoco.type = "button";
      function pintaFoco() {
        var on = root.classList.contains("foco"); bFoco.setAttribute("aria-pressed", on);
        bFoco.setAttribute("aria-label", on ? T("Show the side panel (F)") : T("Hide the side panel to focus on reading (F)")); bFoco.title = on ? T("Show panel (F)") : T("Focus mode (F)");
      }
      function alternaFoco() { root.classList.toggle("foco"); LS.set("gd-foco", root.classList.contains("foco") ? "1" : "0"); pintaFoco(); }
      if (LS.get("gd-foco") === "1") root.classList.add("foco");
      bFoco.addEventListener("click", alternaFoco); pintaFoco();
      window.__alternaFoco = alternaFoco;
      var bSum = el("button", "fbtn sum-btn", '<svg ' + SVG + '><path d="M4 6h16M4 12h16M4 18h16"/></svg>');
      bSum.type = "button"; bSum.setAttribute("aria-label", T("Contents")); bSum.title = T("Contents");
      bNav.title = T("Index and bookmarks"); bBusca.title = T("Search (/)"); bEst.title = T("Study"); bCfg.title = T("Settings");
      [bFoco, bSum, bNav, bBusca, bEst, bCfg].concat(CONTA ? [bConta] : []).forEach(function (x) { fer.appendChild(x); });
      nav.appendChild(fer);

      /* ---- computer: fixed rail of buttons on the left; each button switches the sidebar content.
         The buttons never move; collapsing hides only the sidebar. On the phone, each button opens a popover. ---- */
      var MQ = matchMedia("(min-width: 64rem)"), vista = el("div", "lado-vista"), LADO = { sumario: null };
      var BOTS = [["sumario", bSum], ["marc", bNav], ["busca", bBusca], ["est", bEst], ["cfg", bCfg]].concat(CONTA ? [["conta", bConta]] : []);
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
        if (args) { var r0 = obj(estLado().rol); r0[k] = 0; salvaEst({ rol: r0 }); }   /* new request (shortcut, filter): start from the top */
        if (LADO[k]) LADO[k](vista, args, restaura);
        pintaLado();
        if (!args) voltaRolagem(k);
      }
      /* restores the sidebar scroll; retries while the content (results, index) finishes loading */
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
      /* the bookmarks and study panels follow what the reader does on the page (highlights, bookmarks, exercises),
         in other tabs and on synced devices: redrawn in place, keeping the scroll and the open list */
      var tDados;
      window.__dadosMudaram = function () {
        clearTimeout(tDados); tDados = setTimeout(function () {
          var k = root.getAttribute("data-lado");
          if (!MQ.matches || root.classList.contains("foco") || (k !== "marc" && k !== "est") || !LADO[k]) return;
          if (vista.querySelector(".lado-previa")) return;   /* a preview is open: redrawn when the reader goes back */
          var a = document.activeElement; if (a && vista.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
          var on = vista.querySelector(".est-links .on"); if (on) estAbrir = on.getAttribute("data-ir");
          var y = nav.scrollTop, h = vista.offsetHeight;
          vista.style.minHeight = h + "px";   /* no jump while the lists reload */
          rolando = true; vista.innerHTML = ""; LADO[k](vista, null, true); nav.scrollTop = y;
          setTimeout(function () { vista.style.minHeight = ""; nav.scrollTop = y; rolando = false; }, 300);
        }, 150);
      };
      addEventListener("storage", function (e) { if (e.key && e.key.indexOf(PFX) === 0 && !/-pos$|-lado/.test(e.key)) window.__dadosMudaram(); });
      bSum.addEventListener("click", function (e) { e.stopPropagation(); clicaLado("sumario"); });
      var moLado = new MutationObserver(pintaLado); moLado.observe(root, { attributes: true, attributeFilter: ["class"] });
      LIMPA.push(function () { moLado.disconnect(); });
      MQ.addEventListener && MQ.addEventListener("change", function () { pintaLado(); });

      /* ---- toolbar popups (one open at a time) ---- */
      var pops = [];
      function popup(botao, cls, monta, k) {
        var p = el("div", "pop " + cls); p.hidden = true; fer.appendChild(p); pops.push(p); p.__botao = botao;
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
      document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        pops.forEach(function (q) {
          if (q.hidden) return;
          var dentro = q.contains(document.activeElement); q.hidden = true;
          if (dentro && q.__botao) q.__botao.focus();   /* the focus goes back to the button that opened it */
        });
      });

      /* ---- reading settings: each one becomes a data-* attribute on <html> ---- */
      var CFG = [["tema", T("Theme"), [["claro", T("Light")], ["sepia", T("Sepia")], ["escuro", T("Dark")]]],
                 ["fonte", T("Font"), [["serif", T("Original")], ["sans", T("Sans serif")]]],
                 ["lh", T("Lines"), [["normal", T("Normal")], ["amplo", T("Wide")]]],
                 ["alin", T("Align"), [["esq", T("Left")], ["just", T("Justified")]]],
                 ["form", T("Formulas"), [["encaixa", T("Fit")], ["natural", T("Actual size")]]]];
      /* interface language (synced with the reader's other devices, like the study data). With no choice stored it follows
         the document; the buttons show the language code, with the full name as tooltip */
      var IDIOMAS = [["en", "English"]].concat(Object.keys(I18N).filter(function (k) { return k !== "en" && temIdioma(k); }).sort().map(function (k) {
        return [k, typeof I18N[k]._nome === "string" && I18N[k]._nome ? I18N[k]._nome : k]; }));

      function padrao(c) { return c[3] || c[2][0][0]; }
      function cfg(k) {   /* a value no longer offered (e.g. "shrink a little") counts as the default */
        var c = CFG.filter(function (x) { return x[0] === k; })[0], v = LS.get("gd-" + k);
        return v && c[2].some(function (o) { return o[0] === v; }) ? v : padrao(c);
      }
      function setFig(v) { v = Math.max(0.7, Math.min(1.5, Math.round(v * 10) / 10)); LS.set("gd-fig", String(v)); escalaFig(); }
      function setCfg(k, v) { LS.set("gd-" + k, v); root.setAttribute("data-" + k, v); if (k === "fig") escalaFig(); if (k === "form") dispatchEvent(new Event("gd-formulas")); }
      function fs() { var v = parseFloat(LS.get("gd-fs")); return isFinite(v) ? v : 1; }
      function setFs(v) { v = Math.max(0.82, Math.min(1.5, Math.round(v * 100) / 100)); root.style.setProperty("--fs", v); LS.set("gd-fs", v); }
      /* ---- help ---- */
      function ico(path) { return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + path + "</svg>"; }
      var IC = { marc: ico('<path d="M6 3h12v18l-6-4-6 4z"/>'), busca: ico('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
        livro: ico('<path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/>'),
        eng: ico('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
        foco: ico('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'), user: ico('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>') };
      /* computer: help opens in the sidebar, with "← Back"; phone: its own screen with × */
      function abreAjuda(host) {
        if (!host && window.__lado && window.__lado.ok()) { window.__lado.ajuda(); return; }
        var ant = document.querySelector(".ajuda:not(.embutida)"); if (ant && !host) ant.remove();
        var antes = host ? estLado().antesAj : "";
        /* only mentions what is enabled on this site: Google account (CLIENTE), Report (FORM) and privacy */
        var b = el("div", "busca ajuda" + (host ? " embutida" : ""), '<div class="busca-topo">' + (host && antes ? '<button type="button" class="lp-volta aj-volta">' + T("← Back") + '</button>' : "") +
          '<b class="ajuda-tit">' + T("How to use the site") + '</b>' + (host ? "" : '<button type="button" class="busca-x" aria-label="' + T("Close") + '">×</button>') + '</div>' +
          '<div class="busca-res ajuda-corpo">' +
          '<h3>' + T("Toolbar") + '</h3><ul>' +
          '<li><span class="aj-b">☰</span> ' + (LIVRO ? T("contents: chapters and sections; at the top, <b>Home</b> goes back to the cover.") : T("contents: lectures and sections; at the top, <b>Home</b> goes back to the cover.")) + '</li>' +
          '<li><span class="aj-b">' + IC.marc + '</span> ' + T("your <b>bookmarks</b>, <b>highlights</b> and <b>notes</b>.") + '</li>' +
          '<li><span class="aj-b">' + IC.busca + '</span> ' + T("<b>search</b> in definitions, results, index and text; with the field empty, browse by type (all definitions, theorems…).") + '</li>' +
          '<li><span class="aj-b">' + IC.livro + '</span> ' + (LIVRO ? T("your <b>study</b>: where you stopped, <b>progress</b> per chapter, <b>pending</b> exercises and those marked as <b>question</b>; and <b>focus mode</b> (full screen, screen kept on, toolbar that hides as you scroll). While it is on, a round button sits at the edge (on a computer, in the corner): tap it to leave. No timer: focus mode ends when you leave it or after 15 idle minutes, and then shows how long it lasted.") : T("your <b>study</b>: where you stopped, <b>progress</b> per lecture, <b>pending</b> exercises and those marked as <b>question</b>; and <b>focus mode</b> (full screen, screen kept on, toolbar that hides as you scroll). While it is on, a round button sits at the edge (on a computer, in the corner): tap it to leave. No timer: focus mode ends when you leave it or after 15 idle minutes, and then shows how long it lasted.")) + '</li>' +
          '<li><span class="aj-b">' + IC.eng + '</span> ' + T("text size and font, theme (light, sepia, dark), line spacing, alignment, figure size (100%: as in the PDF), whether wide formulas shrink to fit the screen and the language; and this help.") + " " + T("Pinch a figure to enlarge only it; a tap brings it back.") + '</li>' +
          (!CONTA ? "" : '<li><span class="aj-b">' + IC.user + '</span> ' + (CLIENTE ? T("your account: sign in with Google to sync your data across devices. Once signed in, your photo or initials appear.") :
            T("your data: export and import a file to take highlights, notes and progress to another device.")) + '</li>') +
          '<li><span class="aj-b">' + IC.foco + '</span> ' + T("on a computer, hides the side panel so you can focus on reading.") + '</li></ul>' +
          '<h3>' + T("In the text") + '</h3><ul>' +
          '<li>' + T("<b>Tap a reference</b> such as “Theorem 3.2” or “(2.1)”: the statement opens in a box, without leaving your place.") + '</li>' +
          '<li>' + T("Tap the <b>title</b> of a theorem or section to copy a link to it; the <b>bookmark</b> next to it saves the spot so you can come back later.") + '</li>' +
          (AZ.copy_latex === false ? "" : '<li>' + T("<b>Hold a formula</b> (on a computer, right-click it) to copy its LaTeX.") + '</li>') +
          (AZ.copy_code === false || !document.querySelector(".ltx_page_content pre.ltx_verbatim") ? "" : '<li>' + T("<b>Code blocks</b> have a Copy button in the corner.") + '</li>') +
          (AZ.lecture_summary === false ? "" : '<li>' + (LIVRO ? T("At the end of each chapter, <b>Chapter summary</b> lists its definitions and results.") : T("At the end of each lecture, <b>Lecture summary</b> lists its definitions and results.")) + '</li>') +
          '<li>' + (FORM ? T("<b>Select some text</b> to: <b>Search</b> (looks it up in the definitions and the index), <b>highlight</b> in three colors or write a <b>Note</b>.") + " " + (LIVRO ? T("Found an error? Tap <b>Report</b> inside the <b>Note</b> or at the end of the chapter.") : T("Found an error? Tap <b>Report</b> inside the <b>Note</b> or at the end of the lecture.")) :
            T("<b>Select some text</b> to: <b>Search</b> (looks it up in the definitions and the index), <b>highlight</b> in three colors or write a <b>Note</b>.")) + '</li></ul>' +
          '<h3>' + T("Exercises") + '</h3><ul>' +
          '<li>' + T("Mark <b>Done</b> or <b>Question</b>. Questions are gathered in {marc} and {livro}, ready to take to office hours.", { marc: IC.marc, livro: IC.livro }) + '</li>' +
          '<li>' + T("When there are <b>hints</b>, they open one at a time; the next one unlocks only after a while, and the answer comes last. Try first!") + '</li></ul>' +
          '<h3>' + T("Your data") + '</h3><ul>' +
          '<li>' + T("Highlights, notes, bookmarks and progress are saved <b>in this browser</b>.") + '</li>' +
          '<li>' + (CLIENTE ? T("To have them on other devices: {user} → <b>Sign in with Google</b> (stored in a hidden folder of your Drive) or <b>Export</b> and <b>Import</b> a file.", { user: IC.user }) :
            T("To have them on other devices: {user} → <b>Export</b> and <b>Import</b> a file.", { user: CONTA ? IC.user : IC.eng })) + '</li>' +
          (cfgSite("pdf", "") ? '<li>' + T("The full PDF can be downloaded from the <a href=\"index.html\">cover page</a>.") + '</li>' : "") + '</ul>' +
          '<h3>' + T("Keyboard (computer)") + '</h3><ul class="aj-teclas">' +
          '<li>' + T("<kbd>/</kbd> or <kbd>Ctrl</kbd>+<kbd>K</kbd> search") + '</li><li>' + (LIVRO ? T("<kbd>←</kbd> <kbd>→</kbd> previous and next chapter") : T("<kbd>←</kbd> <kbd>→</kbd> previous and next lecture")) + '</li><li>' + T("<kbd>F</kbd> hides or shows the side panel") + '</li><li>' + T("<kbd>Esc</kbd> closes windows") + '</li></ul>' +
          (cfgSite("privacy_page", "privacy.html") ? '<p class="aj-priv"><a href="' + esc(cfgSite("privacy_page", "")) + '">' + T("Privacy policy") + '</a></p>' : "") + '</div>');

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

      /* ---- your data: sync via Google Drive, export and import ---- */
      function hora(ts) {
        var d = new Date(ts), h = ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
        if (idiomaUI() !== "pt") try {
          h = d.toLocaleTimeString(localeUI(), { hour: "numeric", minute: "2-digit" });
          return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString(localeUI(), { day: "numeric", month: "short" }) + " " + h;
        } catch (e) {}
        return d.toDateString() === new Date().toDateString() ? h : ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + " " + h;
      }
      function iniciais(n) { var w = String(n || "").trim().split(/\s+/); return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : "")).toUpperCase(); }
      function pintaSinc() {
        var u = sincLigada() ? J(LS.get("gd-sinc-user"), null) : null;
        bConta.classList.toggle("alerta", sincLigada() && !tok());
        bConta.classList.toggle("ok", sincLigada() && !!tok());
        bConta.classList.toggle("logado", !!u);
        if (u && !/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(u.photoLink || "")) u.photoLink = "";
        bConta.innerHTML = !u ? ICO_USER : u.photoLink ? '<img src="' + esc(u.photoLink) + '" alt="" referrerpolicy="no-referrer">' : "<span>" + esc(iniciais(u.displayName || u.emailAddress)) + "</span>";
        var est = !sincLigada() ? T("not connected") : tok() ? T("sync on") : T("sync paused, tap to reconnect");
        bConta.setAttribute("aria-label", u ? T("Account: {nome}. {estado}", { nome: u.displayName || u.emailAddress, estado: est }) : T("Your account: {estado}", { estado: est }));
        bConta.title = est.charAt(0).toUpperCase() + est.slice(1);
      }
      function secaoDados() {
        var on = sincLigada(), t = tok(), ult = parseInt(LS.get("gd-sinc-ult"), 10), h = '<div class="cfg-dados">';
        if (!CLIENTE) h += '<p class="cfg-txt">' + T("Highlights, notes, bookmarks and progress stay on this device only. Use Export and Import to take them to another device.") + '</p>';
        else if (!on) h += '<p class="cfg-txt">' + T("Highlights, notes, bookmarks and progress stay on this device only. Sign in with your Google account to have them on all your devices (stored in a hidden folder of your Drive).") + '</p>' +
          '<button type="button" class="cfg-acao" data-s="entrar">' + T("Sign in with Google") + '</button>';
        else {
          var u = J(LS.get("gd-sinc-user"), null);
          if (u && !/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(u.photoLink || "")) u.photoLink = "";
          if (u) h += '<div class="cfg-user">' + (u.photoLink ? '<img src="' + esc(u.photoLink) + '" alt="" referrerpolicy="no-referrer">' : '<i>' + esc(iniciais(u.displayName || u.emailAddress)) + "</i>") +
            '<div><b>' + esc(u.displayName || T("Google account")) + "</b><small>" + esc(u.emailAddress || "") + "</small></div></div>";
          h += '<p class="cfg-txt cfg-status">' + (t ? '<span class="st st-ok">✓</span>' + T("Connected · automatic sync") : '<span class="st st-pausa">!</span>' + T("Sync paused. Tap Reconnect.")) + (ult ? " · " + T("last: {hora}", { hora: hora(ult) }) : "") + "</p>" +
          '<button type="button" class="cfg-acao" data-s="agora">' + (t ? T("Sync now") : T("Reconnect")) + '</button><button type="button" class="cfg-link" data-s="sair">' + T("Disconnect…") + '</button>';
        }
        return h + '<div class="cfg-dois"><button type="button" class="cfg-acao sec" data-s="exp">' + T("Export") + '</button><button type="button" class="cfg-acao sec" data-s="imp">' + T("Import") + '</button></div>' +
          (cfgSite("privacy_page", "privacy.html") ? '<a class="cfg-priv" href="' + esc(cfgSite("privacy_page", "")) + '">' + T("Privacy") + '</a>' : "") + "</div>";
      }
      function aposSinc(mud) {
        pintaSinc();
        if (mud && mud.length) { toast(T("Data from another device loaded")); try { sessionStorage.setItem(K("gd-sinc-rec"), String(Date.now())); } catch (e) {} setTimeout(function () { location.reload(); }, 900); }
        else toast(T("Synced"));
      }
      function falhaSinc(e) {
        pintaSinc();
        toast(e && e.message === "reconectar" ? T("Tap the account button to reconnect") : T("Sync failed: {erro}", { erro: (e && e.message) || T("error") }));
      }
      /* simple dialog with buttons; returns the chosen key (or "" when closed) */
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
      function nomeConta(u) { return (u && (u.emailAddress || u.displayName)) || T("another account"); }
      /* signed in with a different account from the one used before on this device: the student decides */
      function trataOutraConta(e) {
        if (!e || e.message !== "outra-conta") return Promise.reject(e);
        return dialogo(T("Different Google account"),
          T("This device has study data from {antiga}. You signed in as {nova}. What should we do?", { antiga: nomeConta(e.antiga), nova: nomeConta(e.nova) }),
          [["separar", T("Switch accounts (the data of {antiga} stays stored on this device)", { antiga: nomeConta(e.antiga) })], ["juntar", T("Merge everything into {nova}", { nova: nomeConta(e.nova) }), "sec"], ["", T("Cancel"), "sec"]]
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
        function rodando() { if (st) st.textContent = T("Syncing…"); }
        function fim() { if (!p.hidden) remonta(p); }
        if (a === "entrar" || a === "agora") {
          (a === "agora" && tok() ? Promise.resolve() : pedeToken(a === "entrar"))
            .then(function () { rodando(); return sincronizar().catch(trataOutraConta); })
            .then(aposSinc, function (e) { if (!e || e.message !== "cancelado") falhaSinc(e); }).then(fim);
        } else if (a === "sair") {
          dialogo(T("Disconnect"), T("Sync stops on this device. Your study data stays here and on Google Drive."),
            [["manter", T("Disconnect")], ["", T("Cancel"), "sec"], ["apagar", T("Disconnect and erase the data on this device…"), "perigo"]]
          ).then(function (v) {
            if (v !== "apagar") return v;
            /* erasing is irreversible on this device: second confirmation, with Cancel highlighted */
            return dialogo(T("Erase the data on this device?"), T("Bookmarks, highlights, notes, exercises and reading position will be removed from this device. This cannot be undone here. A copy on Google Drive only exists if this device has already synced."),
              [["", T("Cancel")], ["exp", T("Export a copy first"), "sec"], ["apagar", T("Erase"), "perigo"]]).then(function (v2) {
                if (v2 === "exp") { acaoDados("exp", p, remonta); return ""; }
                return v2;
              });
          }).then(function (v) {
            if (!v) return;
            try { if (tok() && window.google && google.accounts) google.accounts.oauth2.revoke(tok(), function () {}); } catch (e) {}
            LS.set("gd-sinc", ""); LS.set("gd-tok", "");
            if (v === "apagar") { apagaLocal(); toast(T("Disconnected and data erased from this device")); setTimeout(function () { location.reload(); }, 900); }
            else { LS.set("gd-sinc-user", ""); toast(T("Disconnected. Your data stays on this device.")); }
            pintaSinc(); fim();
          });
        } else if (a === "exp") {
          var url = URL.createObjectURL(new Blob([JSON.stringify(montaDoc())], { type: "application/json" })), l = el("a");
          l.href = url; l.download = ID_APP + "-dados-" + new Date().toISOString().slice(0, 10) + ".json";
          document.body.appendChild(l); l.click(); setTimeout(function () { URL.revokeObjectURL(url); l.remove(); }, 1500);
          toast(T("File saved to downloads"));
        } else if (a === "imp") {
          var inp = el("input"); inp.type = "file"; inp.accept = ".json,application/json";
          inp.onchange = function () {
            var f = inp.files && inp.files[0]; if (!f) return;
            if (f.size > 5e6) { toast(T("File too large to belong to this book")); return; }
            var rd = new FileReader();
            rd.onload = function () {
              try {
                var mud = junta(J(rd.result, null)); if (migraNomes()) mud.push("nomes");
                if (window.__sincDepois) window.__sincDepois();
                if (mud.length) { toast(T("Data imported")); setTimeout(function () { location.reload(); }, 900); } else toast(T("Nothing new in the file"));
              } catch (e) { toast(T("This file is not from this book")); }
            };
            rd.readAsText(f);
          };
          inp.click();
        }
      }
      /* sends local changes a few seconds later; when leaving the page, sends right away */
      var tSinc = null;
      window.__sincDepois = function () {
        if (!sincLigada()) return;
        if (!tok()) { pintaSinc(); return; }
        clearTimeout(tSinc); tSinc = setTimeout(function () { tSinc = null; sincronizar().then(pintaSinc, falhaSinc); }, 5000);
      };
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "hidden" && (tSinc || sujo) && tok()) { clearTimeout(tSinc); tSinc = null; sincronizar(true).catch(function () {}); }
      });
      /* on opening a page: pulls what came from other devices */
      if (sincLigada()) {
        carregaGIS().catch(function () {});
        pintaSinc();
        if (tok()) sincronizar().then(function (mud) {
          var rec = 0; try { rec = parseInt(sessionStorage.getItem(K("gd-sinc-rec")), 10) || 0; } catch (e) {}
          if (mud.length && Date.now() - rec > 15000) aposSinc(mud); else pintaSinc();
        }, function () { pintaSinc(); });
      }

      popup(bCfg, "cfg-pop", function montaCfg(p) {
        p.innerHTML = '<div class="cfg-topo"><b>' + T("Settings") + '</b><button type="button" class="cfg-ajuda" data-ajuda="1">' + T("? Help") + '</button></div>' +
          '<div class="cfg-l"><span>' + T("Text") + '</span><div class="seg"><button type="button" data-d="-1" aria-label="' + T("Smaller") + '">A−</button>' +
          '<button type="button" class="aa-v" data-d="0" title="' + T("Back to 100%") + '">' + Math.round(fs() * 100) + '%</button><button type="button" data-d="1" aria-label="' + T("Larger") + '">A+</button></div></div>' +
          '<div class="cfg-l"><span>' + T("Figures") + '</span><div class="seg"><button type="button" data-fd="-1" aria-label="' + T("Smaller figures") + '">−</button>' +
          '<button type="button" class="aa-v" data-fd="0" title="' + T("Back to 100% (as in the PDF)") + '">' + Math.round(figK() * 100) + '%</button><button type="button" data-fd="1" aria-label="' + T("Larger figures") + '">+</button></div></div>' +
          CFG.map(function (c) {
            return '<div class="cfg-l"><span>' + c[1] + '</span><div class="seg">' + c[2].map(function (o) {
              return '<button type="button" data-k="' + c[0] + '" data-v="' + o[0] + '" class="' + (cfg(c[0]) === o[0] ? "on" : "") + '">' + o[1] + "</button>"; }).join("") + "</div></div>";
          }).join("") +
          (IDIOMAS.length > 1 ? '<div class="cfg-l"><span>' + T("Language") + '</span><div class="seg">' + IDIOMAS.map(function (o) {
            return '<button type="button" data-idioma="' + esc(o[0]) + '" title="' + esc(o[1]) + '" aria-label="' + esc(o[1]) + '" lang="' + esc(o[0]) + '" class="' + (idiomaUI() === o[0] ? "on" : "") + '">' + esc(o[0].toUpperCase()) + "</button>"; }).join("") + "</div></div>" : "") +
          '<button type="button" class="cfg-reset">' + T("Restore defaults") + '</button>' + secaoApp() +
          (CONTA ? "" : '<div class="cfg-l cfg-app"><span>' + T("Your study data") + '</span>' + secaoDados() + '</div>');
        p.onclick = function (e) {
          e.stopPropagation();
          var b = e.target.closest("button"); if (!b) return;
          if (b.hasAttribute("data-app")) { acaoApp(b.getAttribute("data-app"), p); return; }
          if (b.hasAttribute("data-idioma")) {   /* changes the interface language: reloads to redo all the texts */
            var vi = b.getAttribute("data-idioma");
            /* choosing the document's language clears the choice, so the site keeps following the document */
            if (vi !== idiomaUI()) { LS.set("gd-idioma", vi === codIdioma(cfgSite("language", "en")) ? "" : vi); location.reload(); }
            return;
          }
          if (b.hasAttribute("data-d")) { var d = parseInt(b.getAttribute("data-d"), 10); setFs(d ? fs() + 0.06 * d : 1); }
          else if (b.hasAttribute("data-fd")) { var fd = parseInt(b.getAttribute("data-fd"), 10); setFig(fd ? figK() + 0.1 * fd : 1); }
          else if (b.hasAttribute("data-k")) setCfg(b.getAttribute("data-k"), b.getAttribute("data-v"));
          else if (b.classList.contains("cfg-reset")) { setFs(1); setFig(1); CFG.forEach(function (c) { setCfg(c[0], padrao(c)); }); }
          else if (b.hasAttribute("data-s")) { acaoDados(b.getAttribute("data-s"), p, montaCfg); return; }
          else if (b.hasAttribute("data-ajuda")) { p.hidden = true; abreAjuda(); return; }
          LS.set("gd-cfg-ts", String(Date.now())); if (window.__sincDepois) window.__sincDepois();   /* saves this device's settings to Drive */
          montaCfg(p);
        };
      }, "cfg");

      /* ---- account: sign in with Google, sync, export and import ---- */
      popup(bConta, "cfg-pop conta-pop", function montaConta(p) {
        p.innerHTML = '<div class="cfg-topo"><b>' + T("Your study data") + '</b></div>' + secaoDados();
        carregaGIS().catch(function () {});
        p.onclick = function (e) {
          e.stopPropagation();
          var b = e.target.closest("button[data-s]"); if (b) acaoDados(b.getAttribute("data-s"), p, montaConta);
        };
      }, "conta");
      pintaSinc();

      /* ---- focus mode ---- */
      function caps() { if (!capsProm) capsProm = fetch("capitulos.json").then(function (r) { if (!r.ok) throw 0; return r.json(); }); capsProm.catch(function () { capsProm = null; }); return capsProm; }
      var LIVRO_IC = '<svg ' + SVG + '><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>';
      popup(bEst, "est-pop", function montaEst(p) {
        var s2 = lerSess(), sessHtml;
        if (s2) {
          sessHtml = '<div class="est-foco on"><span class="ef-t">' + T("Focus mode on") + '</span><button type="button" class="est-sair">' + T("Leave focus mode") + '</button></div>';
        } else {
          sessHtml = '<div class="est-foco"><button type="button" class="ef-btn" data-m="0">' + LIVRO_IC + '<span><b>' + T("Start focus mode") + '</b><i>' + T("Full screen, screen kept on and toolbar hidden while scrolling") + '</i></span></button>' +
            '<p class="estudo-nota">' + T("Tip: also turn on your phone's <b>Do not disturb</b>.") + '</p></div>';
        }
        p.innerHTML = '<b>' + T("Your study") + '</b>' + sessHtml + '<div class="est-resumo"></div>';
        var sair = p.querySelector(".est-sair"); if (sair) sair.onclick = function () { saiEstudo(); p.hidden = true; };
        p.querySelectorAll("[data-m]").forEach(function (x) {
          x.onclick = function () {
            var ag = Date.now();
            LS.set("gd-estudo", JSON.stringify({ ini: ag, ult: ag }));
            if (!MQ.matches) p.hidden = true;   /* on the computer the content lives in the sidebar (hidden by focus mode) */
            telaCheia(); iniciaEstudo(true);
          };
        });
        caps().then(function (cs) {
          /* no big denominators (discouraging at the start): local target, total only as a sum */
          var f = feitos(), fe = 0, du = 0;
          Object.keys(f).forEach(function (k) { if (typeof f[k] === "number") fe++; else if (f[k] === "d") du++; });
          /* current chapter (or the last one read, outside the chapters) */
          var atual = cs.filter(function (c) { return c.f === arquivo; })[0] || cs.filter(function (c) { return c.f === mapa._ultimo; })[0];
          var pAtual = atual ? (atual.f === arquivo ? pct() : (mapa[atual.f] || {}).p || 0) : 0;
          var h = "";
          if (atual) {
            h += '<div class="est-l"><span>' + (atual.f === arquivo ? esc(atual.t) : T("Last: {aula}", { aula: esc(atual.t) })) + '</span><span>' + T("{p}% read", { p: Math.round(pAtual * 100) }) + '</span></div>' +
              '<span class="pi-b"><i style="width:' + Math.round(pAtual * 100) + '%"></i></span>';
            if (atual.ex) {
              var feCap = Object.keys(f).filter(function (k) { return k.indexOf(atual.f + "#") === 0 && typeof f[k] === "number"; }).length;
              h += '<div class="est-l"><span>' + (LIVRO ? T("Exercises in this chapter") : T("Exercises in this lecture")) + '</span><span>' + T("{feitos} of {total}", { feitos: Math.min(feCap, atual.ex), total: atual.ex }) + "</span></div>";
            }
          }
          if (fe) h += '<div class="est-l"><span>' + T("Exercises done so far") + '</span><span>' + fe + "</span></div>";
          if (du) h += '<div class="est-l"><span>' + T("Has a question") + '</span><span class="prog-duv">' + du + "</span></div>";
          h += '<div class="est-links"><button type="button" data-ir="prog">' + T("Progress") + '</button><button type="button" data-ir="pend">' + T("Pending") + '</button>' +
            '<button type="button" data-ir="duv">' + T("Questions") + (du ? " · " + du : "") + '</button></div><div class="est-lista"></div>';
          var r = p.querySelector(".est-resumo"); if (!r) return; r.innerHTML = h;
          var lista = r.querySelector(".est-lista"), aberta = "";
          function mostra(q) {
            aberta = aberta === q ? "" : q;
            r.querySelectorAll("[data-ir]").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-ir") === aberta); });
            if (!aberta) { lista.innerHTML = ""; return; }
            if (aberta === "prog") { lista.innerHTML = progressoHTML(cs); return; }
            lista.innerHTML = '<p class="busca-dica">' + T("Loading…") + '</p>';
            carregaRes().then(function (res) {
              fz = feitos();
              var its = res.filter(function (it) { return it.tp === "exerciseT" && (aberta === "duv" ? fz[it.f + "#" + it.id] === "d" : !ehFeito(fz[it.f + "#" + it.id])); });
              if (aberta === "pend") { var aqui = its.filter(function (it) { return it.f === arquivo; }); if (aqui.length) its = aqui.concat(its.filter(function (it) { return it.f !== arquivo; })); }
              lista._itens = its;
              lista.innerHTML = its.length ? (aberta === "pend" && its.length > 40 ? '<p class="busca-dica">' + (LIVRO ? T("{n} pending exercises. Those in this chapter come first.", { n: its.length }) : T("{n} pending exercises. Those in this lecture come first.", { n: its.length })) + "</p>" : "") + its.slice(0, 80).map(linhaRes).join("")
                : '<p class="busca-dica">' + (aberta === "duv" ? T("No exercise marked as question.") : T("No pending exercises.")) + "</p>";
            }, function () { lista.innerHTML = '<p class="busca-dica">' + T("Could not load. Check your connection.") + '</p>'; });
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
      /* preview in the sidebar (computer): definition, theorem, equation… with "Back" to the previous view */
      LADO.previa = function (v, a) {
        var e0 = estLado(), d = a ? a[0] : e0.previa;
        if (!d || typeof d.href !== "string" || d.href.indexOf("#") < 0) { rendeLado("sumario"); return; }
        var antes = e0.antes && e0.antes !== "previa" && LADO.hasOwnProperty(e0.antes) ? e0.antes : "";
        var cx = el("div", "lado-previa", '<div class="lp-topo">' + (antes ? '<button type="button" class="lp-volta">' + T("← Back") + '</button>' : "<span></span>") +
          '<a class="previa-ir" href="">' + T("Go to ↗") + '</a></div><b class="lp-rot"></b><div class="previa-corpo lp-corpo"><p class="busca-dica">' + T("Loading…") + '</p></div>');
        cx.querySelector(".previa-ir").setAttribute("href", d.href); cx.querySelector(".lp-rot").textContent = d.rot || "";
        if (antes) cx.querySelector(".lp-volta").onclick = function () { rendeLado(antes, null, true); };
        v.appendChild(cx);
        var i = d.href.indexOf("#"), arq = d.href.slice(0, i), id = decodeURIComponent(d.href.slice(i + 1));
        pegaPagina(arq && arq !== arquivo ? arq : "").then(function (doc) {
          var alvo = doc.getElementById(id), c = cx.querySelector(".lp-corpo");
          if (!alvo) { c.innerHTML = '<p class="busca-dica">' + T("Could not find this passage.") + '</p>'; return; }
          c.innerHTML = ""; c.appendChild(clonaPrevia(alvo));
          if (c.querySelector(".ltx_title_theorem")) cx.querySelector(".lp-rot").hidden = true;   /* the theorem already has its own title */
        }, function () { cx.querySelector(".lp-corpo").innerHTML = '<p class="busca-dica">' + T("Could not load. Check your connection.") + '</p>'; });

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
      /* phone: the button whose popover is open is highlighted */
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
      /* first sidebar view: the last one used (contents or bookmarks) */
      var kIni = LS.get("gd-lado") || "sumario";
      if (!LADO.hasOwnProperty(kIni)) kIni = "sumario";
      root.setAttribute("data-lado", kIni);
      window.__rendeIni = function () { rendeLado(kIni, null, true); };   /* at the end of iniciar(): after the contents scroll to the current lecture */
    }

    /* ===== table of contents ===== */
    document.querySelectorAll("details.sumario").forEach(function (d) {
      if (wide) d.open = true;
      /* computer: the contents are the sidebar and stay open, also when the window was narrow at load
         or became wide later (resize, zoom); a closed <details> hides its list in Chrome even with display:block */
      var mqTOC = matchMedia("(min-width: 64rem)"), abreTOC = function () { if (mqTOC.matches && !d.open) d.open = true; };
      mqTOC.addEventListener && mqTOC.addEventListener("change", abreTOC);
      d.addEventListener("toggle", abreTOC);
      /* phone: the contents open with the book's header (on the computer it is already at the top of the sidebar) */
      var toc = d.querySelector(".ltx_TOC");
      if (toc && !toc.querySelector(".toc-cab")) toc.insertBefore(el("a", "toc-cab", "<b>" + esc(cfgSite("title", "")) + "</b><span>" + esc(cfgSite("author", "")) + "</span>" + (cfgSite("sidebar_line", "") ? "<span>" + esc(cfgSite("sidebar_line", "")) + "</span>" : "")), toc.firstChild).href = "./";
      d.addEventListener("click", function (e) {
        if (!wide && e.target.closest('a[href^="#"]')) d.open = false;
      });
      /* Esc closes the contents only on the phone (on the computer it is the fixed sidebar) */
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !matchMedia("(min-width: 64rem)").matches) d.open = false; });
      document.addEventListener("click", function (e) { if (d.open && !matchMedia("(min-width: 64rem)").matches && !d.contains(e.target)) d.open = false; });
      d.addEventListener("toggle", function () { if (d.open && !matchMedia("(min-width: 64rem)").matches) { document.querySelectorAll(".busca:not(.embutida):not(.ajuda)").forEach(function (x) { if (x._fechar) x._fechar(); }); document.querySelectorAll(".pop").forEach(function (q) { q.hidden = true; }); } });
      /* arrows to expand and collapse parts and lectures without leaving the page; the state holds for the whole tab */
      var abertos = obj(J(SSget("gd-toc"), {}));
      d.querySelectorAll("li.ltx_tocentry_part, li.ltx_tocentry_chapter").forEach(function (li) {
        var ol = li.querySelector(":scope > ol"); if (!ol || !ol.children.length) return;
        var lk = li.querySelector(":scope > a"), k = lk ? lk.getAttribute("href") : arquivo;
        var aberto = typeof abertos[k] === "boolean" ? abertos[k] : !!li.querySelector(".ltx_ref_self");
        var bt = el("button", "toc-seta", '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>');
        bt.type = "button"; li.classList.add("tem-filhos"); li.classList.toggle("fechado", !aberto);
        function pinta() { var ab = !li.classList.contains("fechado"); bt.setAttribute("aria-expanded", ab); var nomeLi = li.firstElementChild ? li.firstElementChild.textContent.replace(/\s+/g, " ").trim() : ""; bt.setAttribute("aria-label", ab ? T("Collapse {item}", { item: nomeLi }) : T("Expand {item}", { item: nomeLi })); }
        bt.addEventListener("click", function (e) {
          e.preventDefault(); e.stopPropagation();
          li.classList.toggle("fechado"); var ab = !li.classList.contains("fechado");
          var o = obj(J(SSget("gd-toc"), {})); o[k] = ab; SSset("gd-toc", JSON.stringify(o)); pinta();
        });
        li.insertBefore(bt, li.firstChild); pinta();
      });
      var cur = d.querySelector("span.ltx_ref_self");
      if (cur && wide) cur.scrollIntoView({ block: "nearest" });   /* only scrolls the sidebar if the current lecture is out of view */
    });

    /* ===== shortcuts ===== */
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

    /* ===== the environment/section title is the link itself; bookmark next to it ===== */
    function copiaLink(id) {
      var url = location.href.split("#")[0] + "#" + id;
      function ok() { toast(T("Link copied")); }
      try { history.replaceState(history.state, "", "#" + id); } catch (x) {}
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(ok, function () { prompt(T("Copy the link:"), url); });
      else { var t = el("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (x) { prompt(T("Copy the link:"), url); } t.remove(); }
    }
    document.querySelectorAll(".ltx_page_content .ltx_theorem[id]:not(.ltx_theorem_dicaT):not(.ltx_theorem_respostaT), .ltx_page_content section[id] > h2, .ltx_page_content section[id] > h3").forEach(function (alvo) {
      var teo = alvo.matches(".ltx_theorem"), cont = teo ? alvo : alvo.parentNode;
      var id = cont.id; if (!id) return;
      var alvoB = teo ? (alvo.querySelector(".ltx_title_theorem") || alvo) : alvo;
      /* the link wraps the label ("Definition 3.1", "3.2 Curvature…"); if the title already contains a link, just the number */
      var lk = el("a", "tit-link"); lk.href = "#" + id; lk.title = T("Copy link to here");
      lk.addEventListener("click", function (e) { e.preventDefault(); copiaLink(id); });
      var tag = alvoB.querySelector(".ltx_tag");
      if (!teo && !alvoB.querySelector("a")) { while (alvoB.firstChild) lk.appendChild(alvoB.firstChild); alvoB.appendChild(lk); }
      else if (tag && !tag.querySelector("a")) { tag.parentNode.insertBefore(lk, tag); lk.appendChild(tag); }
      var rotuloM = alvoB.textContent.replace(/\s+/g, " ").replace(/\.\s*$/, "").trim();
      var mk = el("button", "link-btn mk-btn" + (temMarc(arquivo, id) ? " on" : ""), MARC);
      mk.type = "button"; mk.setAttribute("data-mk", id); mk.title = T("Bookmark to come back later"); mk.setAttribute("aria-label", T("Bookmark"));
      mk.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        var novo = alternaMarc(arquivo, id, rotuloM, titulo);
        mk.classList.toggle("on", novo); toast(novo ? T("Bookmark added") : T("Bookmark removed"));
      });
      if (teo) { alvoB.appendChild(mk); return; }
      /* bookmark attached to the title's last word: never drops alone to the next line */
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

    /* ===== reference previews (theorems, equations, bibliography) ===== */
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
    /* \defsymbol leaves an empty anchor: the preview shows the definition around it (or just before it) */
    function alvoNot(a) {
      if (!a || !a.classList || !a.classList.contains("az-not")) return a;
      var p = a.previousElementSibling; while (p && p.classList.contains("az-not")) p = p.previousElementSibling;
      return a.closest(".ltx_theorem") || (p && p.matches(".ltx_theorem") ? p : null) || a.closest(".ltx_para") || p || a;
    }
    function clonaPrevia(alvo) {
      alvo = alvoNot(alvo);
      var clone = alvo.cloneNode(true);
      clone.removeAttribute("id");   /* the element itself too: otherwise "Go to" found the copy in the sidebar instead of the original */
      clone.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
      clone.querySelectorAll(".tit-acoes, .link-btn, .feito-grp, .feito-btn, .dicas-bar, .ltx_theorem_dicaT, .ltx_theorem_respostaT").forEach(function (n) { n.remove(); });
      return clone;
    }
    window.__clonaPrevia = clonaPrevia; window.__pegaPagina = pegaPagina;
    function mostraPrevia(alvo, href, rotulo, voltar) {
      fechaPrevia(); limpaSel();
      /* computer: the preview opens in the sidebar, with "Back" to what it showed before */
      if (window.__lado && window.__lado.ok()) { window.__lado.previa({ href: href, rot: rotulo }); return; }
      var clone = clonaPrevia(alvo);
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", (voltar ? '<button type="button" class="previa-volta" aria-label="' + T("Back") + '">←</button>' : '') + '<span class="previa-rot"></span><a class="previa-ir" href="' + esc(href) + '">' + T("Go to ↗") + '</a><button type="button" class="previa-x" aria-label="' + T("Close") + '">×</button>');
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
        var alvo = alvoNot(doc.getElementById(id));
        if (!alvo || !alvo.matches(".ltx_theorem, .ltx_para, table.ltx_equation, table.ltx_equationgroup, li.ltx_bibitem, figure.ltx_figure, figure.ltx_table, .ltx_listing, .ltx_proof")) { irPara_(href); return; }
        /* figures and tables: the title is "Figure 2.1" (from the caption), not just the number of the link */
        var tit = alvo.querySelector(".ltx_title_theorem") || (alvo.matches("figure") ? alvo.querySelector(".ltx_tag_figure, .ltx_tag_table") : null);
        mostraPrevia(alvo, href, tit ? tit.textContent.replace(/\s+/g, " ").replace(/[:.]\s*$/, "").trim() : (alvo.matches("li") ? T("Reference") : rotulo));
      }, function () { irPara_(href); });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") fechaPrevia(); });

    /* opens a result (definition, theorem…) in a box, without leaving the spot */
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
        j.forEach(function (x) { x.nk = norm(x.k); }); idxDados = j; return j; }, function () { idxProm = null; idxDados = idxDados || []; return idxDados; });
      return idxProm;
    }
    var fz = {};
    function linhaRes(it) {
      if (it.tp === "symbol")   /* a symbol: the formula, its meaning and where it is introduced (s is MathML made by the build) */
        return '<button type="button" class="lista-item li-sim" data-k="' + esc(it.f + "#" + it.id) + '"><span class="li-s">' + (it.s || "") + '</span>' +
          '<span class="li-sm"><span class="li-m">' + esc(it.x) + '</span><span class="li-c">' + esc(it.c || "") + '</span></span></button>';
      return '<button type="button" class="lista-item" data-k="' + esc(it.f + "#" + it.id) + '"><span class="li-r">' + (ehFeito(fz[it.f + "#" + it.id]) ? "✓ " : fz[it.f + "#" + it.id] === "d" ? "? " : "") + esc(it.r) + (it.n ? ' <span class="li-n">· ' + esc(it.n) + "</span>" : "") +
        '</span><span class="li-x">' + esc(it.x.slice(0, 120)) + "…</span></button>";
    }
    function mostraLista(tit, itens, q) {
      fechaPrevia(); limpaSel();
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", '<span class="previa-rot"></span><button type="button" class="previa-x" aria-label="' + T("Close") + '">×</button>');
      topo.querySelector(".previa-rot").textContent = tit;
      var corpo = el("div", "previa-corpo");
      if (itens.length) corpo.innerHTML = itens.map(linhaRes).join("");
      else corpo.innerHTML = '<p class="busca-dica">' + T("No definition or result with that name.") + '</p><button type="button" class="lista-busca">' + T("Search for “{q}” in the text", { q: esc(q || "") }) + '</button>';
      p.appendChild(topo); p.appendChild(corpo); document.body.appendChild(fundo); document.body.appendChild(p);
      fundo.onclick = fechaPrevia; topo.querySelector(".previa-x").onclick = fechaPrevia;
      corpo.addEventListener("click", function (e) {
        var b = e.target.closest(".lista-item");
        if (b) { var it = itens.find(function (x) { return x.f + "#" + x.id === b.getAttribute("data-k"); }); abrirResultado(it, function () { mostraLista(tit, itens, q); }); }
        if (e.target.closest(".lista-busca")) { fechaPrevia(); abrirBusca(q); }
      });
    }

    /* selected word -> definition / result with that name */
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
            achados.push([5 + (tw.length === sw.length ? 2 : 0), { f: h[0], id: h[1], r: rf[1], n: e.k, x: T("Index: {termo}", { termo: e.k }), tp: "idx", nk: [] }]);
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
      }, function () { toast(T("Only available when the site is online")); });
    }
    var bar = null, barT, rgSel = null;
    /* near the selection, away from the native menu area (above) and Chrome's search panel (bottom) */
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
        bar = el("div", "sel-bar", (def ? '<button type="button" data-a="def" title="' + T("Look it up in the book") + '">' + T("Search") + '</button>' : "") +
          '<span class="sw"><button type="button" data-a="g" data-c="amarelo" class="c-amarelo" aria-label="' + T("Highlight in yellow") + '"></button>' +
          '<button type="button" data-a="g" data-c="verde" class="c-verde" aria-label="' + T("Highlight in green") + '"></button>' +
          '<button type="button" data-a="g" data-c="rosa" class="c-rosa" aria-label="' + T("Highlight in pink") + '"></button></span>' +
          '<button type="button" data-a="nota">' + T("Note") + '</button>');
        bar.addEventListener("mousedown", function (e) { e.preventDefault(); });
        bar.addEventListener("click", function (e) {
          var b = e.target.closest("button"); if (!b) return;
          var ac = b.getAttribute("data-a"), rg = rgSel, q = t;
          tiraChip(); limpaSel();
          if (ac === "def") procuraTermo(q);
          else if (ac === "g") { if (criaGrifo(rg, b.getAttribute("data-c"))) toast(T("Highlighted")); }
          else if (ac === "nota") { var g = criaGrifo(rg, "amarelo"); if (g) abrirGrifo(g, true); }
        });
        document.body.appendChild(bar);
        posBar();
      }, 350);
    });

    /* ===== suggest a correction: goes to the author's Google Form, without leaving the page ===== */
    var FORMC = cfgSite("correction_form", null) || {}, FORM = FORMC.url || "", CAMPOS = FORMC.fields || {};   /* no url: no button */
    function localDe(rg) {
      var n = rg && rg.commonAncestorContainer; n = n && (n.nodeType === 1 ? n : n.parentNode);
      var teo = n && n.closest(".ltx_theorem[id]"), sec = n && n.closest("section[id]"), alvo = teo || sec || n && n.closest("[id]");
      var rot = teo ? (teo.querySelector(".ltx_title_theorem") || teo).textContent : sec ? (sec.querySelector("h1, h2, h3") || sec).textContent : "";
      rot = rot.replace(/\s+/g, " ").replace(/\.\s*$/, "").trim().slice(0, 120);
      var url = location.href.split("#")[0] + (alvo && alvo.id ? "#" + alvo.id : "");
      return { txt: titulo + (rot ? " · " + rot : ""), url: url };
    }
    function enviaCorr(d) {
      var corpo = new URLSearchParams(); corpo.append(CAMPOS.excerpt, d.trecho); corpo.append(CAMPOS.location, d.local); corpo.append(CAMPOS.suggestion, d.sug); corpo.append(CAMPOS.contact, d.contato);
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
      if (env.length >= 5) { toast(T("Too many suggestions in a short time. Try again later.")); return; }
      var loc = localDe(rg);
      var fundo = el("div", "dlg-fundo"), cx = el("form", "dlg dlg-corr"); cx.setAttribute("role", "dialog"); cx.setAttribute("aria-modal", "true"); cx.noValidate = true;
      cx.innerHTML = '<b>' + T("Suggest a correction") + '</b><blockquote class="corr-trecho"></blockquote><p class="corr-loc"></p>' +
        '<label>' + T("What is wrong? How should it read?") + '<textarea rows="4" maxlength="2000" required></textarea></label>' +
        '<label>' + T("Your name or email <i>(optional, so I can reply)</i>") + '<input type="text" maxlength="200" autocomplete="email"></label>' +
        '<input type="text" class="corr-isca" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<p class="corr-erro" hidden></p><button type="submit" class="cfg-acao">' + T("Send") + '</button><button type="button" class="cfg-acao sec corr-x">' + T("Cancel") + '</button>';
      cx.querySelector(".corr-trecho").textContent = t.length > 300 ? t.slice(0, 300) + "…" : t;
      if (!t) cx.querySelector(".corr-trecho").hidden = true;
      cx.querySelector(".corr-loc").textContent = loc.txt;
      var ta = cx.querySelector("textarea"), ct = cx.querySelector("input[autocomplete=email]"), err = cx.querySelector(".corr-erro");
      ta.addEventListener("input", function () { err.hidden = true; });
      function fecha() { fundo.remove(); cx.remove(); document.removeEventListener("keydown", esc2); }
      function esc2(e) { if (e.key === "Escape") fecha(); }
      fundo.onclick = fecha; cx.querySelector(".corr-x").onclick = fecha; document.addEventListener("keydown", esc2);
      cx.onsubmit = function (e) {
        e.preventDefault();
        var sug = ta.value.trim();
        if (sug.length < 8 || sug.split(/\s+/).length < 2) { err.textContent = T("Please describe the problem in at least a few words."); err.hidden = false; ta.focus(); return; }
        fecha();
        if (cx.querySelector(".corr-isca").value) { toast(T("Thank you! Suggestion sent.")); return; }   /* bot: discard */
        env.push(Date.now()); LS.set("gd-corr", JSON.stringify(env));
        var d = { trecho: t.slice(0, 1500), local: loc.txt + " — " + loc.url, sug: sug.replace(/\s*\n+\s*/g, " / "), contato: ct.value.trim() };   /* short text fields: no line breaks */
        if (!navigator.onLine) { var f = filaCorr(); f.push(d); LS.set("gd-corr-fila", JSON.stringify(f.slice(-10))); toast(T("No internet: it will be sent once you are online.")); return; }
        enviaCorr(d).then(function () { toast(T("Thank you! Suggestion sent.")); }, function () { var f = filaCorr(); f.push(d); LS.set("gd-corr-fila", JSON.stringify(f.slice(-10))); toast(T("Could not send now; will try again later.")); });
      };
      document.body.appendChild(fundo); document.body.appendChild(cx); ta.focus();
    }

    /* end of each chapter: a quiet line to report an error anywhere in it */
    if (FORM && document.querySelector(".ltx_page_content section.ltx_chapter, .ltx_page_content section.ltx_appendix")) {
      var fimR = el("p", "rep-aula", (LIVRO ? T("Found an error in this chapter?") : T("Found an error in this lecture?")) + ' <button type="button">' + T("Report") + '</button>');
      fimR.querySelector("button").onclick = function () { sugerirCorrecao("", null); };
      document.querySelector(".ltx_page_content").appendChild(fimR);
    }

    /* lecture summary: definitions and results of this lecture, closed at the end (site only;
       "lecture_summary": false in site.json turns it off, \nosummary in one lecture turns it off there) */
    (function () {
      var pc = document.querySelector(".ltx_page_content");
      if (AZ.lecture_summary === false || !pc || !pc.querySelector("section.ltx_chapter") || pc.querySelector(".sem-resumo")) return;
      var grupos = [[T("Definitions"), /^definition/], [T("Results"), /^(theor|prop|lem|cor)/]], html = "", cont = [];
      var ths = [].filter.call(pc.querySelectorAll(".ltx_theorem[id]"), function (t) { return !t.parentNode.closest(".ltx_theorem"); });
      grupos.forEach(function (g, k) {
        var it = ths.filter(function (t) { var m = t.className.match(/ltx_theorem_(\w+?)T\b/); return m && g[1].test(m[1]); });
        if (!it.length) return;
        cont.push(k ? (it.length === 1 ? T("1 result") : T("{n} results", { n: it.length })) : (it.length === 1 ? T("1 definition") : T("{n} definitions", { n: it.length })));
        html += "<h4>" + g[0] + "</h4><ul>" + it.map(function (t) {
          var ti = t.querySelector(".ltx_title"), s = ti ? ti.textContent.replace(/\s+/g, " ").trim().replace(/[.:]\s*$/, "") : "";
          var m = s.match(/^(\S+\s+[\dA-Z.]*\d)\s*(?:\((.*)\)|(.*))$/), num = m ? m[1] : s, nome = m ? (m[2] || m[3] || "").trim() : "";
          return '<li><a class="ltx_ref" href="#' + t.id + '"><b>' + esc(num) + "</b>" + (nome ? " " + esc(nome) : "") + "</a></li>";
        }).join("") + "</ul>";
      });
      if (!html) return;
      var d = el("details", "resumo-aula", "<summary><span class=\"ra-t\">" + (LIVRO ? T("Chapter summary") : T("Lecture summary")) + "</span><span class=\"ra-c\">" + cont.join(" · ") + "</span></summary><div class=\"ra-l\">" + html + "</div>");
      var rep = pc.querySelector(".rep-aula");
      if (rep) pc.insertBefore(d, rep); else pc.appendChild(d);
    })();

    /* hold a formula (or right-click it) to copy its LaTeX ("copy_latex": false in site.json turns it off) */
    if (AZ.copy_latex !== false) (function () {
      var menu = null, timer = 0, x0 = 0, y0 = 0, ultimo = 0;
      function limpa(t) { return (t || "").replace(/^\s*\\displaystyle\s*/, "").replace(/([^\\])%\s+/g, "$1").trim(); }
      function texDe(m) {
        var tb = m.closest("table.ltx_equationgroup, table.ltx_eqn_table");
        if (tb && tb.querySelectorAll("math").length > 1) {
          var alinha = false;
          var linhas = [].map.call(tb.querySelectorAll("tr"), function (tr) {
            var c = [].map.call(tr.querySelectorAll("td math"), function (x) { return limpa(x.getAttribute("alttext")); });
            if (c.length > 1) alinha = true;
            return c.join(" & ");
          }).filter(Boolean);
          var amb = alinha ? "aligned" : "gathered";
          return "\\begin{" + amb + "}\n" + linhas.join(" \\\\\n") + "\n\\end{" + amb + "}";
        }
        return limpa(m.getAttribute("alttext"));
      }
      function fecha() { if (menu) { menu.remove(); menu = null; } }
      function copia(t) {
        var ok = function () { toast(T("LaTeX copied")); };
        if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t).then(ok, function () { prompt(T("Copy the LaTeX:"), t); }); return; }
        var ta = el("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); ok(); } catch (e) { prompt(T("Copy the LaTeX:"), t); } ta.remove();
      }
      function abre(m, x, y) {
        fecha(); ultimo = Date.now();
        var t = texDe(m); if (!t) return;
        menu = el("div", "tex-menu", '<button type="button">' + T("Copy LaTeX") + "</button>");
        menu.querySelector("button").onclick = function () { fecha(); copia(t); };
        document.body.appendChild(menu);
        var w = menu.offsetWidth, h = menu.offsetHeight;
        menu.style.left = Math.max(8, Math.min(x - w / 2, innerWidth - w - 8)) + "px";
        menu.style.top = (y - h - 14 > 8 ? y - h - 14 : y + 18) + "px";
        menu.querySelector("button").focus({ preventScroll: true });
      }
      function formula(e) { var m = e.target.closest && e.target.closest("math"); return m && m.closest(".ltx_page_content, .previa, .lado-previa") ? m : null; }
      document.addEventListener("contextmenu", function (e) {
        var m = formula(e); if (!m) return;
        var sel = getSelection(); if (sel && sel.toString().trim() && !sel.containsNode(m, true)) return;
        e.preventDefault(); if (Date.now() - ultimo > 600) abre(m, e.clientX, e.clientY);
      });
      document.addEventListener("touchstart", function (e) {
        clearTimeout(timer); var m = formula(e); if (!m || e.touches.length > 1) return;
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
        timer = setTimeout(function () { abre(m, x0, y0); }, 550);
      }, { passive: true });
      document.addEventListener("touchmove", function (e) { if (Math.abs(e.touches[0].clientX - x0) + Math.abs(e.touches[0].clientY - y0) > 10) clearTimeout(timer); }, { passive: true });
      document.addEventListener("touchend", function () { clearTimeout(timer); }, { passive: true });
      document.addEventListener("pointerdown", function (e) { if (menu && !menu.contains(e.target) && Date.now() - ultimo > 600) fecha(); });
      addEventListener("scroll", function () { if (menu && Date.now() - ultimo > 600) fecha(); }, { passive: true });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") fecha(); });
    })();

    /* code blocks (verbatim) get a "Copy" button in the corner ("copy_code": false in site.json turns it off) */
    if (AZ.copy_code !== false) document.querySelectorAll(".ltx_page_content pre.ltx_verbatim").forEach(function (pre) {
      var caixa = el("div", "cod-caixa"); pre.parentNode.insertBefore(caixa, pre); caixa.appendChild(pre);
      var b = el("button", "cod-copia", T("Copy")); b.type = "button"; b.setAttribute("aria-label", T("Copy the code"));
      var tm;
      b.onclick = function () {
        var t = pre.textContent.replace(/\n+$/, "");
        var ok = function () { b.textContent = T("Copied"); b.classList.add("ok"); clearTimeout(tm);
          tm = setTimeout(function () { b.textContent = T("Copy"); b.classList.remove("ok"); }, 1600); };
        if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t).then(ok, function () { prompt(T("Copy the code:"), t); }); return; }
        var ta = el("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); ok(); } catch (e) { prompt(T("Copy the code:"), t); } ta.remove();
      };
      caixa.appendChild(b);
    });

    /* ===== highlights and notes ===== */
    function grifos() { var g = obj(J(LS.get("gd-grifos"), {})); Object.keys(g).forEach(function (f) { if (!Array.isArray(g[f])) delete g[f]; }); return g; }
    function salvaGrifos(o) { LS.set("gd-grifos", JSON.stringify(o)); }
    function criaGrifo(rg, cor) {
      var base = rg.commonAncestorContainer; base = base.nodeType === 1 ? base : base.parentNode;
      var cont = base.closest && base.closest("[id]");
      if (!cont || !cont.closest(".ltx_page_content")) { toast(T("Select within a single section")); return null; }
      var pre = document.createRange(); pre.selectNodeContents(cont); pre.setEnd(rg.startContainer, rg.startOffset);
      var txt = rg.toString();
      var g = { id: cont.id, o: pre.toString().length, n: txt.length, t: txt.slice(0, 300), c: cor, nota: "", ts: Date.now(), ch: titulo.slice(0, 300) };
      var all = grifos(); (all[arquivo] = all[arquivo] || []).push(g); salvaGrifos(all); renderGrifos(); return g;
    }
    function aplicaGrifo(g) {
      if (!g || typeof g.t !== "string" || !num(g.o) || !num(g.n)) return;
      var cor = CORES[g.c] === 1 ? g.c : "amarelo";
      var cont = document.getElementById(g.id), full = cont ? cont.textContent : "", o = g.o;
      var ok = cont && (g.n <= 300 ? full.substr(o, g.n) === g.t : full.substr(o, 300) === g.t);
      if (!ok) {
        var i = cont ? full.indexOf(g.t) : -1;
        /* the text was edited and the paragraph number changed: search for the passage in the whole chapter */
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
      if (g.nota && ultimo) ultimo.setAttribute("data-nota", "1");   /* the ✎ only at the end of the passage, not on every piece */
    }
    function renderGrifos() {
      document.querySelectorAll("mark.grifo").forEach(function (m) { var p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); });
      document.querySelectorAll("math.grifo-m").forEach(function (m) { m.classList.remove("grifo-m", "g-amarelo", "g-verde", "g-rosa"); m.removeAttribute("data-gid"); });
      var lg = grifos()[arquivo];
      (Array.isArray(lg) ? lg : []).forEach(function (g) { try { aplicaGrifo(g); } catch (e) {} });  /* one bad highlight doesn't break the others */
    }
    function abrirGrifo(g, foco) {
      fechaPrevia(); limpaSel();
      var fundo = el("div", "previa-fundo"), p = el("div", "previa");
      var topo = el("div", "previa-topo", '<span class="previa-rot">' + T("Highlight") + '</span><button type="button" class="previa-x" aria-label="' + T("Close") + '">×</button>');
      var corpo = el("div", "previa-corpo grifo-ed",
        '<blockquote class="g-cit"></blockquote><div class="g-cores"><button type="button" data-c="amarelo" class="c-amarelo"></button><button type="button" data-c="verde" class="c-verde"></button><button type="button" data-c="rosa" class="c-rosa"></button></div>' +
        '<textarea class="g-nota" rows="4" maxlength="5000" placeholder="' + T("Write a note…") + '"></textarea><div class="g-acoes"><button type="button" class="g-rem">' + T("Remove highlight") + '</button><button type="button" class="g-ok">' + T("Save") + '</button></div>' +
        (FORM ? '<p class="g-rep">' + T("Found an error here?") + ' <button type="button" class="g-rep-b">' + T("Report") + '</button></p>' : ""));
      corpo.querySelector(".g-cit").textContent = g.t + (g.n > 300 ? "…" : "");
      var ta = corpo.querySelector(".g-nota"); ta.value = g.nota || "";
      p.appendChild(topo); p.appendChild(corpo); document.body.appendChild(fundo); document.body.appendChild(p);
      /* computer: a card next to the highlighted passage, without dimming the page */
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
      function sai() { guarda({ nota: ta.value.trim().slice(0, 5000) }); fechaPrevia(); }   /* 5000: the limit of sync (VALIDA) */
      corpo.querySelector(".g-cores").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { guarda({ c: b.getAttribute("data-c") }); marcaCor(); } });
      corpo.querySelector(".g-ok").onclick = function () { sai(); toast(T("Saved")); };
      corpo.querySelector(".g-rem").onclick = function () {
        var all = grifos(); all[arquivo] = (all[arquivo] || []).filter(function (x) { return x.ts !== g.ts; }); salvaGrifos(all); renderGrifos(); fechaPrevia(); toast(T("Highlight removed"));
      };
      fundo.onclick = sai; topo.querySelector(".previa-x").onclick = sai;
      var rb = corpo.querySelector(".g-rep-b");
      if (rb) rb.onclick = function () {
        var mk = document.querySelector('mark[data-gid="' + g.ts + '"], math[data-gid="' + g.ts + '"]') || document.getElementById(g.id);
        /* a note opened only to report: do not leave an empty highlight behind */
        if (foco && !ta.value.trim()) { var all = grifos(); all[arquivo] = (all[arquivo] || []).filter(function (x) { return x.ts !== g.ts; }); salvaGrifos(all); renderGrifos(); fechaPrevia(); }
        else sai();
        sugerirCorrecao(g.t, { commonAncestorContainer: mk && mk.isConnected ? mk : document.getElementById(g.id) });
      };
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

    /* ===== completed exercises ===== */
    function feitos() { return obj(J(LS.get("gd-feitos"), {})); }
    /* value: number = done (date); "d" = question */
    function ehFeito(v) { return typeof v === "number"; }
    var PINTA_EX = [];
    document.querySelectorAll(".ltx_page_content .ltx_theorem_exerciseT[id]").forEach(function (ex) {
      var k = arquivo + "#" + ex.id;
      var g = el("span", "feito-grp"), bf = el("button", "feito-btn"), bd = el("button", "feito-btn duvida-btn");
      bf.type = bd.type = "button"; bf.setAttribute("aria-label", T("Mark exercise as done")); bd.setAttribute("aria-label", T("Mark exercise as question"));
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
        toast(novo === null ? T("Mark removed") : alvo === "f" ? T("Exercise done ✓") : T("Marked as question"));
      }
      bf.addEventListener("click", function (e) { alterna("f", e); });
      bd.addEventListener("click", function (e) { alterna("d", e); });
      pinta(); PINTA_EX.push(pinta);
      (ex.querySelector(".ltx_title_theorem") || ex).appendChild(g);
    });
    /* the same book open in another tab: highlights, bookmarks and exercises follow it */
    addEventListener("storage", function (e) {
      if (!e.key || !/-(grifos|marc|feitos)$/.test(e.key) || e.key.indexOf(PFX) !== 0) return;
      renderGrifos(); PINTA_EX.forEach(function (f) { f(); });
      pintaMarcas();
    });


    /* ===== focus mode: full screen, screen kept on and a toolbar that hides on scroll, no timer.
       The session ends on leaving or after OCIOSO idle (also if the page was closed); then it shows the duration.
       A site can't silence system notifications: we just remind the reader. ===== */
    var sess = null, tSess, focoAntes = false, OCIOSO = 15 * 60000, ultGrava = 0;
    function lerSess() {
      var x = J(LS.get("gd-estudo"), null);
      if (!x || !num(x.ini)) return null;
      if (!num(x.ult)) x.ult = x.ini;   /* sessions in the old format (with a timer) */
      return x;
    }
    function duracao(x) { var m = Math.round((x.ult - x.ini) / 60000); return m < 1 ? T("less than 1 min") : T("{n} min", { n: m }); }
    function telaCheia() { var d = document.documentElement; try { if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen({ navigationUI: "hide" }).catch(function () {}); } catch (e) {} }
    function pedeWL() { try { if (navigator.wakeLock && !wl) navigator.wakeLock.request("screen").then(function (x) { wl = x; x.addEventListener("release", function () { wl = null; }); }, function () {}); } catch (e) {} }
    function atividade() {
      if (!sess) return;
      var ag = Date.now(); sess.ult = ag;
      if (ag - ultGrava > 30000) { ultGrava = ag; LS.set("gd-estudo", JSON.stringify(sess)); }
    }
    function iniciaEstudo(mostra) {
      sess = lerSess(); if (!sess) return;
      if (Date.now() - sess.ult > OCIOSO) { var velha = sess; encerra(); toast(T("Previous focus session: {duracao}", { duracao: duracao(velha) })); return; }
      focoAntes = root.classList.contains("foco");
      root.classList.add("estudo"); if (wide) root.classList.add("foco");
      pedeWL(); atividade();
      /* floating button on the right edge (the same icon as focus mode):
         shows fully at start and tucks into the edge; one tap brings it back, another shows "Leave" */
      var LIVRO = '<svg ' + SVG + '><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/></svg>';
      var aba = document.querySelector(".estudo-aba") || document.body.appendChild(el("div", "estudo-aba recolhida",
        '<div class="ea-painel"><span class="ea-t">' + T("Focus mode") + '</span><button type="button" class="ea-sair">' + T("Leave") + '</button></div>' +
        '<button type="button" class="ea-btn" aria-label="' + T("Study mode: leave") + '">' + LIVRO + '</button>'));
      var tFecha;
      function recolheDepois(ms) { clearTimeout(tFecha); tFecha = setTimeout(function () { aba.classList.remove("aberta"); aba.classList.add("recolhida"); }, ms); }
      aba.querySelector(".ea-btn").onclick = function () {
        if (aba.classList.contains("recolhida") && !matchMedia("(min-width: 64rem)").matches) aba.classList.remove("recolhida");
        else aba.classList.toggle("aberta");   /* on the computer the button is already fully shown: one click shows "Leave" */
        recolheDepois(4000);
      };
      aba.querySelector(".ea-sair").onclick = saiEstudo;
      if (mostra) { setTimeout(function () { aba.classList.remove("recolhida"); }, 60); recolheDepois(3000); }
      clearTimeout(tSess);
      (function vigia() {
        if (!sess) return;
        if (Date.now() - sess.ult > OCIOSO) { var x = sess; encerra(); toast(T("Focus mode ended due to inactivity: {duracao}", { duracao: duracao(x) })); return; }
        tSess = setTimeout(vigia, 60000);
        LIMPA.push(function () { clearTimeout(tSess); });
      })();
    }
    function encerra() {
      LS.set("gd-estudo", "null"); sess = null; clearTimeout(tSess);
      root.classList.remove("estudo", "nav-oculta"); if (!focoAntes) root.classList.remove("foco");
      if (window.__lado && window.__lado.ok() && window.__lado.rende) window.__lado.rende();   /* redraws the sidebar that was hidden */
      var p = document.querySelector(".estudo-aba"); if (p) p.remove();
      try { if (wl) wl.release(); } catch (e) {}
      try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    }
    function saiEstudo() {
      if (!sess) { encerra(); return; }
      sess.ult = Date.now(); var x = sess; encerra(); toast(T("Focus mode: {duracao}", { duracao: duracao(x) }));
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
    /* the session continues across chapter changes; full screen returns on the first tap (the browser requires a gesture) */
    if (lerSess()) {
      iniciaEstudo();
      if (sess) {
        var EVS = ["click", "pointerup", "keydown"];
        var voltaTC = function () { if (!sess) return; telaCheia(); if (document.fullscreenElement) EVS.forEach(function (ev) { document.removeEventListener(ev, voltaTC, true); }); };
        EVS.forEach(function (ev) { document.addEventListener(ev, voltaTC, true); });
        document.addEventListener("fullscreenchange", function () { if (document.fullscreenElement) EVS.forEach(function (ev) { document.removeEventListener(ev, voltaTC, true); }); });
      }
    }

    /* samples on the reference page: a palette, a pattern or a figure is tried on the small cover and on the
       whole site (the cover of the home page too) until the tab is closed; the book itself does not change */
    (function () {
      /* per book (two books on one domain share sessionStorage); names checked, they go into the page */
      var CH = K("gd-experimente"), ex = {}, NOME = /^[a-z0-9-]{1,40}$/;
      try { ex = JSON.parse(sessionStorage.getItem(CH) || "{}") || {}; } catch (e) { ex = {}; }
      if (typeof ex !== "object" || ["pal", "lad", "fig"].some(function (k) { return ex[k] && !NOME.test(ex[k]); })) ex = {};
      function grava() { try { if (ex.pal || ex.lad || ex.fig) sessionStorage.setItem(CH, JSON.stringify(ex)); else sessionStorage.removeItem(CH); } catch (e) {} }
      var st = null;
      function aplicaCss() {
        if (!st && ex.css) { st = document.createElement("style"); st.id = "az-experimente"; document.head.appendChild(st); }
        if (st) st.textContent = ex.css || "";
      }
      function troca(velho, html) {   /* puts a stored figure in the place of one on the page, keeping its classes */
        if (!velho || !html) return;
        var t = document.createElement("template"); t.innerHTML = html; var novo = t.content.firstElementChild;
        if (novo) velho.replaceWith(novo);
      }
      aplicaCss();
      /* every page while trying (the palette applies everywhere, the pattern and the figure on the home cover):
         a quiet line to undo the choices; on the home page of a showcase site, an invitation to try them */
      var capaLad = document.querySelector("svg.capa-lad"), capaFig = document.querySelector("svg.capa-sup");
      var naRef = !!document.querySelector(".ltx_page_content .capinha, .pal-volta"), cont = document.querySelector(".ltx_page_content");
      if ((ex.pal || ex.lad || ex.fig) && !naRef && cont) {
        if (ex.lad && capaLad) troca(capaLad, ex.ladSvg);
        if (ex.fig && capaFig) troca(capaFig, ex.figSvg);
        var av = el("p", "exp-aviso", T("Trying {o} from the reference.", { o: esc([ex.pal, ex.lad, ex.fig].filter(Boolean).join(", ")) }) + ' <button type="button">' + T("Back to the book's choices") + '</button>');
        av.querySelector("button").onclick = function () { ex = {}; grava(); location.reload(); };
        if (AZ.showcase && (capaLad || capaFig)) botaoSorteia(av);
        cont.insertBefore(av, cont.firstChild);
      } else if (AZ.showcase && (capaLad || capaFig) && !naRef && cont) {
        var cv = el("p", "exp-aviso exp-convite", T("This is the template's example. Try other colors, tile patterns and cover figures in the reference: the colors change every page, the pattern and the figure change this cover.") +
          ' <a href="' + AZ.showcase + '">' + T("Try them") + '</a>');
        botaoSorteia(cv);
        cont.insertBefore(cv, cont.firstChild);
      }
      /* "Shuffle": a palette, a pattern and a figure at random, taken from the samples of the reference page */
      function botaoSorteia(onde) {
        var b = document.createElement("button"); b.type = "button"; b.className = "exp-sorteia"; b.textContent = T("Shuffle");
        onde.appendChild(document.createTextNode(" · ")); onde.appendChild(b);
        b.onclick = function () {
          b.disabled = true;
          fetch(AZ.showcase.split("#")[0]).then(function (r) { return r.text(); }).then(function (t) {
            var d = new DOMParser().parseFromString(t, "text/html");
            function um(sel, atr, atual) {
              var l = [].slice.call(d.querySelectorAll(sel)).filter(function (x) { return x.getAttribute(atr) !== atual && x.querySelector(atr === "data-pal" ? "*" : "svg"); });
              return l.length ? l[Math.floor(Math.random() * l.length)] : null;
            }
            var p = um(".palgrade .pal", "data-pal", ex.pal), l = um(".amostra[data-lad]", "data-lad", ex.lad), f = um(".amostra[data-fig]", "data-fig", ex.fig);
            if (p) { ex.pal = p.getAttribute("data-pal"); ex.css = p.getAttribute("data-css") || ""; }
            if (l) { ex.lad = l.getAttribute("data-lad"); ex.ladSvg = l.querySelector("svg").outerHTML; }
            if (f) { ex.fig = f.getAttribute("data-fig"); ex.figSvg = f.querySelector("svg").outerHTML; }
            grava(); location.reload();
          }).catch(function () { b.disabled = false; toast(T("Could not load the samples. Try again when online.")); });
        };
      }
      var prev = document.querySelector(".ltx_page_content .capinha"), volta = document.querySelector(".pal-volta");
      if (!prev && !volta) return;
      function marca(sel, val, atr) { document.querySelectorAll(sel).forEach(function (x) { x.setAttribute("aria-pressed", val && x.getAttribute(atr) === val ? "true" : "false"); }); }
      function mostra() {
        if (!prev) return;
        var r = (prev.parentNode.querySelector(".capinha-lugar") || prev).getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) {
          if (!prev.parentNode.querySelector(".capinha-lugar")) {
            var l = document.createElement("div"); l.className = "capinha-lugar"; l.style.height = prev.offsetHeight + "px";
            prev.parentNode.insertBefore(l, prev);
          }
          prev.classList.add("flutua");
        }
      }
      var orig = prev ? { lad: prev.querySelector(".capinha-lad").innerHTML, fig: prev.querySelector(".capinha-fig").innerHTML } : null;
      function pinta() {   /* the small cover and the buttons, from the stored choices */
        aplicaCss();
        if (prev) {
          prev.querySelector(".capinha-lad").innerHTML = ex.lad ? ex.ladSvg : orig.lad;
          prev.querySelector(".capinha-fig").innerHTML = ex.fig ? ex.figSvg : orig.fig;
        }
        marca(".palgrade .pal", ex.pal, "data-pal"); marca(".amostra[data-lad]", ex.lad, "data-lad"); marca(".amostra[data-fig]", ex.fig, "data-fig");
        if (volta) volta.hidden = !(ex.pal || ex.lad || ex.fig);
      }
      /* back in its place when its place is on the screen again (before, it stayed floating and left a gap) */
      function encaixa() {
        var l = prev && prev.parentNode.querySelector(".capinha-lugar");
        if (!l || !prev.classList.contains("flutua")) return;
        var r = l.getBoundingClientRect();
        if (r.top < window.innerHeight - 40 && r.bottom > 40) { prev.classList.remove("flutua"); l.remove(); }
      }
      var encaixaPend = false;
      window.addEventListener("scroll", function () {
        if (encaixaPend) return; encaixaPend = true;
        requestAnimationFrame(function () { encaixaPend = false; encaixa(); });
      }, { passive: true });
      if (prev) {
        var x = document.createElement("button"); x.type = "button"; x.className = "capinha-fecha"; x.textContent = "×";
        x.setAttribute("aria-label", T("Close")); prev.appendChild(x);
        x.addEventListener("click", function () { prev.classList.remove("flutua"); var l = prev.parentNode.querySelector(".capinha-lugar"); if (l) l.remove(); });
      }
      document.querySelectorAll(".palgrade .pal").forEach(function (b) {
        b.addEventListener("click", function () { ex.pal = b.getAttribute("data-pal"); ex.css = b.getAttribute("data-css") || ""; grava(); pinta(); mostra(); });
      });
      [["data-lad", "lad"], ["data-fig", "fig"]].forEach(function (p) {
        document.querySelectorAll(".ltx_page_content .amostra[" + p[0] + "]").forEach(function (b) {
          b.addEventListener("click", function () {
            var svg = b.querySelector("svg"); if (!svg) return;
            ex[p[1]] = b.getAttribute(p[0]); ex[p[1] + "Svg"] = svg.outerHTML; grava(); pinta(); mostra();
          });
        });
      });
      if (volta) volta.addEventListener("click", function () { ex = {}; grava(); pinta(); });
      pinta();
    })();

    /* GeoGebra and videos (YouTube, Vimeo): the frame only loads when the reader asks ("Open here", "Play here") */
    document.querySelectorAll(".ltx_page_content .ggb[data-ggb], .ltx_page_content .ggb[data-video]").forEach(function (c) {
      var b = c.querySelector(".ggb-abrir"); if (!b || b.tagName !== "BUTTON") return;
      var rotulo = b.textContent;
      b.addEventListener("click", function () {
        var f = c.querySelector("iframe");
        if (f) { f.parentNode.remove(); b.textContent = rotulo; b.setAttribute("aria-expanded", "false"); return; }
        var id = c.getAttribute("data-ggb"), v = (c.getAttribute("data-video") || "").split(":"), src;
        if (id && /^[A-Za-z0-9]+$/.test(id))
          src = "https://www.geogebra.org/material/iframe/id/" + id + "/sfsb/true/smb/false/stb/false/stbh/false/ai/false/asb/false/sri/true/rc/false/ld/false/sdz/true/ctl/false";
        else if (v[0] === "yt" && /^[A-Za-z0-9_-]{11}$/.test(v[1]))
          src = "https://www.youtube-nocookie.com/embed/" + v[1] + "?rel=0&autoplay=1";
        else if (v[0] === "vimeo" && /^\d+$/.test(v[1]))
          src = "https://player.vimeo.com/video/" + v[1] + "?dnt=1&autoplay=1";
        if (!src) return;
        var caixa = document.createElement("div"); caixa.className = "ggb-quadro" + (id ? "" : " video");
        f = document.createElement("iframe"); f.src = src;
        f.title = (id ? "GeoGebra: " : "") + (c.querySelector(".ggb-tit") || {}).textContent;
        f.setAttribute("allowfullscreen", ""); f.setAttribute("loading", "lazy");
        if (id) f.setAttribute("referrerpolicy", "no-referrer");
        else {   /* the players need to know which site embeds them; they get only the address of the site, not of the page */
          f.setAttribute("referrerpolicy", "strict-origin");
          f.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
        }
        caixa.appendChild(f); c.appendChild(caixa); b.textContent = T("Close"); b.setAttribute("aria-expanded", "true");
      });
    });

    /* wide equations: shrink the text until they fit (down to 72% at most); only what still doesn't fit scrolls sideways */
    function encaixaEquacoes() {
      /* Settings → Formulas: fit (down to 64%), shrink a little (down to 85%) or actual size.
         Tapping a shrunk formula shows it at actual size (scrolling sideways); tapping again goes back. */
      var encaixa = LS.get("gd-form") !== "natural", MIN = 64;   /* an old "shrink a little" counts as fit */
      document.querySelectorAll(".ltx_page_content table.ltx_eqn_table").forEach(function (t) {
        t.style.fontSize = ""; t.classList.remove("rola", "aperta", "reduzida");
        var w = t.clientWidth, sw = t.scrollWidth;
        if (encaixa && w > 0 && sw > w + 1) {
          t.classList.add("aperta");              /* removes the side columns' indent before shrinking the text */
          sw = t.scrollWidth;
          if (sw > w + 1 && !t.classList.contains("real")) {
            var f = Math.max(MIN, Math.floor(100 * w / sw) - 1);
            t.style.fontSize = f + "%"; t.classList.add("reduzida");
            for (var k = 0; k < 6 && f > MIN && t.scrollWidth > t.clientWidth + 1; k++) { f = Math.max(MIN, f - 2); t.style.fontSize = f + "%"; }
          }
        }
        if (t.scrollWidth > t.clientWidth + 4) t.classList.add("rola");
        esmaece(t);
      });
      document.querySelectorAll(".ltx_page_content .ltx_item > .ltx_para, .ltx_page_content .ltx_p, .ltx_page_content pre.ltx_verbatim, .ltx_page_content .ltx_listing").forEach(function (p) {
        if (p.__esm || p.scrollWidth > p.clientWidth + 4) esmaece(p);
      });
      /* inline formula wider than the text: shrinks until it fits (down to 75% at most) */
      document.querySelectorAll(".ltx_page_content math[display='inline']").forEach(function (m) {
        m.style.fontSize = ""; if (!encaixa || m.closest("table.ltx_eqn_table")) return;   /* cells of align: the whole table shrinks as one */
        var p = m.closest(".ltx_p, .ltx_para, li"); if (!p) return;
        /* a paragraph that runs in after a theorem title is inline (width 0): measure its block instead */
        var w = p.clientWidth, mw = m.getBoundingClientRect().width;
        if (!w) { var bl = p.parentElement.closest(".ltx_theorem, li, .ltx_page_content") || p, cs = getComputedStyle(bl);
          w = bl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); }
        if (w > 0 && mw > w) m.style.fontSize = Math.max(75, Math.floor(100 * w / mw) - 2) + "%";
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
    /* wide equations, items, code and tables (with sideways scroll) get keyboard focus */
    var nRolo = {};
    document.querySelectorAll(".ltx_page_content table.ltx_eqn_table, .ltx_page_content .ltx_item > .ltx_para, .ltx_page_content .ltx_p, .ltx_page_content pre.ltx_verbatim, .ltx_page_content .tab-rolo").forEach(function (t) {
      if (t.scrollWidth > t.clientWidth + 1 && !t.hasAttribute("tabindex")) {
        var r = t.matches("pre") ? T("Code (scroll sideways)") : t.matches(".tab-rolo") ? T("Table (scroll sideways)") : T("Formula (scroll sideways)");
        nRolo[r] = (nRolo[r] || 0) + 1;   /* each region needs its own name: "…", "… 2", "… 3" */
        t.tabIndex = 0; t.setAttribute("role", "region"); t.setAttribute("aria-label", nRolo[r] > 1 ? r + " " + nRolo[r] : r);
      }
    });

    /* ===== layered hints =====
       one layer at a time; the 1st hint and the answer ask for confirmation; each layer only unlocks
       ESPERA ms after the previous one. State in gd-dicas: { "pagina.html#Thm…": { n: opened, t: time of the last } } */
    var ESPERA = 30000;
    function dicasSalvas() { return obj(J(LS.get("gd-dicas"), {})); }
    document.querySelectorAll(".ltx_page_content .ltx_theorem_exerciseT[id]").forEach(function (ex) {
      var cams = [].slice.call(ex.querySelectorAll(".ltx_theorem_dicaT, .ltx_theorem_respostaT"));
      if (!cams.length) return;
      var k = arquivo + "#" + ex.id, nd = 0, armado = false, tArm, tCont;
      /* what was opened stays unlocked (no wait or confirmation the next time), but each visit starts closed */
      var vis = 0;
      cams.forEach(function (c) {
        c.classList.add("camada");
        if (c.classList.contains("ltx_theorem_dicaT")) { nd++; c.setAttribute("data-n", nd); }
      });
      cams.forEach(function (c) { var tg = c.querySelector(".ltx_tag_theorem"); if (tg && nd > 1 && c.getAttribute("data-n")) tg.setAttribute("data-n", c.getAttribute("data-n")); });
      var bar = el("div", "dicas-bar"), b = el("button", "dicas-btn"), info = el("span", "dicas-info");
      b.type = "button"; bar.appendChild(b); bar.appendChild(info);
      cams[cams.length - 1].parentNode.insertBefore(bar, cams[cams.length - 1].nextSibling);
      function estado() { return dicasSalvas()[k] || { n: 0, t: 0 }; }
      function rot(i) { return cams[i].classList.contains("ltx_theorem_respostaT") ? T("the answer") : (nd > 1 ? T("hint {n}", { n: cams[i].getAttribute("data-n") }) : T("the hint")); }
      function rotulo(t) { b.setAttribute("data-l", t); b.setAttribute("aria-label", t); }
      function pinta() {
        var e = estado();
        cams.forEach(function (c, i) { c.classList.toggle("aberta", i < vis); });
        b.setAttribute("aria-expanded", vis > 0 ? "true" : "false");
        clearTimeout(tCont);
        if (vis >= cams.length) { bar.hidden = true; return; }
        bar.hidden = false;
        if (vis < e.n) {   /* already seen before: one tap shows it again */
          b.disabled = false; b.classList.remove("armado");
          rotulo(e.n > 1 ? T("See again what you opened") : T("See {qual} again", { qual: rot(0) }));
          info.setAttribute("data-l", ""); return;
        }
        var resta = e.n ? e.t + ESPERA - Date.now() : 0, prox = rot(e.n);
        b.disabled = resta > 0;
        b.classList.toggle("armado", armado && resta <= 0);
        if (resta > 0) {
          rotulo(T("See {qual} in {s} s", { qual: prox, s: Math.ceil(resta / 1000) }));
          info.setAttribute("data-l", T("Try with what you have."));
          tCont = setTimeout(pinta, 1000);
        } else if (armado) {
          rotulo(e.n === 0 ? T("Already tried? Tap again") : T("Tap again to see {qual}", { qual: prox }));
          info.setAttribute("data-l", "");
        } else {
          rotulo(T("See {qual}", { qual: prox }));
          var comResp = cams.length > nd;
          info.setAttribute("data-l", e.n === 0 ? (nd ? (nd > 1 ? (comResp ? T("{n} hints and answer", { n: nd }) : T("{n} hints", { n: nd })) : (comResp ? T("1 hint and answer") : T("1 hint"))) : "") : "");

        }
      }
      b.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var e = estado();
        if (vis < e.n) { var pv = vis; vis = e.n; pinta(); var c0 = cams[pv]; if (c0) { c0.tabIndex = -1; c0.focus({ preventScroll: true }); } return; }
        if (e.n >= cams.length || (e.n && e.t + ESPERA > Date.now())) return;
        var precisa = e.n === 0 || cams[e.n].classList.contains("ltx_theorem_respostaT");
        if (precisa && !armado) { armado = true; clearTimeout(tArm); tArm = setTimeout(function () { armado = false; pinta(); }, 4000); pinta(); return; }
        armado = false; clearTimeout(tArm);
        var m = dicasSalvas(); m[k] = { n: e.n + 1, t: Date.now() }; vis = e.n + 1; LS.set("gd-dicas", JSON.stringify(m));
        pinta();
        /* the screen reader goes to the layer that just opened */
        var nova = cams[e.n]; if (nova) { nova.tabIndex = -1; nova.focus({ preventScroll: true }); }
      });
      pinta();
    });

    /* ===== 🔖 my bookmarks: bookmarks, highlights and notes (no tabs) ===== */
    /* host: on the computer, the sidebar (embedded); on the phone, a popover under the toolbar.
       Progress, pending items and questions live in 📖; the index of results, in search. */
    function abrirPainel(aba, filtro, host) {
      if (aba === "prog" || filtro) { abrirEstudo(filtro || "prog"); return; }
      if (!host && window.__lado && window.__lado.ok()) { window.__lado.mostra("marc"); return; }
      var ant = document.querySelector(".painel:not(.embutida)"); if (ant && !host) ant.remove();
      var b = el("div", "busca painel" + (host ? " embutida" : ""),
        '<div class="busca-topo"><b class="painel-tit">' + T("My bookmarks") + '</b><button type="button" class="busca-x" aria-label="' + T("Close") + '">×</button></div><div class="busca-res"></div>');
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
        corpo.innerHTML = (muitos ? '<div class="chips marc-chips">' + [["todos", T("All")], ["marc", T("Bookmarks") + " · " + a.length], ["grifos", T("Highlights") + " · " + grifosN], ["notas", T("Notes") + " · " + nNotas]].map(function (c) {
            return '<button type="button" data-fm="' + c[0] + '" class="' + (filtroM === c[0] ? "on" : "") + '">' + c[1] + "</button>"; }).join("") + "</div>" : "") +
          (verM ? '<h4 class="sec-t">' + T("Bookmarks") + '</h4><button type="button" class="marcar-aqui">' + MARC + " " + T("Bookmark where I am") + '</button>' +
          (a.length ? "" : '<p class="busca-dica">' + T("No bookmarks. Tap the bookmark next to the title of a theorem or section, or “Bookmark where I am”.") + '</p>') +
          a.map(function (m, i) {
            return '<div class="marc-item"><a href="' + esc(m.f + (m.id ? "#" + m.id : "")) + '"><span class="busca-ctx">' + esc(m.c || "") + '</span><span class="busca-tit">' + esc(m.t) + '</span></a><button type="button" data-i="' + i + '" aria-label="' + T("Remove") + '">×</button></div>';
          }).join("") +
          "" : "") + (verG ? '<h4 class="sec-t">' + (filtroM === "notas" ? T("Notes") : T("Highlights and notes")) + '</h4>' +
          (lst.length ? lst.map(function (x, i) {
            return '<div class="marc-item"><a href="' + esc(x[0] + "#" + x[1].id) + '" data-f="' + esc(x[0]) + '" data-gid="' + esc(String(x[1].ts)) + '"><span class="busca-ctx">' + esc(x[1].ch || "") +
              '</span><span class="g-trecho"><mark class="grifo g-' + (CORES[x[1].c] === 1 ? x[1].c : "amarelo") + '">' + esc(String(x[1].t || "").slice(0, 140)) + '</mark></span>' + (x[1].nota ? '<span class="g-nota-t">' + esc(x[1].nota) + "</span>" : "") +
              '</a><button type="button" data-gi="' + i + '" aria-label="' + T("Remove") + '">×</button></div>';
          }).join("") : '<p class="busca-dica">' + T("No highlights. Select some text and choose a color or “Note”.") + '</p>') : "");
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
          if (!id) { toast(T("Scroll a little before bookmarking")); return; }
          if (!temMarc(arquivo, id)) alternaMarc(arquivo, id, rot + " (" + Math.round(pct() * 100) + "%)", titulo);
          telaMarc(); toast(T("Bookmark added"));
        };
        corpo.querySelectorAll(".marc-item button[data-i]").forEach(function (x) {
          x.onclick = function () { var alvo = a[parseInt(x.getAttribute("data-i"), 10)]; if (alvo && temMarc(alvo.f, alvo.id)) alternaMarc(alvo.f, alvo.id); telaMarc(); };
        });
        corpo.querySelectorAll(".marc-item a").forEach(function (x) { x.addEventListener("click", function () { setTimeout(fechar, 0); }); });
      }
      telaMarc();
    }
    /* opens 📖 already showing the progress, the pending items or the questions */
    var estAbrir = "";
    function abrirEstudo(qual) {
      estAbrir = qual;
      if (window.__lado && window.__lado.ok()) window.__lado.mostra("est");
      else { var be = [].filter.call(document.querySelectorAll(".fbtn"), function (x) { return x.getAttribute("aria-label") === T("Study mode"); })[0]; if (be) be.click(); }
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
          '<span class="pi-n">' + (c.ex ? T("{feitos}/{total} exercises", { feitos: feitoC, total: c.ex }) + " · " + (duC ? (duC > 1 ? T("{n} questions", { n: duC }) : T("{n} question", { n: duC })) + " · " : "") : "") + (rd ? T("read {p}%", { p: rd }) : T("not started")) + "</span></a>";
      }).join("");
      return '<div class="prog-total">' + T("<b>{feitos} of {total}</b> exercises done", { feitos: fe, total: tot }) + (du ? ' · <span class="prog-duv">' + (du > 1 ? T("{n} questions", { n: du }) : T("{n} question", { n: du })) + "</span>" : "") + '<span class="pi-b grande"><i style="width:' + (tot ? Math.round(100 * fe / tot) : 0) + '%"></i></span></div>' + linhas;
    }

    /* ===== search ===== */
    function abrirBusca(q0, host, restaura) {
      if (host && !q0 && typeof estLado().q === "string") q0 = estLado().q;
      if (!host && window.__lado && window.__lado.ok()) { window.__lado.mostra("busca", [q0]); return; }
      if (!host && document.querySelector(".busca:not(.embutida):not(.ajuda):not(.painel)")) return;
      var b = el("div", "busca" + (host ? " embutida" : ""),
        '<div class="busca-topo"><input type="search" placeholder="' + T("Search…") + '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
        '<button type="button" class="busca-x" aria-label="' + T("Close") + '">×</button></div><div class="busca-res"></div>');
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
      /* layered search: definitions, results, subject index and, finally, the text */
      var abertos = {};
      function casa(hay, tks) { var ws = hay.split(/[^a-z0-9]+/); return tks.every(function (t) { return ws.some(function (w) { return w.indexOf(t) === 0 || wm(t, w); }); }); }
      function grupo(g, tit, itens, lim, linha) {
        if (!itens.length) return "";
        var todos = abertos[g], mostra = todos ? itens : itens.slice(0, lim);
        return '<section class="bg"><h4 class="bg-t">' + tit + ' <span>' + itens.length + "</span></h4>" + mostra.map(linha).join("") +
          (itens.length > lim && !todos ? '<button type="button" class="bg-mais" data-g="' + g + '">' + T("See all ({n})", { n: itens.length }) + "</button>" : "") + "</section>";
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
      /* empty field: browse by type (the old "Index"): all definitions, theorems… of the book or just this lecture */
      var capAqui = root.getAttribute("data-tipo") === "cap" ? arquivo : "";
      var nav0 = obj(host ? estLado().nav : null), tipoN = typeof nav0.t === "string" ? nav0.t : "", soAqui = typeof nav0.c === "boolean" ? nav0.c : !!capAqui;
      function navegaTipos() {
        if (!resDados) { res.innerHTML = '<p class="busca-dica">' + T("Loading…") + '</p>'; carregaRes().then(navegaTipos, function () { res.innerHTML = '<p class="busca-dica">' + T("Could not load. Check your connection.") + '</p>'; }); return; }
        fz = feitos();
        /* scope: only on a lecture page, as two segments; types: only those with something in the scope */
        var noEscopo = resDados.filter(function (it) { return !soAqui || !capAqui || it.f === capAqui; });
        var tem = {}; noEscopo.forEach(function (it) { tem[it.tp] = (tem[it.tp] || 0) + 1; });
        if (tipoN && !tem[tipoN]) tipoN = "";
        var its = tipoN ? noEscopo.filter(function (it) { return it.tp === tipoN; }) : [];
        var aqui = LIVRO ? T("This chapter") : T("This lecture");
        res.innerHTML = '<p class="busca-dica">' + T("Type to search definitions, results, symbols, index and text. Or browse:") + '</p>' +
          (capAqui ? '<div class="escopo" role="group" aria-label="' + T("Where") + '"><button type="button" data-esc="1" aria-pressed="' + soAqui + '">' + aqui +
            '</button><button type="button" data-esc="0" aria-pressed="' + !soAqui + '">' + T("Whole book") + "</button></div>" : "") +
          '<div class="chips">' + TIPOS.filter(function (t) { return tem[t[0]]; }).map(function (t) {
            var sim = t[0] === "symbol";
            return '<button type="button" data-nt="' + t[0] + '" aria-pressed="' + (tipoN === t[0]) + '"' + (sim ? ' class="chip-sim" title="' + T("Symbols") + '" aria-label="' + T("Symbols") + '"' : "") + ">" + t[1] + "</button>";
          }).join("") + "</div>" +
          (tipoN ? its.map(linhaRes).join("") : "") +
          (Object.keys(tem).length ? "" : '<p class="busca-dica">' + T("Nothing to browse here.") + "</p>");
        res._itens = its;
        res.querySelectorAll("[data-esc]").forEach(function (b) {
          b.onclick = function (e) { e.stopPropagation(); soAqui = b.getAttribute("data-esc") === "1"; if (host) salvaEst({ nav: { t: tipoN, c: soAqui } }); navegaTipos(); };
        });
      }
      function buscar() {
        var q = norm(inp.value).trim(); if (!q) { navegaTipos(); return; }
        if (!indice || !resDados || !idxDados) {
          res.innerHTML = '<p class="busca-dica">' + T("Loading…") + '</p>';
          Promise.all([carregaBusca(), carregaRes(), carregaIdx()]).then(buscar, function () { res.innerHTML = '<p class="busca-dica">' + T("Could not load search. Check your connection and try again.") + '</p>'; });
          return;
        }
        var tk = q.split(/\s+/).filter(Boolean), tks = q.split(/[^a-z0-9]+/).filter(function (t) { return t.length >= 2; });
        var defs = [], rs = [], ix = [], sims = [];
        if (tks.length) {
          resDados.forEach(function (it) {
            if (!casa(it.hay, tks)) return;
            var sc = (norm(it.n || "") === q ? 20 : 0) + (it.nk.some(function (k) { return k === q; }) ? 15 : 0) - (it.n || "").length / 40;
            (it.tp === "symbol" ? sims : it.tp === "definitionT" ? defs : rs).push([sc, it]);
          });
          idxDados.forEach(function (e) { if (casa(e.nk, tks)) ix.push([(e.nk === q ? 20 : 0) - e.k.length / 40, e]); });
        }
        if (/[^a-z0-9\s]/.test(q))   /* a symbol typed as itself (κ, ∇): matched against the symbols as written */
          resDados.forEach(function (it) {
            if (it.tp === "symbol" && !sims.some(function (x) { return x[1] === it; }) && it.nk.some(function (k) { return k.indexOf(q.replace(/\s+/g, "")) >= 0; })) sims.push([5, it]);
          });
        defs.sort(function (a, b) { return b[0] - a[0]; }); sims.sort(function (a, b) { return b[0] - a[0]; });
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
        var h = grupo("sim", T("Symbols"), sims.map(function (x) { return x[1]; }), 5, linhaRes) +
          grupo("def", T("Definitions"), defs.map(function (x) { return x[1]; }), 5, linhaRes) +
          grupo("res", T("Results"), rs.map(function (x) { return x[1]; }), 5, linhaRes) +
          grupo("idx", T("Index"), ix.map(function (x) { return x[1]; }), 5, function (e) {
            return '<div class="idx-item"><span class="idx-k">' + esc(e.k) + '</span><span class="idx-refs">' +
              e.r.map(function (rf) { return '<a href="' + esc(rf[0]) + '">' + esc(rf[1]) + "</a>"; }).join("") + "</span></div>";
          }) +
          grupo("txt", T("In the text"), out.slice(0, 60), 8, function (o) { return linhaTexto(o, q, tk); });
        res.innerHTML = h || '<p class="busca-dica">' + T("Nothing found.") + '</p>';
        res._itens = sims.concat(defs, rs).map(function (x) { return x[1]; });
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

    /* ===== migration of old addresses (Ch3.html → fixed name) ===== */
    if (LS.get("gd-renomeadas") === null) {
      fetch("renamed.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (m) {
        LS.set("gd-renomeadas", JSON.stringify(obj(m)));
        if (migraNomes()) location.reload();   /* idempotent: the second time changes nothing */
      }).catch(function () {});
    }

    /* ===== progress bar ===== */
    var barra = el("div", "progresso"); document.body.appendChild(barra);

    /* ===== resume reading ===== */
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
      /* re-reads what is saved (another tab or sync may have changed it) and only updates this page */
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
    /* the "You stopped at X%" notice only appears on the first page opened in the session (opening the app or an outside link),
       if the saved position is between 10% and 95% and is more than 20 minutes old. Never while navigating within the book. */
    /* texts written by build.py in the document language (cover): in the reader's language if they chose another */
    if (idiomaUI() !== codIdioma(cfgSite("language", "en"))) document.querySelectorAll("[data-t]").forEach(function (e) {
      var a = {}; try { a = JSON.parse(e.getAttribute("data-a") || "{}"); } catch (x) {}
      e.innerHTML = T(e.getAttribute("data-t"), a);
    });
    var primeiraDaSessao = !SSget("gd-sessao"); SSset("gd-sessao", "1");
    var ult = typeof mapa._ultimo === "string" && RX_ARQ.test(mapa._ultimo) && mapa[mapa._ultimo];
    if (ult && (typeof ult !== "object" || !num(ult.p) || !RX_ID.test(ult.id || ""))) ult = null;
    if (ehCapa && ult) {
      /* cover: "Continue reading" becomes the cover's main button; "Start reading" becomes "From the start" */
      var acoes = document.querySelector(".capa-acoes"), b1 = acoes && acoes.querySelector(".btn:not(.btn-sec)");
      var slot = document.getElementById("continuar-slot"), alvo = slot || document.querySelector(".ltx_page_main .ltx_TOC");
      if (b1) {
        var bc = el("a", "btn btn-cont", '<span class="bc-rot">' + T("Continue reading") + '</span><span class="bc-tit"></span>');
        bc.href = mapa._ultimo + (ult.id ? "#" + ult.id : "");
        var tt = String(ult.t || ""), mA = tt.match(/^Aula (\d+)\s+(.*)$/);
        bc.querySelector(".bc-tit").textContent = (mA ? "Aula " + mA[1] + " · " + Math.round(ult.p * 100) + "% · " + mA[2] : tt + " · " + Math.round(ult.p * 100) + "%");
        /* right below the title, so it shows without scrolling */
        var sub = document.querySelector(".capa-sub"), cx2 = el("div", "capa-acoes capa-cont"); cx2.appendChild(bc);
        if (sub) sub.parentNode.insertBefore(cx2, sub.nextSibling); else acoes.insertBefore(bc, acoes.firstChild);
        b1.textContent = T("From the start"); b1.classList.add("btn-sec");
      } else if (alvo) {
        var c = el("a", "continuar", '<span class="continuar-rot">' + T("Continue reading") + '</span><span class="continuar-tit"></span><span class="continuar-pct"></span>');
        c.href = mapa._ultimo + (ult.id ? "#" + ult.id : "");
        c.querySelector(".continuar-tit").textContent = String(ult.t || "");
        c.querySelector(".continuar-pct").textContent = (LIVRO ? T("{p}% of the chapter", { p: Math.round(ult.p * 100) }) : T("{p}% of the lecture", { p: Math.round(ult.p * 100) }));
        if (slot) slot.appendChild(c); else alvo.parentNode.insertBefore(c, alvo);
      }
    } else if (!ehCapa && primeiraDaSessao && mapa[arquivo] && !location.hash && scrollY < 50 &&
               mapa[arquivo].p > 0.10 && mapa[arquivo].p < 0.95 && Date.now() - (mapa[arquivo].ts || 0) > 20 * 60 * 1000) {
      var reg = mapa[arquivo];
      var t = el("div", "retomar", '<span>' + T("You stopped at {p}%", { p: Math.round(reg.p * 100) }) + '</span><button type="button" class="r-ir">' + T("Resume") + '</button><button type="button" class="r-x" aria-label="' + T("Close") + '">×</button>');
      t.querySelector(".r-ir").onclick = function () { irPara(reg); t.remove(); };
      t.querySelector(".r-x").onclick = function () { t.remove(); };
      /* disappears by itself after a few seconds; the bar at the bottom shows the time, and pauses with the mouse or finger over it */
      t.appendChild(el("i", "r-tempo"));
      document.body.appendChild(t);
      var resta = 7000, ini0 = Date.now(), tR = setTimeout(function () { t.remove(); }, resta);
      t.addEventListener("pointerenter", function () { clearTimeout(tR); resta -= Date.now() - ini0; t.classList.add("pausa"); });
      t.addEventListener("pointerleave", function () { ini0 = Date.now(); t.classList.remove("pausa"); tR = setTimeout(function () { if (t.parentNode) t.remove(); }, Math.max(1500, resta)); });
    }
    barra.style.width = (pct() * 100) + "%";
    if (window.__rendeIni) { var ri = window.__rendeIni; window.__rendeIni = null; ri(); }
  }

  /* ===== smooth navigation: swaps only the page content, without reloading =====
     Keeps full screen, focus mode and the sidebar. Each page keeps its own address;
     if anything fails, falls back to normal navigation. Each page's window/document listeners are
     registered and removed on the swap, and iniciar() runs again on the new content. */
  var REG = [], LIMPA = [], navegando = false, caminho = location.pathname;
  /* phone: with a menu open, the Back gesture/button closes the menu instead of leaving the page.
     On opening, we push a history entry; on closing by tap, we undo it. */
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
  /* no animation: the CSS has smooth scrolling for clicks within the page, but on page changes it made the text "scroll" to the spot */
  function pula(y) { try { scrollTo({ top: y, left: 0, behavior: "instant" }); } catch (e) { scrollTo(0, y); } }
  /* while figures and fonts finish loading, the height above the target may change: keeps the target at the same point on screen */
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
        if (menuNoHist) { menuNoHist = false; history.replaceState({ y: 0 }, "", u.href); }   /* the menu's entry becomes the new page */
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
  /* internal links: listener on window (runs after the page's, which may cancel the click) */
  window.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    var u = new URL(a.href, location.href);
    if (!mesmaApostila(u)) return;
    if (u.pathname === location.pathname && u.search === location.search) {
      /* link to the page already open, without an anchor (e.g. a search result): the browser would reload it; go to the top */
      if (!u.hash) { e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
      return;   /* anchor on the same page: the browser handles it */
    }
    e.preventDefault(); navega(u.href, true);
  });
  window.addEventListener("popstate", function () {
    if (menuNoHist) { menuNoHist = false; if (fechaMenus) fechaMenus(); return; }
    if (location.pathname !== caminho) navega(location.href, false);
  });
  try { history.scrollRestoration = "manual"; } catch (e) {}
  /* with manual restoration, we save the scroll in the history: reloading the page returns to the same spot */
  var tHist; window.addEventListener("scroll", function () {
    clearTimeout(tHist); tHist = setTimeout(function () { try { var st = history.state || {}; st.y = scrollY; history.replaceState(st, ""); } catch (e) {} }, 300);
  }, { passive: true });
  var yIni = history.state && num(history.state.y) && !location.hash ? history.state.y : 0;
  gravaOuvintes();
  if (yIni) window.addEventListener("load", function () { if (scrollY < 10) pula(yIni); }, { once: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
