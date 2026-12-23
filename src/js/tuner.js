// ตั้งเสียงก่อนเล่น: วัดเสียงรบกวน แล้วหาเสียงปกติของผู้เล่น ไม่แตะ DOM หรือไมค์
(() => {
  const MHD = (globalThis.MHD ??= {});
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.floor(q * (list.length - 1))];

  MHD.createTuner = (tracker, c = MHD.CONFIG) => {
    const s = {
      step: 'quiet', // quiet | voice | ready
      progress: 0,
      hint: null, // null | hush (ขอเงียบก่อน) | speak (ยังไม่ได้ยิน) | noisy (รอบตัวเสียงดัง) | steady (เสียงแกว่ง)
      noise: 0,
      base: null,
    };
    let time = 0;
    let begun = 0;
    let levels = []; // ความดังล่าสุด ใช้ประเมินเสียงรบกวน
    let voiced = []; // [เวลา, Hz, ความดัง] ของเสียงนิ่งต่อเนื่องล่าสุด
    let gap = 0;
    let waiting = 0;
    let wobbling = 0;
    tracker.base = null;
    tracker.reset();

    const gate = () => {
      tracker.threshold = Math.max(c.minLevel, s.noise * c.noiseMargin);
    };
    const pitches = () => voiced.map(([, hz]) => hz);
    const spread = () => MHD.semitones(quantile(pitches(), 0.9), quantile(pitches(), 0.1));

    const push = (dt, samples, sampleRate) => {
      const sound = tracker.push(samples, sampleRate);
      time += dt;
      levels.push(sound.level);

      if (s.step === 'quiet') {
        begun += dt;
        if (sound.hz && begun < c.hushTime) {
          // มีคนเปล่งเสียงอยู่ เริ่มวัดความเงียบใหม่
          s.hint = 'hush';
          time = 0;
          levels = [];
        } else if (time > 0.3) s.hint = null;
        s.progress = clamp(time / c.quietTime, 0, 1);
        if (time >= c.quietTime) {
          s.noise = quantile(levels, 0.5);
          s.step = 'voice';
          s.progress = 0;
          s.hint = null;
          gate();
          tracker.reset();
        }
        return sound;
      }
      if (s.step !== 'voice') return sound;

      // ถ้าตอนวัดความเงียบไม่เงียบจริง ค่าที่ได้จะสูงเกินไป จึงลดตามจังหวะที่เงียบกว่า
      if (levels.length > 40) levels.shift();
      if (levels.length >= 20) {
        const calm = quantile(levels, 0.2);
        if (calm < s.noise) {
          s.noise = calm;
          gate();
        }
      }

      if (sound.hz) {
        gap = 0;
        waiting = 0;
        voiced.push([dt, sound.hz, sound.level]);
        let dropped = false;
        while (voiced.length > 1 && spread() > c.tuneSpread) {
          voiced.shift();
          dropped = true;
        }
        wobbling = dropped ? wobbling + dt : Math.max(0, wobbling - dt / 2);
        s.hint = wobbling > 0.6 ? 'steady' : null;
      } else {
        gap += dt;
        waiting += dt;
        if (gap > 0.25) {
          voiced = [];
          wobbling = 0;
        }
        if (waiting > c.tuneHint) s.hint = s.noise > c.noisyLevel ? 'noisy' : 'speak';
      }

      const held = voiced.reduce((sum, [d]) => sum + d, 0);
      s.progress = clamp(held / c.tuneTime, 0, 1);
      if (held >= c.tuneTime) {
        const loudness = quantile(voiced.map(([, , level]) => level), 0.5);
        s.base = clamp(MHD.median(pitches()), c.baseMin, c.baseMax);
        s.step = 'ready';
        s.hint = null;
        // ที่ดังมาก เกณฑ์ต้องไม่สูงจนตัดเสียงต่ำของผู้เล่นเอง
        tracker.threshold = Math.max(c.minLevel, Math.min(s.noise * c.noiseMargin, loudness * 0.35));
        tracker.base = s.base;
        tracker.reset();
      }
      return sound;
    };

    return { state: s, push };
  };
})();
