// Página do controle (celular). Com ?sala=XXXX&jogador=1|2 na URL
// (é o que o QR Code codifica) conecta automaticamente.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var controle = null;

  function conectar(sala, jogador) {
    sala = String(sala || "").trim().toUpperCase();
    jogador = jogador === 2 ? 2 : 1;
    if (!sala) return false;

    $("tela-entrar").classList.add("oculto");
    $("tela-controle").classList.remove("oculto");
    var rotulo = $("rotulo-jogador");
    rotulo.textContent = "Jogador " + jogador;
    rotulo.className = jogador === 1 ? "j1" : "j2";
    document.title = "Jogador " + jogador + " — Controle";

    if (controle) controle.fechar();
    controle = RedeJogo.criarControle(sala, jogador, {
      aoStatus: function (texto, conectado) {
        var el = $("status");
        el.textContent = texto;
        el.classList.toggle("conectado", !!conectado);
      },
    });
    window.__controle = controle; // gancho de validação
    return true;
  }

  // Botões: multitouch real via Pointer Events (cada dedo é um ponteiro).
  document.querySelectorAll("[data-botao]").forEach(function (btn) {
    var botao = btn.dataset.botao;
    function apertar(ev) {
      ev.preventDefault();
      try { btn.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
      btn.classList.add("apertado");
      if (navigator.vibrate) navigator.vibrate(15);
      if (controle) controle.definirBotao(botao, true);
    }
    function soltar(ev) {
      ev.preventDefault();
      btn.classList.remove("apertado");
      if (controle) controle.definirBotao(botao, false);
    }
    btn.addEventListener("pointerdown", apertar);
    btn.addEventListener("pointerup", soltar);
    btn.addEventListener("pointercancel", soltar);
    btn.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  });

  $("btn-sair").addEventListener("click", function () {
    if (controle) { controle.fechar(); controle = null; }
    $("tela-controle").classList.add("oculto");
    $("tela-entrar").classList.remove("oculto");
    history.replaceState(null, "", location.pathname);
  });

  function entrarManual(jogador) {
    var sala = $("input-sala").value.trim().toUpperCase();
    if (sala.length < 4) {
      var erro = $("erro-entrar");
      erro.textContent = "Digite o código da sala que aparece na tela do jogo.";
      erro.classList.remove("oculto");
      return;
    }
    conectar(sala, jogador);
  }
  $("entrar-j1").addEventListener("click", function () { entrarManual(1); });
  $("entrar-j2").addEventListener("click", function () { entrarManual(2); });

  // Veio do QR Code? Conecta sozinho.
  var salaUrl = params.get("sala");
  var jogadorUrl = parseInt(params.get("jogador"), 10);
  if (salaUrl && (jogadorUrl === 1 || jogadorUrl === 2)) {
    conectar(salaUrl, jogadorUrl);
  } else {
    $("tela-entrar").classList.remove("oculto");
  }

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* opcional */ });
  }
})();
