# Jogo de Luta da Família 🥊

Jogo de luta 2D estilo Street Fighter, em tom de zoeira, com a família:
**Você, Namorada, Sogro, Pai e o Luke** (o yorkshire, que morde a canela).
O Luke já tem sprites de verdade; os demais seguem como blocos por enquanto.

- **Tela do jogo** (`index.html`): abre no computador/TV, mostra o **QR Code do
  Jogador 1** e o **QR Code do Jogador 2**. Escanear já entra no controle e
  conecta — sem digitar código.
- **Controle** (`controle.html`): página que abre no celular e vira o controle
  (direcional + LEVE/PESADO/ESPECIAL, multitouch, vibração). Dá para fixar na
  tela inicial como app (PWA).
- Também funciona **1P contra o computador** e **2P no mesmo teclado**
  (P1: A/D/W/S + F/G/H · P2: setas + `,` `.` `/` · `T` hitboxes · `P` pausa).

## Regras de combate (novidades)

- **Mordida Grudenta (golpe pesado do Luke):** ele avança e, se acertar um
  oponente no chão que não esteja defendendo, **gruda nele por ~1 segundo**
  sacudindo a cabeça: mordida inicial + 2 ticks de dano. O defensor se solta
  mais cedo **apertando os botões de golpe repetidamente** (teclado ou
  celular) e evita os ticks restantes. Se errar, o Luke fica vulnerável na
  recuperação; ao soltar, o defensor ganha um breve respiro invulnerável.
  A CPU também usa a grudenta e também se debate para sair.
- **Crítico:** todo golpe que acerta (não em defesa) tem **10% de chance**
  de causar **1,5× de dano**, com estrela dourada e texto "CRÍTICO!". Não
  vale no especial nem nos ticks da grudenta (vale na mordida inicial).
- **Efeitos por personagem:** mordida fecha (mandíbulas + "NHAC!"), corte
  risca (arco/slash, reservado para golpes de garra no futuro).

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
