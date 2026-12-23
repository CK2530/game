// จับระดับเสียงด้วย McLeod Pitch Method แล้วแปลงเป็น semitone เทียบเสียงปกติของผู้เล่น
(() => {
  const MHD = (globalThis.MHD ??= {});
  const PEAK_RATIO = 0.86; // เลือกยอดแรกที่สูงถึงสัดส่วนนี้ของยอดสูงสุด กันจับผิด octave

  let nsdf = new Float32Array(0);

  MHD.detectPitch = (x, sampleRate, { minHz, maxHz } = MHD.CONFIG) => {
    const n = x.length;
    const maxLag = Math.min(Math.floor(sampleRate / minHz), n >> 1);
    if (nsdf.length < maxLag + 1) nsdf = new Float32Array(maxLag + 1);

    let energy = 0;
    for (let i = 0; i < n; i++) energy += x[i] * x[i];
    energy *= 2;
    if (!(energy > 0)) return null;

    for (let lag = 0; lag <= maxLag; lag++) {
      if (lag > 0) energy -= x[lag - 1] * x[lag - 1] + x[n - lag] * x[n - lag];
      let sum = 0;
      for (let i = 0, end = n - lag; i < end; i++) sum += x[i] * x[i + lag];
      nsdf[lag] = energy > 0 ? (2 * sum) / energy : 0;
    }

    // เก็บยอดของแต่ละช่วงที่เป็นบวก ข้ามช่วงแรกที่ lag = 0
    const peaks = [];
    let lag = 1;
    while (lag < maxLag && nsdf[lag] > 0) lag++;
    while (lag < maxLag) {
      while (lag < maxLag && nsdf[lag] <= 0) lag++;
      let best = lag;
      while (lag < maxLag && nsdf[lag] > 0) {
        if (nsdf[lag] > nsdf[best]) best = lag;
        lag++;
      }
      if (best < maxLag && nsdf[best] > 0) peaks.push(best);
    }
    if (!peaks.length) return null;

    const top = Math.max(...peaks.map((p) => nsdf[p]));
    const p = peaks.find((q) => nsdf[q] >= PEAK_RATIO * top);
    const a = nsdf[p - 1];
    const b = nsdf[p];
    const c = nsdf[p + 1];
    const bend = a - 2 * b + c;
    const hz = sampleRate / (p + (bend ? (a - c) / (2 * bend) : 0));
    return hz >= minHz && hz <= maxHz ? { hz, clarity: b } : null;
  };

  MHD.level = (x) => {
    let sum = 0;
    for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
    return Math.sqrt(sum / x.length);
  };

  // ความยาวแถบความดัง 0-1 คิดเป็นเดซิเบลให้ใกล้กับที่หูได้ยิน: -60 dB = 0, -10 dB = 1
  MHD.loudness = (level) => Math.min(1, Math.max(0, (20 * Math.log10(level) + 60) / 50));

  MHD.semitones = (hz, base) => 12 * Math.log2(hz / base);

  MHD.median = (list) => {
    const s = [...list].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // ชื่อโน้ตสากล เช่น 440 Hz = A4
  MHD.noteName = (hz) => {
    const midi = Math.round(69 + 12 * Math.log2(hz / 440));
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  };

  // รับเสียงทีละเฟรม คืนค่าความสูงที่กรองแล้ว: ตัดเสียงเบา เสียงไม่ชัด และค่าที่กระโดดชั่วขณะ
  MHD.createTracker = ({ threshold = MHD.CONFIG.minLevel, base = null } = {}) => {
    const KEEP = 5;
    const MAX_GAP = 3;
    let recent = [];
    let gap = 0;
    const tracker = {
      threshold,
      base,
      reset() {
        recent = [];
        gap = 0;
      },
      push(samples, sampleRate) {
        const level = MHD.level(samples);
        let hit = level >= tracker.threshold ? MHD.detectPitch(samples, sampleRate) : null;
        if (hit && hit.clarity < MHD.CONFIG.clarity) hit = null;
        if (hit && tracker.base) {
          const st = MHD.semitones(hit.hz, tracker.base);
          if (st < -12 || st > 32) hit = null;
        }
        if (hit) {
          gap = 0;
          recent.push(hit.hz);
          if (recent.length > KEEP) recent.shift();
        } else if (++gap >= MAX_GAP) {
          recent = [];
        }
        const hz = recent.length >= 2 ? MHD.median(recent) : null;
        return { level, hz, semis: hz && tracker.base ? MHD.semitones(hz, tracker.base) : null };
      },
    };
    return tracker;
  };
})();
