import test from 'node:test';
import assert from 'node:assert/strict';
import { MHD } from './load.mjs';

const C = MHD.CONFIG;
const DT = 1 / 60;
const center = (tier) => (tier.lo + tier.hi) / 2;

// เล่นจบตาด้วยผู้เล่นจำลอง sing(state, เวลาที่รอในคำสั่งนี้) คืน semitone หรือ null
function play(sing, { rng = () => 0.3, dt = DT } = {}) {
  const round = MHD.createRound({ rng });
  const log = [];
  let time = 0;
  while (round.state.phase !== 'done' && time < 120) {
    log.push(...round.tick(dt, round.listening ? sing(round.state) : 9));
    time += dt;
  }
  return { round, log, time };
}

test('ระดับเสียงต่อกันสนิท และทุกระดับมีท่าอย่างน้อย 2 ท่า', () => {
  MHD.TIERS.forEach((t, i) => {
    assert.ok(t.hi > t.lo);
    if (i) {
      assert.equal(t.lo, MHD.TIERS[i - 1].hi);
      assert.ok(t.points > MHD.TIERS[i - 1].points);
    }
    assert.ok(MHD.TRICKS.filter((k) => k.tier === t.id).length >= 2);
  });
  MHD.SEQUENCE.forEach((t, i) => assert.notEqual(t, MHD.SEQUENCE[i - 1]));
});

test('ค้างเสียงในเป้าครบเวลาแล้วได้คะแนนเต็มของระดับนั้น', () => {
  const round = MHD.createRound();
  const { tier } = round.state.cmd;
  let events = [];
  for (let t = 0; t < C.hold + 2 * DT && !events.length; t += DT) events = round.tick(DT, center(tier));
  assert.equal(events[0].type, 'trick');
  assert.equal(events[0].gained, tier.points);
  assert.equal(events[0].grade, 'perfect');
  assert.equal(round.listening, false);
});

test('เสียงนอกเป้าไม่ผ่าน บอกทิศให้แก้ และครบ 5 วินาทีน้องหมางง คอมโบหาย', () => {
  const round = MHD.createRound();
  const { tier } = round.state.cmd;
  round.state.combo = 4;
  round.tick(DT, tier.lo - 1);
  assert.equal(round.state.hint, 'low');
  round.tick(DT, tier.hi + 1);
  assert.equal(round.state.hint, 'high');
  round.tick(DT, null);
  assert.equal(round.state.hint, 'silent');
  let events = [];
  for (let t = 0; t < C.giveUp + 0.1 && !events.length; t += DT) events = round.tick(DT, tier.hi + 1);
  assert.equal(events[0].type, 'miss');
  assert.equal(round.state.combo, 0);
  assert.equal(round.state.score, 0);
});

test('เสียงหลุดเป้าชั่วครู่ แถบลดลงแต่ไม่เริ่มใหม่', () => {
  const round = MHD.createRound();
  const mid = center(round.state.cmd.tier);
  for (let i = 0; i < 20; i++) round.tick(DT, mid);
  const before = round.state.hold;
  round.tick(DT, null);
  assert.ok(round.state.hold < before && round.state.hold > 0);
});

test('เสียงแกว่งได้คะแนนน้อยกว่าเสียงนิ่ง แต่ไม่ต่ำกว่า 60%', () => {
  const score = (wobble) => {
    const round = MHD.createRound();
    const { tier } = round.state.cmd;
    for (let i = 0; ; i++) {
      const [e] = round.tick(DT, center(tier) + (i % 2 ? wobble : -wobble));
      if (e) return e.gained / tier.points;
    }
  };
  assert.equal(score(0.1), 1);
  assert.ok(score(1) < 1 && score(1) > 0.6);
  assert.ok(Math.abs(score(1.9) - 0.6) < 0.01);
});

test('คอมโบเพิ่มครั้งละ 0.1 และหยุดที่ 2 เท่า', () => {
  const { log } = play((s) => (s.phase === 'show' ? null : center(s.cmd.tier)));
  const m = log.filter((e) => e.type === 'trick').map((e) => e.multiplier);
  assert.equal(m[0], 1);
  assert.ok(Math.abs(m[5] - 1.5) < 1e-9);
  assert.equal(m[15], 2);
  assert.ok(Math.max(...m) <= 2);
});

test('ตาละ 60 วินาที ช่วงโชว์ 10 วินาทีเท่ากันทุกคน', () => {
  for (const sing of [() => null, (s) => center(s.cmd.tier)]) {
    const { log, time } = play(sing);
    assert.deepEqual(log.slice(-3).map((e) => e.type), ['intro', 'show', 'done']);
    const total = time - C.showIntro;
    assert.ok(total >= 59.9 && total <= 60 + C.trick + 0.2, `ใช้เวลา ${total}`);
  }
});

test('ช่วงโชว์: ยิ่งสูงยิ่งได้คะแนน ต่ำกว่าเสียงปกติหรือเงียบได้ 0', () => {
  const show = (st) => play((s) => (s.phase === 'show' ? st : null)).round.total;
  assert.equal(show(null), 0);
  assert.equal(show(-3), 0);
  assert.equal(show(12), 12 * C.showRate * C.showTime);
  assert.ok(show(18) > show(12));
  assert.equal(show(40), C.showCap * C.showRate * C.showTime);
});

test('ช่วงโชว์ถ่วงไม่เกินราว 1 ใน 4 ของคะแนนผู้เล่นเก่ง', () => {
  // ผู้เล่นเก่ง: ตั้งตัว 0.6 วินาทีแล้วเข้าเป้านิ่งทุกครั้ง และค้างเสียงสูงสุดตลอดช่วงโชว์
  const { round } = play((s) => (s.phase === 'show' ? C.showCap : s.waited < 0.6 ? null : center(s.cmd.tier)));
  const share = (C.showCap * C.showRate * C.showTime) / round.total;
  assert.ok(share < 0.27, `สัดส่วน ${share.toFixed(2)} จาก ${round.total}`);
});

test('ลำดับความยากเหมือนกันทุกตา และท่าไม่ซ้ำติดกันในระดับเดียวกัน', () => {
  const run = (rng) => play((s) => (s.phase === 'show' ? null : center(s.cmd.tier)), { rng }).log.filter((e) => e.type === 'trick').map((e) => e.cmd);
  const a = run(() => 0);
  const b = run(() => 0.99);
  assert.deepEqual(a.map((x) => x.tier.id), b.map((x) => x.tier.id));
  assert.equal(new Set(a.map((x) => x.trick.id)).size, 10);
  const last = {};
  for (const { trick } of a) {
    assert.notEqual(last[trick.tier], trick.id);
    last[trick.tier] = trick.id;
  }
});

test('เสียงสูงสุดนับเฉพาะที่ค้างได้จริง', () => {
  const round = MHD.createRound();
  const { tier } = round.state.cmd;
  round.tick(DT, 25);
  round.tick(DT, null);
  assert.equal(round.state.topSemis, null);
  for (let i = 0; i < 15; i++) round.tick(DT, tier.hi + 3);
  assert.ok(Math.abs(round.state.topSemis - (tier.hi + 3)) < 1e-9);
});

test('ผลไม่ขึ้นกับ frame rate', () => {
  const sing = (s) => (s.phase === 'show' ? 10 : s.waited < 0.6 ? null : center(s.cmd.tier));
  const a = play(sing, { dt: 1 / 60 }).round.total;
  const b = play(sing, { dt: 1 / 144 }).round.total;
  assert.ok(Math.abs(a - b) / a < 0.08, `${a} เทียบ ${b}`);
});
