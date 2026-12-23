// รวม src/ เป็นไฟล์ HTML ไฟล์เดียวที่เปิดเล่นได้โดยไม่ต้องมีเน็ต
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = new URL('../src/', import.meta.url);
const out = new URL('../dist/ma-hu-dee.html', import.meta.url);
const read = (path) => readFileSync(new URL(path, src), 'utf8');

const css = read('game.css').replace(/url\((fonts\/[\w.-]+\.woff2)\)/g, (_, path) =>
  `url(data:font/woff2;base64,${readFileSync(new URL(path, src)).toString('base64')})`);

// สัญญาอนุญาต OFL ข้อ 2: ฟอนต์ที่ฝังไปต้องมีชื่อเจ้าของลิขสิทธิ์และตัวสัญญาติดไปด้วย
const fonts = ['Pattaya', 'Mitr', 'Prompt'].map((name) => {
  const [first, ...rest] = read(`fonts/LICENSE-${name}.txt`).split('\n');
  return { name, owner: first.split(/ \S+\.ttf: /)[0], terms: rest.join('\n').trim() };
});
const licence = `<!--\n${fonts.map((f) => `${f.name}: ${f.owner}`).join('\n')}\n\n${[...new Set(fonts.map((f) => f.terms))].join('\n\n')}\n-->`;

const html = read('index.html')
  .replace(/<!doctype html>/i, (doctype) => `${doctype}\n${licence}`)
  .replace(/<link rel="stylesheet" href="game\.css">/, () => `<style>\n${css}</style>`)
  .replace(/<script src="(js\/[\w-]+\.js)"><\/script>/g, (_, path) => {
    const code = read(path);
    if (/<\/script/i.test(code)) throw new Error(`${path} มีข้อความ </script ซึ่งจะตัดไฟล์รวมขาด`);
    return `<script>\n${code}</script>`;
  });

const leftover = html.match(/(?:src|href)="(?!data:)[^"#]+"|url\((?!data:|#)[^)]+\)/);
if (leftover) throw new Error(`ยังมีไฟล์ภายนอกที่ไม่ได้รวม: ${leftover[0]}`);

mkdirSync(new URL('.', out), { recursive: true });
writeFileSync(out, html);
console.log(`${fileURLToPath(out)} (${Math.round(Buffer.byteLength(html) / 1024)} KB)`);
