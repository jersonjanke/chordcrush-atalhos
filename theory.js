// Teoria compartilhada (content script e página de estatísticas)
(function (g) {
  const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const PC = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
  const FLAT_KEYS_MAJ = ["F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"];
  const FLAT_KEYS_MIN = ["D", "G", "C", "F", "Bb", "Eb", "Ab"];
  const MAJ_STEPS = [0, 2, 4, 5, 7, 9, 11];
  const MIN_STEPS = [0, 2, 3, 5, 7, 8, 10];
  const MAJ_QUAL = ["", "m", "m", "", "", "m", "dim"];
  const MIN_QUAL = ["m", "dim", "", "m", "m", "", ""];

  const isMinor = (scale) => /minor|aeolian/i.test(scale || "");
  const norm = (t) => (t || "").replace("♯", "#").replace("♭", "b");

  // Converte "IV", "vi", "V7", "vii°", "♭VII", "V/V" -> nome do acorde no tom (ex.: "D", "F#m")
  function chordName(label, tonic, scale) {
    tonic = norm(tonic);
    if (!label || PC[tonic] == null) return null;
    const minor = isMinor(scale);
    let names = (minor ? FLAT_KEYS_MIN : FLAT_KEYS_MAJ).includes(tonic) ? FLAT : SHARP;
    let l = label.replace(/[⁶₄⁴₂₅₃]/g, "");
    let seventh = /[7₅₃₂]/.test(label);
    l = l.replace("7", "");

    // dominante secundária: V/x ou vii°/x
    const sec = /^(V|vii°)\/(.+)$/.exec(l);
    if (sec) {
      const target = degreeOf(sec[2]);
      if (!target) return null;
      const steps = minor ? MIN_STEPS : MAJ_STEPS;
      const targetPc = (PC[tonic] + steps[target - 1]) % 12;
      if (sec[1] === "V") return names[(targetPc + 7) % 12] + (seventh ? "7" : "");
      return SHARP[(targetPc + 11) % 12] + "dim";
    }

    let borrowedFlat = false, raised = false;
    if (/^[♭b]/.test(l)) { borrowedFlat = true; l = l.slice(1); }
    else if (/^[♯#]/.test(l)) { raised = true; l = l.slice(1); }
    const d = degreeOf(l);
    if (!d) return null;
    const steps = minor ? MIN_STEPS : MAJ_STEPS;
    let pc = (PC[tonic] + steps[d - 1]) % 12;
    if (borrowedFlat && !minor) { pc = (PC[tonic] + MIN_STEPS[d - 1]) % 12; names = FLAT; }
    if (raised && minor) { pc = (PC[tonic] + MAJ_STEPS[d - 1]) % 12; names = SHARP; }
    // qualidade pelo caso do numeral
    const core = l.replace("°", "");
    let q = /°/.test(l) ? "dim" : core === core.toUpperCase() ? "" : "m";
    if (seventh) q = q === "" ? ([7, 10].includes((pc - PC[tonic] + 12) % 12) ? "7" : "maj7") : q === "m" ? "m7" : "m7b5";
    return names[pc] + q;
  }

  function degreeOf(l) {
    const t = (l || "").replace(/^[b#♭♯]+/, "").toLowerCase();
    for (const [r, n] of [["vii", 7], ["vi", 6], ["iv", 4], ["v", 5], ["iii", 3], ["ii", 2], ["i", 1]]) if (t.startsWith(r)) return n;
    return null;
  }

  g.CCTheory = { chordName, degreeOf, isMinor };
})(typeof window !== "undefined" ? window : globalThis);
