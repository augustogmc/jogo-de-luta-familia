# Jogo de Luta da Família 🥊

Jogo de luta 2D estilo Street Fighter, em tom de zoeira, com a família:
**Você, Bia, Sogro, Pai e o Luke** (o yorkshire, que morde a canela).
Luke e Bia (a psicóloga) já têm sprites de verdade; os demais seguem
como blocos por enquanto.

- **Tela do jogo** (`index.html`): abre no computador/TV, mostra o **QR Code do
  Jogador 1** e o **QR Code do Jogador 2**. Escanear já entra no controle e
  conecta — sem digitar código.
- **Controle** (`controle.html`): página que abre no celular e vira o controle
  (direcional + LEVE/PESADO/ESPECIAL, multitouch, vibração). Dá para fixar na
  tela inicial como app (PWA).
- Também funciona **1P contra o computador** e **2P no mesmo teclado**
  (P1: A/D/W/S + F/G/H · P2: setas + `,` `.` `/` · `T` hitboxes · `P` pausa).

## Regras de combate (novidades)

- **Ritmo geral:** animações bem mais lentas, golpes bem mais longos
  e andar bem mais devagar que a primeira versão — luta calma e
  legível, quase em câmera lenta, com resposta imediata aos comandos
  (o uivo de transformação continua 0,5s).
- **Física estilo Street Fighter:** frame data explícito por golpe
  (startup/ativo/recovery, hitstun e blockstun proporcionais à
  força), **pushback nos dois lutadores ao defender** (quem defende
  empurra o atacante para trás), **transferência de pushback no
  canto** (quem está preso na parede empurra o outro de volta),
  corpos que não se atravessam, **proximity block** (segurar para
  trás com o oponente atacando perto entra em postura de defesa em
  vez de andar para trás), knockback com atrito, **arco de pulo**
  (sobe rápido, breve ápice, cai mais rápido, controle aéreo
  limitado pelo momento do salto e recovery curta ao pousar),
  golpe forte acertando no ar derruba na queda, acertos simultâneos
  viram **trade** (os dois tomam) e **chip damage** só ao defender
  golpe pesado/especial — e chip **nunca mata** (para em 1 de vida).
  A barra de especial enche conforme a força do golpe de quem acerta
  e mais ainda para quem apanha (comeback), como no SF.

  Frame data (frames a 60fps; vantagem aproximada defendido,
  acertando no 1º frame ativo):

  | Golpe | Startup | Ativo | Recovery | Hitstun | Blockstun | Defendido |
  |---|---|---|---|---|---|---|
  | Luke leve/baixo (mordida) | 7 | 6 | 13 | 22/20 | 17/16 | −1/−2 (seguro) |
  | Luke pesado (grudenta+dash) | 17 | 8 | 24 | 30 | 21 | −10 (punível) |
  | Luke varredura | 20 | 8 | 26 | derruba | 20 | −13 |
  | Pastor leve/baixo | 8 | 6 | 14 | 22 | 17 | −2 |
  | Pastor pesado (grudenta+dash) | 18 | 8 | 26 | 30 | 21 | −12 |
  | Bia leve (Escuta Ativa) | 9 | 6 | 15 | 20 | 16 | −4 |
  | Bia pesado (Diagnóstico) | 20 | 8 | 27 | 30 | 22 | −12 |
  | Bia baixo (Regressão) | 11 | 6 | 17 | 20 | 16 | −6 |
  | Bia varredura (Regressão) | 22 | 8 | 28 | derruba | 20 | −15 |
  | Especial (humanos) | 15 | 24 | 36 | 38 | 26 | −11 |

  **Equilíbrio medido** (simulação CPU×CPU headless,
  `ferramentas/simulacao-balanceamento.js`, seed fixa): antes a Bia
  vencia 73,5–80% das lutas contra o Luke; depois do ajuste, em
  200 lutas de cada lado, **Bia 47,5% × Luke 52,5%** (Bia de P1) e
  **Luke 54% × Bia 46%** (Luke de P1) — combinado **Bia ~47% ×
  Luke ~53%**, round médio ~33s e dano médio parecido dos dois
  lados (~195–205 por luta). Espelhos de sanidade: Luke×Luke
  53×47, Bia×Bia 56×44. Identidades preservadas: Luke pequeno,
  rápido, grude e transformação forte por 10s; Bia alcance,
  controle, livro e pêndulo.
- **Mordida Grudenta (golpe pesado do Luke):** ele dá um **dash rápido
  para a frente** (yorkshire: 45 unidades em 5 frames; pastor: 55) e, se
  acertar um
  oponente no chão que não esteja defendendo, **gruda nele por ~2,6 segundos**
  sacudindo a cabeça: mordida inicial + 2 ticks de dano. Se errar, o Luke
  fica vulnerável na recuperação; ao soltar, o defensor ganha um breve
  respiro invulnerável.
