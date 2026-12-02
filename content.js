(() => {
  if (window.__ccAtalhos) return;
  window.__ccAtalhos = true;
  const T = window.CCTheory;

  // ---------- Config ----------
  const DEFAULTS = { pauseSec: 1, rate: 1, hudMin: false, hudPos: null, cardPos: null, miniOn: false, miniPos: null, autoLoopNewRound: false, blind: false, drone: false, droneVol: 0.12, dailyGoal: 20, showCard: true };
  const cfg = { ...DEFAULTS };
  const save = () => { try { chrome.storage.local.set({ cc_cfg: cfg }); } catch {} };
  const RATES = [0.5, 0.6, 0.75, 0.85, 1];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isTyping = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- Conversa com page.js (mundo da página) ----------
  const send = (type, data) => window.postMessage({ __cc: "content", type, data }, "*");
  let info = { tonic: null, scale: "major", videoId: null, segment: null, state: "", puzzleId: null };
  let pageReady = false;

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.__cc !== "page") return;
    if (m.type === "ready") { pageReady = true; render(); }
    if (m.type === "info") onInfo(m.data);
    if (m.type === "round") onRound(m.data);
    if (m.type === "loop") { Object.assign(loop, m.data); render(); }
    if (m.type === "toast") toast(m.data);
  });

  // ---------- Elementos da página ----------
  const chordButtons = () => [...document.querySelectorAll(".div-chord-button")];
  const buttonByText = (re) => {
    for (const el of document.querySelectorAll("ion-button, button")) {
      if (el.closest(".cc-hud, .cc-card")) continue;
      const t = (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ");
      if (re.test(t) && el.offsetParent !== null) return el;
    }
    return null;
  };
  const playButton = () => buttonByText(/^((play|stop|pause)\s*youtube|stop|pause)$/i);
  const keyButton = () => buttonByText(/^[A-G][#b♯♭]?\s*(maj|min|major|minor|m)\b/i);
  const isPlaying = () => { const b = playButton(); return !!b && !/^play/i.test((b.innerText || "").trim()); };
  const emptySlots = () =>
    [...document.querySelectorAll("svg text")]
      .filter((t) => t.textContent.trim() === "?")
      .map((t) => t.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .sort((a, b) => (a.left - b.left) || (b.height - a.height));
  const flash = (el) => { if (!el) return; el.classList.add("cc-flash"); setTimeout(() => el.classList.remove("cc-flash"), 160); };

  // ---------- Graus -> teclas ----------
  const degreeOfBtn = (btn) => T.degreeOf((btn.innerText || btn.textContent || "").trim().split("\n")[0]);
  const chordKeyMap = () => {
    const map = new Map(), spare = ["8", "9", "0"], left = [];
    for (const btn of chordButtons()) {
      const d = degreeOfBtn(btn);
      if (d && !map.has(String(d))) map.set(String(d), btn); else left.push(btn);
    }
    for (const btn of left) { const k = spare.shift(); if (k) map.set(k, btn); }
    return map;
  };

  // ---------- Play do jogo ----------
  const clickGamePlay = () => { const b = playButton(); if (b) { b.click(); flash(b); } };

  // ---------- Colocar / ouvir acorde ----------
  const fireMouse = (el, type, x, y) => el.dispatchEvent(new MouseEvent(type, {
    bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: type === "mouseup" ? 0 : 1,
  }));
  const centerTarget = (btn) => {
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const el = document.elementFromPoint(x, y);
    return { el: el && btn.contains(el) ? el : (btn.querySelector("svg") || btn), x, y };
  };
  let dragging = false;
  const placeChord = async (btn) => {
    if (dragging) return;
    const slot = emptySlots()[0];
    if (!slot) { toast('Não há "?" livre'); return; }
    dragging = true;
    try {
      const { el, x: bx, y: by } = centerTarget(btn);
      const sx = slot.left + slot.width / 2, sy = slot.top + slot.height / 2;
      flash(btn);
      fireMouse(el, "mousedown", bx, by);
      await sleep(30);
      for (let i = 1; i <= 6; i++) {
        const x = bx + (sx - bx) * i / 6, y = by + (sy - by) * i / 6;
        fireMouse(document.elementFromPoint(x, y) || document.body, "mousemove", x, y);
        await sleep(16);
      }
      fireMouse(document.elementFromPoint(sx, sy) || document.body, "mouseup", sx, sy);
    } finally { dragging = false; schedule(); }
  };
  const previewChord = (btn) => {
    const { el, x, y } = centerTarget(btn);
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0 }));
    flash(btn);
  };

  // ---------- Loop de estudo (controlado pelo page.js, direto no player) ----------
  const loop = { on: false, reps: 0, phase: "parado" };
  const startLoop = () => {
    if (!pageReady) { toast("Carregando… tente de novo em 1 s"); return; }
    if (isPlaying()) clickGamePlay();
    send("loop:start", { rate: cfg.rate, pauseSec: cfg.pauseSec });
    loop.on = true; render();
  };
  const stopLoop = (pause = true) => { send("loop:stop", { pause }); loop.on = false; loop.phase = "parado"; render(); };
  const toggleLoop = () => (loop.on ? stopLoop() : startLoop());
  const pushLoopConfig = () => send("loop:config", { rate: cfg.rate, pauseSec: cfg.pauseSec });
  const changeRate = (dir) => {
    const i = RATES.indexOf(cfg.rate);
    cfg.rate = RATES[Math.max(0, Math.min(RATES.length - 1, (i < 0 ? RATES.length - 1 : i) + dir))];
    save(); pushLoopConfig(); render(); toast(`Velocidade do loop: ${cfg.rate}x`);
  };
  const changePause = (delta) => {
    cfg.pauseSec = Math.max(0, Math.min(10, +(cfg.pauseSec + delta).toFixed(1)));
    save(); pushLoopConfig(); render(); toast(`Pausa: ${cfg.pauseSec}s`);
  };

  // Clique do usuário no Play do jogo enquanto o loop roda: para o loop
  window.addEventListener("click", (e) => {
    if (!e.isTrusted || !loop.on) return;
    const b = playButton();
    if (b && b.contains(e.target)) stopLoop(false); // sem pausar: o clique do jogo já está tocando
  }, true);

  // ---------- Modo cego ----------
  const applyBlind = () => document.documentElement.classList.toggle("cc-blind", !!cfg.blind);
  const toggleBlind = () => { cfg.blind = !cfg.blind; save(); applyBlind(); render(); toast(cfg.blind ? "Modo cego ON (sem nomes de acorde e vídeo)" : "Modo cego OFF"); };

  // ---------- Drone da tônica ----------
  const PC = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  let ac = null, drone = null;
  const droneFreq = (tonic) => {
    const pc = PC[(tonic || "").replace("♯", "#").replace("♭", "b")];
    if (pc == null) return null;
    return 65.406 * Math.pow(2, pc / 12); // oitava 2 (C2 = 65.4 Hz)
  };
  const startDrone = () => {
    const f = droneFreq(info.tonic);
    if (!f) { toast("Tom ainda desconhecido"); return false; }
    ac = ac || new AudioContext();
    ac.resume();
    stopDroneNodes();
    const gain = ac.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(cfg.droneVol, ac.currentTime + 0.4);
    const filt = ac.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 900;
    const mk = (freq, type, vol) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; const g = ac.createGain(); g.gain.value = vol; o.connect(g).connect(filt); o.start(); return o; };
    const oscs = [mk(f, "sawtooth", 0.35), mk(f * 2, "triangle", 0.5), mk(f * 1.5, "sine", 0.25)]; // tônica + oitava + quinta
    filt.connect(gain).connect(ac.destination);
    drone = { oscs, gain, tonic: info.tonic };
    return true;
  };
  function stopDroneNodes() {
    if (!drone) return;
    const d = drone; drone = null;
    try { d.gain.gain.linearRampToValueAtTime(0, ac.currentTime + 0.25); setTimeout(() => d.oscs.forEach((o) => o.stop()), 300); } catch {}
  }
  const toggleDrone = () => {
    if (cfg.drone) { cfg.drone = false; stopDroneNodes(); }
    else if (startDrone()) cfg.drone = true;
    else return;
    save(); render();
    toast(cfg.drone ? `Drone em ${info.tonic}` : "Drone OFF");
  };
  const changeDroneVol = (d) => {
    cfg.droneVol = Math.max(0.02, Math.min(0.4, +(cfg.droneVol + d).toFixed(2)));
    save();
    if (drone) drone.gain.gain.linearRampToValueAtTime(cfg.droneVol, ac.currentTime + 0.1);
    toast(`Volume do drone: ${Math.round(cfg.droneVol * 250)}%`);
  };

  // ---------- Info do jogo ----------
  let lastPuzzle = null;
  function onInfo(i) {
    const prevTonic = info.tonic, prevState = info.state;
    info = i;
    if (cfg.drone && drone && i.tonic && i.tonic !== prevTonic) startDrone();
    if (i.state === "PUZZLE_STATE_IN_PROGRESS" && prevState !== i.state) hideCard(); // Retry mantém o puzzleId
    const playingRound = !/PUZZLE_STATE_(CORRECT|INCORRECT)/.test(i.state || "");
    if (i.puzzleId && i.puzzleId !== lastPuzzle && playingRound) {
      lastPuzzle = i.puzzleId;
      hideCard();
      if (loop.on) stopLoop();
      if (cfg.autoLoopNewRound) setTimeout(startLoop, 700);
    }
    render();
  }

  // ---------- Registro da rodada ----------
  let todayCount = 0;
  const { dayKey } = window.CCStats;
  const refreshToday = async () => {
    const { cc_rounds = [] } = await chrome.storage.local.get("cc_rounds");
    const k = dayKey(Date.now());
    todayCount = cc_rounds.filter((r) => dayKey(r.ts) === k).length;
    render();
    renderMini();
  };
  async function onRound(r) {
    if (loop.on) stopLoop();
    if (cfg.showCard) showCard(r);
    const { cc_rounds = [] } = await chrome.storage.local.get("cc_rounds");
    cc_rounds.push(r);
    while (cc_rounds.length > 3000) cc_rounds.shift();
    await chrome.storage.local.set({ cc_rounds });
    const before = todayCount;
    await refreshToday();
    if (before < cfg.dailyGoal && todayCount >= cfg.dailyGoal) toast(`🎯 Meta do dia batida: ${todayCount} rodadas!`);
  }

  // ---------- Arrastar (painel e card) ----------
  // Arrasta pelo fundo do elemento (fora de botões e links), com mouse ou dedo; a
  // posição fica salva em cfg[key] e é sempre reencaixada dentro da janela, sem mexer
  // na posição salva. Duplo clique no fundo devolve à posição padrão do CSS.
  // Com centered, o elemento é centralizado por translate(-50%, -50%) e a posição
  // salva é o centro dele (assim a animação de entrada continua igual).
  const NO_DRAG = "[data-a], button, a";
  function draggable(el, key, { centered = false, resetMsg = "" } = {}) {
    const place = () => {
      const pos = cfg[key];
      if (!pos) { el.style.left = el.style.top = el.style.right = el.style.bottom = ""; return null; }
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w) return null; // escondido: reencaixa quando aparecer
      const ox = centered ? w / 2 : 0, oy = centered ? h / 2 : 0;
      const x = Math.round(Math.max(ox, Math.min(window.innerWidth - w + ox, pos.x)));
      const y = Math.round(Math.max(oy, Math.min(window.innerHeight - h + oy, pos.y)));
      el.style.left = x + "px"; el.style.top = y + "px"; el.style.right = el.style.bottom = "auto";
      return { x, y };
    };
    let drag = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(NO_DRAG)) return;
      const r = el.getBoundingClientRect();
      const ax = centered ? r.left + r.width / 2 : r.left, ay = centered ? r.top + r.height / 2 : r.top;
      drag = { id: e.pointerId, dx: e.clientX - ax, dy: e.clientY - ay, x0: e.clientX, y0: e.clientY, moved: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
      drag.moved = true;
      el.classList.add("cc-dragging");
      cfg[key] = { x: e.clientX - drag.dx, y: e.clientY - drag.dy };
      place();
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) { cfg[key] = place(); save(); }
      drag = null;
      el.classList.remove("cc-dragging");
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("dblclick", (e) => {
      if (e.target.closest(NO_DRAG) || !cfg[key]) return;
      cfg[key] = null; save(); place();
      if (resetMsg) toast(resetMsg);
    });
    window.addEventListener("resize", () => place());
    return place;
  }

  // ---------- Card de fim de rodada ----------
  const riffloopUrl = (r, rate) => {
    if (!r.videoId || !r.segment) return null;
    const a = Math.max(0, r.segment.start - 0.5).toFixed(1), b = (r.segment.end + 0.5).toFixed(1);
    return `https://www.riffloop.com.br/?v=${encodeURIComponent(r.videoId)}&a=${a}&b=${b}&speed=${rate}`;
  };
  const card = document.createElement("div");
  card.className = "cc-card";
  document.body.appendChild(card);
  card.addEventListener("mousedown", (e) => { if (!e.target.closest("a")) e.preventDefault(); });
  card.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]"); if (!a) return;
    if (a.dataset.a === "close") hideCard();
    if (a.dataset.a === "stats") chrome.runtime.sendMessage({ open: "stats" });
    if (a.dataset.a === "loop") startLoop();
  });
  const placeCard = draggable(card, "cardPos", { centered: true, resetMsg: "Card de volta ao centro" });
  function hideCard() { card.classList.remove("show"); }
  function showCard(r) {
    const errs = r.slots.filter((s) => !s.locked && !s.ok && s.given);
    const url = riffloopUrl(r, cfg.rate);
    card.innerHTML = `
      <div class="cc-card-head">
        <span class="${r.ok ? "cc-okt" : "cc-badt"}">${r.ok ? "✔ Acertou" : "✘ Errou"}</span>
        <span class="cc-song">${esc(r.song)}${r.artist ? " — " + esc(r.artist) : ""}</span>
        <span class="cc-key">${esc(r.tonic || "?")} ${r.scale === "minor" ? "menor" : "maior"}</span>
        <button data-a="close" title="Fechar">✕</button>
      </div>
      ${errs.length ? `<div class="cc-errs">Confusão: ${errs.map((s) => `pôs <b>${esc(s.given.label)}</b> onde era <b>${esc(s.correct.label)}</b>`).join(" · ")}</div>` : ""}
      <div class="cc-actions">
        <button data-a="loop">⟳ Ouvir o trecho em loop (L)</button>
        ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">🎸 Praticar no RiffLoop (${cfg.rate}x)</a>` : ""}
        <button data-a="stats">📊 Estatísticas</button>
      </div>`;
    card.classList.add("show");
    placeCard();
  }

  // ---------- Selos e dicas nos botões ----------
  const paintBadges = () => {
    document.querySelectorAll(".div-chord-button > .cc-key-badge").forEach((b) => b.remove());
    const keyOf = new Map([...chordKeyMap()].map(([k, btn]) => [btn, k]));
    chordButtons().forEach((btn) => {
      const box = btn.closest(".div-chord-button-container") || btn.parentElement;
      const key = keyOf.get(btn);
      let b = box.querySelector(":scope > .cc-key-badge");
      if (!key) { b && b.remove(); return; }
      if (!b) {
        if (getComputedStyle(box).position === "static") box.style.position = "relative";
        b = document.createElement("span"); b.className = "cc-key-badge"; box.appendChild(b);
      }
      if (b.textContent !== key) b.textContent = key;
    });
  };
  const ROUND_KEYS = [
    { key: "r", label: "R", re: /^retry$/i, name: "Retry" },
    { key: "n", label: "N / Enter", re: /^next$/i, name: "Next" },
    { key: "s", label: "S", re: /^solution$/i, name: "Solution" },
  ];
  const pressRoundButton = (re, name) => {
    const b = buttonByText(re);
    if (!b) return false;
    if (loop.on) stopLoop();
    b.click(); flash(b); toast(name);
    return true;
  };
  const setHint = (btn, label) => {
    if (!btn) return;
    let h = btn.querySelector(":scope > .cc-key-hint");
    if (!h) { h = document.createElement("span"); h.className = "cc-key-hint"; btn.appendChild(h); }
    if (h.dataset.k !== label) h.dataset.k = label;
  };
  const paintButtonHints = () => {
    for (const r of ROUND_KEYS) setHint(buttonByText(r.re), r.label);
    setHint(playButton(), "Espaço");
    setHint(keyButton(), "K");
  };
  const marker = document.createElement("div");
  marker.className = "cc-next-slot";
  document.body.appendChild(marker);
  const paintNextSlot = () => {
    const s = emptySlots()[0];
    if (!s) { marker.style.display = "none"; return; }
    marker.style.display = "block";
    marker.style.left = s.left + s.width / 2 + "px";
    marker.style.top = s.top - 6 + "px";
  };

  // ---------- Painel ----------
  const hud = document.createElement("div");
  hud.className = "cc-hud";
  document.body.appendChild(hud);
  hud.addEventListener("mousedown", (e) => e.preventDefault());
  hud.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]"); if (!a) return;
    const act = a.dataset.a;
    if (act === "play") loop.on ? stopLoop() : clickGamePlay();
    if (act === "loop") toggleLoop();
    if (act === "pminus") changePause(-0.5);
    if (act === "pplus") changePause(0.5);
    if (act === "rminus") changeRate(-1);
    if (act === "rplus") changeRate(1);
    if (act === "blind") toggleBlind();
    if (act === "drone") toggleDrone();
    if (act === "vminus") changeDroneVol(-0.02);
    if (act === "vplus") changeDroneVol(0.02);
    if (act === "auto") { cfg.autoLoopNewRound = !cfg.autoLoopNewRound; save(); }
    if (act === "mini") toggleMini();
    if (act === "help") toggleCheatsheet();
    if (act === "min") { cfg.hudMin = !cfg.hudMin; save(); }
    render();
  });

  const placeHud = draggable(hud, "hudPos", { resetMsg: "Painel de volta ao canto" });

  // ---------- Gráficos durante a partida ----------
  // Versão compacta da página de estatísticas (mesmos cálculos, via CCStats); liga e
  // desliga com G ou com o 📊 do painel e se atualiza a cada rodada registrada.
  const mini = document.createElement("div");
  mini.className = "cc-mini";
  document.body.appendChild(mini);
  mini.addEventListener("mousedown", (e) => e.preventDefault());
  mini.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]"); if (!a) return;
    if (a.dataset.a === "close") toggleMini(false);
    if (a.dataset.a === "full") chrome.runtime.sendMessage({ open: "stats" });
  });
  const placeMini = draggable(mini, "miniPos", { resetMsg: "Gráficos de volta ao canto" });
  const MINI_DEGREES = 6, MINI_CONFUSIONS = 3; // compacto para caber embaixo da timeline do jogo
  const barColor = (p) => (p >= 85 ? "var(--cc-ok)" : p >= 65 ? "var(--cc-accent)" : "var(--cc-bad)");
  function toggleMini(force) {
    cfg.miniOn = force === undefined ? !cfg.miniOn : force;
    save(); render(); renderMini();
  }
  async function renderMini() {
    if (!cfg.miniOn) { mini.classList.remove("show"); return; }
    const { cc_rounds = [] } = await chrome.storage.local.get("cc_rounds");
    if (!cfg.miniOn) return; // fechado enquanto lia
    const S = window.CCStats.summarize(cc_rounds);
    const goal = cfg.dailyGoal;
    const degs = S.degrees.slice(0, MINI_DEGREES), moreDegs = S.degrees.length - degs.length;
    const confs = S.confusions.slice(0, MINI_CONFUSIONS);
    const max = Math.max(goal, ...S.last14.map((d) => d.n), 1);
    const dm = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
    mini.innerHTML = `
      <div class="cc-mini-head">
        <span class="cc-mini-title">📊 Estatísticas</span>
        <button data-a="full" title="Estatísticas completas (E)">↗</button>
        <button data-a="close" title="Fechar (G)">✕</button>
      </div>
      <div class="cc-mini-kpis">
        <span class="${S.todayCount >= goal ? "done" : ""}"><b>${S.todayCount}/${goal}</b>hoje</span>
        <span><b>${S.streak}🔥</b>${S.streak === 1 ? "dia" : "dias"}</span>
        <span title="${S.week.n} rodadas nos últimos 7 dias"><b>${S.week.p}%</b>7 dias</span>
      </div>
      <div class="cc-mini-cols">
        <div>
          <div class="cc-mini-sec">Acerto por grau</div>
          ${degs.length ? degs.map((d) => `
            <div class="cc-mini-bar" title="${esc(d.k)}: ${d.ok} de ${d.n} certos"><span class="rn">${esc(d.k)}</span><span class="track"><i style="width:${d.p}%;background:${barColor(d.p)}"></i></span><span class="n">${d.p}%</span></div>`).join("")
            + (moreDegs > 0 ? `<div class="cc-mini-note">+${moreDegs} ${moreDegs === 1 ? "grau" : "graus"} no ↗</div>` : "")
            : `<div class="cc-mini-note">Jogue algumas rodadas pra aparecer aqui.</div>`}
        </div>
        <div>
          <div class="cc-mini-sec">Confusões mais comuns</div>
          ${confs.length ? confs.map((c) => `
            <div class="cc-mini-conf"><span>pôs <b>${esc(c.given)}</b> onde era <b>${esc(c.correct)}</b></span><span>${c.n}×</span></div>`).join("")
            : `<div class="cc-mini-note">Nenhuma confusão ainda.</div>`}
          <div class="cc-mini-sec">Últimos 14 dias</div>
          <div class="cc-mini-days">${S.last14.map((d) => `<span class="col" style="height:${Math.max(2, Math.round((d.n / max) * 32))}px" title="${dm(d.d)}: ${d.n} rodadas · ${window.CCStats.pct(d.ok, d.n)}% de acerto"><i style="height:${d.n ? Math.round((d.ok / d.n) * 100) : 0}%"></i></span>`).join("")}</div>
          <div class="cc-mini-foot"><span>${dm(S.last14[0].d)}</span><span>hoje</span></div>
        </div>
      </div>`;
    mini.classList.add("show");
    placeMini();
  }

  function render() {
    const playing = isPlaying();
    const status = loop.on ? `${loop.phase} · ${loop.reps}×` : playing ? "tocando" : "parado";
    const goal = cfg.dailyGoal;
    hud.classList.toggle("min", cfg.hudMin);
    hud.innerHTML = `
      <div class="cc-row">
        <button data-a="play" title="Play/Stop do jogo (Espaço)" class="${playButton() || loop.on ? "" : "cc-disabled"}">${playing || loop.on ? "■" : "▶"}</button>
        <button data-a="loop" class="${loop.on ? "cc-on" : ""}" title="Loop de estudo (L)">⟳ ${loop.on ? "ON" : "Loop"}</button>
        <span class="cc-status">${status}</span>
        <span class="cc-goal ${todayCount >= goal ? "done" : ""}" title="Rodadas hoje / meta">${todayCount}/${goal}</span>
        <button data-a="mini" class="cc-ghost ${cfg.miniOn ? "cc-on" : ""}" title="Gráficos durante a partida (G)">📊</button>
        <button data-a="help" class="cc-ghost" title="Atalhos (?)">?</button>
        <button data-a="min" class="cc-ghost" title="Minimizar">${cfg.hudMin ? "▴" : "▾"}</button>
      </div>
      <div class="cc-more">
        <div class="cc-row"><span class="cc-lbl">Velocidade</span><button data-a="rminus" title="-">−</button><b>${cfg.rate}x</b><button data-a="rplus" title="=">+</button>
          <span class="cc-lbl" style="margin-left:8px">Pausa</span><button data-a="pminus" title="[">−</button><b>${cfg.pauseSec}s</b><button data-a="pplus" title="]">+</button></div>
        <div class="cc-row">
          <button data-a="blind" class="${cfg.blind ? "cc-on" : ""}" title="B">🙈 Cego</button>
          <button data-a="drone" class="${cfg.drone ? "cc-on" : ""}" title="D">🎵 Drone${drone && drone.tonic ? " " + esc(drone.tonic) : ""}</button>${cfg.drone ? `<button data-a="vminus" title="Volume do drone (⇧D)">−</button><button data-a="vplus" title="Volume do drone (⇧F)">+</button>` : ""}
          <label class="cc-check" data-a="auto">${cfg.autoLoopNewRound ? "☑" : "☐"} loop em rodada nova</label>
        </div>
      </div>`;
    placeHud(); // minimizar/expandir muda a altura: reencaixa na janela
  }

  // ---------- Lista de atalhos ----------
  const sheet = document.createElement("div");
  sheet.className = "cc-sheet";
  sheet.innerHTML = `
    <div class="cc-sheet-card">
      <h3>Atalhos</h3>
      <table>
        <tr><td><kbd>1</kbd>–<kbd>7</kbd></td><td>Acorde daquele grau no próximo "?" (I=1 … vii°=7)</td></tr>
        <tr><td><kbd>8</kbd> <kbd>9</kbd> <kbd>0</kbd></td><td>Acordes extras de grau repetido (veja o selo)</td></tr>
        <tr><td><kbd>⇧</kbd>+número</td><td>Ouve o acorde (conta como prévia)</td></tr>
        <tr><td><kbd>Espaço</kbd></td><td>Play / Stop do jogo (para o loop, se ligado)</td></tr>
        <tr><td><kbd>L</kbd></td><td>Loop de estudo do trecho</td></tr>
        <tr><td><kbd>-</kbd> <kbd>=</kbd></td><td>Velocidade do loop (0.5x – 1x)</td></tr>
        <tr><td><kbd>[</kbd> <kbd>]</kbd></td><td>Pausa entre repetições</td></tr>
        <tr><td><kbd>K</kbd></td><td>Toca a tonalidade (botão "G MAJ")</td></tr>
        <tr><td><kbd>D</kbd></td><td>Drone da tônica · <kbd>⇧</kbd>+<kbd>D</kbd>/<kbd>⇧</kbd>+<kbd>F</kbd> volume −/+</td></tr>
        <tr><td><kbd>B</kbd></td><td>Modo cego (esconde nomes e vídeo)</td></tr>
        <tr><td><kbd>R</kbd> · <kbd>N</kbd>/<kbd>Enter</kbd> · <kbd>S</kbd></td><td>Retry · Next · Solution</td></tr>
        <tr><td><kbd>G</kbd></td><td>Gráficos durante a partida (liga/desliga)</td></tr>
        <tr><td><kbd>E</kbd></td><td>Estatísticas completas</td></tr>
        <tr><td><kbd>H</kbd> · <kbd>?</kbd> · <kbd>Esc</kbd></td><td>Painel · esta lista · fechar</td></tr>
      </table>
      <p>Arraste o painel, os gráficos e o card de fim de rodada pelo fundo (fora dos botões) para qualquer lugar; duplo clique no fundo devolve ao lugar original.</p>
      <p>Se as teclas pararem, clique numa área vazia da página (o foco pode estar no vídeo).</p>
    </div>`;
  document.body.appendChild(sheet);
  sheet.addEventListener("mousedown", (e) => { e.preventDefault(); if (e.target === sheet) toggleCheatsheet(false); });
  function toggleCheatsheet(force) { sheet.classList.toggle("show", force === undefined ? !sheet.classList.contains("show") : force); }

  let toastEl = null;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "cc-toast"; document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove("show"), 1500);
  }

  // ---------- Teclado ----------
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    const k = e.key;
    const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };

    const m = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || "");
    if (m) {
      const map = chordKeyMap();
      if (!map.size) return;
      stop();
      if (e.repeat) return;
      const btn = map.get(m[1]);
      if (!btn) { toast(`Grau ${m[1]} não está nesta rodada (teclas: ${[...map.keys()].sort().join(", ")})`); return; }
      e.shiftKey ? previewChord(btn) : placeChord(btn);
      return;
    }

    if (!e.shiftKey) {
      const rk = ROUND_KEYS.find((r) => k.toLowerCase() === r.key);
      if (rk && buttonByText(rk.re)) { stop(); if (!e.repeat) pressRoundButton(rk.re, rk.name); return; }
      if (k === "Enter" && buttonByText(/^next$/i)) { stop(); if (!e.repeat) pressRoundButton(/^next$/i, "Next"); return; }
    }

    let handled = true;
    if (e.shiftKey && (e.code === "KeyD" || e.code === "KeyF")) { changeDroneVol(e.code === "KeyF" ? 0.02 : -0.02); stop(); return; }
    switch (k.toLowerCase()) {
      case " ": if (!loop.on && !playButton()) handled = false; else if (!e.repeat) loop.on ? stopLoop() : clickGamePlay(); break; // sem botão reconhecido ("Play" do modo instrumental): Espaço do jogo
      case "l": if (!e.repeat) toggleLoop(); break;
      case "[": changePause(-0.5); break;
      case "]": changePause(0.5); break;
      case "-": case "_": changeRate(-1); break;
      case "=": case "+": changeRate(1); break;
      case "b": if (!e.repeat) toggleBlind(); break;
      case "d": if (!e.repeat) toggleDrone(); break;
      case "e": chrome.runtime.sendMessage({ open: "stats" }); break;
      case "g": if (!e.repeat) toggleMini(); break;
      case "h": hud.classList.toggle("cc-hidden"); placeHud(); break;
      case "k": { const b = keyButton(); if (b) { b.click(); flash(b); } else handled = false; break; }
      case "?": case "/": toggleCheatsheet(); break;
      case "escape":
        if (sheet.classList.contains("show")) toggleCheatsheet(false);
        else if (card.classList.contains("show")) hideCard();
        else handled = false;
        break;
      default: handled = false;
    }
    if (handled) stop();
  }, true);

  window.addEventListener("keyup", (e) => {
    if (e.key === " " && !isTyping(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // ---------- Observa a página ----------
  let queued = false, lastPlaying = null;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      paintBadges(); paintButtonHints(); paintNextSlot();
      const p = isPlaying();
      if (p !== lastPlaying) { lastPlaying = p; render(); }
    });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, true);

  // ---------- Início ----------
  chrome.storage.local.get("cc_cfg").then(({ cc_cfg }) => {
    Object.assign(cfg, cc_cfg || {});
    cfg.drone = false; // drone precisa de um gesto (tecla/clique) para começar
    applyBlind(); render(); refreshToday();
  });
  chrome.storage.onChanged.addListener((ch) => {
    if (ch.cc_cfg && ch.cc_cfg.newValue && ch.cc_cfg.newValue.dailyGoal !== cfg.dailyGoal) { cfg.dailyGoal = ch.cc_cfg.newValue.dailyGoal; render(); renderMini(); }
    if (ch.cc_rounds) refreshToday();
  });
  send("info:get");
  schedule(); render();
})();
