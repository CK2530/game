// เสียงเอฟเฟกต์สังเคราะห์ในเครื่อง ทุกเสียงระหว่างเล่นสั้นกว่า 1 วินาที
// และเล่นเฉพาะตอนที่เกมไม่ฟังไมค์ จึงไม่ย้อนเข้าไปกวนการจับเสียง
(() => {
  const MHD = (globalThis.MHD ??= {});
  const note = (midi) => 440 * 2 ** ((midi - 69) / 12);

  MHD.createSfx = () => {
    let on = true;
    let master = null;
    let hiss = null;

    const setup = () => {
      const audio = MHD.audio();
      if (!audio) return null;
      if (!master) {
        // ตัดยอดแบบนุ่ม เสียงซ้อนกันหลายชั้นจึงไม่แตก
        const curve = Float32Array.from({ length: 1025 }, (_, i) => 0.9 * Math.tanh(2 * (i / 512 - 1)));
        master = new GainNode(audio, { gain: 0.5 });
        master.connect(new WaveShaperNode(audio, { curve })).connect(audio.destination);
        hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
        const data = hiss.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      return audio;
    };

    // เสียงขึ้นเร็วแล้วค่อยหาย
    const envelope = (audio, at, length, peak, attack = 0.008) => {
      const gain = new GainNode(audio, { gain: 0 });
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(peak, at + attack);
      gain.gain.exponentialRampToValueAtTime(0.0008, at + length);
      return gain;
    };
    const tone = (audio, at, { hz, to, length = 0.3, peak = 0.3, type = 'triangle', attack, through }) => {
      const osc = new OscillatorNode(audio, { type, frequency: hz });
      if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
      osc.frequency.setValueAtTime(hz, at);
      const gain = envelope(audio, at, length, peak, attack);
      osc.connect(gain).connect(through ?? master);
      osc.start(at);
      osc.stop(at + length + 0.02);
    };
    const wind = (audio, at, { from, to, length = 0.3, peak = 0.3, q = 1.2, type = 'bandpass', attack }) => {
      const source = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true });
      const filter = new BiquadFilterNode(audio, { type, frequency: from, Q: q });
      filter.frequency.setValueAtTime(from, at);
      filter.frequency.exponentialRampToValueAtTime(to, at + length);
      source.connect(filter).connect(envelope(audio, at, length, peak, attack)).connect(master);
      source.start(at, Math.random() * 0.5);
      source.stop(at + length + 0.02);
    };

    const woof = (audio, at, size = 1) => {
      const throat = new BiquadFilterNode(audio, { type: 'bandpass', frequency: 820 * size, Q: 1.1 });
      throat.connect(master);
      tone(audio, at, { hz: 520 * size, to: 170 * size, length: 0.15, peak: 1.5, type: 'sawtooth', through: throat });
      tone(audio, at, { hz: 260 * size, to: 120 * size, length: 0.16, peak: 0.35, type: 'sine' });
      wind(audio, at, { from: 1500 * size, to: 600 * size, length: 0.09, peak: 0.35 });
    };
    const bell = (audio, at) => {
      [[1, 0.3], [2.01, 0.2], [2.74, 0.16], [4.1, 0.1], [5.43, 0.07]].forEach(([k, peak], i) =>
        tone(audio, at, { hz: 880 * k, length: 0.95 - i * 0.13, peak, type: 'sine', attack: 0.002 }));
    };
    // กลองรำวง: ป๊ะ กับ โท่น
    const pa = (audio, at) => {
      wind(audio, at, { from: 2400, to: 1300, length: 0.07, peak: 0.7, q: 0.8, attack: 0.002 });
      tone(audio, at, { hz: 420, to: 300, length: 0.07, peak: 0.3 });
    };
    const thon = (audio, at) => tone(audio, at, { hz: 210, to: 105, length: 0.24, peak: 0.9, type: 'sine', attack: 0.003 });

    const SOUNDS = {
      count: (a, t) => tone(a, t, { hz: note(76), length: 0.16, peak: 0.4 }),
      go: (a, t) => [76, 83, 88].forEach((n, i) => tone(a, t + i * 0.015, { hz: note(n), length: 0.3, peak: 0.25 })),
      tuned: (a, t) => [72, 79, 84].forEach((n, i) => tone(a, t + i * 0.09, { hz: note(n), length: 0.28, peak: 0.28 })),
      miss: (a, t) => [[63, 0], [62, 0.2], [58, 0.4]].forEach(([n, at], i) => tone(a, t + at, { hz: note(n), to: note(n - (i === 2 ? 4 : 0.5)), length: i === 2 ? 0.42 : 0.2, peak: 0.34, type: 'sawtooth' })),
      launch: (a, t) => {
        wind(a, t, { from: 180, to: 2600, length: 1.5, peak: 0.9, q: 0.7, attack: 0.5 });
        tone(a, t, { hz: 90, to: 520, length: 1.4, peak: 0.22, type: 'sawtooth', attack: 0.4 });
      },
      fanfare: (a, t) => {
        [[67, 0, 0.14], [67, 0.15, 0.14], [67, 0.3, 0.14], [72, 0.45, 0.32], [76, 0.7, 0.3], [79, 0.95, 0.9]].forEach(([n, at, length]) => {
          tone(a, t + at, { hz: note(n), length: length + 0.1, peak: 0.2, type: 'sawtooth' });
          tone(a, t + at, { hz: note(n - 12), length: length + 0.1, peak: 0.22 });
        });
        [0, 0.45, 0.95].forEach((at) => thon(a, t + at));
        bell(a, t + 0.95);
      },
      // ท่าสำเร็จ: เห่า 2 ที กับเสียงไล่ขึ้นตามระดับ ระดับสูงสุดได้ตีระฆัง
      trick: (a, t, { tier, perfect, id }) => {
        const root = 65 + tier * 3;
        (perfect ? [0, 4, 7, 12] : [0, 4, 7]).forEach((n, i) => tone(a, t + i * 0.065, { hz: note(root + n), length: 0.3, peak: 0.26 }));
        if (id === 'dance') [pa, thon, pa, thon, thon].forEach((hit, i) => hit(a, t + 0.12 + i * 0.15));
        else {
          woof(a, t + 0.3, 1);
          woof(a, t + 0.5, 1.08);
        }
        if (id === 'hoop' || id === 'backflip') wind(a, t + 0.1, { from: 500, to: 2600, length: 0.4, peak: 0.4, attack: 0.15 });
        if (tier === 5) bell(a, t);
      },
    };

    return {
      get on() {
        return on;
      },
      set on(value) {
        on = value;
      },
      play(name, options) {
        if (!on) return;
        const audio = setup();
        if (audio) SOUNDS[name](audio, audio.currentTime + 0.01, options);
      },
    };
  };
})();
