// Cálculos das estatísticas, compartilhados pela página de estatísticas (stats.js)
// e pelo painel de gráficos dentro do jogo (content.js).
(function (g) {
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  function summarize(rounds, now = Date.now()) {
    // ---- KPIs ----
    const today = dayKey(now);
    const todayCount = rounds.filter((r) => dayKey(r.ts) === today).length;
    const week = rounds.filter((r) => r.ts > now - 7 * 864e5);
    const weekOk = week.filter((r) => r.ok).length;
    const days = new Set(rounds.map((r) => dayKey(r.ts)));
    let streak = 0;
    for (let d = new Date(now); ; d.setDate(d.getDate() - 1)) {
      const k = dayKey(d);
      if (days.has(k)) streak++;
      else if (k === today) continue; // hoje ainda não jogou: não quebra a sequência
      else break;
    }

    // ---- Por grau (só slots que você respondeu) e confusões ----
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
    const degrees = [...deg].map(([k, d]) => ({ k, ...d, p: pct(d.ok, d.n) })).sort((a, b) => a.p - b.p || b.n - a.n);
    const confusions = [...conf].sort((a, b) => b[1] - a[1]).map(([k, n]) => { const [given, correct] = k.split("→"); return { given, correct, n }; });

    // ---- 14 dias ----
    const last14 = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      const k = dayKey(d);
      const rs = rounds.filter((r) => dayKey(r.ts) === k);
      last14.push({ d, n: rs.length, ok: rs.filter((r) => r.ok).length });
    }

    return {
      todayCount, streak, total: rounds.length,
      week: { n: week.length, ok: weekOk, p: pct(weekOk, week.length) },
      degrees, confusions, last14,
    };
  }

  g.CCStats = { pct, dayKey, summarize };
})(typeof window !== "undefined" ? window : globalThis);