- **Mini-jogo do grude:** grudou, a **câmera dá zoom (~1,7×)
  centralizando na mordida** e aparece um **botão grande pulsando de
  cada lado** — Jogador 1 à esquerda, Jogador 2 à direita — mostrando a
  tecla/botão que cada um deve **apertar repetidamente** (teclado:
  F/G ou `,`/`.`; celular: LEVE/PESADO; CPU: indicador dela apertando).
  O **defensor** apertando rápido se solta antes e evita ticks; o
  **atacante** apertando rápido **segura mais** (estende o grude, com
  teto de ~1s extra e no máximo **1 tick de dano extra**). Um
  **medidor cabo-de-guerra** no centro mostra quem está ganhando, cada
  aperto faz o prompt "apertar" e treme a cena, e o zoom entra e sai
  devagar. A CPU aperta em ritmo fixo lento (~2,5×/s), atacando ou
  defendendo. Na Bia a arte do grude é específica nas duas formas:
  yorkshire na canela e **pastor grudado na cintura**
  (`sprites/namorada/grudada-pastor_*.png`, sem coleira).
- **Transformação do Luke (especial de uivo):** com a barra de especial
  cheia, o botão especial faz o Luke **uivar por ~0,5 segundo** (lua cheia
  no fundo) e se transformar num **pastor alemão de 1m** (visual 128
  pela fórmula de proporção, o dobro dos 64 do yorkshire). A **barra
  drena de 100 a 0 em 10 segundos e é o relógio da forma**; durante ela
  o especial não reativa nem a barra recarrega por golpes, e ao zerar
  ele encolhe de volta com um espirro (reversão animada de ~1,4s,
  parado e vulnerável, sem cancelar ao apanhar). A ida também é
  animada: o uivo mostra o yorkshire crescendo quadro a quadro até
  virar pastor. Na forma pastor **tudo fica mais
  forte**: dano ×1,5 (leve 8, grudenta 9+5+5=19, varredura 14),
  velocidade +30%, pulo mais alto, alcance maior, mordida na cintura e
  **crítico de 20%**. Como ele cresceu, o soco alto dos humanos passa a
  acertar. Apanhar durante o uivo **cancela a transformação e perde
  metade da barra**. Fim do round/KO encerra a forma. A CPU também
  transforma. O uivo e o pastor têm **sprites próprias**
  (`sprites/luke/transforma_*.png`, `sprites/pastor/` e
  `sprites/pastor/reverte_*.png`, tudo **sem coleira**): idle, trote,
  mordida, defesa, apanhando, derrubado, KO deitado, vitória
  sentado dando a patinha e as transformações de ida e volta.
- **Crítico:** todo golpe que acerta (não em defesa) tem **10% de chance**
  de causar **1,5× de dano**, com estrela dourada e texto "CRÍTICO!". Não
  vale no especial nem nos ticks da grudenta (vale na mordida inicial).
  O crítico da psicóloga se chama **"INSIGHT!"**.
- **Bia, a psicóloga:** golpe leve **Escuta Ativa** (tapinha com a
  prancheta), pesado **Diagnóstico** (arremessa o livro grosso) e golpe
  agachado **Regressão** (pêndulo de hipnose baixo, com espirais roxas;
  a varredura derruba como sempre). Efeito de golpe próprio: espiral de
  hipnose + balõezinhos de pensamento, sem slash. Se o Luke grudar nela,
  a animação é específica: ele na canela e ela se debatendo para sair.
  No KO ela deita no divã de terapia; na vitória, senta e anota na
  prancheta ("seu tempo acabou").
- **Altura proporcional (comprimida):** a altura visual vem da altura
  real pela fórmula `165 × √(alturaRealM ÷ 1,65)` — Bia (1,65m) tem
  165 e o Luke (25cm) 64, em **unidades lógicas** da arena 960×540
  (não px físicos). Você/Sogro/Pai entram na mesma fórmula quando as
  alturas reais forem informadas.
- **Escala responsiva:** a arena lógica é fixa e a tela só multiplica
  tudo por um único fator (letterbox 16:9, escala X == Y, nitidez via
  `devicePixelRatio`), então a proporção entre personagens é a mesma
  no celular (em pé ou deitado), no computador e na TV; girar o
  aparelho no meio da luta não reinicia nada.
