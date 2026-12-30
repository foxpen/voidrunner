// ─── VOID RUNNER — SÍLA LODI ────────────────────────────────────────────────
// Měří, kolik poškození loď opravdu rozdává a jak rychle střílí nepřátele. V letu bez konce se z toho
// počítá výdrž nepřátel i bossů a rytmus odměn. V příběhu jen měří, ať je po něm od čeho začít.

const Power = (() => {
  const C = CFG.POWER;
  let now = 0, top = 0, kps = 0, last = 0, kills = 0, f = 0, share = 0, fight = 0, from = 0, plan = 1, fit = 1;

  function reset() { now = top = C.START; kps = C.KILLS; last = kills = f = fight = from = 0; share = C.SHARE; plan = fit = 1; }
  const dealt = () => Object.values(Weapons.dmgDealt).reduce((a, b) => a + b, 0);

  function update() {
    if (Rounds.phase === 'PLAYING') {
      if (fight) _learn();
      if (++f % 60) return;
      const s = dealt(), d = Math.min(Math.max(0, s - last), now * C.SPIKE + 5); last = s;   // jeden výbuch v davu sílu nepřehodí
      now += (d - now) / C.AVG; top = Math.max(top * C.FADE, now, C.START);
      kps += (Math.min(killsThisRun - kills, 150) - kps) / C.AVG; kills = killsThisRun;
    } else if (Rounds.phase === 'BOSS') {
      if (!Boss.asBossTarget()) return;
      if (!fight) { from = dealt(); plan = top * share; fit = 1; }
      // Odhad výdrže se po pár vteřinách opraví podle toho, co loď do bosse opravdu posílá
      if (++fight > C.TRY * 60) fit = Utils.clamp(Math.pow(plan / Math.max(0.1, (dealt() - from) / (fight / 60)), C.FIT), 0.15, 60);
    } else { last = dealt(); kills = killsThisRun; }
  }

  // Do jednoho cíle jde jen část toho, co do davu. Jak velká, se loď od lodi liší, proto se to učí na každém bossovi.
  function _learn() {
    const v = (dealt() - from) / (fight / 60) / top;
    share = Utils.clamp(share + (v - share) * C.LEARN, 0.04, 1.5); fight = 0; last = dealt();
  }

  // Tempo souboje: moc rychlému výprasku boss chvíli vzdoruje, moc dlouhý souboj zase zeslábne
  function pace(left) {
    if (!Voyage.on) return 1;
    const s = fight / 60 / Voyage.ease, lost = 1 - left;
    return fit * (lost > (s + 3) / C.BOSS_MIN ? C.RESIST : s > C.BOSS_MAX ? 1 + (s - C.BOSS_MAX) / C.TIRED : 1);
  }

  reset();
  return {
    reset, update, pace,
    get dps() { return top; }, get kps() { return kps; }, get single() { return top * share; }, get fight() { return fight / 60; },
    // Kolikrát víc vydrží nepřítel proti začátku: roste pomaleji než síla lodi, ať je každá karta znát
    get grow() { return Math.pow(top / C.START, C.EXP); },
  };
})();
