// Service worker simples: rede primeiro (config.js sempre fresco),
// cache como reserva para abrir o controle mesmo com sinal fraco.
var CACHE = "luta-familia-v1";
var ARQUIVOS = [
  "./", "./index.html", "./controle.html",
  "./style.css", "./controle.css",
  "./game.js", "./host.js", "./controle.js", "./rede.js",
  "./vendor/qrcode.js", "./vendor/supabase.js", "./manifest.json",
  "./icones/icone-192.png", "./icones/icone-512.png",
];

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ARQUIVOS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    caches.keys().then(function (chaves) {
      return Promise.all(chaves.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (ev) {
  if (ev.request.method !== "GET") return;
  ev.respondWith(
    fetch(ev.request)
      .then(function (resposta) {
        var copia = resposta.clone();
        caches.open(CACHE).then(function (c) { c.put(ev.request, copia); });
        return resposta;
      })
      .catch(function () { return caches.match(ev.request); })
  );
});
