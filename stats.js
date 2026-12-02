(async () => {
  const T = window.CCTheory;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const color = (p) => (p >= 85 ? "#7CFC8A" : p >= 65 ? "#ffd54f" : "#ff6e6e");

  let filter = "todo";
  if (location.search.includes("tab") || window.innerWidth > 820) $("openTab").style.display = "none";

  async function load() {
    const { cc_rounds = [], cc_cfg = {}, cc_reviewed = {} } = await chrome.storage.local.get(["cc_rounds", "cc_cfg", "cc_reviewed"]);
    return { rounds: cc_rounds, cfg: { dailyGoal: 20, rate: 1, ...cc_cfg }, reviewed: cc_reviewed };
  }

  async function render() {
    const { rounds, cfg, reviewed } = await load();
    $("goal").value = cfg.dailyGoal;

    // ---- KPIs ----
    const today = dayKey(Date.now());
    const todayRounds = rounds.filter((r) => dayKey(r.ts) === today);
    const week = rounds.filter((r) => r.ts > Date.now() - 7 * 864e5);
    const days = new Set(rounds.map((r) => dayKey(r.ts)));
    let streak = 0;
    for (let d = new Date(); ; d.setDate(d.getDate() - 1)) {
      const k = dayKey(d);
      if (days.has(k)) streak++;
      else if (k === today) continue; // hoje ainda não jogou: não quebra a sequência
      else break;
    }
    $("kpis").innerHTML = [
      [`${todayRounds.length}/${cfg.dailyGoal}`, todayRounds.length >= cfg.dailyGoal ? "meta de hoje ✔" : "rodadas hoje / meta"],
      [`${streak}🔥`, streak === 1 ? "dia seguido" : "dias seguidos"],
      [`${pct(week.filter((r) => r.ok).length, week.length)}%`, `acerto em 7 dias (${week.length} rodadas)`],
      [`${rounds.length}`, "rodadas registradas"],
    ].map(([b, s]) => `<div class="kpi"><b>${b}</b><span>${s}</span></div>`).join("");

    // ---- Por grau (só slots que você respondeu) ----
    const deg = new Map(), conf = new Map();
    for (const r of rounds) for (const s of r.slots || []) {
      if (s.locked || s.ok == null) continue;
      const k = s.correct.label;
      const d = deg.get(k) || { n: 0, ok: 0 };
      d.n++; if (s.ok) d.ok++;
      deg.set(k, d);
      if (!s.ok && s.given) {
        const ck = s.given.label + "→" + k;
        conf.set(ck, (conf.get(ck) || 0) + 1);
      }
    }
    const degRows = [...deg].map(([k, d]) => ({ k, ...d, p: pct(d.ok, d.n) })).sort((a, b) => a.p - b.p || b.n - a.n);
    $("degrees").innerHTML = degRows.length
      ? degRows.map((d) => `<div class="bar"><span class="rn">${esc(d.k)}</span><div class="track"><div class="fill" style="width:${d.p}%;background:${color(d.p)}"></div></div><span class="n">${d.p}% · ${d.ok}/${d.n}</span></div>`).join("")
      : `<div class="empty">Jogue algumas rodadas pra aparecer aqui.</div>`;

    const confRows = [...conf].sort((a, b) => b[1] - a[1]).slice(0, 10);
    $("confusions").innerHTML = confRows.length
      ? confRows.map(([k, n]) => { const [g, c] = k.split("→"); return `<div class="conf"><span>pôs <b>${esc(g)}</b> onde era <b>${esc(c)}</b></span><span>${n}×</span></div>`; }).join("")
      : `<div class="empty">Nenhuma confusão registrada ainda. 👏</div>`;

    // ---- 14 dias ----
    const list = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); list.push(d); }
    const per = list.map((d) => { const k = dayKey(d); const rs = rounds.filter((r) => dayKey(r.ts) === k); return { d, n: rs.length, ok: rs.filter((r) => r.ok).length }; });
    const max = Math.max(cfg.dailyGoal, ...per.map((p) => p.n), 1);
    $("days").innerHTML = per.map((p) => `
      <div class="day" title="${p.n} rodadas · ${pct(p.ok, p.n)}% de acerto">
        <div class="col" style="height:${Math.max(2, (p.n / max) * 70)}px"><i style="height:${p.n ? (p.ok / p.n) * 100 : 0}%"></i></div>
        <span>${p.d.getDate()}/${p.d.getMonth() + 1}</span>
      </div>`).join("");
    $("daysLegend").textContent = "Altura = rodadas no dia · verde = parte que você acertou · passe o mouse para ver os números.";

    // ---- Revisão ----
    const wrong = rounds.filter((r) => !r.ok).sort((a, b) => b.ts - a.ts);
    const shown = wrong.filter((r) => filter === "all" || !reviewed[r.ts]).slice(0, 100);
    $("review").innerHTML = shown.length ? `<table>
      <tr><th></th><th>Música</th><th>Tom</th><th>Progressão certa</th><th>Seu erro</th><th>Praticar</th><th>Quando</th></tr>
      ${shown.map((r) => {
        const prog = (r.slots || []).map((s) => {
          const n = T.chordName(s.correct.label, r.tonic, r.scale);
          return `${esc(s.correct.label)}${n ? ` <span class="muted">(${esc(n)})</span>` : ""}`;
        }).join(" – ");
        const errs = (r.slots || []).filter((s) => !s.locked && !s.ok && s.given).map((s) => `<span class="tag">${esc(s.given.label)} → ${esc(s.correct.label)}</span>`).join("") || `<span class="muted">tempo/incompleto</span>`;
        const a = r.segment ? Math.max(0, r.segment.start - 0.5).toFixed(1) : null, b = r.segment ? (r.segment.end + 0.5).toFixed(1) : null;
        const rl = r.videoId && a ? `https://www.riffloop.com.br/?v=${encodeURIComponent(r.videoId)}&a=${a}&b=${b}&speed=${cfg.rate}` : null;
        const yt = r.videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(r.videoId)}${a ? "&t=" + Math.floor(a) + "s" : ""}` : null;
        return `<tr class="${reviewed[r.ts] ? "done" : ""}">
          <td><input type="checkbox" data-ts="${r.ts}" ${reviewed[r.ts] ? "checked" : ""} title="Marcar como revisada"></td>
          <td><b>${esc(r.song || "—")}</b><br><span class="muted">${esc(r.artist || "")}${r.puzzleId ? " · #" + r.puzzleId : ""}</span></td>
          <td>${esc(r.tonic || "?")} ${r.scale === "minor" ? "m" : ""}</td>
          <td>${prog}</td>
          <td>${errs}</td>
          <td>${rl ? `<a href="${esc(rl)}" target="_blank">🎸 RiffLoop</a>` : ""}${yt ? `<br><a href="${esc(yt)}" target="_blank">▶ YouTube</a>` : ""}</td>
          <td class="muted">${new Date(r.ts).toLocaleDateString("pt-BR")} ${new Date(r.ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</td>
        </tr>`;
      }).join("")}</table>` : `<div class="empty">${filter === "todo" ? "Nada pendente pra revisar. 🎉" : "Nenhum erro registrado ainda."}</div>`;
  }

  // ---- Eventos ----
  document.addEventListener("change", async (e) => {
    if (e.target.matches("input[data-ts]")) {
      const { cc_reviewed = {} } = await chrome.storage.local.get("cc_reviewed");
      if (e.target.checked) cc_reviewed[e.target.dataset.ts] = Date.now(); else delete cc_reviewed[e.target.dataset.ts];
      await chrome.storage.local.set({ cc_reviewed });
    }
    if (e.target.id === "goal") {
      const { cc_cfg = {} } = await chrome.storage.local.get("cc_cfg");
      cc_cfg.dailyGoal = Math.max(1, Math.min(500, +e.target.value || 20));
      await chrome.storage.local.set({ cc_cfg });
    }
  });
  document.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.f;
    document.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("on", x === b));
    render();
  }));
  $("export").addEventListener("click", async () => {
    const data = await chrome.storage.local.get(null);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `chordcrush-estudo-${dayKey(Date.now())}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  $("reset").addEventListener("click", async () => {
    if (!confirm("Apagar todas as rodadas registradas e a lista de revisão? Isso não pode ser desfeito.")) return;
    await chrome.storage.local.remove(["cc_rounds", "cc_reviewed"]);
  });
  chrome.storage.onChanged.addListener(() => render());

  render();
})();
