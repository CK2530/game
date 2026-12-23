import test from 'node:test';
import assert from 'node:assert/strict';
import { MHD } from './load.mjs';

const store = () => {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
};
const row = (name, score, at = 1) => ({ name, score, at });

test('เรียงคะแนนมากไปน้อย คะแนนเท่ากันคนที่ทำได้ก่อนอยู่บน', () => {
  const board = MHD.createBoard(store());
  board.add(row('ก้อย', 300, 1));
  board.add(row('บอล', 900, 2));
  assert.deepEqual(board.add(row('เจน', 900, 3)), { rank: 2, of: 3, improved: true, previous: null });
  assert.deepEqual(board.list().map((r) => r.name), ['บอล', 'เจน', 'ก้อย']);
});

test('ชื่อเดิมเก็บคะแนนที่ดีที่สุด ไม่สนตัวพิมพ์', () => {
  const board = MHD.createBoard(store());
  board.add(row('Bank', 500));
  assert.deepEqual(board.add(row('bank', 200)), { rank: 1, of: 1, improved: false, previous: 500 });
  assert.equal(board.list()[0].score, 500);
  assert.equal(board.add(row('BANK', 700)).improved, true);
  assert.equal(board.list().length, 1);
  assert.equal(board.list()[0].plays, 3);
});

test('คะแนนอยู่ต่อเมื่อเปิดหน้าใหม่ ลบทีละชื่อและล้างกระดานได้', () => {
  const s = store();
  const board = MHD.createBoard(s);
  board.add(row('ก', 1));
  board.add(row('ข', 2));
  assert.equal(MHD.createBoard(s).list().length, 2);
  board.remove('ข');
  assert.deepEqual(MHD.createBoard(s).list().map((r) => r.name), ['ก']);
  board.clear();
  assert.equal(MHD.createBoard(s).list().length, 0);
});

test('ข้อมูลเสียหายหรือบันทึกไม่ได้ เกมยังเล่นต่อได้', () => {
  const broken = store();
  broken.setItem('mahudee.board.v1', '{oops');
  assert.deepEqual(MHD.createBoard(broken).list(), []);
  broken.setItem('mahudee.board.v1', JSON.stringify([{ name: 'ดี', score: 5, at: 1 }, { name: 7 }, null]));
  assert.equal(MHD.createBoard(broken).list().length, 1);

  const blocked = MHD.createBoard(null);
  assert.equal(blocked.persistent, false);
  blocked.add(row('ก', 10));
  assert.equal(blocked.list().length, 1);
});

test('ชื่อ: ตัดช่องว่าง อักขระควบคุม และนับสระ/วรรณยุกต์ไทยรวมกับพยัญชนะ', () => {
  assert.equal(MHD.cleanName('  น้อง\u0000  หมา \n'), 'น้อง หมา');
  assert.equal(MHD.cleanName('   '), '');
  const long = MHD.cleanName('ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้ก้');
  assert.equal(long, 'ก้'.repeat(14));
});
