// เล่นจริงใน Chromium จากไฟล์ dist/ma-hu-dee.html โดยใช้ไมค์จำลองที่คุมความถี่ได้ (ต้องมี playwright ในเครื่อง)
// npm run e2e            ย่อช่วงคำสั่งเหลือ 26 วินาที เสร็จในราว 50 วินาที
// npm run e2e -- --full  เล่นเต็มเวลาจริง ราว 80 วินาที
// npm run e2e -- มือถือ    รันเฉพาะกรณีที่ชื่อมีคำนี้
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const GAME = pathToFileURL(path.join(__dirname, '../dist/ma-hu-dee.html')).href;
const FULL = process.argv.includes('--full');
const ONLY = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? '';

const COMPUTER = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

// ไมค์จำลอง: คลื่นฟันเลื่อยที่ร้องตามคำสั่งบนจอ คลาดจากกลางเป้าไป offset semitone ช่วงลองเสียงร้องตาม window.hum
// skew = ช่องขวามาช้ากว่าช่องซ้ายกี่วินาที
function fakeMic({ base = 170, offset = 0, reject = null, skew = 0 } = {}) {
  let osc;
  let gain;
  window.micReject = reject;
  navigator.mediaDevices.getUserMedia = async () => {
    if (window.micReject) throw new DOMException('test', window.micReject);
    if (window.sleepy) await MHD.audio().suspend(); // มือถือบางเครื่องพักระบบเสียงหลังกล่องถามสิทธิ์
    const audio = Object.assign(new AudioContext(), { fake: true });
    osc = new OscillatorNode(audio, { type: 'sawtooth', frequency: base });
    gain = new GainNode(audio, { gain: 0 });
    const out = audio.createMediaStreamDestination();
    const sides = new ChannelMergerNode(audio, { numberOfInputs: 2 });
    osc.connect(gain).connect(sides, 0, 0);
    gain.connect(new DelayNode(audio, { delayTime: skew })).connect(sides, 0, 1);
    sides.connect(out);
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
    else if (screen === 'tune' && step === 'free') sing(window.hum);
    else if (screen === 'play' && phase === 'command' && tier) sing((tier.lo + tier.hi) / 2 + (typeof offset === 'number' ? offset : offset[tier.id]));
    else if (screen === 'play' && phase === 'show') sing(12);
    else sing(null);
  }, 15);
}

