// ============================================================
// Transporte de rede do jogo (controle por celular)
//
// Produção: Supabase Realtime Broadcast + Presence.
//   Canal por sala: "jogo-<SALA>". O celular envia o estado dos
//   botões a cada mudança (evento "input") e um "ping" periódico
//   com o estado completo; a tela do jogo escuta e aplica.
//   Presence indica quem está na sala; sem sinal por alguns
//   segundos = desconectado (pode reconectar sem reiniciar).
//
// Teste local: abrir as páginas com ?mock=1 usa BroadcastChannel
//   (funciona entre abas/janelas do mesmo navegador, sem Supabase).
// ============================================================
(function () {
  "use strict";

  var TIMEOUT_MS = 4000; // sem sinal por esse tempo = desconectado

  function configOk() {
    var c = window.CONFIG_JOGO || {};
    return (
      typeof c.SUPABASE_URL === "string" &&
      c.SUPABASE_URL.indexOf("https://") === 0 &&
      typeof c.SUPABASE_ANON_KEY === "string" &&
      c.SUPABASE_ANON_KEY.length > 30 &&
      c.SUPABASE_ANON_KEY.indexOf("COLE_AQUI") !== 0
    );
  }

  function modoMock() {
    return new URLSearchParams(location.search).get("mock") === "1";
  }

  function estadoVazio() {
    return {
      left: false, right: false, up: false, down: false,
      leve: false, pesado: false, especial: false,
    };
  }

  // ----------------------------------------------------------
  // Lado da TELA DO JOGO (host)
  // callbacks: aoEntrada(jogador, estado, contadores)
  //            aoStatus({1: bool, 2: bool})
  // ----------------------------------------------------------
  function criarHost(sala, callbacks) {
    var ultimoSinal = { 1: 0, 2: 0 };
    var statusAtual = { 1: false, 2: false };
    var fechado = false;

    function registrarSinal(jogador) {
      if (jogador !== 1 && jogador !== 2) return;
      ultimoSinal[jogador] = Date.now();
      atualizarStatus();
    }
    function atualizarStatus() {
      var agora = Date.now();
      var novo = {
        1: agora - ultimoSinal[1] < TIMEOUT_MS,
        2: agora - ultimoSinal[2] < TIMEOUT_MS,
      };
      if (novo[1] !== statusAtual[1] || novo[2] !== statusAtual[2]) {
        statusAtual = novo;
        if (callbacks.aoStatus) callbacks.aoStatus({ 1: novo[1], 2: novo[2] });
      }
    }
    var relogio = setInterval(atualizarStatus, 500);

    function tratarMensagem(msg) {
      if (!msg || (msg.jogador !== 1 && msg.jogador !== 2)) return;
      registrarSinal(msg.jogador);
      if (msg.tipo === "input" && callbacks.aoEntrada) {
        callbacks.aoEntrada(msg.jogador, msg.estado || estadoVazio(), msg.contadores || {});
      }
      if (msg.tipo === "sair") {
        ultimoSinal[msg.jogador] = 0;
        if (callbacks.aoEntrada) callbacks.aoEntrada(msg.jogador, estadoVazio(), {});
        atualizarStatus();
      }
    }

    var canal = null;
    var bc = null;

    if (modoMock()) {
      bc = new BroadcastChannel("jogo-" + sala);
      bc.onmessage = function (ev) {
        var msg = ev.data || {};
        tratarMensagem(msg);
        if (msg.tipo === "ping" || msg.tipo === "input") {
          bc.postMessage({ tipo: "ack", jogador: msg.jogador, ts: Date.now() });
        }
      };
    } else if (configOk() && window.supabase) {
      var cliente = window.supabase.createClient(
        window.CONFIG_JOGO.SUPABASE_URL,
        window.CONFIG_JOGO.SUPABASE_ANON_KEY,
        { realtime: { params: { eventsPerSecond: 50 } } }
      );
      canal = cliente.channel("jogo-" + sala, {
        config: { broadcast: { self: false }, presence: { key: "host" } },
      });
      canal
        .on("broadcast", { event: "input" }, function (m) {
          var p = m.payload || {};
          tratarMensagem({ tipo: "input", jogador: p.jogador, estado: p.estado, contadores: p.contadores });
        })
        .on("broadcast", { event: "ping" }, function (m) {
          var p = m.payload || {};
          tratarMensagem({ tipo: "ping", jogador: p.jogador });
          // o ping carrega o estado completo: reaplica para recuperar de perdas
          if (p.estado) tratarMensagem({ tipo: "input", jogador: p.jogador, estado: p.estado, contadores: p.contadores });
        })
        .on("broadcast", { event: "sair" }, function (m) {
          tratarMensagem({ tipo: "sair", jogador: (m.payload || {}).jogador });
        })
        .on("presence", { event: "sync" }, function () {
          var estado = canal.presenceState();
          Object.keys(estado).forEach(function (chave) {
            (estado[chave] || []).forEach(function (meta) {
              if (meta && (meta.jogador === 1 || meta.jogador === 2)) registrarSinal(meta.jogador);
            });
          });
        })
        .subscribe(function (status) {
          if (status === "SUBSCRIBED") canal.track({ papel: "host", ts: Date.now() });
        });
    } else {
      // Sem Supabase configurado: status fica desconectado e a tela avisa.
      if (callbacks.aoErroConfig) callbacks.aoErroConfig();
    }

    return {
      fechar: function () {
        fechado = true;
        clearInterval(relogio);
        if (bc) bc.close();
        if (canal) canal.unsubscribe();
      },
      status: function () { return { 1: statusAtual[1], 2: statusAtual[2] }; },
      get fechado() { return fechado; },
    };
  }

  // ----------------------------------------------------------
  // Lado do CONTROLE (celular)
  // callbacks: aoStatus(texto, conectadoBool)
  // ----------------------------------------------------------
  function criarControle(sala, jogador, callbacks) {
    var estado = estadoVazio();
    var contadores = { leve: 0, pesado: 0, especial: 0 };
    var conectado = false;
    var ultimoAck = 0;
    var hostPresente = false;
    var fechado = false;

    function avisar(texto, ok) {
      conectado = !!ok;
      if (callbacks.aoStatus) callbacks.aoStatus(texto, conectado);
    }

    var canal = null;
    var bc = null;
    var enviarBruto = null;

    function payload(tipo) {
      return {
        tipo: tipo, jogador: jogador,
        estado: Object.assign({}, estado),
        contadores: Object.assign({}, contadores),
        ts: Date.now(),
      };
    }

    if (modoMock()) {
      bc = new BroadcastChannel("jogo-" + sala);
      bc.onmessage = function (ev) {
        var msg = ev.data || {};
        if (msg.tipo === "ack" && msg.jogador === jogador) {
          ultimoAck = Date.now();
          avisar("Conectado como Jogador " + jogador + " (teste local)", true);
        }
      };
      enviarBruto = function (tipo) { bc.postMessage(payload(tipo)); };
      avisar("Procurando a tela do jogo…", false);
    } else if (!configOk()) {
      avisar("Supabase ainda não configurado (preencha o config.js).", false);
      enviarBruto = function () {};
    } else if (!window.supabase) {
      avisar("Biblioteca do Supabase não carregou. Verifique a internet e recarregue.", false);
      enviarBruto = function () {};
    } else {
      var cliente = window.supabase.createClient(
        window.CONFIG_JOGO.SUPABASE_URL,
        window.CONFIG_JOGO.SUPABASE_ANON_KEY,
        { realtime: { params: { eventsPerSecond: 50 } } }
      );
      canal = cliente.channel("jogo-" + sala, {
        config: { broadcast: { self: false }, presence: { key: "controle-" + jogador } },
      });
      enviarBruto = function (tipo) {
        canal.send({ type: "broadcast", event: tipo, payload: payload(tipo) });
      };
      canal
        .on("presence", { event: "sync" }, function () {
          var presenca = canal.presenceState();
          hostPresente = Object.keys(presenca).some(function (chave) {
            return (presenca[chave] || []).some(function (m) { return m && m.papel === "host"; });
          });
          if (hostPresente) avisar("Conectado como Jogador " + jogador, true);
          else avisar("Conectado à sala — aguardando a tela do jogo…", false);
        })
        .subscribe(function (status) {
          if (status === "SUBSCRIBED") {
            canal.track({ papel: "controle", jogador: jogador, ts: Date.now() });
            avisar("Conectado à sala — aguardando a tela do jogo…", false);
            enviarBruto("ping");
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            avisar("Falha de conexão. Tentando de novo…", false);
          }
        });
    }

    // heartbeat: mantém presença e reaplica o estado completo
    var relogio = setInterval(function () {
      if (fechado) return;
      enviarBruto("ping");
      if (modoMock() && Date.now() - ultimoAck > TIMEOUT_MS && conectado) {
        avisar("Procurando a tela do jogo…", false);
      }
    }, 1200);

    return {
      // Atualiza um botão e envia na hora se mudou.
      definirBotao: function (botao, apertado) {
        if (!(botao in estado)) return;
        if (estado[botao] === apertado) return;
        estado[botao] = apertado;
        if (apertado && botao in contadores) contadores[botao]++;
        enviarBruto("input");
      },
      estado: function () { return Object.assign({}, estado); },
      fechar: function () {
        fechado = true;
        clearInterval(relogio);
        try { enviarBruto("sair"); } catch (e) { /* ignora */ }
        if (bc) bc.close();
        if (canal) canal.unsubscribe();
      },
    };
  }

  window.RedeJogo = {
    criarHost: criarHost,
    criarControle: criarControle,
    configOk: configOk,
    modoMock: modoMock,
    estadoVazio: estadoVazio,
  };
})();