- **Efeitos por personagem:** a mordida do Luke é **só a arte dos
  sprites** (sem efeito desenhado por cima; o dash do pesado usa rastro
  da própria sprite e linhas de velocidade), mente hipnotiza (espiral
  roxa), corte risca (arco/slash, reservado para golpes de garra no
  futuro).

Site estático, sem build: HTML/CSS/JS puro. A ponte em tempo real entre
celular e tela é o **Supabase Realtime** (Broadcast + Presence), um canal
por sala. Hospedagem gratuita: **Vercel + Supabase**.

## Como colocar no ar (grátis)

### 1. Criar o projeto no Supabase

1. Entre em [supabase.com](https://supabase.com) e crie um projeto novo
   (pode ser um projeto só para o jogo, separado de outros sistemas).
   Escolha a região **South America (São Paulo)** para menor latência.
2. Não precisa criar tabela nenhuma: o jogo usa só o Realtime.
3. Vá em **Settings → API** e copie:
   - **Project URL** (ex.: `https://abcd1234.supabase.co`)
   - **anon public key**

### 2. Preencher a configuração

Abra o arquivo [`config.js`](config.js) e troque os dois placeholders:

```js
window.CONFIG_JOGO = {
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_ANON_KEY: "sua-anon-key-aqui",
};
```

A anon key é pública por desenho (vai no navegador de qualquer visitante).
**Nunca** coloque a chave `service_role` neste código.

### 3. Deploy na Vercel

Opção A — pelo GitHub (recomendado): suba esta pasta para um repositório e,
na Vercel, **Add New → Project → Import** esse repositório. Framework preset:
**Other**. Sem build command, sem output directory (é site estático).

Opção B — arrastar e soltar: na Vercel, **Add New → Project** e faça upload
da pasta, ou use a CLI: `npx vercel --prod` dentro desta pasta.

Pronto: abra o endereço do deploy no computador/TV, clique em
**“Jogar com celular (QR Code)”** e cada jogador escaneia o seu QR Code.

## Ressalvas do plano gratuito

- **Projeto Supabase grátis pausa após ~1 semana sem uso.** Se o jogo ficar
  parado, o celular não conecta até reativar: entre no painel do Supabase e
  clique em **Restore/Unpause** no projeto (leva ~1 minuto). Abrir o jogo de
  vez em quando mantém o projeto acordado.
- A resposta dos comandos passa pela nuvem: atraso de dezenas de
  milissegundos. Para jogar em família é imperceptível; não é nível torneio.
- Vercel Hobby é para uso pessoal — perfeito para este jogo.

## Rodar localmente (desenvolvimento)

```bash
python3 -m http.server 8000
# tela do jogo:  http://localhost:8000/
# controle:      http://localhost:8000/controle.html?sala=ABCD&jogador=1
```

Sem Supabase configurado, dá para testar a ponte entre abas do mesmo
navegador com o modo mock: abra `http://localhost:8000/?mock=1`, escolha
“Jogar com celular” e abra a URL do QR Code em outra aba — os comandos
passam por `BroadcastChannel`. (No celular de verdade, só com o Supabase
configurado e o site hospedado em HTTPS.)

## Estrutura

| Arquivo | O que é |
|---|---|
| `index.html` + `host.js` | Tela do jogo: menu, QR Codes, seleção, luta |
| `controle.html` + `controle.js` + `controle.css` | Controle no celular (PWA) |
| `game.js` | Motor da luta + tabela de personagens/balanceamento |
| `rede.js` | Transporte Supabase Realtime (+ mock local) |
| `config.js` | URL e anon key do Supabase (preencher) |
| `manifest.json` + `sw.js` + `icones/` | PWA |
| `vendor/qrcode.js` | Gerador de QR Code (MIT, Kazuhiko Arase) |
| `vendor/supabase.js` | Cliente Supabase JS v2 (embutido, sem CDN) |

## Sprites

Personagens com arte ficam em `sprites/<personagem>/` (PNGs transparentes
512x512 ancorados pela linha do chão). As folhas originais de fundo branco
são processadas por `ferramentas/processar_sprites.py` (remove o fundo,
fatia os quadros e normaliza escala/alinhamento); o mapeamento
estado -> animação fica na tabela `SPRITES` do `game.js`.
Luke completo: idle, trote (andar), pular, mordidas, defesa, apanhando,
derrubado, levantando, KO e vitória.
Bia (psicóloga) completa (Partes 1+2+3): idle, andar, leve (Escuta
Ativa), pesado (Diagnóstico), regressão, pular, defesa, apanhando,
derrubada, levantando, KO no divã, vitória sentada anotando e grudada
(Luke na canela dela, arte específica do grude). Especial ainda
provisório (cicla o arremesso de livro).