const open = async (browser, mic, before, device = COMPUTER) => {
  const context = await browser.newContext(device);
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
  await page.click('#join button[type=submit]');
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
    await page.click('#join button[type=submit]');
    assert.equal(await page.textContent('#name-error'), 'ใส่ชื่อก่อนขึ้นเวที');
    await join(page, 'มะลิ');
    await at(page, '[data-step=error]');
    assert.equal(await page.textContent('#sign-big'), 'ยังใช้ไมค์ไม่ได้');
    await page.reload();
    assert.equal(await page.inputValue('#name'), 'มะลิ');

    await page.evaluate(() => (window.micReject = 'NotFoundError'));
    await page.click('#join button[type=submit]');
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

  'ทดสอบไมค์: ไม่ต้องใส่ชื่อ เห็นความดังกับระดับเสียงสดๆ และไม่ขึ้นกระดาน': async (browser) => {
    // ซ้ายขวาเหลื่อมกันครึ่งคลื่นของโน้ต F#4 พอดี ถ้าเกมรวมสองช่องเข้าด้วยกันจะได้ยินเป็น F#5
    const { page, errors } = await open(browser, { base: 220, skew: 0.5 / 370 }, null, PHONE);
    // [ความดัง, ขีด] เป็นสัดส่วนของแถบ
    const meter = () => page.evaluate(() => {
      const bar = document.getElementById('sign-bar');
      return [new DOMMatrix(getComputedStyle(bar.firstElementChild).transform).a, Number(bar.style.getPropertyValue('--gate'))];
    });
    await page.tap('#test-mic');
    await at(page, '[data-test][data-step=voice]');
    await at(page, '[data-test][data-step=free]');
    assert.equal(await page.textContent('#sign-big'), 'ไมค์ใช้ได้');
    assert.match(await page.textContent('#sign-label'), /^ไมค์: ./);
    await page.waitForFunction(() => document.getElementById('sign-hint').textContent.startsWith('ลองไล่เสียง'));
    for (let i = 0, [level, gate] = await meter(); level >= gate; i++, [level, gate] = await meter()) {
      assert.ok(i < 20, `เงียบอยู่แต่แถบเลยขีด ${level} ${gate}`);
      await page.waitForTimeout(100);
    }

    for (const [semis, chip, note] of [[-4, 'เสียงต่ำ', 'F3'], [9, 'เสียงสูง', 'F#4'], [14, 'เสียงสูงมาก', 'B4']]) {
      await page.evaluate((n) => (window.hum = n), semis);
      await page.waitForFunction(([c, n]) => document.getElementById('sign-chip').textContent === c && document.getElementById('sign-points').textContent === `โน้ต ${n}`, [chip, note], { timeout: 4000 });
    }
    // ฟังต่อเนื่องแม้น้องหมากำลังทำท่า ไม่อย่างนั้นแถบจะตกเหมือนไมค์ดับ
    for (let i = 0; i < 12; i++) {
      const [loud, mark] = await meter();
      assert.ok(loud > mark, `ร้องอยู่แต่แถบไม่ถึงขีด ${loud} ${mark}`);
      await page.waitForTimeout(150);
    }

    await page.tap('#act-main');
    await at(page, '[data-screen=home]:not([data-test])');
    assert.deepEqual(await rows(page), []);
    // ชื่อที่พิมพ์ค้างไว้ต้องอยู่ และขึ้นเวทีต่อได้ตามปกติ
    await page.fill('#name', 'มะลิ');
    await page.tap('#test-mic');
    await at(page, '[data-test][data-step=free]');
    await page.tap('#act-main');
    assert.equal(await page.inputValue('#name'), 'มะลิ');
    await page.tap('#join button[type=submit]');
    await at(page, '[data-step=free]:not([data-test])');
    assert.equal(await page.textContent('#act-main'), 'เริ่มเล่น');
    assert.deepEqual(errors, []);
  },

  'มือถือ: ระบบเสียงหยุดหลังกดอนุญาต แตะจอแล้วฟังต่อได้ และจอไม่ดับระหว่างเล่น': async (browser) => {
    const { page, errors } = await open(browser, { base: 200 }, () => {
      window.sleepy = true;
      // ยอมให้เสียงเริ่มเฉพาะระหว่างที่มีคนแตะ
      let touched = false;
      const touch = () => {
        touched = true;
        setTimeout(() => (touched = false));
      };
      for (const type of ['touchend', 'click']) window.addEventListener(type, touch, true);
      const { resume } = AudioContext.prototype;
      AudioContext.prototype.resume = function () {
        return this.fake || touched ? resume.call(this) : new Promise(() => {});
      };
      window.locks = 0;
      Object.defineProperty(navigator, 'wakeLock', {
        value: {
          request: async () => {
            window.locks++;
            return { released: false, async release() { this.released = true; window.locks--; } };
          },
        },
      });
    }, PHONE);
    await page.evaluate(() => (MHD.CONFIG.commandTime = 26));
    await page.fill('#name', 'ก้อย');
    await page.tap('#join button[type=submit]');
    await page.waitForFunction(() => document.getElementById('sign-hint').textContent.startsWith('แตะหน้าจอ'), null, { timeout: 8000 });
    assert.equal(await page.getAttribute('#game', 'data-step'), 'quiet', 'ยังไม่ได้ยินอะไร ต้องยังไม่ผ่านขั้นวัดเสียงรอบตัว');
    await page.tap('#sign');
    await at(page, '[data-step=free]');
    await page.tap('#act-main');
    await at(page, '[data-screen=play]');
    assert.equal(await page.evaluate(() => window.locks), 1);
    await page.tap('#quit');
    await page.tap('#confirm-yes');
    await at(page, '[data-screen=home]');
    await page.waitForFunction(() => window.locks === 0);
    assert.deepEqual(errors, []);
  },

  'browser ในแอปที่ไม่มีไมค์ให้ใช้ หรือไม่ยอมให้ใช้: บอกให้เปิดใน Safari หรือ Chrome': async (browser) => {
    const LINE = { ...PHONE, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.12.1' };
    const noMic = () => Object.defineProperty(navigator, 'mediaDevices', { value: undefined });
    await Promise.all([[{}, noMic, PHONE], [{ reject: 'NotAllowedError' }, null, LINE]].map(async ([mic, before, device]) => {
      const { page, errors } = await open(browser, mic, before, device);
      await page.tap('#test-mic');
      await at(page, '[data-step=error]');
      assert.equal(await page.textContent('#sign-big'), 'browser นี้ใช้ไมค์ไม่ได้');
      assert.match(await page.textContent('#sign-hint'), /Safari หรือ Chrome/);
      await page.tap('#act-side');
      await at(page, '[data-screen=home]');
      assert.deepEqual(errors, []);
    }));
  },

  'มือถือจอเล็ก ตั้งและนอน: ชื่อท่ายาวสุดไม่ชนป้ายระดับเสียง คะแนน 5 หลักไม่ล้นช่อง': async (browser) => {
    await Promise.all([[320, 568], [640, 360]].map(async ([width, height]) => {
      const { page, errors } = await open(browser, { base: 180 }, null, { ...PHONE, viewport: { width, height } });
      await page.evaluate(() => {
        for (const trick of MHD.TRICKS) trick.name = 'ตีลังกาหลัง';
        for (const tier of MHD.TIERS) tier.points = 24850;
      });
      await play(page, 'ฟ้า');
      await at(page, '[data-phase=trick]');
      await page.waitForFunction(() => document.getElementById('hud-score').textContent.length >= 6);
      const room = await page.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        const words = (id) => {
          const range = document.createRange();
          range.selectNodeContents(document.getElementById(id));
          return range.getBoundingClientRect();
        };
        return { name: box('sign-meta').left - words('sign-big').right, score: document.querySelector('.tally').getBoundingClientRect().right - words('hud-score').right };
      });
      assert.ok(room.name >= 0 && room.score >= 4, `จอ ${width}x${height} ${JSON.stringify(room)}`);
      assert.deepEqual(errors, []);
    }));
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
  const results = await Promise.all(Object.entries(CASES).filter(([name]) => name.includes(ONLY)).map(async ([name, run]) => {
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
