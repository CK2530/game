import test from 'node:test';
import assert from 'node:assert/strict';
import { MHD, voice, noise } from './load.mjs';

const cents = (a, b) => Math.abs(1200 * Math.log2(a / b));

test('จับเสียงคนตั้งแต่ทุ้มถึงแหลมได้แม่น ไม่ผิด octave', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const hz of [75, 90, 115, 150, 199, 250, 300, 400, 550, 700, 900, 1050]) {
      for (const snr of [25, 10]) {
        for (let seed = 1; seed <= 10; seed++) {
          const hit = MHD.detectPitch(voice(hz, { sampleRate, snr, seed: seed * 7919 }), sampleRate);
          assert.ok(hit, `${hz} Hz snr ${snr} ต้องจับได้`);
          assert.ok(cents(hit.hz, hz) < 25, `${hz} Hz snr ${snr} ได้ ${hit.hz}`);
        }
      }
    }
  }
});

test('ความเงียบและเสียงซ่าไม่นับเป็นเสียงคน', () => {
  assert.equal(MHD.detectPitch(new Float32Array(2048), 48000), null);
  const tracker = MHD.createTracker({ base: 200 });
  for (let i = 0; i < 30; i++) assert.equal(tracker.push(noise(2048, 0.2, i + 3), 48000).semis, null);
});

test('เสียงเบากว่าเกณฑ์ถูกตัดทิ้ง', () => {
  const tracker = MHD.createTracker({ base: 200, threshold: 0.05 });
  for (let i = 0; i < 6; i++) assert.equal(tracker.push(voice(200, { gain: 0.02 }), 48000).semis, null);
  let out;
  for (let i = 0; i < 6; i++) out = tracker.push(voice(200, { gain: 0.2 }), 48000);
  assert.ok(Math.abs(out.semis) < 0.3);
});

test('ค่าที่กระโดดเฟรมเดียวไม่ทำให้ลูกตุ้มกระโดด', () => {
  const tracker = MHD.createTracker({ base: 200 });
  for (let i = 0; i < 5; i++) tracker.push(voice(200), 48000);
  const spike = tracker.push(voice(800), 48000);
  assert.ok(Math.abs(spike.semis) < 0.3);
});

test('หยุดเปล่งเสียงแล้วค่าหายภายใน 3 เฟรม', () => {
  const tracker = MHD.createTracker({ base: 200 });
  for (let i = 0; i < 5; i++) tracker.push(voice(200), 48000);
  const quiet = new Float32Array(2048);
  tracker.push(quiet, 48000);
  tracker.push(quiet, 48000);
  assert.equal(tracker.push(quiet, 48000).semis, null);
});

test('แถบความดัง: เงียบสนิทได้ 0 เสียงจ่อไมค์ได้เต็ม และเกณฑ์เสียงเบาสุดยังมองเห็น', () => {
  assert.equal(MHD.loudness(0), 0);
  assert.equal(MHD.loudness(0.001), 0);
  assert.equal(MHD.loudness(1), 1);
  assert.ok(Math.abs(MHD.loudness(0.1) - 0.8) < 1e-9);
  const gate = MHD.loudness(MHD.CONFIG.minLevel);
  assert.ok(gate > 0.1 && gate < 0.3, `ขีดอยู่ที่ ${gate}`);
});

test('แปลง semitone และชื่อโน้ต', () => {
  assert.equal(MHD.semitones(400, 200), 12);
  assert.equal(MHD.noteName(440), 'A4');
  assert.equal(MHD.noteName(261.63), 'C4');
});
