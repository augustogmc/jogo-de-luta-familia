// Service worker simples: rede primeiro (config.js sempre fresco),
// cache como reserva para abrir o controle mesmo com sinal fraco.
var CACHE = "luta-familia-v15";
var ARQUIVOS = [
  "./",
  "./index.html",
  "./controle.html",
  "./style.css",
  "./controle.css",
  "./game.js",
  "./host.js",
  "./controle.js",
  "./rede.js",
  "./vendor/qrcode.js",
  "./vendor/supabase.js",
  "./manifest.json",
  "./icones/icone-192.png",
  "./icones/icone-512.png",
  "./sprites/luke/andar_01.png",
  "./sprites/luke/andar_02.png",
  "./sprites/luke/andar_03.png",
  "./sprites/luke/andar_04.png",
  "./sprites/luke/andar_05.png",
  "./sprites/luke/andar_06.png",
  "./sprites/luke/apanhando2_01.png",
  "./sprites/luke/apanhando_01.png",
  "./sprites/luke/defesa_01.png",
  "./sprites/luke/derrubado_01.png",
  "./sprites/luke/derrubado_02.png",
  "./sprites/luke/derrubado_03.png",
  "./sprites/luke/idle_01.png",
  "./sprites/luke/idle_02.png",
  "./sprites/luke/idle_03.png",
  "./sprites/luke/idle_04.png",
  "./sprites/luke/idle_05.png",
  "./sprites/luke/idle_06.png",
  "./sprites/luke/ko_01.png",
  "./sprites/luke/ko_02.png",
  "./sprites/luke/levantando_01.png",
  "./sprites/luke/levantando_02.png",
  "./sprites/luke/mordida_leve_01.png",
  "./sprites/luke/mordida_leve_02.png",
  "./sprites/luke/mordida_leve_03.png",
  "./sprites/luke/mordida_leve_04.png",
  "./sprites/luke/mordida_pesada_01.png",
  "./sprites/luke/mordida_pesada_02.png",
  "./sprites/luke/mordida_pesada_03.png",
  "./sprites/luke/mordida_pesada_04.png",
  "./sprites/luke/mordida_pesada_05.png",
  "./sprites/luke/pular_01.png",
  "./sprites/luke/uivo_01.png",
  "./sprites/luke/uivo_02.png",
  "./sprites/luke/uivo_03.png",
  "./sprites/luke/uivo_04.png",
  "./sprites/luke/vitoria_01.png",
  "./sprites/luke/vitoria_02.png",
  "./sprites/luke/vitoria_03.png",
  "./sprites/luke/vitoria_04.png",
  "./sprites/luke/vitoria_05.png",
  "./sprites/luke/vitoria_06.png",
  "./sprites/namorada/andar_01.png",
  "./sprites/namorada/andar_02.png",
  "./sprites/namorada/andar_03.png",
  "./sprites/namorada/andar_04.png",
  "./sprites/namorada/andar_05.png",
  "./sprites/namorada/andar_06.png",
  "./sprites/namorada/apanhando_01.png",
  "./sprites/namorada/apanhando_02.png",
  "./sprites/namorada/apanhando_03.png",
  "./sprites/namorada/defesa_01.png",
  "./sprites/namorada/defesa_02.png",
  "./sprites/namorada/derrubada_01.png",
  "./sprites/namorada/derrubada_02.png",
  "./sprites/namorada/derrubada_03.png",
  "./sprites/namorada/derrubada_04.png",
  "./sprites/namorada/grudada_01.png",
  "./sprites/namorada/grudada_02.png",
  "./sprites/namorada/grudada_03.png",
  "./sprites/namorada/grudada_04.png",
  "./sprites/namorada/idle_01.png",
  "./sprites/namorada/idle_02.png",
  "./sprites/namorada/idle_03.png",
  "./sprites/namorada/idle_04.png",
  "./sprites/namorada/idle_05.png",
  "./sprites/namorada/ko_01.png",
  "./sprites/namorada/ko_02.png",
  "./sprites/namorada/leve_01.png",
  "./sprites/namorada/leve_02.png",
  "./sprites/namorada/leve_03.png",
  "./sprites/namorada/leve_04.png",
  "./sprites/namorada/pesado_01.png",
  "./sprites/namorada/pesado_02.png",
  "./sprites/namorada/pesado_03.png",
  "./sprites/namorada/pesado_04.png",
  "./sprites/namorada/pesado_05.png",
  "./sprites/namorada/pular_01.png",
  "./sprites/namorada/pular_02.png",
  "./sprites/namorada/pular_03.png",
  "./sprites/namorada/regressao_01.png",
  "./sprites/namorada/regressao_02.png",
  "./sprites/namorada/regressao_03.png",
  "./sprites/namorada/regressao_04.png",
  "./sprites/namorada/selecao.png",
  "./sprites/namorada/vitoria_01.png",
  "./sprites/namorada/vitoria_02.png",
  "./sprites/namorada/vitoria_03.png",
  "./sprites/namorada/vitoria_04.png",
  "./sprites/pastor/andar_01.png",
  "./sprites/pastor/andar_02.png",
  "./sprites/pastor/andar_03.png",
  "./sprites/pastor/andar_04.png",
  "./sprites/pastor/andar_05.png",
  "./sprites/pastor/andar_06.png",
  "./sprites/pastor/apanhando_01.png",
  "./sprites/pastor/apanhando_02.png",
  "./sprites/pastor/defesa_01.png",
  "./sprites/pastor/derrubado_01.png",
  "./sprites/pastor/derrubado_02.png",
  "./sprites/pastor/derrubado_03.png",
  "./sprites/pastor/idle_01.png",
  "./sprites/pastor/idle_02.png",
  "./sprites/pastor/idle_03.png",
  "./sprites/pastor/idle_04.png",
  "./sprites/pastor/ko_01.png",
  "./sprites/pastor/ko_02.png",
  "./sprites/pastor/levantando_01.png",
  "./sprites/pastor/mordida_01.png",
  "./sprites/pastor/mordida_02.png",
  "./sprites/pastor/mordida_03.png",
  "./sprites/pastor/mordida_04.png",
  "./sprites/pastor/pular_01.png",
  "./sprites/pastor/vitoria_01.png",
  "./sprites/pastor/vitoria_02.png",
  "./sprites/pastor/vitoria_03.png",
  "./sprites/pastor/vitoria_04.png",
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
