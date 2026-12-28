// ============================================================
// Motor do Jogo de Luta da Família (protótipo de blocos)
// Mecânica primeiro: tamanhos, alcances e alturas reais de golpe,
// impacto em camadas (flash, partículas, hitstop, knockback,
// tremor, dano flutuante, som sintetizado) e toggle de hitboxes.
// Todos os números de balanceamento vivem na tabela PERSONAGENS.
// ============================================================
(function () {
  "use strict";

  // Resolução lógica interna fixa (unidades do jogo, não px
  // físicos): física, hitboxes e alturas (Bia 165, Luke 64) vivem
  // neste espaço 960×540. A tela só multiplica tudo por um único
  // fator (escala X == escala Y), então a proporção entre os
  // personagens é idêntica no celular, no computador e na TV.
  var LARGURA = 960;
  var ALTURA = 540;
  var CHAO = 470;
  var BORDA = 46;

  // Fator único para caber a arena lógica no espaço disponível
  // sem distorcer (letterbox): o menor dos dois eixos manda.
  function escalaParaTela(larguraDisp, alturaDisp) {
    if (!(larguraDisp > 0) || !(alturaDisp > 0)) return 1;
    return Math.min(larguraDisp / LARGURA, alturaDisp / ALTURA);
  }

  // ----------------------------------------------------------
  // TABELA DE PERSONAGENS — balanceamento em um lugar só
  // altura/largura em px (hitbox); velocidade px/frame; alcance
  // multiplica o alcance dos golpes; dano multiplica o dano base.
  //
  // Altura visual proporcional (comprimida) a partir da altura
  // real: alturaVisual = 165 × √(alturaRealM ÷ 1,65). A raiz
  // quadrada preserva quem é maior e a diferença relativa sem o
  // Luke (25cm) virar um borrão de 25px nem a Bia (1,65m) estourar
  // a arena: Bia = 165px, Luke = 64px (razão 2,57×; a real é 6,6×).
  // Quem ainda não tem alturaRealM mantém o tamanho visual atual
  // (o da hitbox, bloco) até o Augusto passar a altura real.
  // ----------------------------------------------------------
  var ALTURA_REAL_REFERENCIA_M = 1.65;
  var ALTURA_VISUAL_REFERENCIA_PX = 165;
  var EXPOENTE_ALTURA = 0.5;
  function alturaVisualDe(cfg) {
    if (typeof cfg.alturaRealM !== "number") return cfg.altura;
    return Math.round(ALTURA_VISUAL_REFERENCIA_PX *
      Math.pow(cfg.alturaRealM / ALTURA_REAL_REFERENCIA_M, EXPOENTE_ALTURA));
  }

  var PERSONAGENS = {
    voce: {
      nome: "Você", cor: "#3b82f6", corEscura: "#1d4ed8",
      // alturaRealM: aguardando o Augusto passar (mantém 150px)
      largura: 56, altura: 150, velocidade: 4.3, pulo: 13.6,
      vida: 100, dano: 1.0, alcance: 1.0, cachorro: false,
      descricao: "Equilibrado em tudo.", efeitoGolpe: "corte",
    },
    namorada: {
      nome: "Bia", cor: "#ec4899", corEscura: "#be185d",
      // hitbox escalada com o visual 150->165px (×1,1): 48×138 -> 53×152
      largura: 53, altura: 152, velocidade: 5.15, pulo: 14.6,
      alturaRealM: 1.65,
      vida: 94, dano: 0.83, alcance: 0.92, cachorro: false,
      descricao: "Psicóloga recém-formada (1,65m). Rápida, lê a mente e derruba com regressão!",
      efeitoGolpe: "mente", sprite: "namorada",
      corAura: "#a855f7",
      filtroAura: "brightness(1.45) saturate(2.2) hue-rotate(38deg)",
    },
    sogro: {
      nome: "Sogro", cor: "#f97316", corEscura: "#c2410c",
      // alturaRealM: aguardando o Augusto passar (mantém 168px)
      largura: 76, altura: 168, velocidade: 3.2, pulo: 11.6,
      vida: 122, dano: 1.32, alcance: 1.16, cachorro: false,
      descricao: "Grande, lento e forte.", efeitoGolpe: "corte",
    },
    pai: {
      nome: "Pai", cor: "#22c55e", corEscura: "#15803d",
      // alturaRealM: aguardando o Augusto passar (mantém 152px)
      largura: 60, altura: 152, velocidade: 3.9, pulo: 12.6,
      vida: 116, dano: 1.05, alcance: 1.02, cachorro: false,
      descricao: "Muita vida, aguenta pancada.", efeitoGolpe: "corte",
    },
    cachorro: {
      nome: "Luke", cor: "#d6a35c", corEscura: "#a16207",
      // hitbox escalada com o visual 90->64px (×0,711): 68×58 -> 48×41
      largura: 48, altura: 41, velocidade: 6.3, pulo: 15.5,
      alturaRealM: 0.25,
      vida: 94, dano: 0.9, alcance: 0.82, cachorro: true,
      descricao: "O yorkshire da família (25cm). Baixinho e veloz, morde a canela — e o golpe forte gruda! Especial cheio: uiva e vira pastor alemão de 1m!", efeitoGolpe: "mordida",
      sprite: "luke",
      // Especial de transformação: barra cheia + especial = uivo de
      // ~0,5s (vulnerável; apanhar cancela e perde metade da barra) e
      // vira pastor alemão de 1m (visual 128 pela fórmula). A barra
      // drena de 100 a 0 em 10s e é o relógio da forma; tudo fica
      // mais forte (dano ×1,5, velocidade +30%, crítico 20%).
      formaPastor: {
        alturaRealM: 1.0,
        largura: 88, altura: 118, // hitbox do cachorro grande
        dano: 1.5, velocidade: 1.3, pulo: 1.12, critico: 0.20,
        uivoFrames: 30, duracaoFrames: 600, reversaoFrames: 84,
      },
    },
  };
  var ORDEM = ["voce", "namorada", "sogro", "pai", "cachorro"];

  // ----------------------------------------------------------
  // SPRITES — personagens com arte de verdade (os demais seguem
  // como blocos). Quadros 512x512 transparentes, ancorados pela
  // linha do chão (y=478 no canvas da sprite, personagem em pé
  // com ~330px). alturaDesenho (altura visual em pé no jogo) é
  // derivada de alturaRealM pela fórmula de proporção comprimida
  // (ver PERSONAGENS), não um número solto aqui; a hitbox continua
  // sendo a da tabela PERSONAGENS.
  // Gerados por ferramentas/processar_sprites.py.
  // ----------------------------------------------------------
  var SPRITES = {
    luke: {
      pasta: "sprites/luke/",
      personagem: "cachorro",
      selecao: "idle_01.png",
      // card proporcional à Bia (90px p/ 1,65m): Luke visual ~35px;
      // a imagem é o canvas 512 inteiro (cachorro ~330px nele)
      alturaSelecao: 54,
      // sombra de contato por pose: [largura total, deslocamento do
      // centro] em px do jogo, medidos na base real de cada sprite
      // (faixa inferior do canvas) e escalados p/ o visual de 64px
      // (×64/90); lista = um valor por quadro
      sombra: {
        idle: [58, -1], andar: [60, -1], pular: [58, -1],
        leve: [77, -3], pesado: [73, -1], defesa: [64, -1],
        apanhando: [63, -1],
        derrubado: [[60, -6], [78, -4], [84, 0]],
        levantando: [[82, 0], [77, -2]],
        ko: [84, 0], vitoria: [67, -1], uivo: [50, -2],
        // transformação: sombra cresce junto com o corpo (medida
        // na base de cada quadro, já com a escala interpolada)
        transforma: [[43, -3], [47, -2], [53, -2], [62, -2],
                     [81, -4], [92, -5], [84, -8], [125, 6]],
      },
      animacoes: {
        idle: ["idle_01.png", "idle_02.png", "idle_03.png",
               "idle_04.png", "idle_05.png", "idle_06.png"],
        andar: ["andar_01.png", "andar_02.png", "andar_03.png",
                "andar_04.png", "andar_05.png", "andar_06.png"],
        pular: ["pular_01.png"],
        leve: ["mordida_leve_01.png", "mordida_leve_02.png",
               "mordida_leve_03.png", "mordida_leve_04.png"],
        pesado: ["mordida_pesada_01.png", "mordida_pesada_02.png",
                 "mordida_pesada_03.png", "mordida_pesada_04.png",
                 "mordida_pesada_05.png"],
        defesa: ["defesa_01.png"],
        apanhando: ["apanhando_01.png", "apanhando2_01.png"],
        derrubado: ["derrubado_01.png", "derrubado_02.png",
                    "derrubado_03.png"],
        levantando: ["levantando_01.png", "levantando_02.png"],
        ko: ["ko_01.png", "ko_02.png"],
        vitoria: ["vitoria_01.png", "vitoria_02.png", "vitoria_03.png",
                  "vitoria_04.png", "vitoria_05.png", "vitoria_06.png"],
        // uivo sentado (especial de transformação): 4 quadros em
        // sequência ao longo dos 30 frames do uivo
        uivo: ["uivo_01.png", "uivo_02.png", "uivo_03.png", "uivo_04.png"],
        // transformação completa (yorkshire uivando e crescendo até
        // pastor, 8 quadros sem coleira): substitui o uivo sentado
        // durante os 30 frames; escala de desenho interpola em
        // quadroSprite p/ o crescimento fechar em 64 -> 128
        transforma: ["transforma_01.png", "transforma_02.png",
                     "transforma_03.png", "transforma_04.png",
                     "transforma_05.png", "transforma_06.png",
                     "transforma_07.png", "transforma_08.png"],
      },
    },
    // Pastor alemão (forma transformada do Luke, 1m -> 128): arte
    // própria em sprites/pastor/ com os mesmos nomes de animação do
    // Luke; defSpriteDe() troca p/ esta def enquanto l.pastor.
    // leve/baixo/pesado-grudenta usam a mesma mordida por fases;
    // defesa/agachado é a cabeça baixa se sacudindo; KO deitado de
    // lado com olho em X. Arte SEM coleira (pedido do Augusto).
    // reverte: encolhendo de volta p/ yorkshire ao zerar a barra.
    pastor: {
      pasta: "sprites/pastor/",
      personagem: "cachorro",
      alturaRealM: 1.0,
      msIdle: 220,
      msAndar: 95,
      // sombra de contato por pose, medida na base real das sprites
      // e escalada p/ o visual de 128 (corpo comprido = sombra larga)
      sombra: {
        idle: [126, 2], andar: [112, -2], pular: [98, -9],
        leve: [144, 4], pesado: [144, 4],
        defesa: [130, 4], agachado: [130, 4], apanhando: [120, -14],
        derrubado: [[104, -19], [142, -4], [142, -4]],
        levantando: [130, 4],
        ko: [142, -4], vitoria: [118, -4],
        // reversão: sombra encolhe junto (medida por quadro)
        reverte: [[92, -1], [88, -4], [80, -4], [55, 0],
                  [53, -3], [49, -7], [61, -3], [68, -2]],
      },
      animacoes: {
        idle: ["idle_01.png", "idle_02.png", "idle_03.png", "idle_04.png"],
        andar: ["andar_01.png", "andar_02.png", "andar_03.png",
                "andar_04.png", "andar_05.png", "andar_06.png"],
        pular: ["pular_01.png"],
        leve: ["mordida_01.png", "mordida_02.png",
               "mordida_03.png", "mordida_04.png"],
        pesado: ["mordida_01.png", "mordida_02.png",
                 "mordida_03.png", "mordida_04.png"],
        defesa: ["defesa_01.png"],
        agachado: ["defesa_01.png"],
        apanhando: ["apanhando_01.png", "apanhando_02.png"],
        derrubado: ["derrubado_01.png", "derrubado_02.png",
                    "derrubado_03.png"],
        levantando: ["levantando_01.png", "idle_01.png"],
        ko: ["ko_01.png", "ko_02.png"],
        vitoria: ["vitoria_01.png", "vitoria_02.png",
                  "vitoria_03.png", "vitoria_04.png"],
        reverte: ["reverte_01.png", "reverte_02.png", "reverte_03.png",
                  "reverte_04.png", "reverte_05.png", "reverte_06.png",
                  "reverte_07.png", "reverte_08.png"],
      },
    },
    // Psicóloga completa (Partes 1+2+3): idle/andar/leve/pesado/
    // regressão + pular/defesa/apanhando/derrubada + KO no divã,
    // vitória sentada anotando e grudada (Luke na canela dela, arte
    // específica do grude). mapaAtaque: baixo e varredura são a
    // Regressão (pêndulo baixo); especial provisório cicla o
    // arremesso de livro do pesado. vitoriaSequencia: senta, anota,
    // fecha a prancheta e ergue o pêndulo (1->4, depois alterna 3/4)
    // em vez de loopar todos os quadros.
    namorada: {
      pasta: "sprites/namorada/",
      personagem: "namorada",
      selecao: "selecao.png",
      alturaSelecao: 90, // recorte justo: cabe inteiro no card
      msIdle: 210,
      msAndar: 120,
      vitoriaSequencia: true,
      // sombra de contato por pose (idem Luke), escalada p/ o visual
      // de 165px (×1,1): idle estreita sob os pés (deslocada p/ trás,
      // a prancheta puxa o centro da sprite), KO larga acompanhando
      // o divã, vitória a cadeira
      sombra: {
        idle: [55, -12], andar: [68, -3], pular: [62, -4],
        leve: [88, -7], pesado: [86, -3], regressao: [97, -1],
        defesa: [95, 0], agachado: [92, 0], apanhando: [95, 10],
        derrubado: [[84, 15], [141, 0], [141, 0]],
        levantando: [[81, -4], [59, -6]],
        ko: [202, -4], vitoria: [114, 1], grudada: [77, -3],
        // grudada-pastor: base larga (pastor + Bia), medida por quadro
        "grudada-pastor": [[128, -6], [124, 6], [138, 6], [148, -2]],
      },
      mapaAtaque: {
        leve: "leve", baixo: "regressao", pesado: "pesado",
        varredura: "regressao", especial: "pesado",
      },
      animacoes: {
        idle: ["idle_01.png", "idle_02.png", "idle_03.png",
               "idle_04.png", "idle_05.png"],
        andar: ["andar_01.png", "andar_02.png", "andar_03.png",
                "andar_04.png", "andar_05.png", "andar_06.png"],
        pular: ["pular_01.png", "pular_02.png", "pular_03.png"],
        leve: ["leve_01.png", "leve_02.png", "leve_03.png", "leve_04.png"],
        pesado: ["pesado_01.png", "pesado_02.png", "pesado_03.png",
                 "pesado_04.png", "pesado_05.png"],
        regressao: ["regressao_01.png", "regressao_02.png",
                    "regressao_03.png", "regressao_04.png"],
        // defesa_01 em pé / defesa_02 encolhida (também é o agachado:
        // prancheta na frente, "limites saudáveis")
        defesa: ["defesa_01.png", "defesa_02.png"],
        agachado: ["defesa_02.png"],
        apanhando: ["apanhando_01.png", "apanhando_02.png",
                    "apanhando_03.png"],
        derrubado: ["derrubada_01.png", "derrubada_02.png",
                    "derrubada_02.png"],
        levantando: ["derrubada_03.png", "derrubada_04.png"],
        ko: ["ko_01.png", "ko_02.png"],
        vitoria: ["vitoria_01.png", "vitoria_02.png",
                  "vitoria_03.png", "vitoria_04.png"],
        // Luke grudado na canela dela tentando se soltar: substitui
        // o Luke desenhado por cima quando ela é a defensora
        grudada: ["grudada_01.png", "grudada_02.png",
                  "grudada_03.png", "grudada_04.png"],
        // pastor alemão grudado na cintura dela (mini-jogo do grude)
        "grudada-pastor": ["grudada-pastor_01.png", "grudada-pastor_02.png",
                           "grudada-pastor_03.png", "grudada-pastor_04.png"],
      },
    },
  };
  // pré-carrega todas as sprites; enquanto não carrega (ou se falhar),
  // o desenho cai para o bloco de sempre.
  Object.keys(SPRITES).forEach(function (chaveSprite) {
    var def = SPRITES[chaveSprite];
    // altura visual derivada da altura real (proporção comprimida);
    // a forma pastor declara a própria alturaRealM (1,0m -> 128)
    def.alturaDesenho = alturaVisualDe(
      typeof def.alturaRealM === "number"
        ? { alturaRealM: def.alturaRealM }
        : PERSONAGENS[def.personagem]);
    def.imagens = {};
    Object.keys(def.animacoes).forEach(function (anim) {
      def.imagens[anim] = def.animacoes[anim].map(function (arquivo) {
        var img = new Image();
        img.src = def.pasta + arquivo;
        return img;
      });
    });
  });

  // ----------------------------------------------------------
  // FÍSICA estilo Street Fighter II / MUGEN (princípios, números
  // nossos): frame data explícito por golpe (startup/ativo/
  // recovery), hitstun e blockstun proporcionais à força,
  // pushback nos DOIS lutadores ao defender (quem defende empurra
  // o atacante para trás), transferência de pushback no canto,
  // knockback com atrito, arco de pulo com ápice breve e queda
  // mais rápida, pouso com recovery curta e chip damage só em
  // golpe pesado/especial (nunca mata: para em 1 de vida).
  // O ritmo continua o lento aprovado pelo Augusto: os frames
  // abaixo já são os finais a 60fps, sem multiplicador escondido.
  // ----------------------------------------------------------
  var FISICA = {
    gravidadeSubida: 0.68,   // sobe rápido
    gravidadeApice: 0.70,    // breve suspensão no topo do pulo
    gravidadeQueda: 1.38,    // cai mais rápido do que sobe
    faixaApice: 2.2,         // |vy| abaixo disso = ápice
    controleAereo: 0.32,     // aceleração lateral máxima no ar
    pousoFrames: 5,          // recovery curta ao pousar (pode defender)
    atritoImpulso: 0.80,     // decay do knockback/pushback por frame
    pushbackDefensor: 0.55,  // fração do empurrão em quem defende
    pushbackAtacante: 0.45,  // fração que volta p/ quem atacou (SF)
    pushbackCanto: 0.85,     // transferência quando o canto barra
    chipFracao: 0.12,        // chip do pesado/especial defendido
  };
  // Gravidade por fase do pulo (arco estilo SF).
  function gravidadeAtual(vy) {
    if (Math.abs(vy) < FISICA.faixaApice) return FISICA.gravidadeApice;
    return vy < 0 ? FISICA.gravidadeSubida : FISICA.gravidadeQueda;
  }

  // Golpes: frames a 60fps. banda = altura do golpe medida a partir
  // dos pés (baixo..alto). É isso que faz o soco alto passar por
  // cima do cachorro e de quem agacha.
  // inicio = startup, ativo = frames que acertam, fim = recovery,
  // atordoa = hitstun, bloqueio = blockstun. Vantagem aproximada
  // acertando no 1º frame ativo: leve ~0/+2 (seguro de perto),
  // pesado defendido ~-10/-12 (punível), varredura defendida ~-13.
  function golpesDe(cfg, pastor) {
    if (cfg.cachorro && pastor) {
      // Pastor alemão (1m): focinho grande morde na cintura (bandas
      // médias), alcance maior e empurrão mais forte. O dano x1,5
      // entra pelo multiplicador do lutador (danoTick 4 p/ o tick
      // arredondar p/ 5: grudenta 9+5+5=19). O "especial" aqui é
      // só reserva: na forma, o botão especial não faz nada.
      return {
        leve:    { nome: "Mordida",      inicio: 8,  ativo: 6, fim: 14, alcance: 80, bandaBaixo: 30, bandaAlto: 84, dano: 6,  empurrao: 5,   atordoa: 22, bloqueio: 17 },
        // dash: 5 frames a 11 un./frame (55 un.) logo antes da
        // mordida; alcance menor compensa o fechamento de distância
        pesado:  { nome: "Mordida grudenta", inicio: 18, ativo: 8, fim: 26, alcance: 78, bandaBaixo: 28, bandaAlto: 80, dano: 11, empurrao: 9, atordoa: 30, bloqueio: 21,
                   dashFrames: 5, dashVelocidade: 11,
                   gruda: true, danoInicial: 7, danoTick: 4, ticks: 2, duracaoGrude: 156 },
        baixo:   { nome: "Mordida",      inicio: 8,  ativo: 6, fim: 14, alcance: 80, bandaBaixo: 8,  bandaAlto: 48, dano: 6,  empurrao: 5,   atordoa: 22, bloqueio: 17 },
        varredura:{ nome: "Mordida forte",inicio: 21, ativo: 8, fim: 28, alcance: 88, bandaBaixo: 2,  bandaAlto: 44, dano: 10, empurrao: 8,  atordoa: 26, bloqueio: 20, derruba: true },
        especial:{ nome: "Uivo",         inicio: 13, ativo: 26, fim: 36, alcance: 86, bandaBaixo: 28, bandaAlto: 90, dano: 17, empurrao: 11, atordoa: 38, bloqueio: 26, avanca: 11, derruba: true },
      };
    }
    if (cfg.cachorro) {
      // bandas escaladas com o corpo menor: mordida na canela.
      // Leve rápido e seguro de perto (identidade do Luke);
      // pesado é compromisso: dash + grude, punível se defendido.
      return {
        leve:    { nome: "Mordida",      inicio: 7,  ativo: 6, fim: 13, alcance: 59, bandaBaixo: 4,  bandaAlto: 31, dano: 6,  empurrao: 3.5, atordoa: 22, bloqueio: 17 },
        // dash: 5 frames a 9 un./frame (45 un.) logo antes da
        // mordida; alcance menor compensa o fechamento de distância
        pesado:  { nome: "Mordida grudenta", inicio: 17, ativo: 8, fim: 24, alcance: 55, bandaBaixo: 6,  bandaAlto: 38, dano: 11, empurrao: 7,  atordoa: 30, bloqueio: 21,
                   dashFrames: 5, dashVelocidade: 9,
                   gruda: true, danoInicial: 7, danoTick: 3, ticks: 2, duracaoGrude: 156 },
        baixo:   { nome: "Mordida",      inicio: 7,  ativo: 6, fim: 13, alcance: 59, bandaBaixo: 3,  bandaAlto: 27, dano: 6,  empurrao: 3.5, atordoa: 20, bloqueio: 16 },
        varredura:{ nome: "Mordida forte",inicio: 20, ativo: 8, fim: 26, alcance: 67, bandaBaixo: 2,  bandaAlto: 24, dano: 10, empurrao: 6,  atordoa: 26, bloqueio: 20, derruba: true },
        // especial do Luke não é golpe: é o uivo que transforma em
        // pastor alemão (ver tentarAtacar); esta entrada é reserva
        especial:{ nome: "Uivo", inicio: 13, ativo: 26, fim: 36, alcance: 69, bandaBaixo: 3,  bandaAlto: 43, dano: 17, empurrao: 11, atordoa: 38, bloqueio: 26, avanca: 11, derruba: true },
      };
    }
    if (cfg.sprite === "namorada") {
      // Bia: controle e alcance. Leve alto passa por cima do Luke;
      // Diagnóstico (pesado) e Regressão (baixo/varredura) são as
      // ferramentas contra ele, fortes mas puníveis se defendidos.
      return {
        leve:    { nome: "Escuta Ativa", inicio: 9,  ativo: 6, fim: 15, alcance: 50, bandaBaixo: cfg.altura - 44, bandaAlto: cfg.altura - 8, dano: 6, empurrao: 3, atordoa: 20, bloqueio: 16 },
        pesado:  { nome: "Diagnóstico",  inicio: 20, ativo: 8, fim: 27, alcance: 62, bandaBaixo: 34, bandaAlto: 96,  dano: 11, empurrao: 6.5, atordoa: 30, bloqueio: 22 },
        baixo:   { nome: "Regressão",    inicio: 11, ativo: 6, fim: 17, alcance: 58, bandaBaixo: 8,  bandaAlto: 48,  dano: 5,  empurrao: 2.5, atordoa: 20, bloqueio: 16 },
        varredura:{ nome: "Regressão",   inicio: 22, ativo: 8, fim: 28, alcance: 66, bandaBaixo: 2,  bandaAlto: 34,  dano: 9,  empurrao: 5,   atordoa: 26, bloqueio: 20, derruba: true },
        especial:{ nome: "Especial",     inicio: 15, ativo: 24, fim: 36, alcance: 58, bandaBaixo: 34, bandaAlto: 110, dano: 17, empurrao: 11,  atordoa: 38, bloqueio: 26, avanca: 10.5, derruba: true },
      };
    }
    return {
      leve:    { nome: "Soco",     inicio: 9,  ativo: 6, fim: 15, alcance: 50, bandaBaixo: cfg.altura - 44, bandaAlto: cfg.altura - 8,  dano: 6,  empurrao: 3,   atordoa: 20, bloqueio: 16 },
      pesado:  { nome: "Chute",    inicio: 19, ativo: 8, fim: 27, alcance: 62, bandaBaixo: 34, bandaAlto: 96,  dano: 11, empurrao: 6.5, atordoa: 30, bloqueio: 22 },
      baixo:   { nome: "Soco baixo", inicio: 11, ativo: 6, fim: 17, alcance: 58, bandaBaixo: 8, bandaAlto: 48, dano: 5,  empurrao: 2.5, atordoa: 20, bloqueio: 16 },
      varredura:{ nome: "Varredura", inicio: 22, ativo: 8, fim: 28, alcance: 66, bandaBaixo: 2, bandaAlto: 34, dano: 9,  empurrao: 5,   atordoa: 26, bloqueio: 20, derruba: true },
      especial:{ nome: "Especial", inicio: 15, ativo: 24, fim: 36, alcance: 58, bandaBaixo: 34, bandaAlto: 110, dano: 17, empurrao: 11,  atordoa: 38, bloqueio: 26, avanca: 10.5, derruba: true },
    };
  }

  function entradaVazia() {
    return { left: false, right: false, up: false, down: false, leve: false, pesado: false, especial: false };
  }

  // ----------------------------------------------------------
  // MINI-JOGO DO GRUDE (mordida grudenta do Luke, yorkshire ou
  // pastor, contra qualquer defensor): a câmera dá zoom na
  // mordida e os dois jogadores apertam os botões de golpe
  // repetidamente — defensor p/ se soltar, atacante p/ segurar.
  // Tetos p/ não virar infinito: extensão máxima de ~1s e no
  // máximo 1 tick de dano extra (só se segurar de verdade).
  // ----------------------------------------------------------
  // Ritmo geral (Augusto, 2ª rodada: "ainda achei muito
  // acelerado tudo"): cadência dos sprites bem mais lenta
  // (RITMO_ANIM 1.75), golpes mais longos (ver ritmoGolpes) e
  // andar ~25% mais lento que a versão anterior — luta calma e
  // legível, quase câmera lenta, com input imediato.
  var RITMO_ANIM = 1.75;
  var MINI_GRUDE = {
    zoom: 1.7,              // zoom da câmera durante o grude
    zoomSuavidade: 0.045,   // entrada/saída do zoom bem lenta
    focoSuavidade: 0.06,
    defensorCorte: 12,      // frames cortados por aperto do defensor
    atacanteExtensao: 6,    // frames estendidos por aperto do atacante
    extensaoMax: 60,        // teto da extensão (~1s além da base)
    tickExtraExtensaoMin: 24, // extensão mínima p/ ganhar o tick extra
    cpuIntervalo: 24,       // CPU aperta a cada 24 frames (~2,5x/s)
  };

  // ----------------------------------------------------------
  function Lutador(chave, x, direcao) {
    this.chave = chave;
    this.cfg = PERSONAGENS[chave];
    this.golpes = golpesDe(this.cfg);
    this.x = x;
    this.y = CHAO; // posição dos pés
    this.vy = 0;
    this.direcao = direcao; // 1 direita, -1 esquerda
    this.vidaMax = this.cfg.vida;
    this.vida = this.vidaMax;
    this.especial = 0; // 0..100
    this.vitorias = 0;
    this.agachado = false;
    this.ataque = null; // {tipo, golpe, frame, acertou}
    this.atordoado = 0;
    this.defendendo = 0; // frames de blockstun
    this.derrubado = 0;
    this.flash = 0;
    this.impulsoX = 0;
    this.vxPulo = 0;      // momento horizontal do pulo (controle aéreo limitado)
    this.pouso = 0;       // recovery curta ao pousar (pode defender)
    this.quedaDura = false; // acertado no ar por golpe forte: cai derrubado
    this.grudado = 0;     // frames restantes grudado no oponente (atacante)
    this.preso = 0;       // frames restantes com o Luke grudado (defensor)
    this.invulneravel = 0; // respiro depois de se soltar do grude
    this.uivando = 0;     // frames restantes do uivo de transformação
    this.revertendo = 0;  // frames restantes encolhendo p/ yorkshire
    this.pastor = false;  // forma pastor alemão ativa (barra drenando)
    this.entradaAnterior = entradaVazia();
    this.iaProximaDecisao = 0;
    this.iaEntrada = entradaVazia();
    this.iaApertos = {};
  }
  // --- forma atual (Luke 25cm x pastor alemão 1m) ---
  // Tudo que depende do tamanho/buff lê daqui, nunca de cfg direto,
  // para a transformação valer em hitbox, sombra, HUD e dano.
  Lutador.prototype.forma = function () {
    return this.pastor && this.cfg.formaPastor ? this.cfg.formaPastor : null;
  };
  Lutador.prototype.alturaRealEfetiva = function () {
    var f = this.forma();
    return f ? f.alturaRealM : this.cfg.alturaRealM;
  };
  Lutador.prototype.alturaVisual = function () {
    return alturaVisualDe({
      alturaRealM: this.alturaRealEfetiva(), altura: this.cfg.altura,
    });
  };
  Lutador.prototype.larguraAtual = function () {
    var f = this.forma();
    return f ? f.largura : this.cfg.largura;
  };
  Lutador.prototype.alturaHitbox = function () {
    var f = this.forma();
    return f ? f.altura : this.cfg.altura;
  };
  Lutador.prototype.velocidadeAtual = function () {
    var f = this.forma();
    return this.cfg.velocidade * 0.68 * (f ? f.velocidade : 1); // andar bem mais lento (ritmo geral)
  };
  Lutador.prototype.puloAtual = function () {
    var f = this.forma();
    return this.cfg.pulo * (f ? f.pulo : 1);
  };
  Lutador.prototype.multiplicadorDano = function () {
    var f = this.forma();
    return this.cfg.dano * (f ? f.dano : 1);
  };
  Lutador.prototype.chanceCritico = function () {
    var f = this.forma();
    return f ? f.critico : 0.10;
  };
  Lutador.prototype.nomeExibido = function () {
    return this.pastor ? "LUKE 🐺" : this.cfg.nome;
  };
  Lutador.prototype.alturaAtual = function () {
    if (this.derrubado > 0) return 34;
    return this.agachado && this.noChao()
      ? this.alturaHitbox() * 0.62 : this.alturaHitbox();
  };
  Lutador.prototype.noChao = function () { return this.y >= CHAO - 0.01; };
  Lutador.prototype.caixaCorpo = function () {
    var h = this.alturaAtual();
    var w = this.derrubado > 0 ? this.alturaHitbox() * 0.9 : this.larguraAtual();
    return { x: this.x - w / 2, y: this.y - h, w: w, h: h };
  };
  Lutador.prototype.caixaGolpe = function () {
    if (!this.ataque) return null;
    var g = this.ataque.golpe;
    var f = this.ataque.frame;
    if (f < g.inicio || f >= g.inicio + g.ativo) return null;
    var alcance = g.alcance * this.cfg.alcance;
    var frente = this.x + (this.larguraAtual() / 2) * this.direcao;
    return {
      x: this.direcao > 0 ? frente : frente - alcance,
      y: this.y - g.bandaAlto,
      w: alcance,
      h: g.bandaAlto - g.bandaBaixo,
    };
  };
  Lutador.prototype.ocupado = function () {
    return this.ataque || this.atordoado > 0 || this.defendendo > 0 ||
      this.derrubado > 0 || this.grudado > 0 || this.preso > 0 ||
      this.uivando > 0 || this.revertendo > 0 || this.pouso > 0;
  };

  function colidem(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // ----------------------------------------------------------
  // Partida
  // opcoes: { p1, p2 (chaves), fontes: [fn|null, fn|null],
  //           cpu: [bool, bool], aoFim(vencedorIdx) }
  // fonte() devolve a entrada atual daquele jogador.
  // ----------------------------------------------------------
  function criarPartida(canvas, opcoes) {
    var ctx = canvas.getContext("2d");

    // Escala responsiva: o desenho continua em unidades lógicas
    // 960×540; só o tamanho exibido e a resolução do backing
    // store mudam com a tela (nitidez via devicePixelRatio).
    // Redimensionar/girar o aparelho não toca no estado da luta.
    var escalaRender = 1;
    function ajustarCanvas() {
      var palco = canvas.parentElement || null;
      // largura disponível = recipiente do palco (a largura do
      // palco em si é definida aqui, então não serve de referência)
      var recipiente = palco && palco.parentElement ? palco.parentElement : palco;
      var larguraDisp = (recipiente && recipiente.clientWidth) ||
        window.innerWidth || LARGURA;
      var alturaDisp = window.innerHeight || ALTURA;
      if (palco && palco.getBoundingClientRect) {
        // espaço do topo do palco até o fim da janela, reservando
        // a fileira de botões abaixo da arena
        var topo = Math.max(0, palco.getBoundingClientRect().top);
        var rodape = canvas.ownerDocument &&
          canvas.ownerDocument.querySelector(".rodape-luta");
        var reserva = rodape ? rodape.offsetHeight + 26 : 0;
        alturaDisp = Math.max(160, alturaDisp - topo - reserva);
      }
      var escala = escalaParaTela(larguraDisp, alturaDisp);
      var larguraCss = Math.max(160, Math.floor(LARGURA * escala));
      var alturaCss = Math.round(larguraCss * ALTURA / LARGURA);
      var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      // teto de backing store (2880px de largura) p/ TV/4K não
      // estourar memória; o fator continua igual nos dois eixos
      escalaRender = Math.min((larguraCss / LARGURA) * dpr, 3);
      canvas.width = Math.round(LARGURA * escalaRender);
      canvas.height = Math.round(ALTURA * escalaRender);
      if (canvas.style) {
        canvas.style.width = larguraCss + "px";
        canvas.style.height = alturaCss + "px";
      }
      // palco acompanha o canvas p/ indicadores/sobreposição
      // (absolutos) alinharem com a arena em qualquer tela
      if (palco && palco.classList && palco.classList.contains("palco")) {
        palco.style.width = larguraCss + "px";
      }
    }
    ajustarCanvas();
    var aoRedimensionar = function () { ajustarCanvas(); };
    if (window.addEventListener) {
      window.addEventListener("resize", aoRedimensionar);
      window.addEventListener("orientationchange", aoRedimensionar);
      if (window.visualViewport && window.visualViewport.addEventListener) {
        window.visualViewport.addEventListener("resize", aoRedimensionar);
      }
    }

    var lutadores = [
      new Lutador(opcoes.p1, 300, 1),
      new Lutador(opcoes.p2, 660, -1),
    ];
    var cpu = (opcoes.cpu || [false, true]).slice();
    var fontes = opcoes.fontes || [null, null];
    // tipo de entrada de cada jogador p/ os prompts do mini-jogo
    // do grude mostrarem o botão certo: "teclado" | "celular" | "cpu"
    var fontesTipo = (opcoes.fontesTipo || []).slice();
    [0, 1].forEach(function (i) {
      if (!fontesTipo[i]) fontesTipo[i] = cpu[i] ? "cpu" : "teclado";
    });
    // câmera do mini-jogo do grude: zoom/foco suavizados (só visual;
    // física e hitboxes continuam em unidades lógicas da arena)
    var camera = { zoom: 1, focoX: LARGURA / 2, focoY: ALTURA / 2 };

    var fase = "intro"; // intro | luta | ko | fim
    var faseFrame = 0;
    var round = 1;
    var tempo = 60 * 60;
    var anuncio = "";
    var hitstop = 0;
    var tremor = 0;
    var particulas = [];
    var efeitos = []; // slash (arco de corte) e linhas de velocidade
    var rastros = []; // fantasmas da sprite durante avanços (ghost trail)
    var textos = [];
    var grude = null; // {atacante, defensor, tempo, ticks} da mordida grudenta
    var rngCritico = Math.random;
    var mostrarHitboxes = false;
    var pausado = false;
    var rodando = true;
    var vencedorPartida = -1;
    var ultimoTempo = performance.now();
    var acumulador = 0;
    var audioCtx = null;

    function som(freq, dur, tipo, volume) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === "suspended") audioCtx.resume();
        var osc = audioCtx.createOscillator();
        var ganho = audioCtx.createGain();
        osc.type = tipo || "square";
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.4), audioCtx.currentTime + dur);
        ganho.gain.setValueAtTime(volume || 0.12, audioCtx.currentTime);
        ganho.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        osc.connect(ganho).connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + dur);
      } catch (e) { /* sem som, sem problema */ }
    }

    // Uivo sintetizado: sobe, sustenta tremendo e desce (~0,5s).
    function somUivo() {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === "suspended") audioCtx.resume();
        var t = audioCtx.currentTime;
        var osc = audioCtx.createOscillator();
        var ganho = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(392, t);
        osc.frequency.exponentialRampToValueAtTime(784, t + 0.14);
        osc.frequency.setValueAtTime(784, t + 0.31);
        osc.frequency.exponentialRampToValueAtTime(494, t + 0.49);
        // vibrato no trecho sustentado
        var lfo = audioCtx.createOscillator();
        var lfoGanho = audioCtx.createGain();
        lfo.frequency.value = 11;
        lfoGanho.gain.value = 14;
        lfo.connect(lfoGanho).connect(osc.frequency);
        ganho.gain.setValueAtTime(0.0001, t);
        ganho.gain.exponentialRampToValueAtTime(0.13, t + 0.08);
        ganho.gain.setValueAtTime(0.13, t + 0.36);
        ganho.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.connect(ganho).connect(audioCtx.destination);
        osc.start(t); lfo.start(t);
        osc.stop(t + 0.52); lfo.stop(t + 0.52);
      } catch (e) { /* sem som, sem problema */ }
    }

    function explodir(x, y, cor, n, velocidade) {
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2;
        var v = (0.5 + Math.random()) * (velocidade || 4);
        particulas.push({
          tipo: "quadrado",
          x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 1.5,
          vida: 18 + Math.random() * 16, cor: cor, tam: 2 + Math.random() * 4,
        });
      }
    }

    // Faíscas em estrela no ponto de contato (impacto legível).
    function explodirEstrelas(x, y, cor, n, velocidade) {
      for (var i = 0; i < n; i++) {
        var ang = Math.random() * Math.PI * 2;
        var v = (0.4 + Math.random() * 0.9) * (velocidade || 4);
        particulas.push({
          tipo: "estrela",
          x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 1,
          vida: 12 + Math.random() * 8, vidaMax: 20, cor: cor,
          tam: 7 + Math.random() * 9,
          rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 0.5,
        });
      }
    }

    // Poeira nos pés (arranque/pouso de investida).
    function poeira(x, direcao, n) {
      for (var i = 0; i < n; i++) {
        particulas.push({
          tipo: "poeira",
          x: x + (Math.random() - 0.5) * 36, y: CHAO - 2 - Math.random() * 6,
          vx: -direcao * (0.4 + Math.random() * 1.8),
          vy: -(0.2 + Math.random() * 0.7),
          vida: 20 + Math.random() * 16, vidaMax: 36,
          cor: "#d6b280", tam: 5 + Math.random() * 8,
        });
      }
    }

    // Partículas de fúria subindo ao redor do corpo (especial).
    // A cor segue a aura do personagem (vermelha no Luke, roxa na
    // psicóloga).
    function furia(l, n) {
      var cores = l.cfg.corAura
        ? [l.cfg.corAura, "#d8b4fe"] : ["#ef4444", "#f97316"];
      for (var i = 0; i < n; i++) {
        particulas.push({
          tipo: "furia",
          x: l.x + (Math.random() - 0.5) * (l.larguraAtual() + 26),
          y: l.y - Math.random() * l.alturaHitbox() * 0.8,
          vx: (Math.random() - 0.5) * 0.8,
          vy: -(1 + Math.random() * 1.8),
          vida: 14 + Math.random() * 12, vidaMax: 26,
          cor: Math.random() < 0.5 ? cores[0] : cores[1],
          tam: 3 + Math.random() * 5,
        });
      }
    }

    // Arco de corte na frente do golpe (mordida/soco/chute).
    function dispararSlash(l, raio, cor) {
      var g = l.ataque.golpe;
      efeitos.push({
        tipo: "slash",
        x: l.x + l.direcao * (l.larguraAtual() / 2 + g.alcance * l.cfg.alcance * 0.62),
        y: l.y - (g.bandaBaixo + g.bandaAlto) / 2,
        direcao: l.direcao, raio: raio, cor: cor || "#fef9c3",
        vida: 11, vidaMax: 11,
        inclinacao: (Math.random() - 0.5) * 0.5,
      });
    }

    // Espiral de hipnose + balõezinhos de pensamento no ponto de
    // contato. É o efeito dos golpes da psicóloga (mente), sem
    // slash nem efeito de mordida desenhado.
    function dispararMente(x, y, direcao, escala) {
      efeitos.push({
        tipo: "mente", x: x, y: y, direcao: direcao,
        escala: escala || 1, vida: 20, vidaMax: 20,
        rot: Math.random() * Math.PI * 2,
      });
    }

    // Efeito visual do golpe conforme o personagem: a mordida do
    // Luke é só a arte dos sprites (sem efeito desenhado
    // por cima — pedido do Augusto), mente hipnotiza (espiral
    // roxa), corte risca (slash, futuro da gata Jade).
    function dispararEfeitoAtaque(l, raio, cor, escala) {
      var g = l.ataque.golpe;
      var ex = l.x + l.direcao * (l.larguraAtual() / 2 + g.alcance * l.cfg.alcance * 0.6);
      var ey = l.y - (g.bandaBaixo + g.bandaAlto) / 2;
      if (l.cfg.efeitoGolpe === "mordida") {
        return; // mordida = só a sprite; impacto genérico fica
      } else if (l.cfg.efeitoGolpe === "mente") {
        dispararMente(ex, ey, l.direcao, escala || 1);
      } else {
        dispararSlash(l, raio, cor);
      }
    }

    // Linhas de velocidade atrás do corpo em avanço.
    function linhaVelocidade(l, cor) {
      efeitos.push({
        tipo: "velocidade",
        x: l.x - l.direcao * (l.larguraAtual() / 2 + 6 + Math.random() * 22),
        y: l.y - 8 - Math.random() * (l.alturaHitbox() * 0.85),
        direcao: l.direcao, comp: 24 + Math.random() * 34,
        cor: cor || "#e2e8f0", vida: 7, vidaMax: 7,
      });
    }

    // Pose visual do ataque (só desenho; hitbox não muda):
    // antecipação puxa para trás, quadro ativo dá o "snap" para
    // frente com squash & stretch, recuperação volta suave.
    function poseAtaque(l) {
      var pose = { dx: 0, escalaX: 1, escalaY: 1 };
      if (!l.ataque) return pose;
      var g = l.ataque.golpe;
      var f = l.ataque.frame;
      var tipo = l.ataque.tipo;
      var suave = function (t) {
        t = Math.max(0, Math.min(1, t));
        return t * t * (3 - 2 * t);
      };
      if (tipo === "leve" || tipo === "baixo") {
        if (f < g.inicio) {
          var p0 = f / g.inicio;
          pose.dx = -8 * p0;
          pose.escalaX = 1 - 0.06 * p0;
          pose.escalaY = 1 + 0.05 * p0;
        } else if (f < g.inicio + g.ativo) {
          var p1 = (f - g.inicio) / g.ativo;
          pose.dx = 22 - 7 * p1;
          pose.escalaX = 1.15 - 0.06 * p1;
          pose.escalaY = 0.92 + 0.04 * p1;
        } else {
          var p2 = suave((f - g.inicio - g.ativo) / g.fim);
          pose.dx = 15 * (1 - p2);
          pose.escalaX = 1.09 - 0.09 * p2;
          pose.escalaY = 0.96 + 0.04 * p2;
        }
      } else if (tipo === "pesado" || tipo === "varredura") {
        if (g.dashVelocidade && f >= g.inicio - g.dashFrames && f < g.inicio) {
          // dash da mordida forte: corpo esticado para a frente
          pose.dx = 9;
          pose.escalaX = 1.3;
          pose.escalaY = 0.9;
        } else if (f < g.inicio) {
          var q0 = f / g.inicio;
          pose.dx = -10 * q0;
          pose.escalaX = 1 - 0.05 * q0;
          pose.escalaY = 1 + 0.05 * q0;
        } else if (f < g.inicio + g.ativo) {
          var q1 = (f - g.inicio) / g.ativo;
          pose.dx = 12 - 5 * q1;
          pose.escalaX = 1.11 - 0.04 * q1;
          pose.escalaY = 0.94 + 0.03 * q1;
        } else {
          var q2 = suave((f - g.inicio - g.ativo) / g.fim);
          pose.dx = 7 * (1 - q2);
          pose.escalaX = 1.07 - 0.07 * q2;
          pose.escalaY = 0.97 + 0.03 * q2;
        }
      } else if (tipo === "especial") {
        var pulso = Math.sin(f * 0.85);
        pose.dx = f >= g.inicio && f < g.inicio + g.ativo ? 7 : 0;
        pose.escalaX = 1.05 + 0.035 * pulso;
        pose.escalaY = 0.97 - 0.025 * pulso;
      }
      return pose;
    }

    function novoRound() {
      lutadores.forEach(function (l, i) {
        l.x = i === 0 ? 300 : 660;
        l.y = CHAO; l.vy = 0;
        l.vida = l.vidaMax;
        l.ataque = null; l.atordoado = 0; l.defendendo = 0; l.derrubado = 0;
        l.agachado = false; l.impulsoX = 0; l.flash = 0;
        l.vxPulo = 0; l.pouso = 0; l.quedaDura = false;
        l.grudado = 0; l.preso = 0; l.invulneravel = 0;
        // fim do round encerra a transformação (volta o Luke 25cm)
        l.uivando = 0;
        if (l.pastor) { l.pastor = false; l.golpes = golpesDe(l.cfg); }
        l.direcao = i === 0 ? 1 : -1;
      });
      tempo = 60 * 60;
      fase = "intro";
      faseFrame = 0;
      anuncio = "ROUND " + round;
      efeitos = [];
      rastros = [];
      grude = null;
    }

    function entradaDe(i) {
      if (cpu[i]) return entradaIA(i);
      if (fontes[i]) return fontes[i]() || entradaVazia();
      return entradaVazia();
    }

    // IA simples: aproxima, bate no alcance, defende às vezes.
    function entradaIA(i) {
      var eu = lutadores[i];
      var outro = lutadores[1 - i];
      var e = eu.iaEntrada;
      if (fase !== "luta") return entradaVazia();
      if (eu.grudado > 0 || eu.preso > 0) {
        // mini-jogo do grude: CPU aperta em ritmo fixo moderado
        // (a cada 17 frames, ~3,5x/s), tanto segurando quanto se
        // soltando — nem perfeito nem parado. No hitstop o relógio
        // não anda (senão o aperto se perde e o ritmo quebra).
        if (hitstop > 0) return entradaVazia();
        eu.iaGrude = (eu.iaGrude || 0) - 1;
        if (eu.iaGrude <= 0) {
          eu.iaGrude = MINI_GRUDE.cpuIntervalo;
          var deb = entradaVazia();
          deb.leve = true;
          return deb;
        }
        return entradaVazia();
      }
      if (eu.uivando > 0) return entradaVazia(); // uivando: parado
      if (eu.iaProximaDecisao > 0) {
        eu.iaProximaDecisao--;
      } else {
        eu.iaProximaDecisao = 10 + Math.floor(Math.random() * 14);
        e.left = e.right = e.up = e.down = false;
        var dist = outro.x - eu.x;
        var adist = Math.abs(dist);
        var paraOutro = dist > 0 ? "right" : "left";
        var paraTras = dist > 0 ? "left" : "right";
        var alcanceUtil = 78 * eu.cfg.alcance + outro.larguraAtual() / 2;
        if (outro.ataque && adist < 150 && Math.random() < 0.45) {
          e[paraTras] = true; // defende
          if (Math.random() < 0.4) e.down = true;
        } else if (eu.especial >= 100 && !eu.pastor && eu.cfg.formaPastor &&
                   adist < 175 && Math.random() < 0.8) {
          // Luke CPU cria espaço antes de uivar (uivo de 0,5s é
          // vulnerável; colado no oponente é interrompido sempre)
          e[paraTras] = true;
        } else if (eu.especial >= 100 && !eu.pastor && adist < 340 && Math.random() < 0.75) {
          // especial cheio: humano ataca; Luke uiva e transforma
          eu.iaApertos.especial = true;
        } else if (adist > alcanceUtil) {
          e[paraOutro] = true;
          if (Math.random() < 0.12) e.up = true;
        } else {
          var r = Math.random();
          if ((outro.cfg.cachorro && !outro.pastor) || outro.agachado) {
            // contra baixinho: chute ou golpe baixo/varredura
            // (pastor alemão é grande: soco alto acerta, cai no geral)
            if (r < 0.45) eu.iaApertos.pesado = true;
            else if (r < 0.75) { e.down = true; eu.iaApertos.leve = true; }
            else { e.down = true; eu.iaApertos.pesado = true; }
          } else if (r < 0.45) eu.iaApertos.leve = true;
          else if (r < 0.72) eu.iaApertos.pesado = true;
          else if (r < 0.85) { e.down = true; eu.iaApertos.pesado = true; }
          else e[paraTras] = true;
        }
      }
      var saida = {
        left: e.left, right: e.right, up: e.up, down: e.down,
        leve: !!eu.iaApertos.leve, pesado: !!eu.iaApertos.pesado, especial: !!eu.iaApertos.especial,
      };
      eu.iaApertos = {};
      return saida;
    }

    // --- transformação do Luke (especial de uivo) ---
    function iniciarUivo(l) {
      l.uivando = l.cfg.formaPastor.uivoFrames;
      l.ataque = null;
      l.agachado = false;
      somUivo();
      efeitos.push({
        tipo: "ondaSom",
        x: l.x + l.direcao * 18, y: l.y - l.alturaVisual() - 4,
        direcao: l.direcao, vida: 26, vidaMax: 26,
      });
      textos.push({ x: l.x, y: l.y - l.alturaVisual() - 34,
                    texto: "AUUUU!", cor: "#fde047", vida: 58,
                    tamanho: 30, contorno: true });
    }

    function transformar(l) {
      l.uivando = 0;
      l.pastor = true;
      l.golpes = golpesDe(l.cfg, true);
      // barra continua em 100 e passa a drenar: é o relógio da forma
      tremor = Math.max(tremor, 8);
      furia(l, 26);
      explodirEstrelas(l.x, l.y - 64, "#facc15", 16, 5);
      poeira(l.x, l.direcao, 14);
      textos.push({ x: l.x, y: l.y - 152, texto: "PASTOR ALEMÃO!",
                    cor: "#facc15", vida: 62, tamanho: 32, contorno: true });
      som(98, 0.35, "sawtooth", 0.16);
      som(147, 0.3, "square", 0.1);
    }

    // Barra zerada: encolhe de volta animado (~1,1s, 8 quadros de
    // sprites/pastor/reverte_*). Durante a reversão ele fica parado
    // e vulnerável (não anda, ataca nem defende), mas continua
    // pastor p/ hitbox/buffs até o fim — é o cachorro grande
    // encolhendo; apanhar conecta normal e NÃO cancela a reversão.
    // Se estiver grudado/preso, a reversão espera o grude acabar
    // (o relógio não corre em atualizarLutador). Fim de round/KO
    // chama reverter(l, true): volta instantâneo, sem animação.
    function reverter(l, silencioso) {
      if (!l.pastor) { l.uivando = 0; l.revertendo = 0; return; }
      l.uivando = 0;
      l.especial = 0;
      if (silencioso) {
        l.pastor = false;
        l.revertendo = 0;
        l.golpes = golpesDe(l.cfg);
        return;
      }
      if (l.revertendo > 0) return;
      l.revertendo = l.cfg.formaPastor.reversaoFrames;
      l.ataque = null;
      l.agachado = false;
      // espirro abre a reversão (quadro 2 da folha é ele espirrando)
      explodirEstrelas(l.x + l.direcao * 44, l.y - 92, "#e2e8f0", 10, 3.4);
      textos.push({ x: l.x, y: l.y - 150, texto: "atchim!",
                    cor: "#e2e8f0", vida: 44, tamanho: 22, contorno: true });
      som(1180, 0.09, "triangle", 0.1);
      som(620, 0.12, "triangle", 0.08);
    }

    function concluirReversao(l) {
      l.revertendo = 0;
      l.pastor = false;
      l.golpes = golpesDe(l.cfg);
      l.especial = 0; // barra volta a encher do zero, como Luke
      poeira(l.x, l.direcao, 8);
      explodirEstrelas(l.x, l.y - 40, "#e2e8f0", 8, 3);
    }

    // Apanhar durante o uivo cancela a transformação e perde
    // metade da barra (a barra estava cheia: cai para 50).
    function interromperUivo(l) {
      if (l.uivando <= 0) return;
      l.uivando = 0;
      l.especial = Math.floor(l.especial / 2);
      textos.push({ x: l.x, y: l.y - l.alturaVisual() - 30,
                    texto: "UIVO INTERROMPIDO!", cor: "#f87171",
                    vida: 46, tamanho: 22, contorno: true });
    }

    function tentarAtacar(l, tipo) {
      if (l.ocupado() && l.ataque) return;
      if (l.atordoado > 0 || l.defendendo > 0 || l.derrubado > 0) return;
      if (l.uivando > 0 || l.revertendo > 0) return;
      if (tipo === "especial") {
        if (l.cfg.formaPastor) {
          // Luke: especial cheio uiva e transforma; já pastor, o
          // botão não faz nada (a barra está drenando como relógio)
          if (l.pastor || l.especial < 100 || !l.noChao()) return;
          iniciarUivo(l);
          return;
        }
        if (l.especial < 100) return;
        l.especial = 0;
        som(220, 0.25, "sawtooth", 0.1);
      }
      l.ataque = { tipo: tipo, golpe: l.golpes[tipo], frame: 0, acertou: false };
    }

    // Barra de especial: na forma pastor ela só drena (é o relógio
    // da transformação), não recarrega por golpes.
    function ganhaEspecial(l, qtd) {
      if (!l.pastor) l.especial = Math.min(100, l.especial + qtd);
    }

    // Onde o Luke grudado fica pendurado: canela (25cm) ou cintura
    // (pastor de 1m, corpo maior e mordida mais alta).
    function posicaoGrude(atacante, defensor) {
      return {
        x: defensor.x - atacante.direcao *
          (defensor.larguraAtual() / 2 + (atacante.pastor ? 36 : 19)),
        y: defensor.y - (atacante.pastor ? 40 : 21),
      };
    }

    function aplicarGolpe(atacante, defensor) {
      if (defensor.invulneravel > 0) return; // respiro pós-grude
      var g = atacante.ataque.golpe;
      var tipoGolpe = atacante.ataque.tipo;
      var caixa = atacante.caixaGolpe();
      var corpo = defensor.caixaCorpo();
      var cx = Math.max(caixa.x, Math.min(corpo.x + corpo.w / 2, caixa.x + caixa.w));
      var cy = caixa.y + caixa.h / 2;

      // Defendendo? Segurando para trás, no chão, sem atacar.
      // Uivando não defende: está de cabeça para cima, vulnerável.
      var entradaDef = defensor.ultimaEntrada || entradaVazia();
      var segurandoTras = atacante.direcao > 0 ? entradaDef.right : entradaDef.left;
      var defendendo = segurandoTras && defensor.noChao() && !defensor.ataque &&
        defensor.atordoado <= 0 && defensor.derrubado <= 0 &&
        defensor.uivando <= 0 && defensor.revertendo <= 0;

      // Golpe que conecta no uivo cancela a transformação (-metade
      // da barra) e o defensor não ganha barra por esse golpe.
      var interrompeuUivo = defensor.uivando > 0;
      if (interrompeuUivo) interromperUivo(defensor);

      // Mordida grudenta só gruda com o defensor no chão; no ar é
      // uma investida normal (dano cheio, sem grudar).
      var vaiGrudar = !!(g.gruda && !defendendo && defensor.noChao());
      var danoBase = (vaiGrudar ? g.danoInicial : g.dano) *
        atacante.multiplicadorDano();
      if (defendendo) {
        // Blockstun do frame data + pushback nos dois (SF): quem
        // defende recua um pouco e empurra o atacante para trás.
        // Chip só em pesado/varredura/especial e nunca mata.
        var pesadoChip = tipoGolpe === "pesado" ||
          tipoGolpe === "varredura" || tipoGolpe === "especial";
        var chip = pesadoChip
          ? Math.max(1, Math.round(danoBase * FISICA.chipFracao)) : 0;
        defensor.vida = Math.max(1, defensor.vida - chip);
        defensor.defendendo = g.bloqueio || Math.max(8, g.atordoa - 4);
        defensor.impulsoX = atacante.direcao * g.empurrao *
          FISICA.pushbackDefensor;
        atacante.impulsoX = -atacante.direcao * g.empurrao *
          FISICA.pushbackAtacante;
        explodir(cx, cy, "#93c5fd", 8, 3);
        explodirEstrelas(cx, cy, "#bfdbfe", 5, 3.5);
        if (atacante.cfg.efeitoGolpe === "mente") {
          dispararMente(cx, cy, atacante.direcao, 0.7);
        }
        textos.push({ x: cx, y: cy - 24, texto: "DEFESA", cor: "#93c5fd", vida: 34 });
        som(500, 0.08, "triangle", 0.08);
        ganhaEspecial(atacante, 4);
        ganhaEspecial(defensor, 6);
      } else {
        // Crítico: 10% em golpe que acerta (20% na forma pastor;
        // nunca no especial; na grudenta vale só na mordida
        // inicial, não nos ticks).
        var critico = tipoGolpe !== "especial" &&
          rngCritico() < atacante.chanceCritico();
        var dano = Math.round(danoBase * (critico ? 1.5 : 1));
        defensor.vida -= dano;
        defensor.flash = 7;
        defensor.impulsoX = vaiGrudar ? 0 : atacante.direcao * g.empurrao;
        if (vaiGrudar && defensor.vida > 0) {
          defensor.atordoado = 0;
          defensor.ataque = null;
          defensor.preso = g.duracaoGrude;
          atacante.grudado = g.duracaoGrude;
          atacante.impulsoX = 0;
          atacante.vy = 0;
          var posGrude = posicaoGrude(atacante, defensor);
          atacante.x = posGrude.x;
          atacante.y = posGrude.y;
          grude = { atacante: atacante, defensor: defensor,
                    tempo: g.duracaoGrude, duracaoBase: g.duracaoGrude,
                    ticks: g.ticks, ticksDados: 0, tickExtra: 1,
                    decorrido: 0, extensao: 0,
                    apertosAtacante: 0, apertosDefensor: 0,
                    pulso: [0, 0], treme: 0,
                    medidorFracao: g.duracaoGrude /
                      (g.duracaoGrude + MINI_GRUDE.extensaoMax) };
          // CPU começa a apertar meio intervalo depois (ritmo fixo)
          atacante.iaGrude = MINI_GRUDE.cpuIntervalo / 2;
          defensor.iaGrude = MINI_GRUDE.cpuIntervalo / 2;
        } else if (g.derruba && defensor.noChao()) {
          defensor.derrubado = 92;
          defensor.atordoado = 0;
        } else {
          defensor.atordoado = g.atordoa;
          if (!defensor.noChao()) {
            // acertado no ar: leve só interrompe; golpe forte
            // derruba na queda (knockdown aéreo estilo SF)
            defensor.vy = Math.min(defensor.vy, -4);
            if (tipoGolpe === "pesado" || tipoGolpe === "varredura" ||
                tipoGolpe === "especial") defensor.quedaDura = true;
          }
        }
        explodir(cx, cy, "#fde047", g.dano >= 11 ? 18 : 10, g.dano >= 11 ? 5.5 : 4);
        explodir(cx, cy, "#ffffff", 6, 3);
        explodirEstrelas(cx, cy, "#ffffff", g.dano >= 11 ? 12 : 9, g.dano >= 11 ? 5 : 4.2);
        explodirEstrelas(cx, cy, "#fde047", 5, 3.2);
        textos.push({
          x: cx, y: cy - 30, texto: "-" + dano,
          cor: critico ? "#facc15" : "#f87171", vida: 40,
          tamanho: critico ? 32 : 22, contorno: critico,
        });
        if (critico) {
          efeitos.push({ tipo: "estrelaCritica", x: cx, y: cy,
                         vida: 22, vidaMax: 22, rot: Math.random() * Math.PI });
          explodirEstrelas(cx, cy, "#facc15", 14, 5.5);
          // crítico da psicóloga é insight (mesma regra, outra roupagem)
          var ehMente = atacante.cfg.efeitoGolpe === "mente";
          textos.push({ x: cx, y: cy - 96,
                        texto: ehMente ? "INSIGHT!" : "CRÍTICO!",
                        cor: ehMente ? "#d8b4fe" : "#facc15",
                        vida: 46, tamanho: 30, contorno: true });
          som(1568, 0.14, "triangle", 0.14);
          som(2093, 0.2, "sine", 0.12);
        }
        if (tipoGolpe === "leve" || tipoGolpe === "baixo") {
          som(760, 0.07, "square", 0.11); // mordida/soco rápido: agudo e curto
        } else if (tipoGolpe === "especial") {
          som(70, 0.24, "sawtooth", 0.17);
        } else {
          som(88, 0.18, "square", 0.17);
        }
        // Barra estilo SF: quem acerta enche conforme a força do
        // golpe; quem apanha enche mais (comeback p/ o especial).
        ganhaEspecial(atacante,
          tipoGolpe === "leve" || tipoGolpe === "baixo" ? 8 : 13);
        if (!interrompeuUivo) ganhaEspecial(defensor, 11);
      }
      hitstop = g.dano >= 11 ? 7 : 4;
      if (tipoGolpe === "especial") tremor = Math.max(tremor, 12);
      else if (tipoGolpe === "pesado" || tipoGolpe === "varredura") tremor = Math.max(tremor, 9);
      else if (!defendendo) tremor = Math.max(tremor, 2.5);
      if (typeof critico !== "undefined" && critico) {
        tremor = Math.max(tremor,
          (tipoGolpe === "leve" || tipoGolpe === "baixo") ? 8 : 13);
      }
      atacante.ataque.acertou = true;
      if (grude && grude.atacante === atacante) atacante.ataque = null;

      if (defensor.vida <= 0) {
        defensor.vida = 0;
        encerrarRound(atacante === lutadores[0] ? 0 : 1, "K.O.!");
      }
    }

    function encerrarRound(vencedorIdx, texto) {
      if (fase === "ko" || fase === "fim") return;
      lutadores[vencedorIdx].vitorias++;
      anuncio = texto;
      fase = "ko";
      faseFrame = 0;
      tremor = Math.max(tremor, 10);
      som(70, 0.5, "sawtooth", 0.18);
      // corpo caído fica dentro da arena
      var perdedor = lutadores[1 - vencedorIdx];
      var metade = perdedor.alturaHitbox() * 0.45;
      perdedor.x = Math.max(BORDA + metade, Math.min(LARGURA - BORDA - metade, perdedor.x));
      perdedor.derrubado = 9999;
      if (grude) {
        grude.atacante.grudado = 0;
        grude.defensor.preso = 0;
        grude = null;
      }
      // fim do round/KO encerra a transformação dos dois lados
      lutadores.forEach(function (l) {
        if (l.pastor) reverter(l, true);
        l.uivando = 0;
        l.revertendo = 0;
      });
    }

    function atualizarLutador(l, outro, entrada) {
      var anterior = l.entradaAnterior;
      var apertou = function (botao) { return entrada[botao] && !anterior[botao]; };
      l.ultimaEntrada = entrada;

      if (l.flash > 0) l.flash--;
      if (l.atordoado > 0) l.atordoado--;
      if (l.defendendo > 0) l.defendendo--;
      if (l.invulneravel > 0) l.invulneravel--;
      if (l.derrubado > 0 && l.derrubado < 9000) l.derrubado--;

      // Uivo de transformação: parado e vulnerável por ~0,5s; se
      // completar sem apanhar, vira pastor alemão.
      if (l.uivando > 0) {
        l.uivando--;
        l.agachado = false;
        l.impulsoX = 0;
        if (l.uivando % 6 === 0) {
          // ondinhas sobem junto com a cabeça enquanto ele cresce
          var totalU = l.cfg.formaPastor.uivoFrames;
          var progU = (totalU - l.uivando) / totalU;
          efeitos.push({
            tipo: "ondaSom",
            x: l.x + l.direcao * (18 + 26 * progU),
            y: l.y - l.alturaVisual() * (1 + progU) - 4,
            direcao: l.direcao, vida: 26, vidaMax: 26,
          });
        }
        if (l.uivando <= 0) transformar(l);
        l.ultimaEntrada = entrada;
        l.entradaAnterior = Object.assign({}, entrada);
        return;
      }

      // Mini-jogo do grude: defensor aperta p/ se soltar (corta
      // tempo), atacante aperta p/ segurar (estende, com teto).
      // Cada aperto válido pulsa o prompt do jogador e treme a cena.
      if (l.grudado > 0 || l.preso > 0) {
        if (grude && (grude.defensor === l || grude.atacante === l)) {
          var apertos = (apertou("leve") ? 1 : 0) +
                        (apertou("pesado") ? 1 : 0) +
                        (apertou("especial") ? 1 : 0);
          if (apertos > 0) {
            var idxJogador = l === lutadores[0] ? 0 : 1;
            grude.pulso[idxJogador] = 18;
            grude.treme = 8;
            if (grude.defensor === l) {
              grude.apertosDefensor += apertos;
              grude.tempo -= MINI_GRUDE.defensorCorte * apertos;
              som(700, 0.05, "triangle", 0.05);
            } else {
              grude.apertosAtacante += apertos;
              var extensaoNova = Math.min(MINI_GRUDE.extensaoMax,
                grude.extensao + MINI_GRUDE.atacanteExtensao * apertos);
              grude.tempo += extensaoNova - grude.extensao;
              grude.extensao = extensaoNova;
              som(320, 0.06, "square", 0.05); // rosnado de quem segura
            }
          }
        }
        if (l.grudado > 0 && grude && grude.atacante === l) {
          var posG = posicaoGrude(l, grude.defensor);
          l.x = posG.x;
          l.y = posG.y;
          l.vy = 0;
          l.impulsoX = 0;
        }
        l.ultimaEntrada = entrada;
        l.entradaAnterior = Object.assign({}, entrada);
        return;
      }

      // Reversão pastor -> yorkshire: parado e vulnerável por
      // ~1,1s encolhendo (ver reverter). Fica depois do ramo do
      // grude: grudado/preso, o relógio da reversão espera.
      if (l.revertendo > 0) {
        l.revertendo--;
        l.agachado = false;
        l.ataque = null;
        // a barra pode zerar no ar: gravidade e empurrão seguem
        if (!l.noChao() || l.vy < 0) {
          l.y += l.vy;
          l.vy += gravidadeAtual(l.vy);
          if (l.y >= CHAO) { l.y = CHAO; l.vy = 0; l.vxPulo = 0; l.quedaDura = false; }
        }
        if (l.impulsoX !== 0) {
          l.x += l.impulsoX;
          l.impulsoX *= FISICA.atritoImpulso;
          if (Math.abs(l.impulsoX) < 0.2) l.impulsoX = 0;
        }
        if (l.revertendo <= 0) concluirReversao(l);
        l.ultimaEntrada = entrada;
        l.entradaAnterior = Object.assign({}, entrada);
        return;
      }

      // virar para o oponente (só livre e no chão)
      if (!l.ocupado() && l.noChao() && fase === "luta") {
        l.direcao = outro.x >= l.x ? 1 : -1;
      }

      l.agachado = !!entrada.down && l.noChao() && !l.ataque;

      if (fase === "luta" && l.atordoado <= 0 && l.defendendo <= 0 && l.derrubado <= 0) {
        if (l.pouso <= 0) {
          if (apertou("especial")) tentarAtacar(l, "especial");
          else if (apertou("pesado")) tentarAtacar(l, l.agachado ? "varredura" : "pesado");
          else if (apertou("leve")) tentarAtacar(l, l.agachado ? "baixo" : "leve");
        }

        if (!l.ataque && l.pouso <= 0) {
          if (entrada.up && l.noChao() && !l.agachado) {
            l.vy = -l.puloAtual();
            // momento do pulo: direção segurada no salto manda;
            // no ar só dá p/ corrigir um pouco (controle limitado)
            var dirPulo = (entrada.right ? 1 : 0) - (entrada.left ? 1 : 0);
            l.vxPulo = dirPulo * l.velocidadeAtual() * 0.92;
            som(300, 0.07, "triangle", 0.04);
          } else if (l.noChao() && !l.agachado) {
            var vel = l.velocidadeAtual();
            // Proximity block (SF): segurando para trás com o
            // oponente atacando perto, entra em postura de defesa
            // em vez de continuar andando para trás.
            var paraTras = outro.x >= l.x ? "left" : "right";
            var defendendoPostura = entrada[paraTras] && outro.ataque &&
              Math.abs(outro.x - l.x) < 280;
            if (entrada.left && !(defendendoPostura && paraTras === "left")) l.x -= vel;
            if (entrada.right && !(defendendoPostura && paraTras === "right")) l.x += vel;
          }
        }
        if (!l.noChao()) {
          // controle aéreo limitado: empurra o momento, com teto
          var tetoAereo = l.velocidadeAtual() * 0.92;
          if (entrada.left) l.vxPulo = Math.max(-tetoAereo, l.vxPulo - FISICA.controleAereo);
          if (entrada.right) l.vxPulo = Math.min(tetoAereo, l.vxPulo + FISICA.controleAereo);
          l.x += l.vxPulo;
        }
      }

      // avanço de golpes com deslocamento (investida/especial)
      if (l.ataque) {
        var g = l.ataque.golpe;
        var tipoAtk = l.ataque.tipo;
        l.ataque.frame++;
        var fAtk = l.ataque.frame;
        var ativoAgora = fAtk >= g.inicio && fAtk < g.inicio + g.ativo;
        if (g.avanca && ativoAgora) {
          l.x += l.direcao * g.avanca;
        }
        // Dash da mordida forte do Luke: avanço rápido nos frames
        // logo antes da mordida ativa, parando no contato com o
        // corpo do oponente (nunca atravessa). Se errar, a
        // recuperação é a mesma de sempre.
        var dashAgora = !!(g.dashVelocidade &&
          fAtk >= g.inicio - g.dashFrames && fAtk < g.inicio);
        if (dashAgora) {
          var passoDash = g.dashVelocidade;
          if (Math.abs(l.y - outro.y) < 90) {
            var distMinDash = (l.larguraAtual() + outro.larguraAtual()) / 2;
            var folgaDash = (outro.x - l.x) * l.direcao - distMinDash;
            passoDash = folgaDash <= 0 ? 0 : Math.min(passoDash, folgaDash);
          }
          l.x += l.direcao * passoDash;
          linhaVelocidade(l, "#e2e8f0");
          if (fAtk === g.inicio - g.dashFrames) {
            poeira(l.x, l.direcao, 11); // arranque do dash
            som(240, 0.1, "triangle", 0.05);
          } else if (fAtk % 2 === 0) {
            poeira(l.x, l.direcao, 3);
          }
        }
        // --- efeitos visuais do golpe (não mexem em gameplay) ---
        if (fAtk === g.inicio) {
          if (tipoAtk === "leve" || tipoAtk === "baixo") {
            dispararEfeitoAtaque(l, 44, null, 1);
            som(920, 0.06, "triangle", 0.045); // "snap" da mordida/soco
          } else if (tipoAtk === "especial") {
            dispararEfeitoAtaque(l, 52, "#fecaca", 0.95);
          } else {
            dispararEfeitoAtaque(l, 48, null, 1.12);
            som(330, 0.12, "triangle", 0.05);
          }
          if (g.avanca) poeira(l.x, l.direcao, 11); // arranque
        }
        if (ativoAgora && g.avanca) {
          linhaVelocidade(l, tipoAtk === "especial" ? "#fca5a5" : "#e2e8f0");
          if (tipoAtk === "especial") linhaVelocidade(l, "#fca5a5");
          if (fAtk % 3 === 0) poeira(l.x, l.direcao, 3);
        }
        if (tipoAtk === "especial" && ativoAgora) {
          furia(l, 2);
          if (fAtk > g.inicio && (fAtk - g.inicio) % 6 === 0) {
            dispararEfeitoAtaque(l, 50, "#fecaca", 0.85); // mordidas da fúria
          }
        }
        if (g.avanca && fAtk === g.inicio + g.ativo) {
          poeira(l.x, l.direcao, 13); // pouso/fim do avanço
        }
        if (l.ataque.frame >= g.inicio + g.ativo + g.fim) l.ataque = null;
      }

      // física vertical (arco SF) e impulso com atrito
      if (!l.noChao() || l.vy < 0) {
        l.y += l.vy;
        l.vy += gravidadeAtual(l.vy);
        if (l.y >= CHAO) {
          l.y = CHAO; l.vy = 0; l.vxPulo = 0;
          if (l.quedaDura) {
            // knockdown aéreo: cai derrubado e levanta sozinho
            l.quedaDura = false;
            l.derrubado = Math.max(l.derrubado, 72);
            l.atordoado = 0;
            poeira(l.x, l.direcao, 10);
          } else if (fase === "luta") {
            l.pouso = FISICA.pousoFrames; // recovery curta do pouso
          }
        }
      }
      if (l.pouso > 0) l.pouso--;
      if (l.impulsoX !== 0) {
        l.x += l.impulsoX;
        l.impulsoX *= FISICA.atritoImpulso;
        if (Math.abs(l.impulsoX) < 0.2) l.impulsoX = 0;
      }

      // limites da arena + transferência de pushback no canto:
      // quem é empurrado contra a parede empurra o outro de volta
      var metade = l.larguraAtual() / 2;
      var xAntesLimite = l.x;
      l.x = Math.max(BORDA + metade, Math.min(LARGURA - BORDA - metade, l.x));
      if (l.x !== xAntesLimite && l.impulsoX !== 0 &&
          Math.sign(l.impulsoX) === Math.sign(xAntesLimite - l.x)) {
        outro.impulsoX += -l.impulsoX * FISICA.pushbackCanto;
        l.impulsoX = 0;
      }

      // rastro fantasma da sprite nos avanços (leve/especial/pesado)
      if (l.ataque && l.cfg.sprite) {
        var gR = l.ataque.golpe;
        var fR = l.ataque.frame;
        var tipoR = l.ataque.tipo;
        var gravar =
          ((tipoR === "leve" || tipoR === "baixo") &&
            fR >= gR.inicio - 1 && fR < gR.inicio + gR.ativo + 3) ||
          ((tipoR === "pesado" || tipoR === "varredura") &&
            fR >= gR.inicio - (gR.dashFrames || 0) &&
            fR < gR.inicio + gR.ativo) ||
          (tipoR === "especial" && fR >= gR.inicio && fR < gR.inicio + gR.ativo);
        if (gravar) {
          var quadroR = quadroSprite(l);
          if (quadroR) {
            var poseR = poseAtaque(l);
            var vidaR = tipoR === "especial" ? 16 : tipoR === "leve" || tipoR === "baixo" ? 11 : 9;
            rastros.push({
              img: quadroR.img, def: quadroR.def,
              x: l.x + poseR.dx * l.direcao, y: l.y, direcao: l.direcao,
              escalaX: poseR.escalaX, escalaY: poseR.escalaY,
              vida: vidaR, vidaMax: vidaR,
              alfa: tipoR === "especial" ? 0.34 : 0.33,
              furia: tipoR === "especial",
              filtroFuria: l.cfg.filtroAura,
            });
            if (rastros.length > 90) rastros.shift();
          }
        }
      }
      l.entradaAnterior = Object.assign({}, entrada);
    }

    function soltarGrude(comRespiro) {
      if (!grude) return;
      var atacante = grude.atacante;
      var defensor = grude.defensor;
      grude = null;
      atacante.grudado = 0;
      atacante.atordoado = Math.max(atacante.atordoado, 14); // cai e se recupera
      atacante.vy = 0;
      defensor.preso = 0;
      if (comRespiro) defensor.invulneravel = 45;
      poeira(atacante.x, atacante.direcao, 7);
      som(420, 0.09, "triangle", 0.07);
    }

    function tickGrude() {
      var atacante = grude.atacante;
      var defensor = grude.defensor;
      var g = atacante.golpes.pesado;
      var dano = Math.round(g.danoTick * atacante.multiplicadorDano());
      defensor.vida -= dano;
      defensor.flash = 6;
      var cx = defensor.x - atacante.direcao * (defensor.larguraAtual() / 2);
      var cy = defensor.y - (atacante.pastor ? 62 : 30);
      explodirEstrelas(cx, cy, "#ffffff", 7, 3.6);
      textos.push({ x: cx, y: cy - 34, texto: "-" + dano, cor: "#f87171", vida: 36 });
      som(820, 0.07, "square", 0.1);
      tremor = Math.max(tremor, 4);
      ganhaEspecial(atacante, 4);
      ganhaEspecial(defensor, 5);
      if (defensor.vida <= 0) {
        defensor.vida = 0;
        var vencedor = atacante === lutadores[0] ? 0 : 1;
        soltarGrude(false);
        encerrarRound(vencedor, "K.O.!");
      }
    }

    function atualizarGrude() {
      if (!grude) return;
      grude.tempo--;
      grude.decorrido++;
      if (grude.pulso[0] > 0) grude.pulso[0]--;
      if (grude.pulso[1] > 0) grude.pulso[1]--;
      if (grude.treme > 0) grude.treme--;
      // medidor cabo-de-guerra reage com suavidade aos apertos
      var fracaoAlvo = Math.max(0, Math.min(1, grude.tempo /
        (grude.duracaoBase + MINI_GRUDE.extensaoMax)));
      grude.medidorFracao += (fracaoAlvo - grude.medidorFracao) * 0.05;
      grude.atacante.grudado = Math.max(0, grude.tempo);
      grude.defensor.preso = Math.max(0, grude.tempo);
      if (grude.tempo <= 0) { soltarGrude(true); return; }
      // ticks por tempo decorrido (1/3 e 2/3 da base ~2,6s): se
      // soltar antes, evita o tick
      var tick1 = Math.round(grude.duracaoBase / 3);
      var tick2 = Math.round(grude.duracaoBase * 2 / 3);
      if ((grude.decorrido === tick1 || grude.decorrido === tick2) && grude.ticks > 0) {
        grude.ticks--;
        grude.ticksDados++;
        tickGrude();
      } else if (grude.decorrido === grude.duracaoBase && grude.tickExtra > 0 &&
                 grude.extensao >= MINI_GRUDE.tickExtraExtensaoMin) {
        // tick extra do mini-jogo: só quem segurou de verdade
        // (extensão >= 24 frames) ganha, e é no máximo um
        grude.tickExtra--;
        grude.ticksDados++;
        tickGrude();
      }
    }

    // Câmera do mini-jogo: zoom suave centralizando na mordida
    // durante o grude, voltando suave ao soltar. Só desenho.
    function atualizarCamera() {
      var zoomAlvo = 1, focoXAlvo = LARGURA / 2, focoYAlvo = ALTURA / 2;
      if (grude) {
        zoomAlvo = MINI_GRUDE.zoom;
        focoXAlvo = (grude.atacante.x + grude.defensor.x) / 2;
        focoYAlvo = grude.defensor.y - grude.defensor.alturaAtual() * 0.45;
        // foco preso p/ a vista ampliada não sair da arena
        var meiaVistaX = LARGURA / (2 * zoomAlvo);
        var meiaVistaY = ALTURA / (2 * zoomAlvo);
        focoXAlvo = Math.max(meiaVistaX, Math.min(LARGURA - meiaVistaX, focoXAlvo));
        focoYAlvo = Math.max(meiaVistaY, Math.min(ALTURA - meiaVistaY, focoYAlvo));
      }
      camera.zoom += (zoomAlvo - camera.zoom) * MINI_GRUDE.zoomSuavidade;
      if (Math.abs(zoomAlvo - camera.zoom) < 0.005) camera.zoom = zoomAlvo;
      camera.focoX += (focoXAlvo - camera.focoX) * MINI_GRUDE.focoSuavidade;
      camera.focoY += (focoYAlvo - camera.focoY) * MINI_GRUDE.focoSuavidade;
    }

    function passo() {
      // partículas e textos sempre andam (mesmo no hitstop)
      particulas = particulas.filter(function (p) {
        p.x += p.vx; p.y += p.vy;
        if (p.tipo === "poeira") { p.vy -= 0.015; p.vx *= 0.94; p.tam += 0.4; }
        else if (p.tipo === "furia") { p.vy -= 0.05; p.vx *= 0.96; }
        else if (p.tipo === "estrela") { p.vy += 0.12; p.rot += p.vrot; }
        else p.vy += 0.25;
        p.vida--;
        return p.vida > 0;
      });
      efeitos = efeitos.filter(function (e) {
        if (e.tipo === "velocidade") e.x -= e.direcao * 7;
        e.vida--;
        return e.vida > 0;
      });
      rastros = rastros.filter(function (r) { r.vida--; return r.vida > 0; });
      textos = textos.filter(function (t) { t.y -= 0.8; t.vida--; return t.vida > 0; });
      if (tremor > 0) tremor *= 0.82;
      atualizarCamera(); // zoom do mini-jogo anda mesmo no hitstop

      if (hitstop > 0) { hitstop--; return; }

      faseFrame++;
      if (fase === "intro") {
        if (faseFrame === 55) { anuncio = "LUTEM!"; som(660, 0.18, "square", 0.12); }
        if (faseFrame >= 85) { fase = "luta"; anuncio = ""; }
        return;
      }
      if (fase === "ko") {
        lutadores.forEach(function (l) {
          if (l.derrubado > 0 && l.derrubado < 9000) l.derrubado--;
          if (l.flash > 0) l.flash--;
        });
        if (faseFrame >= 130) {
          var lider = lutadores[0].vitorias >= 2 ? 0 : lutadores[1].vitorias >= 2 ? 1 : -1;
          if (lider >= 0) {
            fase = "fim";
            vencedorPartida = lider;
            if (opcoes.aoFim) opcoes.aoFim(lider);
          } else {
            round++;
            novoRound();
          }
        }
        return;
      }
      if (fase !== "luta") return;

      tempo--;
      if (tempo <= 0) {
        tempo = 0;
        var p0 = lutadores[0].vida / lutadores[0].vidaMax;
        var p1 = lutadores[1].vida / lutadores[1].vidaMax;
        encerrarRound(p0 >= p1 ? 0 : 1, "TEMPO!");
        return;
      }

      // Forma pastor: a barra drena de 100 a 0 em 10s (600 frames)
      // e é o relógio da transformação; ao zerar, volta o Luke.
      lutadores.forEach(function (l) {
        if (!l.pastor || l.revertendo > 0) return;
        l.especial -= 100 / l.cfg.formaPastor.duracaoFrames;
        if (l.especial <= 0) reverter(l);
      });

      var entradas = [entradaDe(0), entradaDe(1)];
      atualizarLutador(lutadores[0], lutadores[1], entradas[0]);
      atualizarLutador(lutadores[1], lutadores[0], entradas[1]);
      if (grude) { atualizarGrude(); return; }

      // corpos não se atravessam; no canto, quem está preso na
      // parede empurra o outro o dobro (pushback de canto SF)
      var a = lutadores[0], b = lutadores[1];
      var distMin = (a.larguraAtual() + b.larguraAtual()) / 2;
      if (Math.abs(a.x - b.x) < distMin && Math.abs(a.y - b.y) < 90) {
        var sobreposicao = distMin - Math.abs(a.x - b.x);
        var sinal = a.x <= b.x ? -1 : 1;
        var aNoCanto = a.x + sinal * sobreposicao / 2 <
          BORDA + a.larguraAtual() / 2 + 0.01 ||
          a.x + sinal * sobreposicao / 2 >
          LARGURA - BORDA - a.larguraAtual() / 2 - 0.01;
        var bNoCanto = b.x - sinal * sobreposicao / 2 <
          BORDA + b.larguraAtual() / 2 + 0.01 ||
          b.x - sinal * sobreposicao / 2 >
          LARGURA - BORDA - b.larguraAtual() / 2 - 0.01;
        if (aNoCanto && !bNoCanto) {
          b.x -= sinal * sobreposicao;
        } else if (bNoCanto && !aNoCanto) {
          a.x += sinal * sobreposicao;
        } else {
          a.x += sinal * sobreposicao / 2;
          b.x -= sinal * sobreposicao / 2;
        }
        [a, b].forEach(function (l) {
          var m = l.larguraAtual() / 2;
          l.x = Math.max(BORDA + m, Math.min(LARGURA - BORDA - m, l.x));
        });
      }

      // acertos simultâneos (trade estilo SF): coleta os dois
      // antes de aplicar, p/ ninguém ganhar vantagem por ser o P1
      var acertos = [];
      [[0, 1], [1, 0]].forEach(function (par) {
        var atacante = lutadores[par[0]];
        var defensor = lutadores[par[1]];
        if (!atacante.ataque || atacante.ataque.acertou) return;
        var caixa = atacante.caixaGolpe();
        if (caixa && colidem(caixa, defensor.caixaCorpo())) {
          acertos.push([atacante, defensor]);
        }
      });
      acertos.forEach(function (par) {
        if (fase !== "luta" || grude) return;
        if (!par[0].ataque || par[0].ataque.acertou) return;
        aplicarGolpe(par[0], par[1]);
      });
    }

    // --------------------------------------------------------
    // Desenho
    // --------------------------------------------------------
    // Escolhe o quadro da sprite conforme o estado do lutador.
    // Devolve {img, def} ou null (sem sprite / ainda carregando).
    // Def de sprite da forma atual: na forma pastor usa a arte de
    // sprites/pastor/; o provisório (Luke escalado p/ 128, sombra
    // dobrada, filtro escuro/avermelhado) só entra se a arte do
    // pastor faltar/falhar.
    var defPastorProvisoria = null;
    function defSpriteDe(l) {
      if (!l.cfg.sprite) return null;
      var def = SPRITES[l.cfg.sprite];
      if (!l.pastor || !SPRITES.pastor) return def;
      if (SPRITES.pastor.imagens && SPRITES.pastor.imagens.idle) {
        return SPRITES.pastor;
      }
      if (!defPastorProvisoria) {
        var sombra = {};
        Object.keys(def.sombra || {}).forEach(function (anim) {
          var medida = def.sombra[anim];
          sombra[anim] = Array.isArray(medida[0])
            ? medida.map(function (v) { return [v[0] * 2, v[1] * 2]; })
            : [medida[0] * 2, medida[1] * 2];
        });
        defPastorProvisoria = Object.assign({}, def, {
          alturaDesenho: SPRITES.pastor.alturaDesenho,
          sombra: sombra,
          provisoriaPastor: true,
        });
      }
      return defPastorProvisoria;
    }

    function quadroSprite(l) {
      if (!l.cfg.sprite) return null;
      var def = defSpriteDe(l);
      if (!def) return null;
      var agora = performance.now();
      var anim = "idle";
      var escalaQuadro = 1; // transformação/reversão interpolam o tamanho
      var indice = Math.floor(agora / ((def.msIdle || 160) * RITMO_ANIM)) % def.imagens.idle.length;

      if (l.derrubado > 9000) {
        anim = "ko"; // nocauteado: alterna devagar (olhos X / língua)
        indice = Math.floor(agora / (1100 * RITMO_ANIM)) % def.imagens.ko.length;
      } else if (l.derrubado > 0) {
        // derrubado conta de 92 até 0: cai, rola, fica e levanta
        var p = 1 - l.derrubado / 92;
        if (p < 0.28) { anim = "derrubado"; indice = 0; }
        else if (p < 0.52) { anim = "derrubado"; indice = 1; }
        else if (p < 0.74) { anim = "derrubado"; indice = 2; }
        else if (p < 0.88) { anim = "levantando"; indice = 0; }
        else { anim = "levantando"; indice = 1; }
      } else if ((fase === "ko" || fase === "fim") && l.vida > 0) {
        anim = "vitoria";
        if (def.vitoriaSequencia) {
          // sequência 1->4 (senta, anota, fecha, ergue o pêndulo) e
          // depois alterna os dois últimos; faseFrame conta desde o KO
          var totalV = def.imagens.vitoria.length;
          var passo = Math.floor(faseFrame / 46);
          indice = passo < totalV ? passo
            : totalV - 2 + (Math.floor((faseFrame - totalV * 46) / 84) % 2);
        } else {
          indice = Math.floor(agora / (150 * RITMO_ANIM)) % def.imagens.vitoria.length;
        }
      } else if (l.revertendo > 0 && def.imagens.reverte) {
        // reversão: 8 quadros encolhendo nos ~84 frames; a folha já
        // encolhe 1,55x-> e a escala 1,0->1,15 faz o yorkshire
        // final pousar perto dos 64 do Luke (def já é a do pastor)
        anim = "reverte";
        var totalRev = (l.cfg.formaPastor &&
                        l.cfg.formaPastor.reversaoFrames) || 84;
        var decorridoRev = totalRev - l.revertendo;
        indice = Math.min(def.imagens.reverte.length - 1,
          Math.floor(decorridoRev / (totalRev / def.imagens.reverte.length)));
        escalaQuadro = 1 + 0.15 * (indice / (def.imagens.reverte.length - 1));
      } else if (l.uivando > 0 && (def.imagens.transforma || def.imagens.uivo)) {
        // uivo de transformação: 8 quadros crescendo nos 30 frames
        // (yorkshire sentado uivando -> pastor em pose de luta).
        // A folha cresce só ~1,55x; a escala 0,72->1,0 (vezes 2,
        // porque a def ainda é a do Luke de 64) fecha o 64->128.
        anim = def.imagens.transforma ? "transforma" : "uivo";
        var totalUivo = (l.cfg.formaPastor && l.cfg.formaPastor.uivoFrames) || 30;
        var decorridoUivo = totalUivo - l.uivando;
        indice = Math.min(def.imagens[anim].length - 1,
          Math.floor(decorridoUivo / (totalUivo / def.imagens[anim].length)));
        if (anim === "transforma") {
          escalaQuadro = 2 * (0.72 + 0.28 *
            (indice / (def.imagens.transforma.length - 1)));
        }
      } else if (l.grudado > 0) {
        anim = "pesado"; indice = 2; // mordendo, sacudindo a cabeça
      } else if (l.preso > 0 && (def.imagens.grudada ||
                 def.imagens["grudada-pastor"])) {
        // arte específica do grude: yorkshire na canela (grudada) ou
        // pastor na cintura (grudada-pastor); o Luke não é desenhado
        // separado. Sem a arte da forma, cai p/ apanhando + Luke por cima.
        var pastorGrudado = !!(grude && grude.atacante.pastor);
        anim = pastorGrudado && def.imagens["grudada-pastor"]
          ? "grudada-pastor"
          : !pastorGrudado && def.imagens.grudada ? "grudada" : "apanhando";
        indice = Math.floor(agora / (140 * RITMO_ANIM)) % def.imagens[anim].length;
      } else if (l.preso > 0 || l.atordoado > 0) {
        anim = "apanhando";
        indice = Math.floor(agora / (130 * RITMO_ANIM)) % def.imagens.apanhando.length;
      } else if (l.ataque) {
        var g = l.ataque.golpe;
        if (def.mapaAtaque) {
          // animação por tipo de golpe (psicóloga: baixo/varredura =
          // regressão, especial = ciclo do pesado). Quadros por fase:
          // preparo, arranque, impacto (frames ativos), volta.
          anim = def.mapaAtaque[l.ataque.tipo] || "leve";
          var totalQuadros = def.imagens[anim].length;
          var fA = l.ataque.frame;
          if (l.ataque.tipo === "especial") {
            indice = Math.floor(fA / 7) % totalQuadros;
          } else if (totalQuadros >= 5) {
            indice = fA < g.inicio * 0.55 ? 0
              : fA < g.inicio ? 1
              : fA < g.inicio + g.ativo ? 2
              : fA < g.inicio + g.ativo + g.fim * 0.5 ? 3 : 4;
          } else {
            indice = fA < g.inicio * 0.55 ? 0
              : fA < g.inicio ? 1
              : fA < g.inicio + g.ativo ? 2 : 3;
          }
          indice = Math.min(totalQuadros - 1, indice);
        } else if (l.ataque.tipo === "especial") {
          anim = "pesado"; // fúria canina: mordidas em ciclo rápido
          indice = Math.floor(l.ataque.frame / 7) % def.imagens.pesado.length;
        } else if (l.ataque.tipo === "leve" || l.ataque.tipo === "baixo") {
          // 4 quadros por fase: preparo encolhido, boca aberta no fim
          // da preparação, fechando no auge (frames ativos), volta
          anim = "leve";
          var fL = l.ataque.frame;
          indice = fL < g.inicio - 2 ? 0
            : fL < g.inicio ? 1
            : fL < g.inicio + g.ativo ? 2 : 3;
          indice = Math.min(def.imagens.leve.length - 1, indice);
        } else {
          // 5 quadros por fase: preparo, arranque, impacto, pouso, volta
          anim = "pesado";
          var fP = l.ataque.frame;
          indice = fP < g.inicio * 0.55 ? 0
            : fP < g.inicio ? 1
            : fP < g.inicio + g.ativo ? 2
            : fP < g.inicio + g.ativo + g.fim * 0.5 ? 3 : 4;
          indice = Math.min(def.imagens.pesado.length - 1, indice);
        }
      } else if (l.defendendo > 0) {
        // blockstun: defesa em pé ou encolhida, conforme o agachamento
        anim = "defesa";
        indice = Math.min(l.agachado ? 1 : 0, def.imagens.defesa.length - 1);
      } else if (l.agachado && l.noChao() && def.imagens.agachado) {
        anim = "agachado"; indice = 0;
      } else if (l.agachado && l.noChao()) {
        anim = "defesa"; indice = 0;
      } else if (!l.noChao()) {
        // pulo por fase: subindo = pernas dobradas, caindo = esticadas
        // (quem só tem 1 quadro de pulo, como o Luke, fica nele)
        anim = "pular";
        var totalPulo = def.imagens.pular.length;
        indice = l.vy > 3 ? totalPulo - 1 : Math.min(1, totalPulo - 1);
      } else if (l.ultimaEntrada && (l.ultimaEntrada.left || l.ultimaEntrada.right) &&
                 fase === "luta") {
        anim = "andar"; // ciclo de andar/trote no ritmo do personagem
        indice = Math.floor(agora / ((def.msAndar || 90) * RITMO_ANIM)) % def.imagens.andar.length;
      }
      var img = def.imagens[anim][indice];
      if (!img || !img.complete || img.naturalWidth === 0) return null;
      // na arte da grudada o cachorro fica à esquerda dela; espelha
      // ao contrário da direção dela p/ ele ficar do lado do Luke
      return { img: img, def: def, anim: anim, indice: indice,
               escala: escalaQuadro,
               espelhar: anim === "grudada" || anim === "grudada-pastor" };
    }

    // Defensor com arte específica de grude dispensa desenhar o Luke
    // por cima (ele já está na sprite dela).
    function grudeComArtePropria() {
      if (!grude) return false;
      var sprite = grude.defensor.cfg.sprite;
      if (!sprite || !SPRITES[sprite]) return false;
      // yorkshire usa grudada (canela); pastor usa grudada-pastor
      // (cintura). Sem a arte da forma, desenha o Luke por cima.
      return grude.atacante.pastor
        ? !!SPRITES[sprite].imagens["grudada-pastor"]
        : !!SPRITES[sprite].imagens.grudada;
    }

    // op: {x, y, direcao, escalaX, escalaY, alfa, filtro}
    function desenharSprite(l, quadro, op) {
      op = op || {};
      var def = quadro.def;
      // canvas da sprite: 512x512, chão em y=478, em pé ~330px
      // quadro.escala: transformação/reversão interpolam o tamanho
      // do corpo quadro a quadro (pés continuam ancorados no chão)
      var tamanho = 512 * def.alturaDesenho / 330 * (quadro.escala || 1);
      ctx.save();
      if (typeof op.alfa === "number") ctx.globalAlpha = op.alfa;
      // ancora nos pés: squash & stretch não descola do chão
      ctx.translate(typeof op.x === "number" ? op.x : l.x,
                    typeof op.y === "number" ? op.y : l.y);
      if (op.rotacao) ctx.rotate(op.rotacao);
      ctx.scale((op.direcao || l.direcao) * (op.escalaX || 1), op.escalaY || 1);
      if (op.filtro) ctx.filter = op.filtro;
      else if (l && l.flash > 0) ctx.filter = "brightness(2.4) saturate(0.15)";
      ctx.drawImage(quadro.img, -tamanho / 2, -tamanho * 478 / 512, tamanho, tamanho);
      ctx.restore();
    }

    // Aura pulsante do especial (atrás do lutador). Vermelha por
    // padrão (Luke); a psicóloga usa roxa via corAura/filtroAura.
    function desenharAura(l, quadro) {
      var pulso = 0.5 + 0.5 * Math.sin(performance.now() / 70);
      var corAura = l.cfg.corAura || "#ef4444";
      var filtroAura = l.cfg.filtroAura ||
        "brightness(1.5) saturate(2.2) hue-rotate(-18deg)";
      // forma pastor com arte própria já impõe presença: aura mais
      // suave que no provisório (Luke escalado avermelhado)
      var suave = l.pastor && quadro && !quadro.def.provisoriaPastor;
      ctx.save();
      ctx.shadowColor = corAura;
      ctx.shadowBlur = (suave ? 14 : 26) + (suave ? 8 : 16) * pulso;
      if (quadro) {
        var pose = poseAtaque(l);
        desenharSprite(l, quadro, {
          x: l.x + pose.dx * l.direcao,
          escalaX: pose.escalaX * (1.05 + 0.03 * pulso),
          escalaY: pose.escalaY * (1.05 + 0.03 * pulso),
          alfa: suave ? 0.26 : 0.5,
          filtro: filtroAura,
        });
        desenharSprite(l, quadro, {
          x: l.x + pose.dx * l.direcao,
          escalaX: pose.escalaX * 1.12,
          escalaY: pose.escalaY * 1.12,
          alfa: suave ? 0.11 : 0.22,
          filtro: filtroAura,
        });
      } else {
        ctx.globalAlpha = 0.35 + 0.15 * pulso;
        ctx.fillStyle = corAura;
        ctx.beginPath();
        ctx.ellipse(l.x, l.y - l.alturaHitbox() / 2,
          l.larguraAtual() * 0.85, l.alturaHitbox() * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Sombra de contato: elipse macia colada na base dos pés (topo
    // tocando a linha do chão), largura/deslocamento da pose atual
    // (tabela `sombra` da sprite; bloco usa a largura do corpo, que
    // já alarga quando derrubado). No pulo ela fica no chão,
    // encolhe e clareia com a altura. Luke grudado não ganha sombra
    // própria: ele está pendurado na canela do defensor, cuja
    // sombra alarga p/ cobrir os dois (na arte grudada dela, a
    // largura da pose já inclui o cachorro).
    function sombraInfo(l, quadro, pose) {
      if (l.grudado > 0) return null;
      var largura, desloc = 0;
      // def do quadro (pastor provisório já traz sombra dobrada)
      var def = quadro ? quadro.def : defSpriteDe(l);
      if (def && def.sombra) {
        var anim = quadro ? quadro.anim : "idle";
        var medida = def.sombra[anim] || def.sombra.idle;
        if (Array.isArray(medida[0])) {
          medida = medida[Math.min(quadro ? quadro.indice : 0,
                                    medida.length - 1)];
        }
        largura = medida[0]; desloc = medida[1] || 0;
      } else {
        largura = l.caixaCorpo().w + 12;
      }
      var direcaoDesenho = quadro && quadro.espelhar ? -l.direcao : l.direcao;
      var centro = l.x + (desloc + (pose ? pose.dx : 0)) * direcaoDesenho;
      if (l.preso > 0 && !(quadro && (quadro.anim === "grudada" ||
                                      quadro.anim === "grudada-pastor"))) {
        var pastorGrudado = !!(grude && grude.atacante.pastor);
        largura += pastorGrudado ? 48 : 26;
        centro += l.direcao * (pastorGrudado ? 18 : 10);
      }
      var altura = Math.max(0, CHAO - l.y);
      var fator = Math.max(0.45, 1 - altura / 300);
      var rx = largura / 2 * fator * (pose ? pose.escalaX : 1);
      var ry = Math.max(4, Math.min(11, rx * 0.16)) * (0.55 + 0.45 * fator);
      return {
        x: centro, y: CHAO + ry - 1.5, rx: rx, ry: ry,
        alfa: 0.40 * (0.45 + 0.55 * fator),
      };
    }

    function desenharSombra(l, quadro, pose) {
      var s = sombraInfo(l, quadro, pose);
      if (!s) return;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(s.rx, s.ry);
      // gradiente radial na elipse unitária: núcleo escuro sob os
      // pés desvanecendo até sumir na borda (sem disco duro)
      var grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      grad.addColorStop(0, "rgba(0,0,0," + s.alfa.toFixed(3) + ")");
      grad.addColorStop(0.55, "rgba(0,0,0," + (s.alfa * 0.82).toFixed(3) + ")");
      grad.addColorStop(0.82, "rgba(0,0,0," + (s.alfa * 0.38).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function desenharLutador(l) {
      var cfg = l.cfg;
      var caixa = l.caixaCorpo();
      var quadro = quadroSprite(l);
      desenharSombra(l, quadro, poseAtaque(l));
      ctx.save();

      var cor = l.flash > 0 ? "#ffffff" : cfg.cor;
      var corEscura = l.flash > 0 ? "#e5e7eb" : cfg.corEscura;

      // aura do especial e da forma pastor (o tempo todo transformado)
      if (l.pastor || (l.ataque && l.ataque.tipo === "especial")) {
        desenharAura(l, quadro);
      }
      if (quadro) {
        var pose = poseAtaque(l);
        var sacX = 0, sacY = 0, sacRot = 0;
        if (l.grudado > 0) {
          var agoraSac = performance.now();
          sacX = Math.sin(agoraSac / 26) * 4;
          sacY = Math.cos(agoraSac / 21) * 2.5;
          sacRot = Math.sin(agoraSac / 30) * 0.07;
        }
        desenharSprite(l, quadro, {
          x: l.x + pose.dx * l.direcao + sacX,
          y: l.y + sacY,
          direcao: quadro.espelhar ? -l.direcao : l.direcao,
          escalaX: pose.escalaX,
          // uivando sem arte própria: corpo esticado inclinando p/
          // trás; com a folha do uivo a arte já mostra a pose
          escalaY: pose.escalaY *
            (l.uivando > 0 && quadro.anim !== "uivo" && quadro.anim !== "transforma" ? 1.07 : 1),
          rotacao: sacRot +
            (l.uivando > 0 && quadro.anim !== "uivo" && quadro.anim !== "transforma" ? -0.17 * l.direcao : 0),
          // provisório do pastor: Luke maior, escuro e avermelhado
          filtro: l.pastor && quadro.def.provisoriaPastor && l.flash <= 0
            ? "brightness(0.68) saturate(1.6) contrast(1.18) hue-rotate(-14deg)"
            : undefined,
        });
      } else if (l.derrubado > 0) {
        // caído de lado
        ctx.fillStyle = cor;
        ctx.fillRect(caixa.x, caixa.y, caixa.w, caixa.h);
        ctx.fillStyle = corEscura;
        ctx.fillRect(caixa.x, caixa.y + caixa.h - 10, caixa.w, 10);
        // olhos em X
        ctx.strokeStyle = "#111827";
        ctx.lineWidth = 3;
        var ex = l.x + l.direcao * caixa.w * 0.32;
        var ey = caixa.y + 14;
        ctx.beginPath();
        ctx.moveTo(ex - 6, ey - 6); ctx.lineTo(ex + 6, ey + 6);
        ctx.moveTo(ex + 6, ey - 6); ctx.lineTo(ex - 6, ey + 6);
        ctx.stroke();
      } else if (cfg.cachorro) {
        // corpo comprido e baixo + cabeça na frente + rabo
        var cabeca = 30;
        var corpoX = l.direcao > 0 ? caixa.x : caixa.x + cabeca * 0.55;
        var corpoW = caixa.w - cabeca * 0.55;
        ctx.fillStyle = cor;
        ctx.fillRect(corpoX, caixa.y + 12, corpoW, caixa.h - 22);
        // patinhas
        ctx.fillStyle = corEscura;
        ctx.fillRect(corpoX + 4, caixa.y + caixa.h - 12, 10, 12);
        ctx.fillRect(corpoX + corpoW - 14, caixa.y + caixa.h - 12, 10, 12);
        // rabo abanando
        var raboX = l.direcao > 0 ? corpoX : corpoX + corpoW;
        ctx.strokeStyle = corEscura;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(raboX, caixa.y + 18);
        ctx.lineTo(raboX - l.direcao * 16, caixa.y + 2 + Math.sin(performance.now() / 90) * 4);
        ctx.stroke();
        // cabeça (avança na mordida)
        var avanco = 0;
        if (l.ataque && l.ataque.frame >= l.ataque.golpe.inicio - 2) avanco = 16;
        var cabX = (l.direcao > 0 ? caixa.x + caixa.w - cabeca : caixa.x) + l.direcao * avanco;
        ctx.fillStyle = cor;
        ctx.fillRect(cabX, caixa.y, cabeca, 34);
        // orelha
        ctx.fillStyle = corEscura;
        ctx.fillRect(cabX + (l.direcao > 0 ? 2 : cabeca - 12), caixa.y - 8, 10, 16);
        // focinho e olho
        ctx.fillStyle = "#111827";
        var focX = l.direcao > 0 ? cabX + cabeca - 7 : cabX;
        ctx.fillRect(focX, caixa.y + 16, 7, 8);
        ctx.fillRect(cabX + (l.direcao > 0 ? 16 : 8), caixa.y + 9, 5, 5);
        if (l.ataque) { // dentes na mordida
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(focX - (l.direcao > 0 ? 4 : -2), caixa.y + 24, 10, 5);
        }
      } else {
        // humano: bloco com cabeça, braço e perna que mostram o golpe
        ctx.fillStyle = cor;
        ctx.fillRect(caixa.x, caixa.y, caixa.w, caixa.h);
        ctx.fillStyle = corEscura;
        ctx.fillRect(caixa.x, caixa.y + caixa.h - 14, caixa.w, 14);
        // faixa na cabeça
        ctx.fillRect(caixa.x, caixa.y + 12, caixa.w, 9);
        // olhos olhando para o oponente
        ctx.fillStyle = "#111827";
        var olhoX = l.x + l.direcao * 10;
        ctx.fillRect(olhoX - 3, caixa.y + 26, 6, 6);
        ctx.fillRect(olhoX + l.direcao * 12 - 3, caixa.y + 26, 6, 6);
        // boca
        ctx.fillRect(l.x + l.direcao * 8 - 7, caixa.y + 42, 14, 3);

        var golpe = l.ataque;
        if (golpe) {
          var g = golpe.golpe;
          var progresso = Math.min(1, golpe.frame / Math.max(1, g.inicio));
          var extensao = (g.alcance * cfg.alcance) * (golpe.frame < g.inicio + g.ativo ? progresso : 0.4);
          ctx.fillStyle = corEscura;
          if (golpe.tipo === "pesado" || golpe.tipo === "varredura") {
            // perna esticada
            var pernaY = l.y - (g.bandaBaixo + g.bandaAlto) / 2;
            var pernaX = l.direcao > 0 ? l.x : l.x - extensao;
            ctx.fillRect(pernaX, pernaY - 8, extensao, 16);
            ctx.fillStyle = "#111827";
            ctx.fillRect(l.direcao > 0 ? l.x + extensao - 6 : l.x - extensao, pernaY - 10, 12, 20);
          } else {
            // braço esticado (soco / especial)
            var bracoY = l.y - (g.bandaBaixo + g.bandaAlto) / 2;
            var bracoX = l.direcao > 0 ? l.x : l.x - extensao;
            ctx.fillRect(bracoX, bracoY - 7, extensao, 14);
            ctx.fillStyle = "#fbbf24";
            ctx.beginPath();
            ctx.arc(l.x + l.direcao * extensao, bracoY, 11, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // braço de guarda
          ctx.fillStyle = corEscura;
          var guardaX = l.x + l.direcao * (cfg.largura / 2) - (l.direcao > 0 ? 0 : 22);
          ctx.fillRect(guardaX, caixa.y + 52, 22, 13);
        }
      }

      // nome sobre o personagem (acima da sprite, se houver)
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "bold 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      var nomeY = quadro
        ? l.y - (l.derrubado > 0
            ? Math.max(58, quadro.def.alturaDesenho * 0.62)
            : quadro.def.alturaDesenho + 14)
        : caixa.y - 12;
      ctx.fillText(l.nomeExibido(), l.x, nomeY);
      ctx.restore();

      if (mostrarHitboxes) {
        ctx.save();
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2;
        ctx.strokeRect(caixa.x, caixa.y, caixa.w, caixa.h);
        var cg = l.caixaGolpe();
        if (cg) {
          ctx.strokeStyle = "#ef4444";
          ctx.fillStyle = "rgba(239,68,68,0.25)";
          ctx.fillRect(cg.x, cg.y, cg.w, cg.h);
          ctx.strokeRect(cg.x, cg.y, cg.w, cg.h);
        }
        ctx.restore();
      }
    }

    function barra(x, y, w, fracao, corFundo, corFrente, espelhar) {
      ctx.fillStyle = corFundo;
      ctx.fillRect(x, y, w, 20);
      var fw = Math.max(0, Math.min(1, fracao)) * w;
      ctx.fillStyle = corFrente;
      ctx.fillRect(espelhar ? x + w - fw : x, y, fw, 20);
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, 20);
    }

    function desenharRastros() {
      rastros.forEach(function (r) {
        desenharSprite(null, { img: r.img, def: r.def }, {
          x: r.x, y: r.y, direcao: r.direcao,
          escalaX: r.escalaX, escalaY: r.escalaY,
          alfa: r.alfa * (r.vida / r.vidaMax),
          filtro: r.furia
            ? (r.filtroFuria || "brightness(1.6) saturate(2.4) hue-rotate(-18deg)")
            : "brightness(1.35) saturate(1.3)",
        });
      });
    }

    function desenharEfeitos() {
      efeitos.forEach(function (e) {
        var p = 1 - e.vida / e.vidaMax; // 0 -> 1
        ctx.save();
        if (e.tipo === "slash") {
          // crescente de corte varrendo na frente do golpe
          ctx.translate(e.x, e.y);
          ctx.scale(e.direcao, 1);
          ctx.rotate(e.inclinacao - 0.55 + p * 1.05);
          ctx.globalAlpha = (1 - p * 0.72) * 0.95;
          var r = e.raio * (0.82 + 0.3 * p);
          ctx.beginPath();
          ctx.arc(0, 0, r, -1.15, 1.15);
          ctx.arc(r * 0.42, 0, r * 0.86, 1.05, -1.05, true);
          ctx.closePath();
          ctx.fillStyle = e.cor;
          ctx.shadowColor = e.cor;
          ctx.shadowBlur = 12;
          ctx.fill();
          // fio interno mais claro
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.9, -0.95, 0.95);
          ctx.arc(r * 0.42, 0, r * 0.78, 0.88, -0.88, true);
          ctx.closePath();
          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha *= 0.85;
          ctx.fill();
        } else if (e.tipo === "mente") {
          // espiral de hipnose roxa girando + balõezinhos de pensamento
          var popM = 0.55 + 0.6 * Math.min(1, p / 0.3);
          var alfaM = p > 0.62 ? Math.max(0, 1 - (p - 0.62) / 0.38) : 1;
          ctx.translate(e.x, e.y);
          ctx.scale(e.escala * popM, e.escala * popM);
          ctx.globalAlpha = alfaM;
          ctx.lineCap = "round";
          ctx.shadowColor = "#a855f7";
          ctx.shadowBlur = 14;
          // espiral arquimediana (2,5 voltas), girando com o tempo
          ctx.beginPath();
          for (var iM = 0; iM <= 60; iM++) {
            var tM = iM / 60;
            var angM = e.rot + p * 5.2 + tM * Math.PI * 5;
            var raioM = 4 + tM * 34;
            var pxM = Math.cos(angM) * raioM;
            var pyM = Math.sin(angM) * raioM * 0.92;
            if (iM === 0) ctx.moveTo(pxM, pyM); else ctx.lineTo(pxM, pyM);
          }
          ctx.strokeStyle = "#c084fc";
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = "#f3e8ff";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.shadowBlur = 0;
          // balõezinhos de pensamento subindo na diagonal
          ctx.fillStyle = "rgba(243,232,255,0.95)";
          ctx.strokeStyle = "#7e22ce";
          ctx.lineWidth = 1.6;
          [[26, -30, 5], [38, -46, 7.5], [54, -66, 11]].forEach(function (b) {
            var sobe = p * 10;
            ctx.beginPath();
            ctx.arc(e.direcao * b[0], b[1] - sobe, b[2] * (0.7 + 0.3 * Math.min(1, p / 0.35)),
                    0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });
        } else if (e.tipo === "estrelaCritica") {
          var popC = 0.5 + 0.75 * Math.min(1, p / 0.32);
          ctx.translate(e.x, e.y);
          ctx.rotate(e.rot + p * 1.4);
          ctx.scale(popC, popC);
          ctx.globalAlpha = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1;
          ctx.fillStyle = "#facc15";
          ctx.strokeStyle = "#b45309";
          ctx.lineWidth = 2.5;
          ctx.shadowColor = "#facc15";
          ctx.shadowBlur = 18;
          ctx.beginPath();
          for (var iC = 0; iC < 16; iC++) {
            var raioC = iC % 2 === 0 ? 46 : 19;
            var angC = iC * Math.PI / 8;
            var pxC = Math.cos(angC) * raioC;
            var pyC = Math.sin(angC) * raioC;
            if (iC === 0) ctx.moveTo(pxC, pyC); else ctx.lineTo(pxC, pyC);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (e.tipo === "ondaSom") {
          // ondinhas do uivo expandindo a partir da cabeça
          ctx.translate(e.x, e.y);
          ctx.scale(e.direcao, 1);
          ctx.lineCap = "round";
          for (var iO = 0; iO < 3; iO++) {
            var raioO = 12 + p * 52 + iO * 13;
            ctx.globalAlpha = Math.max(0, (1 - p) * (0.75 - iO * 0.18));
            ctx.strokeStyle = "#fde68a";
            ctx.lineWidth = 3.5 - iO * 0.7;
            ctx.beginPath();
            ctx.arc(0, 0, raioO, -0.85, 0.55);
            ctx.stroke();
          }
        } else if (e.tipo === "velocidade") {
          ctx.globalAlpha = (e.vida / e.vidaMax) * 0.55;
          ctx.strokeStyle = e.cor;
          ctx.lineWidth = 2.5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x - e.direcao * e.comp, e.y);
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    function desenharParticulas(somentePoeira) {
      particulas.forEach(function (p) {
        var ehPoeira = p.tipo === "poeira";
        if (somentePoeira !== ehPoeira) return;
        ctx.save();
        if (ehPoeira) {
          ctx.globalAlpha = (p.vida / p.vidaMax) * 0.32;
          ctx.fillStyle = p.cor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.tipo === "estrela") {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.globalAlpha = Math.min(1, p.vida / 10);
          ctx.fillStyle = p.cor;
          ctx.shadowColor = p.cor;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          for (var i = 0; i < 8; i++) {
            var raioP = i % 2 === 0 ? p.tam : p.tam * 0.34;
            var angP = i * Math.PI / 4;
            var px = Math.cos(angP) * raioP;
            var py = Math.sin(angP) * raioP;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else if (p.tipo === "furia") {
          ctx.globalAlpha = (p.vida / p.vidaMax) * 0.85;
          ctx.fillStyle = p.cor;
          ctx.shadowColor = p.cor;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fde047";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.tam * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = Math.max(0, p.vida / 26);
          ctx.fillStyle = p.cor;
          ctx.fillRect(p.x - p.tam / 2, p.y - p.tam / 2, p.tam, p.tam);
        }
        ctx.restore();
      });
    }

    // Prompts + medidor do mini-jogo do grude, desenhados no espaço
    // do HUD (fora do zoom da câmera): botão do Jogador 1 à
    // ESQUERDA e do Jogador 2 à DIREITA, grandes e pulsando, com a
    // tecla/botão que cada um aperta repetidamente. Cada aperto
    // válido "aperta" o prompt (escala + flash). No meio, o
    // medidor cabo-de-guerra: marcador p/ o lado do defensor =
    // soltando, p/ o lado do atacante = segurando.
    function desenharMiniGrude() {
      if (!grude) return;
      var agora = performance.now();
      [0, 1].forEach(function (i) {
        var l = lutadores[i];
        var ehAtacante = grude.atacante === l;
        var corPapel = ehAtacante ? "#f97316" : "#22c55e";
        var cx = i === 0 ? 98 : LARGURA - 98;
        var cy = 296;
        var pulso = grude.pulso[i] / 18; // 1 -> 0 após cada aperto
        var respiro = 1 + 0.045 * Math.sin(agora / 320 + i * 1.7);
        var raio = 56 * respiro * (1 - 0.16 * pulso);
        ctx.save();
        ctx.textAlign = "center";
        // rótulo do jogador acima do botão
        ctx.font = "900 19px system-ui, sans-serif";
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#111827";
        ctx.strokeText("JOGADOR " + (i + 1), cx, cy - 74);
        ctx.fillStyle = "#ffffff";
        ctx.fillText("JOGADOR " + (i + 1), cx, cy - 74);
        // botão redondo grande
        ctx.beginPath();
        ctx.arc(cx, cy + pulso * 5, raio, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(17,24,39,0.88)";
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = corPapel;
        ctx.shadowColor = corPapel;
        ctx.shadowBlur = 16 + 22 * pulso;
        ctx.stroke();
        ctx.shadowBlur = 0;
        if (pulso > 0) { // flash do aperto
          ctx.beginPath();
          ctx.arc(cx, cy + pulso * 5, raio - 4, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,255,255," + (0.38 * pulso).toFixed(3) + ")";
          ctx.fill();
        }
        // tecla/botão conforme a fonte de entrada do jogador
        var tipo = fontesTipo[i];
        ctx.fillStyle = "#ffffff";
        if (tipo === "cpu") {
          ctx.font = "40px system-ui, sans-serif";
          ctx.fillText("🤖", cx, cy + 2);
          ctx.font = "bold 16px system-ui, sans-serif";
          ctx.fillStyle = "#cbd5e1";
          ctx.fillText("CPU apertando…", cx, cy + 32);
        } else if (tipo === "celular") {
          ctx.font = "900 21px system-ui, sans-serif";
          ctx.fillText("LEVE", cx, cy - 4);
          ctx.fillStyle = corPapel;
          ctx.font = "900 15px system-ui, sans-serif";
          ctx.fillText("ou", cx, cy + 16);
          ctx.fillStyle = "#ffffff";
          ctx.font = "900 21px system-ui, sans-serif";
          ctx.fillText("PESADO", cx, cy + 40);
        } else {
          // teclado: P1 = F/G, P2 = vírgula/ponto (keycaps)
          var teclas = i === 0 ? ["F", "G"] : [",", "."];
          teclas.forEach(function (tecla, k) {
            var kx = cx + (k === 0 ? -38 : 6);
            var ky = cy - 24;
            ctx.fillStyle = "#f8fafc";
            ctx.strokeStyle = "#64748b";
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(kx, ky, 32, 40, 7);
            else ctx.rect(kx, ky, 32, 40);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#111827";
            ctx.font = "900 24px system-ui, sans-serif";
            ctx.fillText(tecla, kx + 16, ky + 30);
          });
          ctx.fillStyle = "#cbd5e1";
          ctx.font = "bold 15px system-ui, sans-serif";
          ctx.fillText("aperte rápido!", cx, cy + 38);
        }
        // papel abaixo do botão: quem solta / quem segura
        ctx.font = "900 25px system-ui, sans-serif";
        ctx.lineWidth = 6;
        ctx.strokeStyle = "#111827";
        var papel = ehAtacante ? "SEGURA! 🐶" : "SOLTA!";
        ctx.strokeText(papel, cx, cy + 92);
        ctx.fillStyle = corPapel;
        ctx.fillText(papel, cx, cy + 92);
        ctx.font = "bold 15px system-ui, sans-serif";
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(l.nomeExibido(), cx, cy + 114);
        ctx.restore();
      });

      // medidor cabo-de-guerra no centro, abaixo do timer
      var larguraMed = 360;
      var xMed = LARGURA / 2 - larguraMed / 2;
      var yMed = 112;
      var fracao = Math.max(0, Math.min(1, grude.medidorFracao));
      // marcador: esquerda = defensor soltando, direita = atacante
      // segurando (tempo restante alto = atacante ganhando)
      var xMarcador = xMed + fracao * larguraMed;
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = "900 16px system-ui, sans-serif";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#111827";
      ctx.strokeText("🐶 MINI-JOGO DO GRUDE", LARGURA / 2, yMed - 10);
      ctx.fillStyle = "#fde047";
      ctx.fillText("🐶 MINI-JOGO DO GRUDE", LARGURA / 2, yMed - 10);
      ctx.fillStyle = "rgba(17,24,39,0.85)";
      ctx.fillRect(xMed - 3, yMed - 3, larguraMed + 6, 24);
      ctx.fillStyle = "#22c55e"; // lado do defensor
      ctx.fillRect(xMed, yMed, fracao * larguraMed, 18);
      ctx.fillStyle = "#f97316"; // lado do atacante
      ctx.fillRect(xMarcador, yMed, larguraMed - fracao * larguraMed, 18);
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 2;
      ctx.strokeRect(xMed, yMed, larguraMed, 18);
      // marcador central da disputa
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#111827";
      ctx.beginPath();
      ctx.moveTo(xMarcador, yMed - 8);
      ctx.lineTo(xMarcador - 8, yMed - 20);
      ctx.lineTo(xMarcador + 8, yMed - 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(xMarcador - 2, yMed - 4, 4, 26);
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = "#86efac";
      ctx.fillText("◀ " + grude.defensor.nomeExibido() + " solta", xMed, yMed + 38);
      ctx.textAlign = "right";
      ctx.fillStyle = "#fdba74";
      ctx.fillText(grude.atacante.nomeExibido() + " segura ▶", xMed + larguraMed, yMed + 38);
      ctx.restore();
    }

    function desenhar() {
      // unidades lógicas -> pixels físicos, mesmo fator X/Y
      ctx.setTransform(escalaRender, 0, 0, escalaRender, 0, 0);
      ctx.save();
      // câmera do mini-jogo do grude: zoom centralizando na mordida
      // (só o mundo amplia; HUD/prompts ficam fora, legíveis)
      ctx.translate(LARGURA / 2, ALTURA / 2);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.focoX, -camera.focoY);
      if (tremor > 0.4) {
        ctx.translate((Math.random() - 0.5) * tremor, (Math.random() - 0.5) * tremor);
      }
      if (grude && grude.treme > 0) {
        // cada aperto válido treme a cena do grude
        var forcaTreme = grude.treme * 0.55;
        ctx.translate((Math.random() - 0.5) * forcaTreme,
                      (Math.random() - 0.5) * forcaTreme);
      }
      // fundo (retângulo folgado p/ cobrir a vista com zoom)
      var grad = ctx.createLinearGradient(0, 0, 0, ALTURA);
      grad.addColorStop(0, "#1e293b");
      grad.addColorStop(0.72, "#334155");
      grad.addColorStop(0.73, "#78350f");
      grad.addColorStop(1, "#451a03");
      ctx.fillStyle = grad;
      ctx.fillRect(-LARGURA, -ALTURA, LARGURA * 3, ALTURA * 3);
      // lua cheia enquanto o Luke uiva / está pastor alemão
      if (lutadores.some(function (l) { return l.uivando > 0 || l.pastor; })) {
        ctx.save();
        ctx.shadowColor = "#fde68a";
        ctx.shadowBlur = 46;
        ctx.fillStyle = "#fef3c7";
        ctx.beginPath();
        ctx.arc(LARGURA / 2, 118, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(217,180,90,0.5)";
        [[-14, -8, 9], [12, 10, 7], [16, -16, 5], [-4, 18, 6]].forEach(function (c) {
          ctx.beginPath();
          ctx.arc(LARGURA / 2 + c[0], 118 + c[1], c[2], 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }
      // chão: a linha do piso é o próprio CHAO, onde ficam os pés
      // (base da sprite e do bloco); em CHAO+2 os pés pareciam
      // flutuar acima da linha
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(0, CHAO, LARGURA, 3);
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(BORDA, CHAO); ctx.lineTo(BORDA, CHAO - 130);
      ctx.moveTo(LARGURA - BORDA, CHAO); ctx.lineTo(LARGURA - BORDA, CHAO - 130);
      ctx.stroke();
      ctx.setLineDash([]);

      desenharParticulas(true); // poeira atrás dos lutadores
      desenharRastros();
      if (grude) {
        desenharLutador(grude.defensor);
        // Luke grudado por cima — salvo quando a defensora tem arte
        // própria do grude (psicóloga), que já traz o Luke na canela
        if (!grudeComArtePropria()) desenharLutador(grude.atacante);
      } else {
        desenharLutador(lutadores[0]);
        desenharLutador(lutadores[1]);
      }
      desenharEfeitos(); // slash/mente e linhas de velocidade
      desenharParticulas(false);

      textos.forEach(function (t) {
        ctx.globalAlpha = Math.max(0, Math.min(1, t.vida / 22));
        ctx.font = "900 " + (t.tamanho || 22) + "px system-ui, sans-serif";
        ctx.textAlign = "center";
        if (t.contorno) {
          ctx.lineWidth = 5;
          ctx.strokeStyle = "#111827";
          ctx.strokeText(t.texto, t.x, t.y);
        }
        ctx.fillStyle = t.cor;
        ctx.fillText(t.texto, t.x, t.y);
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      // HUD: nomes e barras nos lados certos (P1 esquerda, P2 direita)
      var l0 = lutadores[0], l1 = lutadores[1];
      ctx.font = "bold 20px system-ui, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(l0.nomeExibido().toUpperCase(), 28, 34);
      ctx.textAlign = "right";
      ctx.fillText(l1.nomeExibido().toUpperCase(), LARGURA - 28, 34);
      barra(28, 44, 380, l0.vida / l0.vidaMax, "#7f1d1d", l0.vida / l0.vidaMax > 0.3 ? "#facc15" : "#ef4444", false);
      barra(LARGURA - 408, 44, 380, l1.vida / l1.vidaMax, "#7f1d1d", l1.vida / l1.vidaMax > 0.3 ? "#facc15" : "#ef4444", true);
      // rounds vencidos
      [0, 1].forEach(function (i) {
        for (var v = 0; v < 2; v++) {
          ctx.beginPath();
          ctx.arc(i === 0 ? 40 + v * 26 : LARGURA - 40 - v * 26, 84, 9, 0, Math.PI * 2);
          ctx.fillStyle = lutadores[i].vitorias > v ? "#facc15" : "rgba(255,255,255,0.25)";
          ctx.fill();
        }
      });
      // timer
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 40px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(Math.ceil(tempo / 60)), LARGURA / 2, 66);
      // barras de especial (pastor: laranja drenando = tempo da forma)
      barra(28, ALTURA - 34, 300, l0.especial / 100, "#1e3a8a",
        l0.pastor ? "#f97316" : l0.especial >= 100 ? "#38bdf8" : "#2563eb", false);
      barra(LARGURA - 328, ALTURA - 34, 300, l1.especial / 100, "#1e3a8a",
        l1.pastor ? "#f97316" : l1.especial >= 100 ? "#38bdf8" : "#2563eb", true);
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.fillStyle = "#bfdbfe";
      ctx.textAlign = "left";
      ctx.fillText(l0.pastor ? "🐺 PASTOR ALEMÃO!" :
        l0.uivando > 0 ? "AUUUU!" :
        l0.especial >= 100 ? "ESPECIAL PRONTO!" : "ESPECIAL", 32, ALTURA - 42);
      ctx.textAlign = "right";
      ctx.fillText(l1.pastor ? "🐺 PASTOR ALEMÃO!" :
        l1.uivando > 0 ? "AUUUU!" :
        l1.especial >= 100 ? "ESPECIAL PRONTO!" : "ESPECIAL", LARGURA - 32, ALTURA - 42);

      desenharMiniGrude(); // prompts + medidor (fora do zoom)

      if (anuncio) {
        ctx.save();
        ctx.font = "900 84px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 10;
        ctx.strokeStyle = "#111827";
        ctx.strokeText(anuncio, LARGURA / 2, 240);
        ctx.fillStyle = anuncio === "K.O.!" ? "#ef4444" : "#facc15";
        ctx.fillText(anuncio, LARGURA / 2, 240);
        ctx.restore();
      }
      if (pausado) {
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(0, 0, LARGURA, ALTURA);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 48px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PAUSADO", LARGURA / 2, 270);
        ctx.font = "20px system-ui, sans-serif";
        ctx.fillText("Aperte P para continuar", LARGURA / 2, 308);
      }
      if (mostrarHitboxes) {
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(24, 104, 330, 30);
        ctx.font = "15px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillStyle = "#22c55e";
        ctx.fillText("■ corpo", 36, 124);
        ctx.fillStyle = "#ef4444";
        ctx.fillText("■ golpe (só nos frames ativos)", 110, 124);
      }
    }

    function laco(agora) {
      if (!rodando) return;
      var dt = Math.min(100, agora - ultimoTempo);
      ultimoTempo = agora;
      if (!pausado) {
        acumulador += dt;
        var passoMs = 1000 / 60;
        var guard = 0;
        while (acumulador >= passoMs && guard < 5) {
          passo();
          acumulador -= passoMs;
          guard++;
        }
        if (guard >= 5) acumulador = 0;
      }
      desenhar();
      requestAnimationFrame(laco);
    }

    novoRound();
    requestAnimationFrame(laco);

    return {
      parar: function () {
        rodando = false;
        if (window.removeEventListener) {
          window.removeEventListener("resize", aoRedimensionar);
          window.removeEventListener("orientationchange", aoRedimensionar);
          if (window.visualViewport && window.visualViewport.removeEventListener) {
            window.visualViewport.removeEventListener("resize", aoRedimensionar);
          }
        }
      },
      alternarPausa: function () { pausado = !pausado; return pausado; },
      alternarHitboxes: function () { mostrarHitboxes = !mostrarHitboxes; return mostrarHitboxes; },
      definirCpu: function (i, valor, tipo) {
        cpu[i] = !!valor;
        // tipo da fonte p/ o prompt do mini-jogo ("teclado" |
        // "celular" | "cpu"); sem tipo, deriva do valor de cpu
        fontesTipo[i] = tipo || (cpu[i] ? "cpu" : "teclado");
      },
      revanche: function () {
        lutadores.forEach(function (l) { l.vitorias = 0; l.especial = 0; });
        round = 1;
        vencedorPartida = -1;
        novoRound();
      },
      estado: function () {
        return {
          fase: fase, round: round, vencedor: vencedorPartida,
          lutadores: lutadores.map(function (l) {
            return { chave: l.chave, nome: l.cfg.nome, vida: l.vida, vidaMax: l.vidaMax, x: Math.round(l.x), vitorias: l.vitorias, especial: Math.round(l.especial), pastor: l.pastor, uivando: l.uivando > 0, revertendo: l.revertendo > 0 };
          }),
        };
      },
      // ganchos de teste/validação
      _lutadores: lutadores,
      _definirRngCritico: function (fn) { rngCritico = fn || Math.random; },
      _grude: function () { return grude; },
      _camera: function () { return camera; },
      _fontesTipo: function () { return fontesTipo.slice(); },
      _quadroSprite: quadroSprite,
      _grudeComArtePropria: grudeComArtePropria,
      _sombraInfo: sombraInfo,
      _ajustarCanvas: ajustarCanvas,
      _escalaRender: function () { return escalaRender; },
      _definirFase: function (novaFase) {
        fase = novaFase; faseFrame = 0;
        if (novaFase === "luta") anuncio = "";
      },
    };
  }

  window.Jogo = {
    PERSONAGENS: PERSONAGENS,
    SPRITES: SPRITES,
    ORDEM: ORDEM,
    alturaVisualDe: alturaVisualDe,
    golpesDe: golpesDe,
    escalaParaTela: escalaParaTela,
    LARGURA: LARGURA,
    ALTURA: ALTURA,
    ALTURA_REAL_REFERENCIA_M: ALTURA_REAL_REFERENCIA_M,
    ALTURA_VISUAL_REFERENCIA_PX: ALTURA_VISUAL_REFERENCIA_PX,
    EXPOENTE_ALTURA: EXPOENTE_ALTURA,
    criarPartida: criarPartida,
    entradaVazia: entradaVazia,
    MINI_GRUDE: MINI_GRUDE,
    FISICA: FISICA,
    RITMO_ANIM: RITMO_ANIM,
  };
})();
