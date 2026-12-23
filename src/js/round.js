// กติกา 1 ตา: รับเวลาที่ผ่านไปกับระดับเสียง คืนเหตุการณ์ให้หน้าจอไปแสดง ไม่แตะ DOM หรือไมค์
(() => {
  const MHD = (globalThis.MHD ??= {});
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const to5 = (v) => Math.round(v / 5) * 5;

  MHD.createRound = ({ rng = Math.random, config = MHD.CONFIG } = {}) => {
    const c = config;
    const lastOfTier = {};

    const pick = (index) => {
      const tier = MHD.TIERS[MHD.SEQUENCE[index % MHD.SEQUENCE.length] - 1];
      const pool = MHD.TRICKS.filter((t) => t.tier === tier.id && t.id !== lastOfTier[tier.id]);
      const trick = pool[Math.floor(rng() * pool.length)];
      lastOfTier[tier.id] = trick.id;
      return { trick, tier };
    };

    const s = {
      phase: 'command', // command | trick | miss | intro | show | done
      index: 0,
      cmd: pick(0),
      next: null,
      clock: 0,
      phaseLeft: 0,
      waited: 0,
      hold: 0,
      hint: 'silent', // silent | low | high | in
      score: 0,
      combo: 0,
      bestCombo: 0,
      tricks: 0,
      perfect: 0,
      topSemis: null,
      showPoints: 0,
    };
    s.next = pick(1);

    let steady = { n: 0, mean: 0, m2: 0 };
    let streak = []; // เสียงต่อเนื่องล่าสุด ใช้หาเสียงสูงสุดที่ค้างได้จริง

    const clearHold = () => {
      s.hold = 0;
      steady = { n: 0, mean: 0, m2: 0 };
    };

    const trackTop = (dt, semis) => {
      if (semis == null) {
        streak = [];
        return;
      }
      streak.push([dt, semis]);
      let span = streak.reduce((sum, [d]) => sum + d, 0);
      while (streak.length > 1 && span - streak[0][0] >= 0.15) span -= streak.shift()[0];
      if (span >= 0.15) {
        const held = Math.min(...streak.map(([, v]) => v));
        if (s.topSemis == null || held > s.topSemis) s.topSemis = held;
      }
    };

    const quality = () => {
      const sd = steady.n > 0 ? Math.sqrt(steady.m2 / steady.n) : 0;
      const k = clamp(1 - (sd - c.steadyBest) / (c.steadyWorst - c.steadyBest), 0, 1);
      return c.steadyFloor + (1 - c.steadyFloor) * k;
    };

    const tick = (dt, semis = null) => {
      const events = [];
      const emit = (type, data) => events.push({ type, ...data });

      const enterShow = () => {
        s.phase = 'intro';
        s.phaseLeft = c.showIntro;
        s.hint = 'silent';
        clearHold();
        emit('intro');
      };
      const nextCommand = () => {
        s.phase = 'command';
        s.index++;
        s.cmd = s.next;
        s.next = pick(s.index + 1);
        s.waited = 0;
        s.hint = 'silent';
        clearHold();
        emit('command', { cmd: s.cmd });
      };

      if (s.phase === 'command') {
        s.clock += dt;
        s.waited += dt;
        trackTop(dt, semis);
        const { lo, hi, points } = s.cmd.tier;
        s.hint = semis == null ? 'silent' : semis < lo ? 'low' : semis > hi ? 'high' : 'in';
        if (s.hint === 'in') {
          s.hold += dt;
          steady.n += dt;
          const d = semis - steady.mean;
          steady.mean += (d * dt) / steady.n;
          steady.m2 += dt * d * (semis - steady.mean);
        } else if (s.hold > 0) {
          s.hold -= dt * c.holdDecay;
          if (s.hold <= 0) clearHold();
        }

        if (s.hold >= c.hold) {
          const q = quality();
          const multiplier = Math.min(c.comboMax, 1 + c.comboStep * s.combo);
          const gained = to5(points * q * multiplier);
          const grade = q >= 0.95 ? 'perfect' : q >= 0.8 ? 'good' : 'ok';
          s.score += gained;
          s.combo++;
          s.bestCombo = Math.max(s.bestCombo, s.combo);
          s.tricks++;
          if (grade === 'perfect') s.perfect++;
          s.phase = 'trick';
          s.phaseLeft = c.trick;
          streak = [];
          emit('trick', { cmd: s.cmd, gained, grade, multiplier });
        } else if (s.clock >= c.commandTime) {
          enterShow();
        } else if (s.waited >= c.giveUp) {
          s.combo = 0;
          s.phase = 'miss';
          s.phaseLeft = c.miss;
          streak = [];
          clearHold();
          emit('miss', { cmd: s.cmd });
        }
      } else if (s.phase === 'trick' || s.phase === 'miss') {
        s.clock += dt;
        s.phaseLeft -= dt;
        if (s.phaseLeft <= 0) {
          if (s.clock >= c.commandTime) enterShow();
          else nextCommand();
        }
      } else if (s.phase === 'intro') {
        s.phaseLeft -= dt;
        if (s.phaseLeft <= 0) {
          s.phase = 'show';
          s.phaseLeft = c.showTime;
          emit('show');
        }
      } else if (s.phase === 'show') {
        const used = Math.min(dt, s.phaseLeft);
        trackTop(dt, semis);
        s.showPoints += used * c.showRate * clamp(semis ?? 0, 0, c.showCap);
        s.phaseLeft -= dt;
        if (s.phaseLeft <= 0) {
          s.phaseLeft = 0;
          s.phase = 'done';
          s.score += to5(s.showPoints);
          emit('done');
        }
      }
      return events;
    };

    return {
      state: s,
      tick,
      // ช่วงที่เกมฟังไมค์ นอกช่วงนี้เสียงเอฟเฟกต์เล่นได้โดยไม่ย้อนเข้าไมค์
      get listening() {
        return s.phase === 'command' || s.phase === 'show';
      },
      get secondsLeft() {
        if (s.phase === 'done') return 0;
        if (s.phase === 'show') return s.phaseLeft;
        return Math.max(0, c.commandTime - s.clock) + c.showTime;
      },
      get total() {
        return s.phase === 'done' ? s.score : s.score + to5(s.showPoints);
      },
      get multiplier() {
        return Math.min(c.comboMax, 1 + c.comboStep * s.combo);
      },
    };
  };
})();
