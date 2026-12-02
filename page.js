// Roda no "mundo" da página (MAIN): lê o estado do jogo (Redux) e controla o player do YouTube.
// Conversa com content.js via window.postMessage.
(() => {
  if (window.__ccPage) return;
  window.__ccPage = true;

  const post = (type, data) => window.postMessage({ __cc: "page", type, data }, "*");

  // ---------- Store do jogo ----------
  let store = null;
  const findStore = () => {
    const root = document.querySelector("ion-app") || document.body;
    const fk = root && Object.keys(root).find((k) => k.startsWith("__reactFiber"));
    if (!fk) return null;
    let n = root[fk];
    for (let i = 0; i < 80 && n; i++) {
      const s = n.memoizedProps && n.memoizedProps.store;
      if (s && s.getState) return s;
      n = n.return;
    }
    // procura descendo a partir do topo
    let top = root[fk];
    while (top.return) top = top.return;
    let found = null;
    const walk = (x, d) => {
      if (!x || d > 50 || found) return;
      const s = x.memoizedProps && x.memoizedProps.store;
      if (s && s.getState) { found = s; return; }
      walk(x.child, d + 1);
    };
    walk(top, 0);
    return found;
  };

  const js = (v) => (v && v.toJS ? v.toJS() : v);
  const get = (path) => { try { return store.getState().getIn(path); } catch { return undefined; } };

  // ---------- Teoria ----------
  const MAJ = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
  const MIN = ["i", "ii°", "III", "iv", "v", "VI", "VII"];
  const labelOf = (c, scale) => {
    if (!c || c.isRest) return null;
    const minor = /minor|aeolian/i.test(scale || "");
    const table = minor !== !!c.borrowed ? MIN : MAJ; // aproximação: emprestado do modo paralelo
    let r = table[(c.root - 1 + 7) % 7] || String(c.root);
    if (c.borrowed && [3, 6, 7].includes(c.root)) r = (minor ? "♯" : "♭") + r;
    const fig = (c.type === 7 ? ["7", "⁶₅", "⁴₃", "⁴₂"] : ["", "⁶", "⁶₄"])[c.inversion || 0] || "";
    if (c.applied) r = (c.applied === 7 ? "vii°" : "V") + fig + "/" + r; // dominante secundária
    else r += fig;
    return r;
  };

  // ---------- Info atual (tom, trecho, vídeo) ----------
  const segment = () => {
    const dur = get(["youtube", "videoDuration"]) || 0;
    const ss = get(["youtube", "syncStart"]), se = get(["youtube", "syncEnd"]);
    if (!dur || ss == null || se == null || se <= ss) return null;
    return { start: +(ss * dur).toFixed(2), end: +(se * dur).toFixed(2) };
  };
  const info = () => {
    const key = js(get(["keys", 0])) || {};
    return {
      tonic: key.tonic || null,
      scale: key.scale || "major",
      videoId: get(["youtube", "id"]) || null,
      segment: segment(),
      state: get(["puzzle", "state"]) || "",
      puzzleId: get(["puzzle", "id"]) || null,
    };
  };
  let lastInfo = "";
  const pushInfo = () => {
    const i = info();
    const sig = JSON.stringify(i);
    if (sig !== lastInfo) { lastInfo = sig; post("info", i); }
  };

  // ---------- Fim de rodada ----------
  let lastState = "", lastRoundKey = "";
  const onChange = () => {
    pushInfo();
    const state = String(get(["puzzle", "state"]) || "");
    const finished = /PUZZLE_STATE_(CORRECT|INCORRECT)/.test(state);
    if (finished && state !== lastState) {
      const id = get(["puzzle", "id"]);
      const startTime = get(["puzzle", "startTime"]);
      const roundKey = id + ":" + startTime;
      if (roundKey !== lastRoundKey) {
        lastRoundKey = roundKey;
        try { post("round", buildRound(state)); } catch (e) { console.warn("[cc] round", e); }
      }
    }
    lastState = state;
  };

  const buildRound = (state) => {
    const i = info();
    const sol = js(get(["puzzle", "chordsSolution"])) || [];
    const user = js(get(["chords"])) || [];
    const locked = (js(get(["lockedItems", "lockedChordIndexes"])) || []);
    const result = js(get(["puzzle", "result"])) || {};
    const slots = sol.map((c, idx) => {
      const u = user[idx];
      const isLocked = locked.includes(idx);
      // slot que você não chegou a responder: o jogo marca com alternate "?"
      const unanswered = !isLocked && (!u || u.alternate === "?");
      return {
        locked: isLocked,
        unanswered,
        correct: { root: c.root, label: labelOf(c, i.scale) },
        given: isLocked || unanswered ? null : { root: u.root, label: labelOf(u, i.scale) },
        ok: isLocked || unanswered ? null : u.alternate !== "DI" && u.root === c.root && u.type === c.type && (u.applied || 0) === (c.applied || 0) && !!u.borrowed === !!c.borrowed,
      };
    });
    return {
      ts: Date.now(),
      puzzleId: get(["puzzle", "id"]),
      ok: /PUZZLE_STATE_CORRECT/.test(state),
      song: get(["puzzle", "wikiSong"]) || "",
      artist: get(["puzzle", "wikiArtist"]) || "",
      tonic: i.tonic, scale: i.scale,
      videoId: i.videoId, segment: i.segment,
      slots,
      previews: get(["puzzle", "numPreviews"]) || 0,
      seconds: result.seconds_to_complete || null,
      eloDelta: get(["puzzle", "deltaPuzzleUserELO"]) || 0,
    };
  };

  // ---------- Loop de estudo pelo Play do próprio jogo ----------
  // Tocar o vídeo direto no player não liga a flag youtube.playing do jogo, e sem ela
  // o jogo não desenha o cursor na timeline. Por isso cada repetição usa o Play do
  // jogo (YOUTUBE_PLAY: volta ao início do trecho, desenha o cursor e para sozinho no
  // fim); a extensão só ajusta a velocidade e faz a pausa entre as repetições.
  const player = () => {
    try {
      const id = get(["youtube", "idDiv"]) || "hookpad-youtube-player";
      return (window.YT && YT.get && YT.get(id)) || window.hookpadYouTubePlayer || null;
    } catch { return null; }
  };
  const gamePlaying = () => !!get(["youtube", "playing"]);
  const gamePlay = () => store.dispatch({ type: "YOUTUBE_PLAY", dispatchPlayGuiPauseOnOtherTabs: true });
  const gamePause = () => store.dispatch({ type: "YOUTUBE_PAUSE", fromSyncEnd: false });
  const loop = { on: false, rate: 1, pauseSec: 1, reps: 0, tick: null, wait: null };

  const stopLoop = (pause = true) => {
    loop.on = false;
    clearInterval(loop.tick); clearTimeout(loop.wait);
    loop.tick = loop.wait = null;
    const p = player();
    if (pause) {
      if (gamePlaying()) gamePause();
      else if (p && p.pauseVideo) p.pauseVideo();
    }
    // devolve a velocidade normal para o Play do próprio jogo
    if (p && p.setPlaybackRate) p.setPlaybackRate(1);
    post("loop", { on: false, reps: loop.reps, phase: "parado" });
  };

  const runOnce = () => {
    const p = player(), seg = segment();
    if (!store || !p || !p.setPlaybackRate || !seg) { post("toast", "Trecho/player indisponível agora"); stopLoop(false); return; }
    p.setPlaybackRate(loop.rate);
    gamePlay();
    post("loop", { on: true, reps: loop.reps, phase: "tocando" });
    clearInterval(loop.tick);
    const t0 = performance.now();
    let started = false;
    loop.tick = setInterval(() => {
      if (!loop.on) return;
      if (gamePlaying()) {
        // reaplica a velocidade quando o jogo de fato começa a tocar
        if (!started) { started = true; p.setPlaybackRate(loop.rate); }
        // rede de segurança: o jogo normalmente para sozinho no fim do trecho
        if (p.getCurrentTime && p.getCurrentTime() >= seg.end + 1) gamePause();
        return;
      }
      if (!started) {
        if (performance.now() - t0 > 4000) { post("toast", "O jogo não começou a tocar o trecho"); stopLoop(false); }
        return;
      }
      // o jogo parou no fim do trecho: pausa e repete
      clearInterval(loop.tick); loop.tick = null;
      loop.reps++;
      post("loop", { on: true, reps: loop.reps, phase: "pausa" });
      loop.wait = setTimeout(() => loop.on && runOnce(), loop.pauseSec * 1000);
    }, 40);
  };

  const startLoop = () => { clearTimeout(loop.wait); loop.on = true; loop.reps = 0; runOnce(); };

  // ---------- Comandos vindos do content.js ----------
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.__cc !== "content") return;
    if (m.type === "loop:start") { Object.assign(loop, m.data || {}); startLoop(); }
    if (m.type === "loop:stop") stopLoop(!m.data || m.data.pause !== false);
    if (m.type === "loop:config") {
      Object.assign(loop, m.data || {});
      const p = player();
      if (loop.on && p && p.setPlaybackRate) p.setPlaybackRate(loop.rate);
    }
    if (m.type === "info:get") { lastInfo = ""; pushInfo(); }
  });

  // ---------- Inicialização (o jogo demora um pouco pra montar) ----------
  const boot = () => {
    store = findStore();
    if (!store) return setTimeout(boot, 800);
    store.subscribe(onChange);
    lastState = String(get(["puzzle", "state"]) || "");
    pushInfo();
    post("ready", true);
  };
  boot();
})();
