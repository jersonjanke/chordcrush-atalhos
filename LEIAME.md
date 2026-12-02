# Chord Crush – Atalhos & Estudo (v3)

## Instalar / atualizar
1. Descompacte a pasta.
2. chrome://extensions → "Modo do desenvolvedor" → "Carregar sem compactação" (ou ↻ se já estiver instalada).
   Na v3 a extensão pede a permissão "armazenamento" (para guardar suas estatísticas).
3. Recarregue a aba do Chord Crush.

## Celular (Android)
O Chrome do celular não roda extensões; a extensão roda no Firefox para Android.
O `manifest.json` desta pasta é o do Chrome. Para o Firefox, gere a versão dele antes (precisa do Node):
`node scripts/build-firefox.mjs` → cria `dist/firefox`.
- Testar pelo cabo (some ao fechar o Firefox): no Firefox do celular, ative "Depuração remota via USB" e rode `npx web-ext run -s dist/firefox -t firefox-android --android-device <id do adb devices>`.
- Deixar instalada: o Firefox só instala extensão assinada pela Mozilla. Publique no addons.mozilla.org marcando Android, ou assine sem publicar (`npx web-ext sign -s dist/firefox --channel=unlisted`) e instale o .xpi no Firefox Nightly pelo "Instalar extensão a partir de arquivo".
- No toque, os selos de tecla e a lista de atalhos somem; o volume do drone fica nos botões − / + ao lado de "Drone".

## Teclas (aperte ? na página para ver a lista)
- 1–7: acorde daquele GRAU no próximo "?" (I=1, ii=2, iii=3, IV=4, V=5, vi=6, vii°=7)
- 8, 9, 0: acordes extras com grau repetido (ex.: V e V7) — o selo mostra a tecla
- Shift + número: ouve o acorde (conta como prévia no jogo)
- Espaço: play/stop do jogo (se o loop estiver ligado, para o loop)
- L: loop de estudo do trecho · - e =: velocidade (0.5x–1x) · [ e ]: pausa entre repetições
- K: toca a tonalidade · D: drone da tônica (Shift+D / Shift+F: volume)
- B: modo cego (esconde os nomes dos acordes e o vídeo)
- R: Retry · N ou Enter: Next · S: Solution
- E: estatísticas · H: painel · Esc: fecha
- O painel e o card de fim de rodada podem ser arrastados pelo fundo (fora dos botões) para qualquer lugar
  da tela; a posição de cada um fica salva. Duplo clique no fundo devolve ao lugar original (painel no canto,
  card no centro). No toque, o card se arrasta pela faixa de cima (o resto dele continua rolando).

## Estudo
- Card de fim de rodada: resultado, sua confusão, loop do trecho e botão "Praticar no RiffLoop"
  (abre com loop A-B e a velocidade escolhida).
- Estatísticas (ícone da extensão, 📊 no painel ou E): acerto por grau, confusões mais comuns,
  últimos 14 dias, meta diária, sequência de dias e lista de revisão das rodadas erradas.
- Tudo fica salvo só no seu navegador. Dá para exportar em JSON.
