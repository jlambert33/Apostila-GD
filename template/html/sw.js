/* site service worker (Azulejo template): offline reading.
   Pages, styles and data: network first (so corrections arrive quickly), keeping a copy;
   offline, use the copy. Figures and icons: use the copy and refresh it in the background. */
var VERSAO = "__VERSAO__";
/* "@" cannot appear in an id: a book whose id starts like another's (notas, notas-calculo) on the
   same domain never touches the other's copies. VELHO: name used up to 1.0 (id-version), still migrated. */
var CACHE = "__ID__@" + VERSAO, VELHO = /^__ID__-[0-9a-f]{12}$/;
var BASICO = ["./", "index.html", "app.js", "style.css", "capitulos.json", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/favicon-32.png"];
/* the search files too (a few hundred kB even for a long book), so search works offline from the first
   visit; one by one, because a book without an index has no indice.json */
var BUSCA = ["busca.json", "resultados.json", "indice.json"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(BASICO).then(function () { return Promise.all(BUSCA.map(function (u) { return c.add(u).catch(function () {}); })); });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    /* copies from old versions: what was already downloaded moves to the new cache, so offline reading isn't lost */
    var velhos = ks.filter(function (k) { return (k.indexOf("__ID__@") === 0 || VELHO.test(k)) && k !== CACHE; });
    return caches.open(CACHE).then(function (novo) {
      return Promise.all(velhos.map(function (k) {
        return caches.open(k).then(function (v) {
          return v.keys().then(function (reqs) {
            return Promise.all(reqs.map(function (r) {
              return novo.match(r).then(function (ja) { return ja ? null : v.match(r).then(function (resp) { return resp && marcaVelha(resp).then(function (m) { return novo.put(r, m); }); }); });
            }));
          });
        }).then(function () { return caches.delete(k); });
      }));
    });
  }).then(function () { return self.clients.claim(); }));
});

/* a copy carried over from an older version: a figure may have changed (figure files are numbered in order),
   so it is used only when the network fails, until it is downloaded again */
function marcaVelha(resp) {
  var h = new Headers(resp.headers); h.set("x-azulejo-old", "1");
  return resp.blob().then(function (b) { return new Response(b, { status: resp.status, statusText: resp.statusText, headers: h }); });
}
function velha(r) { return r && r.headers.get("x-azulejo-old") === "1"; }
function guarda(req, resp) {
  if (resp && resp.ok && resp.type === "basic") { var c2 = resp.clone(); caches.open(CACHE).then(function (c) { c.put(req, c2); }); }
  return resp;
}
function redePrimeiro(req) {
  return fetch(req).then(function (r) { return guarda(req, r); }, function () {
    return caches.match(req, { ignoreSearch: true }).then(function (r) {
      if (r) return r;
      if (req.mode !== "navigate") return Response.error();
      /* a page never opened on this device: back to the cover, which says why */
      return caches.match("index.html").then(function (c) {
        return c ? Response.redirect(new URL("index.html?offline=1", self.registration.scope).href, 302) : Response.error();
      });
    });
  });
}
function copiaPrimeiro(req) {
  return caches.match(req, { ignoreSearch: true }).then(function (r) {
    if (velha(r)) return redePrimeiro(req);
    var rede = fetch(req).then(function (x) { return guarda(req, x); }, function () { return r || Response.error(); });
    return r || rede;
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin) return;
  if (/\.pdf$/i.test(u.pathname)) return;   /* the PDF is large: network only */
  if (req.mode === "navigate" || /\.(html|js|css|json|webmanifest)$/i.test(u.pathname) || u.pathname.slice(-1) === "/") e.respondWith(redePrimeiro(req));
  else e.respondWith(copiaPrimeiro(req));
});

/* "Download everything to read offline": downloads the site's list, a few at a time, reporting progress */
self.addEventListener("message", function (e) {
  if (!e.data || e.data.tipo !== "baixar-tudo") return;
  var cli = e.source;
  function avisa(m) { try { cli.postMessage(m); } catch (x) {} }
  e.waitUntil(fetch("offline.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (lista) {
    return caches.open(CACHE).then(function (c) {
      var feitos = 0, falhas = 0, i = 0;
      function proximo() {
        if (i >= lista.length) return Promise.resolve();
        var arq = lista[i++];
        /* always from the network (a copy may be from an older version); on failure the old copy stays */
        return fetch(arq, { cache: "no-cache" }).then(function (r) { if (r.ok) return c.put(arq, r); falhas++; }, function () { falhas++; }).then(function () { feitos++; if (feitos % 5 === 0 || feitos === lista.length) avisa({ tipo: "progresso", feitos: feitos, total: lista.length }); return proximo(); });
      }
      return Promise.all([proximo(), proximo(), proximo(), proximo()]).then(function () { avisa({ tipo: "pronto", total: lista.length, falhas: falhas }); });
    });
  }).catch(function () { avisa({ tipo: "erro" }); }));
});
