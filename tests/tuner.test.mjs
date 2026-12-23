import assert from 'node:assert/strict';
import test from 'node:test';
import { MHD, noise, voice } from './load.mjs';

const RATE = 48000;
const DT = 1 / 60;
const quietRoom = (i) => noise(2048, 0.0008, i + 1);
const fresh = () => {
  const tracker = MHD.createTracker();
  return { tracker, tuner: MHD.createTuner(tracker) };
};
// ป้อนเสียงเป็นเวลา seconds วินาที หรือจนตั้งเสียงเสร็จ
const feed = (tuner, seconds, make) => {
  for (let i = 0; i < seconds / DT && tuner.state.step !== 'ready'; i++) tuner.push(DT, make(i), RATE);
};

for (const hz of [95, 180, 260]) {
  test(`หาเสียงปกติที่ ${hz} Hz ได้ตรง`, () => {
    const { tracker, tuner } = fresh();
    feed(tuner, 1.1, quietRoom);
    assert.equal(tuner.state.step, 'voice');
    feed(tuner, 2, (i) => voice(hz, { seed: i + 1 }));
    assert.equal(tuner.state.step, 'ready');
    assert.ok(Math.abs(MHD.semitones(tuner.state.base, hz)) < 0.3, `ได้ ${tuner.state.base}`);
    assert.equal(tracker.base, tuner.state.base);
  });
}

test('เสียงต่ำหรือสูงเกินช่วง ใช้ขอบของช่วงแทน เพื่อให้ทุกระดับยังทำได้จริง', () => {
  const low = fresh().tuner;
  feed(low, 1.1, quietRoom);
  feed(low, 2, (i) => voice(70, { seed: i + 1 }));
  assert.equal(low.state.base, MHD.CONFIG.baseMin);
  const high = fresh().tuner;
  feed(high, 1.1, quietRoom);
  feed(high, 2, (i) => voice(520, { seed: i + 1 }));
  assert.equal(high.state.base, MHD.CONFIG.baseMax);

  // ขอบล่างของระดับต่ำต้องอยู่ในช่วงที่จับเสียงได้
  const { lo, hi } = MHD.TIERS[0];
  const reach = (st) => MHD.CONFIG.baseMin * 2 ** (st / 12);
  assert.ok(reach(hi) > MHD.CONFIG.minHz);
  assert.ok(reach((lo + hi) / 2) >= MHD.CONFIG.minHz - 1);
  assert.ok(MHD.CONFIG.baseMax * 2 ** (MHD.TIERS[4].lo / 12) < MHD.CONFIG.maxHz);
});

test('เงียบอย่างเดียวไม่ผ่าน และบอกให้เปล่งเสียง', () => {
  const { tuner } = fresh();
  feed(tuner, 8, quietRoom);
  assert.equal(tuner.state.step, 'voice');
  assert.equal(tuner.state.hint, 'speak');
});

test('รอบตัวเสียงดัง บอกให้จ่อไมค์ และยังตั้งเสียงได้เมื่อพูดดังพอ', () => {
  const { tuner, tracker } = fresh();
  feed(tuner, 7, (i) => noise(2048, 0.08, i + 1));
  assert.equal(tuner.state.hint, 'noisy');
  feed(tuner, 2, (i) => voice(150, { gain: 0.25, snr: 14, seed: i + 1 }));
  assert.equal(tuner.state.step, 'ready');
  assert.ok(Math.abs(MHD.semitones(tuner.state.base, 150)) < 0.3);
  assert.ok(tracker.threshold < 0.25 * 0.5, 'เสียงต่ำที่เบากว่าครึ่งหนึ่งต้องยังผ่าน');
});

test('เสียงแกว่งไปมาไม่ผ่าน พอนิ่งแล้วผ่าน', () => {
  const { tuner } = fresh();
  feed(tuner, 1.1, quietRoom);
  feed(tuner, 3, (i) => voice(180 * 2 ** ((5 * Math.sin(i / 6)) / 12), { seed: i + 1 }));
  assert.equal(tuner.state.step, 'voice');
  assert.equal(tuner.state.hint, 'steady');
  feed(tuner, 2, (i) => voice(180, { seed: i + 1 }));
  assert.equal(tuner.state.step, 'ready');
});

test('เปล่งเสียงตอนวัดความเงียบ บอกให้เงียบก่อน แล้ววัดใหม่', () => {
  const { tuner } = fresh();
  feed(tuner, 2, (i) => voice(170, { gain: 0.1, seed: i + 1 }));
  assert.equal(tuner.state.step, 'quiet');
  assert.equal(tuner.state.hint, 'hush');
  feed(tuner, 1.1, quietRoom);
  assert.equal(tuner.state.step, 'voice');
  assert.equal(tuner.state.hint, null);
  feed(tuner, 2, (i) => voice(170, { gain: 0.1, seed: i + 1 }));
  assert.equal(tuner.state.step, 'ready');
});

test('ลากเสียงยาวไม่ยอมหยุดเกินเวลารอ เกณฑ์จะลดลงเองเมื่อได้พักหายใจ', () => {
  const { tuner } = fresh();
  feed(tuner, MHD.CONFIG.hushTime + 1.2, (i) => voice(170, { gain: 0.1, seed: i + 1 }));
  assert.equal(tuner.state.step, 'voice');
  feed(tuner, 0.6, quietRoom);
  feed(tuner, 2, (i) => voice(170, { gain: 0.1, seed: i + 1 }));
  assert.equal(tuner.state.step, 'ready');
});
