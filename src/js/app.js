// เชื่อมหน้าจอ ไมค์ กติกา น้องหมา และฉากเข้าด้วยกัน
(() => {
  const MHD = globalThis.MHD;
  const C = MHD.CONFIG;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const text = (node, value) => {
    const whole = value.replace(/น้องหมา/g, 'น้อง\u2060หมา'); // กันตัดบรรทัดกลางคำ
    if (node.textContent !== whole) node.textContent = whole;
  };
  const make = (tag, value, props = {}) => Object.assign(document.createElement(tag), { textContent: value }, props);

  // ---------- ข้อมูลที่เก็บในเครื่อง ----------
  const storage = (() => {
    try {
      return window.localStorage;
    } catch {
      return null; // browser ปิดการบันทึก เกมยังเล่นได้
    }
  })();
  const SETTINGS = 'mahudee.settings.v1';
  const settings = { sound: true, mic: '', pending: '' };
  try {
    Object.assign(settings, JSON.parse(storage.getItem(SETTINGS)));
  } catch {
    // ยังไม่เคยบันทึก
  }
  const save = (changes) => {
    Object.assign(settings, changes);
    try {
      storage.setItem(SETTINGS, JSON.stringify(settings));
    } catch {
      // บันทึกไม่ได้ ใช้ค่านี้จนกว่าจะปิดหน้า
    }
  };

  const board = MHD.createBoard(storage);
  const sfx = MHD.createSfx();
  const stage = MHD.createStage($('world'));
  const dog = MHD.createDog(stage.dogSlot);
  const tracker = MHD.createTracker();
  const mic = MHD.createMic({ onUnplugged: () => screen !== 'home' && screen !== 'result' && micError('unplugged') });

  const game = $('game');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // เปิดเป็น Artifact บน claude.ai: การขอไมค์ต่างจากเปิดหน้านี้ตรงๆ
  const framed = window.self !== window.top;
  const handheld = matchMedia('(pointer: coarse)').matches; // มือถือหรือแท็บเล็ต
  const inApp = /\bLine\/|FBAN|FBAV|Instagram/.test(navigator.userAgent); // เปิดลิงก์จากในแอปแชต ซึ่งมักไม่ให้ใช้ไมค์
  const TIER_COLOR = ['', '#8cc9ff', '#7de8cf', '#ffd84a', '#ffb27a', '#ff9db8'];
  const GRADE = { perfect: 'นิ่งเป๊ะ', good: 'เยี่ยม', ok: 'ผ่าน' };

  let screen = 'home'; // home | tune | play | result
  let step = ''; // ของหน้า tune: ask | quiet | voice | free | count | error
  let testing = false; // ทดสอบไมค์: ขั้นตอนเดียวกับตั้งเสียง แต่ไม่มีชื่อ คะแนน และเสียงเอฟเฟกต์
  let player = '';
  let tuner = null;
  let round = null;
  let turn = 0; // เพิ่มทุกครั้งที่เริ่มหรือเลิก กันผลของการขอไมค์ที่มาช้า
  let free = null;
  let count = null;
  let volume = 0;
  let asleep = 0; // ระบบเสียงของ browser หยุดมานานเท่าไร (วินาที)
  let shownScore = 0;
  let party = 0;
  let nextSpark = 0;
  let nextIdle = 4;

  // ---------- หน้าจอ ----------
  const go = (name, nextStep = '') => {
    screen = name;
    step = nextStep;
    game.dataset.screen = name;
    game.dataset.step = nextStep;
    game.dataset.phase = '';
    // live = มีหอวัดเสียงและป้ายเตี้ย เพราะน้องหมาต้องมีที่ทำท่า, talk = ยังคุยเรื่องไมค์อยู่
    const live = name === 'play' || nextStep === 'free' || nextStep === 'count';
    game.toggleAttribute('data-compact', live);
    game.toggleAttribute('data-test', testing);
    text($('quit'), testing ? 'เลิกทดสอบ' : 'เลิกเล่น');
    stage.setShot(live ? 'live' : name === 'tune' ? 'talk' : name);
    mic.listen(name === 'tune' || name === 'play');
    text($('count'), '');
    keepAwake();
  };

  // ผู้เล่นไม่ได้แตะจอทั้งตา มือถือจะดับจอเองถ้าไม่ขอไว้ หน้าแรกปล่อยให้ดับตามปกติ
  const awake = { lock: null, asking: false };
  const keepAwake = async () => {
    if (screen === 'home') {
      awake.lock?.release().catch(() => {});
      awake.lock = null;
      return;
    }
    if (awake.asking || document.hidden || (awake.lock && !awake.lock.released)) return;
    awake.asking = true;
    try {
      awake.lock = await navigator.wakeLock.request('screen');
    } catch {
      // browser ไม่รองรับหรือไม่ยอม เล่นได้ตามปกติ
    }
    awake.asking = false;
    if (screen === 'home') keepAwake(); // กลับหน้าแรกไปก่อนได้คำตอบ
  };

  const sign = ({ label = '', big = '', tier = 0, note, hint = '' }) => {
    $('sign').dataset.tier = tier;
    text($('sign-label'), label);
    text($('sign-big'), big);
    const t = MHD.TIERS[tier - 1];
    text($('sign-chip'), t ? `เสียง${t.name}` : '');
    text($('sign-points'), note ?? (t ? `${t.points} คะแนน` : ''));
    $('sign-meta').hidden = !t;
    text($('sign-hint'), hint);
    const shown = [big, tier, step, game.dataset.phase].join();
    if (shown !== fitted) fit(shown);
  };
  // ชื่อท่ายาวบนจอแคบ: ย่อตัวอักษรให้พอดีช่อง ไม่ชนป้ายระดับเสียง
  let fitted = '';
  const fit = (shown) => {
    fitted = shown;
    const big = $('sign-big');
    big.style.fontSize = '';
    const k = big.clientWidth / big.scrollWidth;
    if (k < 1) big.style.fontSize = `${(parseFloat(getComputedStyle(big).fontSize) * k * 0.98).toFixed(1)}px`;
  };
  const signBottom = () => $('sign').getBoundingClientRect().bottom;
  const bar = (k) => {
    $('sign-bar').firstElementChild.style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`;
  };
  // ทดสอบไมค์: แถบเป็นความดังสดๆ และมีขีดบอกว่าดังแค่ไหนเกมถึงจะได้ยิน
  const meter = (dt, sound) => {
    const goal = sound ? MHD.loudness(sound.level) : 0;
    volume += (goal - volume) * (1 - Math.exp(-dt * (goal > volume ? 30 : 8)));
    bar(volume);
    $('sign-bar').style.setProperty('--gate', MHD.loudness(tracker.threshold).toFixed(3));
  };
  const tapHint = () => (asleep > 1 ? 'แตะหน้าจอเพื่อเริ่มฟังเสียง' : null);
  const buttons = (main, side) => {
    for (const [id, label] of [['act-main', main], ['act-side', side]]) {
      $(id).hidden = !label;
      text($(id), label ?? '');
    }
    if (main) $('act-main').focus({ preventScroll: true });
  };

  const renderBoard = (highlight) => {
    const rows = board.list();
    const row = (r, i) => {
      const li = document.createElement('li');
      li.append(make('i', String(i + 1)), make('b', r.name), make('span', fmt(r.score)));
      if (highlight && r.name.toLocaleLowerCase('th') === highlight.toLocaleLowerCase('th')) li.className = 'me';
      return li;
    };
    const top = rows.slice(0, 10).map(row);
    const at = highlight ? rows.findIndex((r) => r.name.toLocaleLowerCase('th') === highlight.toLocaleLowerCase('th')) : -1;
    if (at >= 10) {
      const li = row(rows[at], at);
      li.classList.add('far');
      top.push(li);
    }
    $('board-rows').replaceChildren(...top);
    $('board-empty').hidden = rows.length > 0;
    $('board-note').hidden = board.persistent;
  };

  // ---------- หน้าแรก ----------
  const goHome = ({ clear = false } = {}) => {
    turn++;
    round = null;
    tuner = null;
    free = null;
    count = null;
    party = 0;
    testing = false;
    dog.setMode('idle');
    go('home');
    renderBoard();
    if (clear) $('name').value = '';
    save({ pending: '' });
    if (matchMedia('(pointer: fine)').matches) $('name').focus({ preventScroll: true });
    $('desk').scrollTop = 0;
  };

  $('join').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = MHD.cleanName($('name').value);
    text($('name-error'), name ? '' : 'ใส่ชื่อก่อนขึ้นเวที');
    if (!name) {
      $('name').focus();
      return;
    }
    player = name;
    save({ pending: name }); // บางที่ browser โหลดหน้าใหม่หลังกดอนุญาตไมค์ ชื่อต้องไม่หาย
    startTune();
  });
  $('name').addEventListener('input', () => text($('name-error'), ''));
  $('test-mic').addEventListener('click', () => {
    testing = true;
    text($('name-error'), '');
    save({ pending: MHD.cleanName($('name').value) });
    startTune();
  });

  // ---------- ตั้งเสียง ----------
  const startTune = async () => {
    const mine = ++turn;
    round = null;
    tuner = null;
    dog.setMode('idle');
    $('name').blur(); // เก็บแป้นพิมพ์ของมือถือ
    MHD.audio();
    if (!mic.ready) {
      go('tune', 'ask');
      sign({
        label: 'ขอใช้ไมโครโฟน',
        big: 'กดอนุญาตให้ใช้ไมค์',
        hint: framed ? `ครั้งแรกหน้าจะโหลดใหม่ 1 รอบ ให้กด "${testing ? 'ทดสอบไมค์' : 'ขึ้นเวที'}" อีกที` : 'browser จะถามหนึ่งครั้ง เลือก "อนุญาต" แล้วเริ่มได้เลย',
      });
      buttons();
      try {
        await mic.open(settings.mic);
      } catch (error) {
        if (mine === turn) micError(error.reason);
        return;
      }
      if (mine !== turn) {
        mic.listen(false); // กดเลิกไปก่อนแล้ว
        return;
      }
    }
    save({ pending: '' });
    tuner = MHD.createTuner(tracker);
    go('tune', 'quiet');
    buttons();
    bar(0);
    volume = 0;
    asleep = 0;
  };

  const MIC_HELP = {
    denied: ['ยังใช้ไมค์ไม่ได้', framed
      ? 'ถ้าไม่มีกล่องถามขึ้นมา ให้เปิดลิงก์นี้ด้วย Chrome หรือ Edge บนคอมพิวเตอร์ แล้วกด "อนุญาต"'
      : handheld
      ? 'โหลดหน้านี้ใหม่แล้วเลือก "อนุญาต" ถ้าไม่ถามอีก ให้เปิดสิทธิ์ไมโครโฟนในการตั้งค่าของ browser'
      : 'browser ยังไม่ได้รับอนุญาต กดรูปไมค์หรือรูปแม่กุญแจข้างช่องที่อยู่เว็บ เลือก "อนุญาต" แล้วกด "ลองใหม่"'],
    missing: ['ไม่พบไมโครโฟน', 'เสียบไมค์หรือหูฟังที่มีไมค์ แล้วกด "ลองใหม่"'],
    busy: ['ไมค์ไม่ตอบสนอง', 'อาจมีโปรแกรมอื่นใช้อยู่ ปิดโปรแกรมประชุมหรือโปรแกรมอัดเสียง แล้วกด "ลองใหม่"'],
    insecure: ['หน้านี้ใช้ไมค์ไม่ได้', handheld
      ? 'มือถือและแท็บเล็ตต้องเปิดเกมจากลิงก์ที่ขึ้นต้นด้วย https'
      : 'เปิดเกมด้วย Chrome หรือ Edge จากไฟล์ในเครื่อง หรือจากลิงก์ที่ขึ้นต้นด้วย https'],
    unsupported: ['browser นี้ใช้ไมค์ไม่ได้', `เปิดลิงก์นี้ใน ${handheld ? 'Safari หรือ Chrome' : 'Chrome หรือ Edge'} แทน`],
    unplugged: handheld
      ? ['ไมค์หยุดทำงาน', 'อาจมีสายเข้าหรือแอปอื่นใช้ไมค์อยู่ กด "ลองใหม่"']
      : ['ไมค์หลุด', 'เสียบไมค์กลับเข้าไป แล้วกด "ลองใหม่"'],
    unknown: ['เปิดไมค์ไม่สำเร็จ', 'ลองเลือกไมค์ตัวอื่นในหน้าตั้งค่า หรือปิดแล้วเปิด browser ใหม่'],
  };
  const micError = (reason) => {
    const lost = screen === 'play' ? 'ตานี้ไม่นับคะแนน ' : '';
    turn++;
    round = null;
    tuner = null;
    free = null;
    count = null;
    dog.setMode('idle');
    dog.play('puzzled', 1.4);
    go('tune', 'error');
    const [big, hint] = MIC_HELP[inApp && reason !== 'unplugged' ? 'unsupported' : reason] ?? MIC_HELP.unknown;
    sign({ label: 'ไมโครโฟน', big, hint: lost + hint });
    buttons('ลองใหม่', 'กลับหน้าแรก');
  };

  const tickTune = (dt, sound) => {
    const s = tuner.state;
    if (step !== 'free') {
      if (s.step === 'ready') {
        if (!testing) sfx.play('tuned');
        free = { tier: null, hold: 0, last: null, rest: 0.5, heard: 0, hz: 0 };
        go('tune', 'free');
        if (testing) buttons('เสร็จแล้ว', 'ทดสอบใหม่');
        else buttons('เริ่มเล่น', 'ตั้งเสียงใหม่');
        bar(0);
      } else {
        if (step !== s.step) go('tune', s.step);
        if (testing) meter(dt, sound);
        else bar(s.progress);
        const title = testing ? 'ทดสอบไมค์' : 'ตั้งเสียง';
        if (s.step === 'quiet') sign({ label: `${title} 1 จาก 2`, big: 'เงียบแป๊บนึง', hint: tapHint() ?? (s.hint === 'hush' ? 'ยังได้ยินเสียงอยู่ ขอเงียบก่อน' : 'กำลังวัดเสียงรอบตัว') });
        else {
          sign({
            label: `${title} 2 จาก 2`,
            big: 'พูด "อาาา" ด้วยเสียงปกติ',
            hint: tapHint() ?? { speak: 'ยังไม่ได้ยินเสียง ลองดังขึ้นหรือขยับเข้าใกล้ไมค์', noisy: 'รอบตัวเสียงดัง เอาไมค์จ่อปากแล้วลากเสียงให้ดังขึ้น', steady: 'เสียงยังแกว่ง ลากระดับเดียว นิ่งๆ' }[s.hint] ?? (testing ? 'ลากยาวๆ ให้แถบความดังเลยขีด' : 'ลากยาวๆ สบายๆ เหมือนตอนคุย'),
          });
        }
        return;
      }
    }

    // ลองเสียง: ค้างที่ระดับไหน น้องหมาทำท่าของระดับนั้น
    const semis = sound?.semis ?? null;
    const tier = semis == null ? null : MHD.TIERS.find((t) => semis >= t.lo && semis < t.hi) ?? null;
    if (free.rest > 0) free.rest -= dt;
    else if (tier && tier === free.tier) free.hold += dt;
    else if (tier) Object.assign(free, { tier, hold: 0 });
    else if ((free.hold -= dt * C.holdDecay) <= 0) Object.assign(free, { tier: null, hold: 0 });
    if (free.hold >= C.hold) {
      const pool = MHD.TRICKS.filter((t) => t.tier === free.tier.id && t.id !== free.last);
      const trick = pool[Math.floor(Math.random() * pool.length)];
      free.last = trick.id;
      free.rest = C.trick;
      free.hold = 0;
      dog.play(trick.id);
      stage.popup(trick.name, `เสียง${free.tier.name}`, TIER_COLOR[free.tier.id], signBottom());
      if (!testing) sfx.play('trick', { tier: free.tier.id, id: trick.id });
    }
    stage.setTarget(free.tier?.id ?? 0);
    if (testing) return showTest(dt, sound);
    bar(free.hold / C.hold);
    sign({ big: 'ลองเสียง', tier: free.tier?.id ?? 0, hint: free.tier ? 'ค้างไว้ครึ่งวินาที' : 'ค้างเสียงต่ำหรือสูง น้องหมาจะทำท่า' });
  };

  // ผลทดสอบไมค์: ใช้ไมค์ตัวไหน ได้ยินไหม เสียงอยู่ระดับไหน
  const showTest = (dt, sound) => {
    meter(dt, sound);
    if (sound?.semis != null) Object.assign(free, { heard: 0.6, hz: sound.hz });
    else free.heard -= dt; // เว้นช่วงหายใจ ข้อความจะได้ไม่กะพริบ
    const heard = free.heard > 0;
    sign({
      label: `ไมค์: ${mic.label || 'ไมค์หลักของเครื่อง'}`,
      big: 'ไมค์ใช้ได้',
      tier: free.tier?.id ?? 0,
      note: free.hz ? `โน้ต ${MHD.noteName(free.hz)}` : '',
      hint: tapHint() ?? (heard ? 'ได้ยินชัด' : tuner.state.noise > C.noisyLevel ? 'รอบตัวเสียงดัง เอาไมค์จ่อปาก' : 'ลองไล่เสียงต่ำไปสูง'),
    });
  };

  // ---------- นับถอยหลัง ----------
  const startCount = () => {
    turn++;
    free = null;
    round = MHD.createRound();
    count = { left: 3.6, shown: null };
    shownScore = 0;
    dog.setMode('idle');
    go('tune', 'count');
    buttons();
    bar(0);
    const { trick, tier } = round.state.cmd;
    sign({ big: trick.name, tier: tier.id, hint: `คำสั่งแรก เตรียมเสียง${tier.name}` });
    stage.setTarget(tier.id, true);
  };
  const tickCount = (dt) => {
    count.left -= dt;
    const shown = count.left > 0.6 ? String(Math.ceil((count.left - 0.6) / 1)) : 'เริ่ม!';
    if (shown !== count.shown) {
      count.shown = shown;
      text($('count'), shown);
      $('count').classList.remove('pop');
      void $('count').offsetWidth; // เริ่ม animation ใหม่
      $('count').classList.add('pop');
      sfx.play(shown === 'เริ่ม!' ? 'go' : 'count');
    }
    if (count.left > 0) return;
    count = null;
    go('play');
    text($('hud-name'), player);
    $('hud-lamps').replaceChildren(...Array.from({ length: 10 }, () => document.createElement('em')));
    showCommand(round.state.cmd);
  };

  // ---------- เล่น ----------
  const showCommand = ({ trick, tier }) => {
    game.dataset.phase = 'command';
    sign({ big: trick.name, tier: tier.id, hint: `เปล่งเสียง${tier.name}` });
    stage.setTarget(tier.id);
    const next = round.state.next;
    const dot = make('span', '', { className: 'dot' });
    dot.dataset.tier = next.tier.id;
    $('hud-next').replaceChildren('ต่อไป ', dot, ` ${next.trick.name}`);
  };
  // ระหว่างน้องหมาทำท่า บอกคำสั่งถัดไปให้เตรียมเสียง
  const showUpcoming = () => {
    const s = round.state;
    game.dataset.phase = 'trick';
    bar(0);
    $('hud-next').replaceChildren();
    if (s.clock + s.phaseLeft >= C.commandTime) {
      sign({ big: 'เตรียมช่วงโชว์', hint: 'หมดเวลาคำสั่ง' });
      stage.setTarget(0);
      return;
    }
    const { trick, tier } = s.next;
    sign({ big: trick.name, tier: tier.id, hint: `คำสั่งต่อไป เตรียมเสียง${tier.name}` });
    stage.setTarget(tier.id, true);
  };

  const EVENTS = {
    command: ({ cmd }) => showCommand(cmd),
    trick: ({ cmd, gained, grade }) => {
      const tier = cmd.tier.id;
      dog.play(cmd.trick.id);
      sfx.play('trick', { tier, id: cmd.trick.id, perfect: grade === 'perfect' });
      stage.popup(`+${fmt(gained)}`, GRADE[grade], TIER_COLOR[tier], signBottom());
      stage.sparkle(signBottom());
      if (tier === 5) stage.ring();
      showUpcoming();
    },
    miss: ({ cmd }) => {
      dog.play(cmd.tier.id >= 4 ? 'flop' : 'puzzled', C.miss);
      sfx.play('miss');
      if (cmd.tier.id >= 4) stage.dust();
      showUpcoming();
    },
    intro: () => {
      game.dataset.phase = 'intro';
      dog.setMode('ride');
      stage.setShot('show');
      sfx.play('launch');
      sign({ big: 'น้องหมาขี่บั้งไฟ', hint: 'ลากเสียงให้สูงที่สุด ยิ่งสูงยิ่งได้คะแนน' });
      $('hud-next').replaceChildren();
    },
    show: () => {
      game.dataset.phase = 'show';
      sign({ big: 'ลากเสียงสูงๆ เลย' });
    },
    done: () => finish(),
  };

  const tickPlay = (dt, sound) => {
    const semis = sound?.semis ?? null;
    for (const event of round.tick(dt, semis)) EVENTS[event.type](event);
    if (screen !== 'play') return;

    const s = round.state;
    if (s.phase === 'command') {
      bar(s.hold / C.hold);
      text($('sign-hint'), tapHint() ?? { silent: `เปล่งเสียง${s.cmd.tier.name}`, low: 'สูงขึ้นอีก', high: 'ต่ำลงหน่อย', in: 'ดีมาก ค้างไว้' }[s.hint]);
    } else if (s.phase === 'show') {
      const height = clamp((semis ?? 0) / C.showCap, 0, 1);
      bar(height);
      text($('sign-hint'), `+${fmt(Math.round(s.showPoints / 5) * 5)}`);
      nextSpark -= dt * (0.4 + height * 2.4);
      if (height > 0.3 && nextSpark <= 0) {
        nextSpark = 0.5;
        stage.firework();
      }
    }

    const left = Math.ceil(round.secondsLeft);
    text($('hud-time'), String(left));
    $('hud-time').parentElement.classList.toggle('late', left <= C.showTime);
    shownScore = Math.abs(round.total - shownScore) < 3 ? round.total : shownScore + (round.total - shownScore) * (1 - Math.exp(-dt * 10));
    text($('hud-score'), fmt(shownScore));
    text($('hud-multi'), `×${round.multiplier.toFixed(1)}`);
    [...$('hud-lamps').children].forEach((lamp, i) => lamp.classList.toggle('lit', i < s.combo));
  };

  // ---------- ผลคะแนน ----------
  const finish = () => {
    const s = round.state;
    const top = s.topSemis;
    const placed = s.score > 0
      ? board.add({ name: player, score: s.score, at: Date.now(), tricks: s.tricks, combo: s.bestCombo, top: top == null ? null : Math.round(top * 10) / 10 })
      : null;
    go('result');
    shownScore = 0;
    party = placed ? 3 : 0;
    sfx.play(placed ? 'fanfare' : 'miss');

    text($('result-name'), player);
    const rank = $('result-rank');
    if (!placed) rank.replaceChildren('ยังไม่ได้คะแนน', make('small', 'ลองอีกตา ค้างเสียงในช่องที่สว่างให้ครบครึ่งวินาที'));
    else {
      const note = placed.previous == null ? '' : placed.improved ? `ทำลายสถิติตัวเอง เดิม ${fmt(placed.previous)}` : `สถิติเดิมยังดีกว่า ${fmt(placed.previous)}`;
      rank.replaceChildren(`อันดับ ${placed.rank} จาก ${placed.of} คน`, ...(note ? [make('small', note)] : []));
    }
    const stats = [
      ['ท่าที่ทำได้', `${s.tricks} ท่า`],
      ['เสียงนิ่งเป๊ะ', `${s.perfect} ท่า`],
      ['ทำต่อเนื่องสูงสุด', `${s.bestCombo} ท่า`],
      ['ช่วงโชว์', `+${fmt(Math.round(s.showPoints / 5) * 5)}`],
      ['เสียงสูงสุด', top == null ? '-' : `โน้ต ${MHD.noteName(tracker.base * 2 ** (top / 12))}`],
    ];
    $('result-stats').replaceChildren(...stats.map(([k, v]) => {
      const div = document.createElement('div');
      div.append(make('dt', k), make('dd', v));
      return div;
    }));
    renderBoard(player);
    $('desk').scrollTop = 0;
    $('next-player').focus({ preventScroll: true });
  };

  $('next-player').addEventListener('click', () => goHome({ clear: true }));
  $('again').addEventListener('click', () => {
    party = 0;
    if (mic.ready && tracker.base) startCount();
    else startTune();
  });

  // ---------- ปุ่ม ----------
  $('act-main').addEventListener('click', () => (step !== 'free' ? startTune() : testing ? goHome() : startCount()));
  $('act-side').addEventListener('click', () => (step === 'free' ? startTune() : goHome()));
  $('quit').addEventListener('click', async () => {
    const mine = turn;
    if (screen === 'play' && !(await ask('เลิกเล่นตานี้? คะแนนจะไม่ถูกบันทึก', 'เลิกเล่น', 'เล่นต่อ'))) return;
    if (mine === turn) goHome();
  });

  const ask = (message, yes, no) =>
    new Promise((resolve) => {
      const dialog = $('confirm');
      text($('confirm-text'), message);
      text($('confirm-yes'), yes);
      text($('confirm-no'), no);
      dialog.returnValue = '';
      dialog.onclose = () => resolve(dialog.returnValue === 'yes');
      $('confirm-yes').onclick = () => dialog.close('yes');
      $('confirm-no').onclick = () => dialog.close('');
      dialog.showModal();
      $('confirm-no').focus();
    });

  // ---------- ตั้งค่า ----------
  const renderManage = () => {
    const rows = board.list();
    $('manage-rows').replaceChildren(...rows.map((r) => {
      const li = document.createElement('li');
      const remove = make('button', 'ลบ', { type: 'button' });
      remove.setAttribute('aria-label', `ลบคะแนนของ ${r.name}`);
      remove.addEventListener('click', async () => {
        if (!(await ask(`ลบคะแนนของ "${r.name}"?`, 'ลบ', 'ไม่ลบ'))) return;
        board.remove(r.name);
        renderManage();
      });
      li.append(make('b', r.name), make('span', fmt(r.score)), remove);
      return li;
    }));
    $('manage-empty').hidden = rows.length > 0;
    $('clear-board').hidden = rows.length === 0;
    renderBoard(screen === 'result' ? player : undefined);
  };
  const renderMics = async () => {
    const list = (await mic.devices()).filter((d) => d.label && d.deviceId !== 'default' && d.deviceId !== 'communications');
    const select = $('mic-select');
    select.replaceChildren(new Option('ไมค์หลักของเครื่อง', ''), ...list.map((d) => new Option(d.label, d.deviceId)));
    select.value = list.some((d) => d.deviceId === settings.mic) ? settings.mic : '';
    text($('mic-note'), list.length ? '' : 'รายชื่อไมค์จะขึ้นหลังจากอนุญาตให้ใช้ไมค์ครั้งแรก');
  };
  $('open-settings').addEventListener('click', () => {
    renderManage();
    renderMics();
    $('settings').showModal();
  });
  $('close-settings').addEventListener('click', () => $('settings').close());
  $('mic-select').addEventListener('change', (event) => {
    save({ mic: event.target.value });
    mic.close(); // ตาหน้าจะเปิดด้วยตัวที่เลือก
  });
  $('clear-board').addEventListener('click', async () => {
    if (!(await ask('ล้างคะแนนทั้งกระดาน? เรียกคืนไม่ได้', 'ล้างทั้งหมด', 'ไม่ล้าง'))) return;
    board.clear();
    renderManage();
  });

  const setSound = (on) => {
    sfx.on = on;
    $('toggle-sound').setAttribute('aria-pressed', String(on));
  };
  $('toggle-sound').addEventListener('click', () => {
    setSound(!sfx.on);
    save({ sound: sfx.on });
    sfx.play('count');
  });
  $('toggle-full').hidden = !document.fullscreenEnabled;
  $('toggle-full').addEventListener('click', () => {
    const wish = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    wish?.catch(() => {}); // บางที่ไม่ยอมให้เต็มจอ เล่นต่อได้ตามปกติ
  });

  // ---------- loop หลัก ----------
  let last = performance.now();
  let sinceRead = 0;
  let settle = 0;
  let sound = null;

  const hears = () => {
    if (screen === 'tune') return !!tuner && (step === 'quiet' || step === 'voice' || (step === 'free' && (testing || free.rest <= 0)));
    return screen === 'play' && !!round?.listening;
  };

  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    const halted = $('confirm').open || $('settings').open;

    // ฟังไมค์เฉพาะช่วงที่ต้องใช้ และข้ามเสี้ยววินาทีแรกเพื่อไม่ให้หางเสียงเอฟเฟกต์ปนเข้ามา
    const hearing = !halted && hears();
    if (!hearing) {
      if (settle === 0) tracker.reset();
      settle = 0.06;
      sinceRead = 0;
      sound = null;
    } else if (settle > 0) {
      settle = Math.max(0, settle - dt);
    } else if ((sinceRead += dt) >= 0.014) {
      const samples = mic.read();
      const tuning = screen === 'tune' && step !== 'free';
      sound = !samples ? null : tuning ? tuner.push(sinceRead, samples, mic.sampleRate) : tracker.push(samples, mic.sampleRate);
      asleep = samples ? 0 : asleep + sinceRead;
      sinceRead = 0;
    }

    if (!halted) {
      if (screen === 'tune') {
        if (count) tickCount(dt);
        else if (tuner) tickTune(dt, sound);
      } else if (screen === 'play') tickPlay(dt, sound);
      else if (screen === 'home' && !still.matches && !dog.busy && (nextIdle -= dt) <= 0) {
        nextIdle = 3.5 + Math.random() * 3;
        dog.play(MHD.TRICKS[Math.floor(Math.random() * MHD.TRICKS.length)].id, 1.5);
      } else if (screen === 'result') {
        const goal = round?.state.score ?? 0;
        shownScore = goal - shownScore < 3 ? goal : shownScore + (goal - shownScore) * (1 - Math.exp(-dt * 4));
        text($('result-score'), fmt(shownScore));
        if (stage.altitude < 0.03) dog.setMode('cheer'); // บั้งไฟลงถึงพื้นก่อนค่อยฉลอง
        party -= dt;
        nextSpark -= dt;
        if (party > 0 && nextSpark <= 0) {
          nextSpark = 0.2;
          stage.confetti();
        }
      }
    }

    const semis = sound?.semis ?? null;
    const loud = sound ? clamp((sound.level - tracker.threshold) / (tracker.threshold * 5), 0, 1) : 0;
    const riding = screen === 'play' && round?.state.phase === 'show';
    const height = riding ? clamp((semis ?? 0) / 18, 0, 1) : 0;
    const charge = round?.state.phase === 'command' && screen === 'play' ? round.state.hold / C.hold : free ? free.hold / C.hold : 0;
    dog.tick(dt, { level: loud, charge: clamp(charge, 0, 1), attentive: hearing, thrust: height });
    stage.tick(dt, { semis, level: loud, altitude: height, aside: dog.x });
  };

  new ResizeObserver(([entry]) => {
    stage.resize(entry.contentRect.width, entry.contentRect.height);
    fit(fitted);
  }).observe($('world'));
  // กลับมาที่หน้านี้: จอที่ขอให้ติดไว้ถูกยกเลิกไปแล้ว และบางเครื่องยอมให้เสียงกับจอเริ่มใหม่เฉพาะตอนมีคนแตะ
  const wake = () => {
    if (document.hidden) return;
    if (mic.ready) MHD.audio();
    keepAwake();
  };
  for (const type of ['touchend', 'click', 'visibilitychange']) document.addEventListener(type, wake);

  setSound(settings.sound !== false);
  const returning = MHD.cleanName(settings.pending);
  goHome();
  $('name').value = returning;
  // เปิดเป็น Artifact บน claude.ai: ชื่อที่พิมพ์ค้างไว้ไม่หายเมื่อหน้าเปลี่ยนเวอร์ชัน
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ name: $('name').value }));
  hot?.ready?.((kept) => {
    if (kept?.name) $('name').value = kept.name;
  });
  requestAnimationFrame(frame);
})();
