// เล่นจริงใน Chromium จากไฟล์ dist/ma-hu-dee.html โดยใช้ไมค์จำลองที่คุมความถี่ได้ (ต้องมี playwright ในเครื่อง)
// npm run e2e            ย่อช่วงคำสั่งเหลือ 26 วินาที เสร็จในราว 50 วินาที
// npm run e2e -- --full  เล่นเต็มเวลาจริง ราว 80 วินาที
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const GAME = pathToFileURL(path.join(__dirname, '../dist/ma-hu-dee.html')).href;
const FULL = process.argv.includes('--full');

// ไมค์จำลอง: คลื่นฟันเลื่อยที่ร้องตามคำสั่งบนจอ คลาดจากกลางเป้าไป offset semitone
function fakeMic({ base = 170, offset = 0, reject = null } = {}) {
  let osc;
  let gain;
  window.micReject = reject;
  navigator.mediaDevices.getUserMedia = async () => {
    if (window.micReject) throw new DOMException('test', window.micReject);
    const audio = new AudioContext();
    osc = new OscillatorNode(audio, { type: 'sawtooth', frequency: base });
    gain = new GainNode(audio, { gain: 0 });
    const out = audio.createMediaStreamDestination();
    osc.connect(gain).connect(out);
    osc.start();
    await audio.resume();
    window.micTrack = out.stream.getAudioTracks()[0];
    return out.stream;
  };
  const sing = (semis) => {
    if (!gain) return;
    gain.gain.value = semis == null ? 0 : 0.2;
    if (semis != null) osc.frequency.value = base * 2 ** (semis / 12);
  };
  setInterval(() => {
    const game = document.getElementById('game');
    if (!game) return;
    const { screen, step, phase } = game.dataset;
    const tier = window.MHD?.TIERS[Number(document.getElementById('sign').dataset.tier) - 1];
    if (screen === 'tune' && step === 'voice') sing(0);
    else if (screen === 'play' && phase === 'command' && tier) sing((tier.lo + tier.hi) / 2 + (typeof offset === 'number' ? offset : offset[tier.id]));
    else if (screen === 'play' && phase === 'show') sing(12);
    else sing(null);
  }, 15);
}

const open = async (browser, mic, before) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(fakeMic, mic);
  if (before) await page.addInitScript(before);
  await page.goto(GAME);
  return { page, errors };
};
const at = (page, selector, timeout = 15000) => page.waitForSelector(`#game${selector}`, { state: 'attached', timeout });
const join = async (page, name) => {
  await page.fill('#name', name);
  await page.click('#join button');
};
const play = async (page, name) => {
  if (!FULL) await page.evaluate(() => (MHD.CONFIG.commandTime = 26));
  await join(page, name);
  await at(page, '[data-step=free]');
  await page.click('#act-main');
  await at(page, '[data-screen=play]');
};
const toNumber = (text) => Number(text.replace(/[^\d]/g, ''));
const rows = (page) => page.$$eval('#board-rows li', (list) => list.map((li) => [li.querySelector('b').textContent, Number(li.querySelector('span').textContent.replace(/,/g, ''))]));

