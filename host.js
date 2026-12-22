// Tela do jogo (host): menu, QR Codes, seleção e luta.
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var telas = ["tela-menu", "tela-qr", "tela-selecao", "tela-luta"];
  function mostrar(id) {
    telas.forEach(function (t) { $(t).classList.toggle("oculto", t !== id); });
  }

  var modo = null; // 'cpu' | 'teclado' | 'celular'
  var escolhidos = [null, null];
  var escolhendo = 0;
  var partida = null;

  // ---------- entradas ----------
  var teclado = [Jogo.entradaVazia(), Jogo.entradaVazia()];
  var apertosTeclado = [new Set(), new Set()]; // toque rápido não se perde entre frames
  var remoto = [Jogo.entradaVazia(), Jogo.entradaVazia()];
  var remotoContadores = [{}, {}];
  var apertosPendentes = [new Set(), new Set()];
  var conectado = { 1: false, 2: false };

  var MAPA_TECLAS = {
    KeyA: [0, "left"], KeyD: [0, "right"], KeyW: [0, "up"], KeyS: [0, "down"],
    KeyF: [0, "leve"], KeyG: [0, "pesado"], KeyH: [0, "especial"],
    ArrowLeft: [1, "left"], ArrowRight: [1, "right"], ArrowUp: [1, "up"], ArrowDown: [1, "down"],
    Comma: [1, "leve"], Period: [1, "pesado"], Slash: [1, "especial"],
  };
  window.addEventListener("keydown", function (ev) {
    if (MAPA_TECLAS[ev.code]) {
      var m = MAPA_TECLAS[ev.code];
      teclado[m[0]][m[1]] = true;
      if (!ev.repeat) apertosTeclado[m[0]].add(m[1]);
      ev.preventDefault();
    }
    if (ev.code === "KeyT" && partida) partida.alternarHitboxes();
    if (ev.code === "KeyP" && partida) partida.alternarPausa();
  });
  window.addEventListener("keyup", function (ev) {
    if (MAPA_TECLAS[ev.code]) {
      var m = MAPA_TECLAS[ev.code];
      teclado[m[0]][m[1]] = false;
      ev.preventDefault();
    }
  });

  // Fonte de entrada de cada jogador conforme o modo e a conexão.
  function fonteEntrada(i) {
    return function () {
      if (modo === "celular" && conectado[i + 1]) {
        var e = Object.assign({}, remoto[i]);
        apertosPendentes[i].forEach(function (botao) { e[botao] = true; });
        apertosPendentes[i].clear();
        return e;
      }
      var entrada = Object.assign({}, teclado[i]);
      apertosTeclado[i].forEach(function (botao) { entrada[botao] = true; });
      apertosTeclado[i].clear();
      return entrada;
    };
  }  function ehCpu(i) {
    if (modo === "cpu") return i === 1;
    if (modo === "celular") {
      if (conectado[i + 1]) return false;
      return $(i === 0 ? "fonte-j1" : "fonte-j2").value === "cpu";
    }
    return false;
  }
  function rotuloFonte(i) {
    if (modo === "celular") {
      if (conectado[i + 1]) return "📱 celular";
      return ehCpu(i) ? "🤖 computador" : "⌨️ teclado";
    }
    if (modo === "cpu") return i === 0 ? "⌨️ teclado" : "🤖 computador";
    return "⌨️ teclado";
  }
  // tipo p/ os prompts do mini-jogo do grude (botão certo por jogador)
  function tipoFonte(i) {
    if (modo === "celular" && conectado[i + 1]) return "celular";
    return ehCpu(i) ? "cpu" : "teclado";
  }

  // ---------- sala / QR ----------
  var host = null;
  var sala = null;

  function gerarSala() {
    var letras = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    var codigo = "";
    for (var i = 0; i < 4; i++) codigo += letras[Math.floor(Math.random() * letras.length)];
    return codigo;
  }

  function urlControle(jogador) {
    var url = new URL("controle.html", location.href);
    url.searchParams.set("sala", sala);
    url.searchParams.set("jogador", String(jogador));
    if (RedeJogo.modoMock()) url.searchParams.set("mock", "1");
    return url.toString();
  }

  function desenharQR(elemento, texto) {
    var qr = qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    elemento.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 8, scalable: true });
  }

  function atualizarStatusQR() {
    [1, 2].forEach(function (j) {
      var el = $("status-j" + j);
      var ok = conectado[j];
      el.classList.toggle("conectado", ok);
      el.innerHTML = '<span class="ponto"></span>' +
        (ok ? "Celular conectado! ✅" : "Aguardando celular…");
      var ind = $("ind-j" + j);
      ind.classList.toggle("conectado", ok);
      ind.textContent = "Jogador " + j + " · " + rotuloFonte(j - 1);
    });
    $("btn-qr-continuar").disabled = !(conectado[1] || conectado[2]);
    if (partida) {
      partida.definirCpu(0, ehCpu(0), tipoFonte(0));
      partida.definirCpu(1, ehCpu(1), tipoFonte(1));
    }
  }

  function abrirSala() {
    sala = gerarSala();
    $("codigo-sala").textContent = sala;
    desenharQR($("qr-j1"), urlControle(1));
    desenharQR($("qr-j2"), urlControle(2));
    $("aviso-config").classList.toggle("oculto", RedeJogo.configOk() || RedeJogo.modoMock());
    if (host) host.fechar();
    conectado = { 1: false, 2: false };
    remoto = [Jogo.entradaVazia(), Jogo.entradaVazia()];
    remotoContadores = [{}, {}];
    host = RedeJogo.criarHost(sala, {
      aoEntrada: function (jogador, estado, contadores) {
        var i = jogador - 1;
        remoto[i] = Object.assign(Jogo.entradaVazia(), estado);
        ["leve", "pesado", "especial"].forEach(function (botao) {
          var novo = (contadores && contadores[botao]) || 0;
          var antigo = remotoContadores[i][botao] || 0;
          if (novo > antigo) apertosPendentes[i].add(botao);
          remotoContadores[i][botao] = Math.max(antigo, novo);
        });
      },
      aoStatus: function (status) {
        conectado = status;
        if (!status[1]) remoto[0] = Jogo.entradaVazia();
        if (!status[2]) remoto[1] = Jogo.entradaVazia();
        atualizarStatusQR();
      },
    });
    atualizarStatusQR();
  }

  // ---------- seleção ----------
  function statBarra(rotulo, fracao, cor) {
    var pct = Math.round(Math.max(0.06, Math.min(1, fracao)) * 100);
    return '<div class="stat"><span>' + rotulo + '</span><span class="trilho">' +
      '<span class="preenche" style="display:block;width:' + pct + '%;background:' + cor + '"></span></span></div>';
  }

  function montarCards() {
    var cont = $("cards");
    cont.innerHTML = "";
    Jogo.ORDEM.forEach(function (chave) {
      var cfg = Jogo.PERSONAGENS[chave];
      var btn = document.createElement("button");
      btn.className = "card";
      btn.dataset.chave = chave;
      var alturaBloco = Math.round(cfg.altura * 0.52);
      var larguraBloco = Math.round(cfg.largura * (cfg.cachorro ? 1.15 : 0.9));
      var arte = cfg.sprite && Jogo.SPRITES[cfg.sprite]
        ? '<img src="' + Jogo.SPRITES[cfg.sprite].pasta +
          Jogo.SPRITES[cfg.sprite].selecao + '" alt="' + cfg.nome +
          '" style="height:' +
          (Jogo.SPRITES[cfg.sprite].alturaSelecao || 135) +
          'px;margin-bottom:-5px">'
        : '<i style="width:' + larguraBloco + 'px;height:' + alturaBloco +
          'px;background:' + cfg.cor + '"></i>';
      btn.innerHTML =
        '<div class="bloco">' + arte + "</div>" +
        "<h3>" + cfg.nome + "</h3><p>" + cfg.descricao + "</p>" +
        statBarra("Vida", cfg.vida / 130, "#facc15") +
        statBarra("Velocidade", cfg.velocidade / 6.5, "#38bdf8") +
        statBarra("Força", cfg.dano / 1.45, "#f87171") +
        statBarra("Alcance", cfg.alcance / 1.3, "#a78bfa");
      btn.addEventListener("click", function () { escolher(chave); });
      cont.appendChild(btn);
    });
    atualizarSelecao();
  }

  function atualizarSelecao() {
    document.querySelectorAll(".card").forEach(function (card) {
      card.classList.toggle("selecionado-p1", card.dataset.chave === escolhidos[0]);
      card.classList.toggle("selecionado-p2", card.dataset.chave === escolhidos[1]);
    });
    var nome = function (i) {
      return escolhidos[i] ? Jogo.PERSONAGENS[escolhidos[i]].nome : "—";
    };
    $("versus-linha").innerHTML =
      '<b class="p1">' + nome(0) + "</b> (" + rotuloFonte(0) + ") &nbsp;×&nbsp; " +
      '<b class="p2">' + nome(1) + "</b> (" + rotuloFonte(1) + ")";
    $("selecao-titulo").textContent =
      escolhendo === 0 ? "Jogador 1, escolha seu lutador" : "Jogador 2, escolha seu lutador";
    $("btn-lutar").disabled = !(escolhidos[0] && escolhidos[1]);
  }

  function escolher(chave) {
    escolhidos[escolhendo] = chave;
    if (escolhendo === 0) escolhendo = 1;
    atualizarSelecao();
  }

  function irParaSelecao() {
    escolhidos = [null, null];
    escolhendo = 0;
    montarCards();
    mostrar("tela-selecao");
  }

  // ---------- luta ----------
  function lutar() {
    if (partida) partida.parar();
    $("sobreposicao-fim").classList.add("oculto");
    $("indicadores").classList.toggle("oculto", modo !== "celular");
    mostrar("tela-luta");
    atualizarStatusQR();
    partida = Jogo.criarPartida($("jogo"), {
      p1: escolhidos[0],
      p2: escolhidos[1],
      fontes: [fonteEntrada(0), fonteEntrada(1)],
      fontesTipo: [tipoFonte(0), tipoFonte(1)],
      cpu: [ehCpu(0), ehCpu(1)],
      aoFim: function (vencedor) {
        var nome = Jogo.PERSONAGENS[escolhidos[vencedor]].nome;
        $("texto-vencedor").textContent = "🏆 " + nome + " venceu a partida!";
        $("sobreposicao-fim").classList.remove("oculto");
      },
    });
    window.__partida = partida; // gancho de validação
  }

  function sairDaLuta() {
    if (partida) { partida.parar(); partida = null; }
  }

  // ---------- botões ----------
  $("btn-1p").addEventListener("click", function () { modo = "cpu"; irParaSelecao(); });
  $("btn-2p").addEventListener("click", function () { modo = "teclado"; irParaSelecao(); });
  $("btn-celular").addEventListener("click", function () {
    modo = "celular";
    mostrar("tela-qr");
    abrirSala();
  });
  $("btn-qr-voltar").addEventListener("click", function () {
    if (host) { host.fechar(); host = null; }
    mostrar("tela-menu");
  });
  $("btn-qr-continuar").addEventListener("click", irParaSelecao);
  $("fonte-j1").addEventListener("change", atualizarStatusQR);
  $("fonte-j2").addEventListener("change", atualizarStatusQR);
  $("btn-selecao-voltar").addEventListener("click", function () {
    mostrar(modo === "celular" ? "tela-qr" : "tela-menu");
  });
  $("btn-lutar").addEventListener("click", lutar);
  $("btn-revanche").addEventListener("click", function () {
    $("sobreposicao-fim").classList.add("oculto");
    if (partida) partida.revanche();
  });
  $("btn-trocar").addEventListener("click", function () { sairDaLuta(); irParaSelecao(); });
  $("btn-menu").addEventListener("click", function () {
    sairDaLuta();
    if (host) { host.fechar(); host = null; }
    mostrar("tela-menu");
  });
  $("btn-sair-luta").addEventListener("click", function () {
    sairDaLuta();
    mostrar(modo === "celular" ? "tela-qr" : "tela-menu");
  });
  $("btn-pausa").addEventListener("click", function () { if (partida) partida.alternarPausa(); });
  $("btn-hitboxes").addEventListener("click", function () { if (partida) partida.alternarHitboxes(); });

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    navigator.serviceWorker.register("sw.js").catch(function () { /* opcional */ });
  }
})();
