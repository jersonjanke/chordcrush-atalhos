(async () => {
  const T = window.CCTheory;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const { pct, dayKey, summarize } = window.CCStats;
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

    const S = summarize(rounds);

    // ---- KPIs ----
    $("kpis").innerHTML = [
      [`${S.todayCount}/${cfg.dailyGoal}`, S.todayCount >= cfg.dailyGoal ? "meta de hoje ✔" : "rodadas hoje / meta"],
      [`${S.streak}🔥`, S.streak === 1 ? "dia seguido" : "dias seguidos"],
      [`${S.week.p}%`, `acerto em 7 dias (${S.week.n} rodadas)`],
      [`${S.total}`, "rodadas registradas"],
    ].map(([b, s]) => `<div class="kpi"><b>${b}</b><span>${s}</span></div>`).join("");

    // ---- Por grau (só slots que você respondeu) ----
    const degRows = S.degrees;
    $("degrees").innerHTML = degRows.length
      ? degRows.map((d) => `<div class="bar"><span class="rn">${esc(d.k)}</span><div class="track"><div class="fill" style="width:${d.p}%;background:${color(d.p)}"></div></div><span class="n">${d.p}% · ${d.ok}/${d.n}</span></div>`).join("")
      : `<div class="empty">Jogue algumas rodadas pra aparecer aqui.</div>`;

    const confRows = S.confusions.slice(0, 10);
    $("confusions").innerHTML = confRows.length
      ? confRows.map(({ given: g, correct: c, n }) => `<div class="conf"><span>pôs <b>${esc(g)}</b> onde era <b>${esc(c)}</b></span><span>${n}×</span></div>`).join("")
      : `<div class="empty">Nenhuma confusão registrada ainda. 👏</div>`;

    // ---- 14 dias ----
    const per = S.last14;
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