const CASES = {
  'เข้าเป้าทุกครั้ง: ได้คะแนน ขึ้นกระดาน และยังอยู่หลังโหลดหน้าใหม่': async (browser) => {
    const { page, errors } = await open(browser, { base: 170 });
    await play(page, '  น้องฟ้า  ');
    await at(page, '[data-screen=result]', 90000);
    const stats = await page.$$eval('#result-stats dd', (list) => list.map((d) => d.textContent));
    const tricks = toNumber(stats[0]);
    assert.ok(tricks >= (FULL ? 24 : 12), `ทำท่าได้ ${tricks}`);
    assert.equal(stats[0], stats[1], 'เสียงนิ่งต้องได้นิ่งเป๊ะทุกท่า');
    assert.equal(stats[0], stats[2], 'ต้องต่อเนื่องทุกท่า');
    const commands = await page.evaluate((n) => MHD.SEQUENCE.slice(0, n).reduce((sum, tier, i) => sum + MHD.TIERS[tier - 1].points * Math.min(MHD.CONFIG.comboMax, 1 + MHD.CONFIG.comboStep * i), 0), tricks);
    assert.match(await page.textContent('#result-rank'), /อันดับ 1 จาก 1 คน/);
    const [[name, score]] = await rows(page);
    assert.equal(name, 'น้องฟ้า');
    assert.equal(score, Math.round(commands) + toNumber(stats[3]), 'คะแนนรวม = คำสั่ง + ช่วงโชว์');
    assert.ok(Math.abs(toNumber(stats[3]) - 1800) < 100, `ช่วงโชว์ 12 semitone x 10 วินาที ได้ ${stats[3]}`);
    await page.waitForFunction((want) => Number(document.getElementById('result-score').textContent.replace(/,/g, '')) === want, score);
    await page.reload();
    assert.deepEqual(await rows(page), [[name, score]]);
    assert.equal(await page.inputValue('#name'), '', 'เล่นจบแล้วชื่อเดิมต้องไม่ค้าง');
    assert.deepEqual(errors, []);
  },

  'ร้องผิดระดับ: ช่วงคำสั่งไม่ได้คะแนน ได้เฉพาะช่วงโชว์': async (browser) => {
    // ระดับ 1-3 ร้องสูงไป ระดับ 4-5 ร้องต่ำไป
    const { page, errors } = await open(browser, { base: 200, offset: [0, 9, 9, 9, -9, -9] });
    await play(page, 'ก้อง');
    await at(page, '[data-phase=command]');
    await page.waitForFunction(() => document.getElementById('sign-hint').textContent === 'ต่ำลงหน่อย', null, { timeout: 3000 });
    await at(page, '[data-phase=intro]', 90000);
    assert.equal(await page.textContent('#hud-score'), '0');
    await at(page, '[data-screen=result]', 20000);
    const stats = await page.$$eval('#result-stats dd', (list) => list.map((d) => d.textContent));
    assert.equal(stats[0], '0 ท่า');
    const [[, score]] = await rows(page);
    assert.equal(score, toNumber(stats[3]));
    assert.ok(score > 1000 && score < 2000, `ช่วงโชว์ ${score}`);
    assert.deepEqual(errors, []);
  },

  'ไม่ให้สิทธิ์ไมค์: บอกวิธีแก้ ลองใหม่ได้ และชื่อไม่หายเมื่อหน้าโหลดใหม่': async (browser) => {
    const { page, errors } = await open(browser, { reject: 'NotAllowedError' });
    await page.click('#join button');
    assert.equal(await page.textContent('#name-error'), 'ใส่ชื่อก่อนขึ้นเวที');
    await join(page, 'มะลิ');
    await at(page, '[data-step=error]');
    assert.equal(await page.textContent('#sign-big'), 'ยังใช้ไมค์ไม่ได้');
    await page.reload();
    assert.equal(await page.inputValue('#name'), 'มะลิ');

    await page.evaluate(() => (window.micReject = 'NotFoundError'));
    await page.click('#join button');
    await at(page, '[data-step=error]');
    assert.equal(await page.textContent('#sign-big'), 'ไม่พบไมโครโฟน');
    await page.evaluate(() => (window.micReject = null));
    await page.click('#act-main');
    await at(page, '[data-step=free]');
    assert.deepEqual(errors, []);
  },

  'ไมค์หลุดกลางเกมและเลิกเล่นกลางคัน: ไม่บันทึกคะแนน เกมเล่นต่อได้': async (browser) => {
    const { page, errors } = await open(browser, { base: 120 });
    await play(page, 'ลุงหมาย');
    await page.waitForFunction(() => document.getElementById('hud-score').textContent !== '0');
    await page.evaluate(() => window.micTrack.dispatchEvent(new Event('ended')));
    await at(page, '[data-step=error]');
    assert.equal(await page.textContent('#sign-big'), 'ไมค์หลุด');
    await page.click('#act-main');
    await at(page, '[data-step=free]');
    await page.click('#act-main');
    await at(page, '[data-screen=play]');

    await page.click('#quit');
    const frozen = await page.textContent('#hud-time');
    await page.waitForTimeout(1600);
    assert.equal(await page.textContent('#hud-time'), frozen, 'เวลาต้องหยุดระหว่างถามยืนยัน');
    await page.click('#confirm-no');
    await at(page, '[data-screen=play]');
    await page.click('#quit');
    await page.click('#confirm-yes');
    await at(page, '[data-screen=home]');
    assert.deepEqual(await rows(page), []);
    assert.deepEqual(errors, []);
  },

  'จัดการกระดาน: ลบทีละคน ล้างทั้งหมด และถามยืนยันก่อน': async (browser) => {
    const { page, errors } = await open(browser);
    await page.evaluate(() => {
      localStorage.setItem('mahudee.board.v1', JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ name: `คนที่ ${i + 1}`, score: 1200 - i * 100, at: i }))));
    });
    await page.reload();
    assert.equal((await rows(page)).length, 10);
    await page.click('#open-settings');
    const count = () => page.locator('#manage-rows li').count();
    assert.equal(await count(), 12);
    await page.click('#manage-rows li:first-child button');
    await page.click('#confirm-no');
    assert.equal(await count(), 12);
    await page.click('#manage-rows li:first-child button');
    await page.click('#confirm-yes');
    await page.waitForFunction(() => document.querySelectorAll('#manage-rows li').length === 11);
    assert.equal((await rows(page))[0][0], 'คนที่ 2');
    await page.click('#clear-board');
    await page.click('#confirm-yes');
    await page.waitForFunction(() => document.querySelectorAll('#manage-rows li').length === 0);
    await page.click('#close-settings');
    await page.click('#toggle-sound');
    await page.reload();
    assert.deepEqual(await rows(page), []);
    assert.equal(await page.getAttribute('#toggle-sound', 'aria-pressed'), 'false');
    assert.deepEqual(errors, []);
  },

  'browser ไม่ยอมให้บันทึก: เปิดเกมได้และเตือนว่าคะแนนจะหาย': async (browser) => {
    const { page, errors } = await open(browser, {}, () => {
      Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
    });
    assert.ok(await page.isVisible('#board-note'));
    await join(page, 'โอ๊ต');
    await at(page, '[data-step=free]');
    assert.deepEqual(errors, []);
  },
};

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const results = await Promise.all(Object.entries(CASES).map(async ([name, run]) => {
    try {
      await run(browser);
      return [name, null];
    } catch (error) {
      return [name, error];
    }
  }));
  await browser.close();
  for (const [name, error] of results) console.log(error ? `ไม่ผ่าน  ${name}\n${error.stack}` : `ผ่าน     ${name}`);
  process.exit(results.some(([, error]) => error) ? 1 : 0);
})();
