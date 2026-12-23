// โหลดสคริปต์เกมแบบเดียวกับที่ browser โหลด แล้วคืน namespace MHD
import '../src/js/config.js';
import '../src/js/pitch.js';
import '../src/js/tuner.js';
import '../src/js/round.js';
import '../src/js/board.js';

export const MHD = globalThis.MHD;

// เสียงสังเคราะห์คล้ายสระ "อา": harmonic ผ่าน formant มี jitter และเสียงรบกวน
export function voice(hz, { sampleRate = 48000, length = 2048, snr = 25, gain = 0.2, seed = 1 } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const formants = [[700, 110], [1200, 120], [2600, 160]];
  const count = Math.min(40, Math.floor(sampleRate / 2.2 / hz));
  const amps = Array.from({ length: count }, (_, h) => {
    const f = (h + 1) * hz;
    return (formants.reduce((g, [c, w]) => g + 1 / (1 + ((f - c) / w) ** 2), 0) + 0.03) / (h + 1);
  });
  const x = new Float32Array(length);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    phase += (2 * Math.PI * hz * (1 + 0.004 * rnd())) / sampleRate;
    for (let h = 0; h < count; h++) x[i] += amps[h] * Math.sin((h + 1) * phase);
  }
  const power = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / length);
  const noise = (Math.sqrt(3) / 10 ** (snr / 20));
  for (let i = 0; i < length; i++) x[i] = gain * (x[i] / power + noise * rnd());
  return x;
}

export function noise(length = 2048, gain = 0.2, seed = 7) {
  let s = seed;
  return Float32Array.from({ length }, () => gain * (((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1));
}
