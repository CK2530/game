// ลีดเดอร์บอร์ดของเครื่องนี้: 1 ชื่อ 1 แถว เก็บคะแนนที่ดีที่สุด
(() => {
  const MHD = (globalThis.MHD ??= {});
  const KEY = 'mahudee.board.v1';
  const MAX_ROWS = 300;
  const NAME_LENGTH = 14;

  const letters = (text) =>
    globalThis.Intl?.Segmenter
      ? Array.from(new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(text), (g) => g.segment)
      : Array.from(text);

  MHD.cleanName = (raw) => {
    const text = String(raw ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
    return letters(text).slice(0, NAME_LENGTH).join('').trim();
  };

  const same = (a, b) => a.toLocaleLowerCase('th') === b.toLocaleLowerCase('th');
  const order = (a, b) => b.score - a.score || a.at - b.at;
  const valid = (r) => r && typeof r.name === 'string' && r.name && Number.isFinite(r.score) && Number.isFinite(r.at);

  MHD.createBoard = (storage) => {
    let memory = [];
    let saved = true;
    try {
      storage.setItem(KEY + '.probe', '1');
      storage.removeItem(KEY + '.probe');
    } catch {
      saved = false;
    }

    const read = () => {
      if (!saved) return memory;
      try {
        const rows = JSON.parse(storage.getItem(KEY) ?? '[]');
        return Array.isArray(rows) ? rows.filter(valid).sort(order) : [];
      } catch {
        return memory;
      }
    };
    const write = (rows) => {
      memory = [...rows].sort(order).slice(0, MAX_ROWS);
      try {
        storage.setItem(KEY, JSON.stringify(memory));
        saved = true;
      } catch {
        saved = false; // เครื่องไม่ยอมให้บันทึก ใช้ต่อได้จนกว่าจะปิดหน้า
      }
    };

    return {
      list: read,
      // false = คะแนนจะหายเมื่อปิดหน้า
      get persistent() {
        return saved;
      },
      add(entry) {
        const rows = read();
        const old = rows.find((r) => same(r.name, entry.name));
        const improved = !old || entry.score > old.score;
        const row = improved
          ? { ...entry, plays: (old?.plays ?? 0) + 1 }
          : { ...old, plays: (old.plays ?? 1) + 1 };
        const next = [...rows.filter((r) => r !== old), row].sort(order);
        write(next);
        return { rank: next.indexOf(row) + 1, of: next.length, improved, previous: old?.score ?? null };
      },
      remove(name) {
        write(read().filter((r) => !same(r.name, name)));
      },
      clear() {
        write([]);
      },
    };
  };
})();
