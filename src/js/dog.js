// น้องหมาไทย: วาดเป็นชิ้นส่วน SVG แล้วขยับด้วย keyframe
// ขากำหนดแค่ตำแหน่งอุ้งเท้า ข้อเข่าคำนวณเอง (2-bone IK) เท้าจึงติดพื้นเสมอ
(() => {
  const MHD = (globalThis.MHD ??= {});
  const NS = 'http://www.w3.org/2000/svg';

  // จุดหมุน เทียบกับกลางลำตัว ซึ่งอยู่สูงจากพื้น 95 หน่วย
  const CENTER = -95;
  const HIP = [-48, 12];
  const SHOULDER = [44, 14];
  const NECK = [48, -34];
  const TAIL = [-68, -26];
  const BONE = 40;

  const FUR = '#c9803a';
  const FUR_LIGHT = '#e0a058';
  const FUR_DARK = '#9c5a26';
  const FUR_FAR = '#844a1f';
  const MASK = '#3b2018';
  const CREAM = '#f8e0b4';
  const LINE = '#2b120c';

  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const spin = ([x, y], deg) => {
    const r = (deg * Math.PI) / 180;
    return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
  };

  const EASE = {
    io: (k) => 0.5 - Math.cos(k * Math.PI) / 2,
    o: (k) => 1 - (1 - k) ** 2,
    i: (k) => k * k,
    l: (k) => k,
    pop: (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2,
  };

  // ---------- ท่า ----------
  // x,y,rot,sx,sy = ทั้งตัว | bx,by,br = ลำตัว | hx,hy,hr = หัว | tr หาง | er หู | eye 0 ลืม 1 ยิ้ม | mo ปาก
  // an,af = อุ้งเท้าหลัง ใกล้/ไกล | cn,cf = อุ้งเท้าหน้า ใกล้/ไกล
  const STAND = {
    x: 0, y: 0, rot: 0, sx: 1, sy: 1, bx: 0, by: 0, br: 0, hx: 0, hy: 0, hr: 0, tr: 0, er: 0, eye: 0, mo: 0,
    anx: -52, any: -10, afx: -28, afy: -15, cnx: 46, cny: -10, cfx: 70, cfy: -15,
  };
  const KEYS = Object.keys(STAND);
  const pose = (...parts) => Object.assign({}, STAND, ...parts);
  // วางลำตัวโดยยึดสะโพกหรือไหล่ไว้กับที่
  const byHip = (x, y, deg) => {
    const [a, b] = spin(HIP, deg);
    return { bx: x - a, by: y - b - CENTER, br: deg };
  };
  const byShoulder = (x, y, deg) => {
    const [a, b] = spin(SHOULDER, deg);
    return { bx: x - a, by: y - b - CENTER, br: deg };
  };

  const CROUCH = pose({ by: 22, hy: 6, sy: 0.97 });
  const SIT = pose(byHip(-34, -38, -36), { anx: 6, any: -10, afx: 22, afy: -15, cnx: 54, cfx: 74, hx: 2, hy: 6, hr: 2, tr: 30 });
  const DOWN = pose({ by: 45, anx: -14, any: -9, afx: 2, afy: -13, cnx: 104, cny: -9, cfx: 118, cfy: -14, hx: 8, hy: 30, hr: 4 });
  const TUCK = pose({ by: 26, hx: -30, hy: 34, hr: 24, anx: -6, any: -38, afx: 8, afy: -36, cnx: 22, cny: -34, cfx: 34, cfy: -40, er: -20, tr: 20 });
  const UP = pose(byHip(-16, -88, -70), { anx: -6, afx: 16, afy: -14, hx: 10, hy: 2, cnx: 74, cny: -138, cfx: 88, cfy: -158, tr: 58, mo: 0.6 });
  const FLY = pose({ hy: -6, hr: -6, anx: -118, any: -78, afx: -104, afy: -62, cnx: 118, cny: -92, cfx: 126, cfy: -76, er: -26, tr: 16, mo: 1 });
  const HAND = pose(byShoulder(14, -90, 68), { cnx: 18, cfx: 42, cfy: -14, anx: -60, any: -244, afx: 30, afy: -246, hx: 6, hy: 2, hr: -4, tr: -30, mo: 0.7, er: 30 });
  const HAPPY = { eye: 1, mo: 1 };
  const REACH_FAR = { x: -30, rot: -8, hx: 26, hr: -10, cnx: 100, cny: -138, cfx: -74, cfy: -226 };
  const REACH_NEAR = { x: 30, rot: 8, hx: 26, hr: 10, cnx: -78, cny: -216, cfx: 104, cfy: -142 };

  // [เวลา 0-1, ท่า, easing เข้าหาท่านี้]
  const MOVES = {
    sit: [[0, STAND], [0.16, CROUCH], [0.34, SIT, 'pop'], [0.5, pose(SIT, HAPPY)], [0.85, pose(SIT, HAPPY)], [1, STAND]],
    down: [[0, STAND], [0.14, CROUCH], [0.36, DOWN, 'pop'], [0.52, pose(DOWN, HAPPY, { hr: 10 })], [0.7, pose(DOWN, HAPPY, { hr: -2 })], [0.86, pose(DOWN, HAPPY)], [1, STAND]],
    paw: [
      [0, STAND], [0.18, SIT, 'o'],
      [0.32, pose(SIT, HAPPY, { cnx: 112, cny: -128, hr: -8 }), 'pop'], [0.44, pose(SIT, HAPPY, { cnx: 124, cny: -92 })],
      [0.56, pose(SIT, HAPPY, { cnx: 112, cny: -128, hr: -8 })], [0.68, pose(SIT, HAPPY, { cnx: 124, cny: -92 })],
      [0.8, pose(SIT, HAPPY, { cnx: 112, cny: -128, hr: -8 })], [1, STAND],
    ],
    spin: [
      [0, STAND], [0.12, CROUCH], [0.27, pose({ sx: -1, y: -34, mo: 1, er: -14 })], [0.42, pose({ sx: 1, y: -10, mo: 1 })],
      [0.57, pose({ sx: -1, y: -34, mo: 1, er: -14 })], [0.72, pose({ sx: 1, y: -8, mo: 1 })], [0.8, pose(CROUCH, HAPPY)], [1, pose(HAPPY)],
    ],
    roll: [
      [0, STAND], [0.14, pose(TUCK, { x: -90, y: 0 })], [0.3, pose(TUCK, { x: -55, y: -58, rot: 90 }), 'o'],
      [0.46, pose(TUCK, { x: 0, y: -62, rot: 200 }), 'l'], [0.62, pose(TUCK, { x: 62, y: -26, rot: 330 }), 'l'],
      [0.7, pose(DOWN, { x: 74, rot: 360, eye: 1 }), 'o'], [0.84, pose(HAPPY, { x: 30, y: -22, rot: 360 })], [1, pose(HAPPY, { rot: 360 })],
    ],
    upright: [
      [0, STAND], [0.16, CROUCH], [0.34, pose(UP, { y: -10 }), 'pop'], [0.46, pose(UP, HAPPY, { cny: -158, cfy: -128, rot: 5, hr: -6 })],
      [0.58, pose(UP, HAPPY, { cny: -118, cfy: -166, rot: -5, hr: 6 })], [0.7, pose(UP, HAPPY, { cny: -158, cfy: -128, rot: 5, hr: -6 })],
      [0.82, pose(UP, HAPPY, { cny: -118, cfy: -166, rot: 0 })], [1, STAND],
    ],
    hoop: [
      [0, STAND], [0.14, pose({ x: -178, y: 0, sx: 1 })], [0.26, pose(CROUCH, { x: -186, sy: 0.9 })],
      [0.4, pose(FLY, { x: -96, y: -92, rot: -20 }), 'o'], [0.52, pose(FLY, { x: 8, y: -120, rot: 0 }), 'l'],
      [0.64, pose(FLY, { x: 110, y: -78, rot: 18 }), 'l'], [0.72, pose(CROUCH, { x: 160, sy: 0.88 }), 'i'],
      [0.86, pose(HAPPY, { x: 84, y: -34 })], [1, pose(HAPPY)],
    ],
    dance: [
      [0, STAND], [0.14, pose(UP, HAPPY)],
      [0.28, pose(UP, HAPPY, REACH_FAR)], [0.46, pose(UP, HAPPY, REACH_NEAR)],
      [0.64, pose(UP, HAPPY, REACH_FAR)], [0.82, pose(UP, HAPPY, REACH_NEAR)], [1, STAND],
    ],
    backflip: [
      [0, STAND], [0.2, pose(CROUCH, { by: 30, sy: 0.88 })], [0.32, pose({ y: -84, rot: -30, br: -14, hr: -20, mo: 1, er: 20 }), 'o'],
      [0.46, pose(TUCK, { y: -176, rot: -150, mo: 1 }), 'l'], [0.58, pose(TUCK, { y: -160, rot: -260, mo: 1 }), 'l'],
      [0.7, pose({ y: -34, rot: -352, mo: 1, er: -20 }), 'l'], [0.77, pose(CROUCH, { by: 30, sy: 0.86, rot: -360 }), 'i'],
      [0.88, pose(HAPPY, { y: -14, rot: -360 }), 'o'], [1, pose(HAPPY, { rot: -360 })],
    ],
    handstand: [
      [0, STAND], [0.14, CROUCH], [0.32, HAND, 'pop'],
      [0.44, pose(HAND, { cnx: 34, cny: -26, anx: -16, afx: -8, x: 6 })], [0.56, pose(HAND, { cfx: 58, cfy: -30, x: 14 })],
      [0.68, pose(HAND, { cnx: 34, cny: -26, anx: -16, afx: -8, x: 20 })], [0.8, pose(HAND, { x: 14, eye: 1 })], [1, pose(HAPPY)],
    ],
    // ทำไม่ได้: ระดับง่ายเอียงคองง ระดับยากกระโดดแล้วล้มแผละ
    puzzled: [[0, STAND], [0.25, pose({ hr: -20, hx: -6, er: 24 })], [0.6, pose({ hr: 17, hx: 6, er: 24 })], [0.85, pose({ hr: -8, er: 12 })], [1, STAND]],
    flop: [
      [0, STAND], [0.14, CROUCH], [0.32, pose({ y: -66, rot: -16, mo: 1 }), 'o'],
      [0.46, pose(DOWN, { by: 50, sy: 0.84, sx: 1.08, hy: 44, eye: 1, anx: -112, afx: -96, er: 34 }), 'i'],
      [0.8, pose(DOWN, { by: 48, hy: 40, eye: 1, anx: -108, afx: -94, er: 30 })], [1, STAND],
    ],
  };
  const RIDE = pose({ by: 6, anx: -62, any: 2, afx: -40, afy: -4, cnx: 58, cny: 2, cfx: 74, cfy: -4, tr: -12, mo: 0.6 });

  const sample = (keys, t) => {
    let i = 1;
    while (i < keys.length - 1 && t > keys[i][0]) i++;
    const [t0, a] = keys[i - 1];
    const [t1, b, ease = 'io'] = keys[i];
    const k = EASE[ease](clamp((t - t0) / (t1 - t0), 0, 1));
    const out = {};
    for (const key of KEYS) out[key] = lerp(a[key], b[key], k);
    return out;
  };

  // ข้อเข่าของขา 2 ท่อน ขาหน้าและหลังงอไปทางเดียวกับหมาจริง
  const knee = (hx, hy, px, py, bend, grounded) => {
    let dx = px - hx;
    let dy = py - hy;
    let d = Math.hypot(dx, dy) || 1;
    let bone = BONE;
    if (d > bone * 2 - 0.5) bone = Math.min(BONE * 1.3, d / 2 + 0.25); // ยืดได้เล็กน้อยแบบการ์ตูน
    const max = bone * 2 - 0.5;
    if (d > max) {
      px = hx + (dx / d) * max;
      py = hy + (dy / d) * max;
      dx = px - hx;
      dy = py - hy;
      d = max;
    }
    const h = Math.sqrt(Math.max(0, bone * bone - (d * d) / 4));
    const ky = hy + dy / 2 + (dx / d) * h * bend;
    return { kx: hx + dx / 2 - (dy / d) * h * bend, ky: grounded ? Math.min(ky, -14) : ky, px, py };
  };

  // ---------- รูปวาด ----------
  const BODY = 'M-80,6 C-84,-34 -52,-50 -10,-49 C26,-48 60,-58 80,-30 C94,-6 84,34 46,43 C8,49 -30,47 -54,41 C-72,35 -79,24 -80,6Z';
  const SKULL = 'M-36,-42 C-40,-84 -8,-106 25,-106 C62,-106 86,-83 86,-50 C86,-17 58,3 22,3 C-13,3 -34,-12 -36,-42Z';
  const MUZZLE = 'M30,-31 C29,-54 57,-65 85,-57 C109,-50 118,-38 114,-23 C109,-4 85,6 60,4 C42,2 31,-11 30,-31Z';
  const EAR = 'M-19,12 C-28,-18 -20,-50 -1,-64 C17,-48 26,-18 19,9 C8,2 -7,3 -19,12Z';
  const EAR_FAR = 'M-16,8 C-18,-20 -6,-46 11,-54 C23,-38 26,-14 19,10Z';
  const TAIL_PATH = 'M8,8 C-18,-2 -40,-26 -30,-52 C-20,-76 14,-74 17,-51 C19,-36 2,-30 -4,-41';
  const SCARF = 'M8,-50 C32,-30 70,-22 98,-34 C98,-20 92,-10 86,-4 L64,36 L38,0 C22,-12 10,-32 8,-50Z';
  const NOSE = '<ellipse cx="105" cy="-49" rx="12.5" ry="9.5"/>';

  const ART = {
    tail: {
      line: `<path d="${TAIL_PATH}" fill="none" stroke-width="29" stroke-linecap="round"/>`,
      fill: `<path d="${TAIL_PATH}" fill="none" stroke="${FUR}" stroke-width="19" stroke-linecap="round"/>
        <path d="M17,-51 C19,-36 2,-30 -4,-41" fill="none" stroke="${CREAM}" stroke-width="15" stroke-linecap="round"/>`,
    },
    body: {
      line: `<path d="${BODY}"/>`,
      fill: `<path d="${BODY}" fill="${FUR}"/>
        <path d="M-79,14 C-58,34 -20,32 10,28 C44,24 74,14 89,-6 C91,20 73,38 46,43 C8,49 -30,47 -54,41 C-70,36 -77,26 -79,14Z" fill="${FUR_DARK}"/>
        <path d="M88,-14 C93,14 78,37 46,43 C54,26 58,6 60,-20Z" fill="${CREAM}"/>
        <path d="M-71,-20 C-53,-43 -22,-44 -8,-43 C20,-42 44,-49 64,-46 C44,-37 18,-33 -8,-34 C-32,-35 -54,-33 -71,-20Z" fill="${FUR_LIGHT}"/>`,
    },
    scarf: {
      line: `<path d="${SCARF}"/>`,
      fill: `<path d="${SCARF}" fill="url(#khaoma)"/><path d="M8,-50 C32,-30 70,-22 98,-34 C98,-28 96,-22 93,-17 C66,-8 30,-16 14,-34 C11,-40 9,-45 8,-50Z" fill="#7a0f24" opacity=".35"/>`,
    },
    earFar: { line: `<path d="${EAR_FAR}"/>`, fill: `<path d="${EAR_FAR}" fill="${FUR_FAR}"/>` },
    head: {
      line: `<path d="${SKULL}"/><path d="${MUZZLE}"/>${NOSE}`,
      fill: `<path d="${SKULL}" fill="${FUR}"/>
        <path d="M-35,-36 C-30,-14 -8,-8 14,-8 C24,-8 32,-9 40,-4 C35,2 28,3 22,3 C-13,3 -33,-11 -35,-36Z" fill="${FUR_DARK}"/>
        <path d="M-22,-76 C-10,-96 8,-100 25,-100 C46,-100 62,-93 72,-80 C58,-90 42,-93 25,-92 C6,-92 -10,-88 -22,-76Z" fill="${FUR_LIGHT}"/>
        <path d="M18,-40 C18,-66 50,-74 84,-62 C78,-48 60,-36 48,-28 C36,-20 20,-26 18,-40Z" fill="${FUR_FAR}" opacity=".55"/>
        <path d="${MUZZLE}" fill="${MASK}"/>
        <path d="M50,-57 C68,-65 92,-60 104,-50 C90,-54 68,-54 50,-57Z" fill="#6b4030"/>
        <ellipse cx="27" cy="-86" rx="8.5" ry="5" fill="${FUR_LIGHT}"/><ellipse cx="65" cy="-90" rx="7" ry="4.5" fill="${FUR_LIGHT}"/>
        <ellipse cx="8" cy="-32" rx="10" ry="6.5" fill="#f07f5e" opacity=".55"/>`,
    },
    mouth: {
      line: '',
      fill: `<path d="M99,-27 C93,2 66,10 55,-17 C70,-10 88,-14 99,-27Z" fill="#7c1c2c"/><path d="M91,-13 C86,6 70,6 63,-7 C72,-6 82,-8 91,-13Z" fill="#ff7f8d"/>`,
    },
    face: {
      line: '',
      fill: `<path d="M101,-29 C93,-13 73,-8 55,-18" fill="none" stroke="#12070a" stroke-width="4.5" stroke-linecap="round"/>
        <g fill="#12070a">${NOSE}</g><ellipse cx="101" cy="-53" rx="4.5" ry="2.4" fill="#fff" opacity=".75"/>`,
    },
    eyes: {
      line: '',
      fill: `<g fill="#170a08"><ellipse cx="28" cy="-60" rx="12.5" ry="15.5"/><ellipse cx="67" cy="-66" rx="10.5" ry="14"/></g>
        <g fill="#fff"><circle cx="32.5" cy="-66" r="5"/><circle cx="24" cy="-52" r="2.6"/><circle cx="71" cy="-71.5" r="4.3"/><circle cx="63.5" cy="-59" r="2.2"/></g>`,
    },
    smile: {
      line: '',
      fill: `<g fill="none" stroke="#170a08" stroke-width="6" stroke-linecap="round"><path d="M15,-55 Q28,-75 41,-56"/><path d="M57,-61 Q67,-80 77,-63"/></g>`,
    },
    earNear: {
      line: `<path d="${EAR}"/>`,
      fill: `<path d="${EAR}" fill="${FUR_DARK}"/><path d="M-10,4 C-16,-16 -10,-38 -1,-48 C10,-35 15,-14 11,3 C4,-1 -3,0 -10,4Z" fill="#e89a80"/>`,
    },
  };

  const flame = (h, w) => `M0,0 C${-w},${-h * 0.35} ${-w * 0.3},${-h * 0.6} 0,${-h} C${w * 0.3},${-h * 0.6} ${w},${-h * 0.35} 0,0Z`;
  const RING = [56, 138];
  const hoopFlames = (from, to) => {
    let out = '';
    for (let a = from; a <= to; a += 16) {
      const r = (a * Math.PI) / 180;
      const x = Math.cos(r) * RING[0];
      const y = Math.sin(r) * RING[1];
      out += `<g transform="translate(${x.toFixed(1)} ${(y + 4).toFixed(1)}) rotate(${(Math.cos(r) * 16).toFixed(1)})"><path class="flick" d="${flame(42, 15)}" fill="#ff6a2b"/><path class="flick b" d="${flame(26, 9)}" fill="#ffd84a"/></g>`;
    }
    return out;
  };
  const ring = (sweep) => `M0,${-RING[1]} A${RING[0]},${RING[1]} 0 0 ${sweep} 0,${RING[1]}`;
  const zigzag = (x0, x1, top, bottom, step) => {
    let d = `M${x0},${bottom}`;
    for (let x = x0, up = true; x < x1; x += step, up = !up) d += ` L${x + step},${up ? top : bottom}`;
    return d;
  };

  const PROPS = {
    // ห่วงไฟ: ครึ่งไกลอยู่หลังน้องหมา ครึ่งใกล้อยู่หน้า จึงดูเหมือนลอดผ่านจริง
    hoopBack: `<path d="M0,138 L0,266" stroke="#6d2f1b" stroke-width="12"/><path d="${ring(1)}" fill="none" stroke="#7d1420" stroke-width="17"/><path d="${ring(1)}" fill="none" stroke="#e8384a" stroke-width="9"/>${hoopFlames(-80, 80)}`,
    hoopFront: `<path d="${ring(0)}" fill="none" stroke="#7d1420" stroke-width="19"/><path d="${ring(0)}" fill="none" stroke="#ff5563" stroke-width="10"/>${hoopFlames(100, 260)}`,
    question: `<path d="M-15,-30 C-15,-54 21,-54 21,-29 C21,-12 3,-12 3,4" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/><circle cx="3" cy="26" r="13" fill="#fff"/><path d="M-15,-30 C-15,-54 21,-54 21,-29 C21,-12 3,-12 3,4" fill="none" stroke="#e0216b" stroke-width="12" stroke-linecap="round"/><circle cx="3" cy="26" r="7.5" fill="#e0216b"/>`,
    stars: [0, 1, 2].map((i) => `<path transform="rotate(${i * 120}) translate(0 -44)" d="M0,-15 L4.5,-5 L15,-4 L7,3.5 L9.5,14 L0,8.5 L-9.5,14 L-7,3.5 L-15,-4 L-4.5,-5Z" fill="#ffd84a" stroke="${LINE}" stroke-width="3"/>`).join(''),
    rocket: `
      <g data-part="fire"><path class="flick" d="M-196,-68 C-250,-74 -300,-58 -352,-44 C-300,-30 -250,-14 -196,-20Z" fill="#ff6a2b"/><path class="flick b" d="M-196,-60 C-236,-62 -262,-52 -292,-44 C-262,-36 -236,-26 -196,-28Z" fill="#ffd84a"/></g>
      <path d="M-120,-22 L-352,6" stroke="${LINE}" stroke-width="15" stroke-linecap="round"/><path d="M-120,-22 L-352,6" stroke="#d9b25f" stroke-width="7" stroke-linecap="round"/>
      <g stroke="${LINE}" stroke-width="7" stroke-linejoin="round">
        <path d="M-176,-66 C-206,-78 -214,-104 -240,-108 C-238,-82 -224,-62 -190,-48Z" fill="#f4b63f"/><path d="M-176,-22 C-204,-12 -214,14 -240,18 C-236,-8 -222,-28 -190,-40Z" fill="#f4b63f"/>
        <path d="M150,-70 C196,-70 232,-56 252,-34 C228,-24 192,-18 150,-18Z" fill="#f4b63f"/>
        <rect x="-196" y="-70" width="352" height="52" rx="9" fill="#d8283f"/>
      </g>
      <rect x="-192" y="-32" width="344" height="11" fill="#9d1530"/>
      <path d="${zigzag(-140, 116, -62, -30, 16)}" fill="none" stroke="#ffe08a" stroke-width="6" stroke-linejoin="round"/>
      <g fill="#1f9d8b"><rect x="-176" y="-67" width="20" height="46"/><rect x="124" y="-67" width="20" height="46"/></g>
      <g fill="#ffe08a"><rect x="-154" y="-67" width="7" height="46"/><rect x="114" y="-67" width="7" height="46"/><path d="M168,-62 C196,-60 216,-50 230,-38 C208,-46 188,-50 168,-50Z"/></g>`,
  };

  const LEGS = [
    // [ชื่อ, จุดยึด, ทิศข้อเข่า, สี, ความหนา]
    ['af', HIP, -1, FUR_FAR, 25],
    ['cf', SHOULDER, 1, FUR_FAR, 23],
    ['an', HIP, -1, FUR, 29],
    ['cn', SHOULDER, 1, FUR, 26],
  ];

  const el = (tag, parent, attrs = {}) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent?.append(node);
    return node;
  };

  MHD.createDog = (parent) => {
    const holder = el('g', parent, { class: 'dog' });
    el('defs', holder).innerHTML = `<pattern id="khaoma" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(6)">
      <rect width="24" height="24" fill="#fff6ea"/><path d="M0,6H24" stroke="#d3122f" stroke-width="12" opacity=".62"/><path d="M6,0V24" stroke="#d3122f" stroke-width="12" opacity=".62"/><path d="M0,18H24M18,0V24" stroke="#28306e" stroke-width="2.4"/></pattern>`;
    const shadow = el('ellipse', holder, { cx: 0, cy: 4, rx: 112, ry: 15, fill: '#1c0a10', opacity: 0.32 });
    const hoopBack = el('g', holder, { display: 'none' });
    hoopBack.innerHTML = PROPS.hoopBack;
    const root = el('g', holder);
    const lines = el('g', root, { fill: LINE, stroke: LINE, 'stroke-width': 10, 'stroke-linejoin': 'round' });
    const fills = el('g', root);
    const hoopFront = el('g', holder, { display: 'none' });
    hoopFront.innerHTML = PROPS.hoopFront;
    const question = el('g', holder, { display: 'none' });
    question.innerHTML = PROPS.question;
    const stars = el('g', holder, { display: 'none' });
    stars.innerHTML = PROPS.stars;

    // ทุกชิ้นวาด 2 ชั้น: เงาเส้นขอบรวมทั้งตัว กับสี จึงได้เส้นขอบเรียบไม่ตัดกันตามข้อต่อ
    const part = (name) => {
      const pair = [el('g', lines), el('g', fills)];
      pair[0].innerHTML = ART[name].line;
      pair[1].innerHTML = ART[name].fill;
      return (transform) => pair.forEach((g) => g.setAttribute('transform', transform));
    };
    const leg = ([name, joint, bend, color, width]) => {
      const line = el('path', lines, { fill: 'none', 'stroke-width': width + 10, 'stroke-linecap': 'round' });
      const linePaw = el('ellipse', lines);
      const fill = el('path', fills, { fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      const paw = el('ellipse', fills, { fill: name.endsWith('n') ? CREAM : '#cfae7c' });
      return { name, joint, bend, line, linePaw, fill, paw };
    };

    const far = [leg(LEGS[0]), leg(LEGS[1])];
    const setTail = part('tail');
    const rocket = el('g', fills, { display: 'none' });
    rocket.innerHTML = PROPS.rocket;
    const fire = rocket.querySelector('[data-part=fire]');
    const setBody = part('body');
    const near = [leg(LEGS[2]), leg(LEGS[3])];
    const setScarf = part('scarf');
    const setEarFar = part('earFar');
    const setHead = part('head');
    const mouthAt = part('mouth');
    const faceAt = part('face');
    const eyesAt = part('eyes');
    const smileAt = part('smile');
    const setEarNear = part('earNear');
    const legs = [...far, ...near];

    const draw = (p) => {
      const sx = Math.abs(p.sx) < 0.22 ? (p.sx < 0 ? -0.22 : 0.22) : p.sx; // หมุนตัว: ไม่ให้แบนจนหายไป
      root.setAttribute('transform', `translate(${p.x} ${p.y}) scale(${sx} ${p.sy}) rotate(${p.rot} ${p.bx} ${CENTER + p.by})`);
      const cx = p.bx;
      const cy = CENTER + p.by;
      const at = (offset) => {
        const [a, b] = spin(offset, p.br);
        return [cx + a, cy + b];
      };
      const body = `translate(${cx} ${cy}) rotate(${p.br})`;
      setBody(body);
      setScarf(body);
      setTail(`${body} translate(${TAIL[0]} ${TAIL[1]}) rotate(${p.tr})`);

      const onFloor = p.y > -6 && Math.abs(Math.sin((p.rot * Math.PI) / 360)) < 0.1;
      for (const l of legs) {
        const [hx, hy] = at(l.joint);
        const k = knee(hx, hy, p[l.name + 'x'], p[l.name + 'y'], l.bend, onFloor);
        const d = `M${hx.toFixed(1)},${hy.toFixed(1)} L${k.kx.toFixed(1)},${k.ky.toFixed(1)} L${k.px.toFixed(1)},${k.py.toFixed(1)}`;
        l.line.setAttribute('d', d);
        l.fill.setAttribute('d', d);
        const flat = clamp((k.py + 34) / 18, 0, 1); // 1 = วางบนพื้น 0 = ยกลอย
        for (const e of [l.linePaw, l.paw]) {
          e.setAttribute('cx', k.px + 7 * flat);
          e.setAttribute('cy', k.py + 2 * flat);
          e.setAttribute('rx', 14.5 + 4.5 * flat);
          e.setAttribute('ry', 14 - 2.5 * flat);
        }
      }

      const [nx, ny] = at(NECK);
      const head = `translate(${nx + p.hx} ${ny + p.hy}) rotate(${p.hr})`;
      setHead(head);
      faceAt(head);
      mouthAt(p.mo < 0.08 ? 'scale(0)' : `${head} translate(0 -22) scale(1 ${p.mo}) translate(0 22)`);
      const open = clamp(1 - p.eye * 1.6, 0, 1) * (p.blink ?? 1);
      eyesAt(open < 0.08 ? 'scale(0)' : `${head} translate(0 -62) scale(1 ${open}) translate(0 62)`);
      smileAt(open < 0.08 ? head : 'scale(0)');
      setEarNear(`${head} translate(-9 -84) rotate(${-14 + p.er})`);
      setEarFar(`${head} translate(52 -95) rotate(${8 + p.er * 0.8})`);

      const up = clamp(1 + p.y / 260, 0.35, 1);
      shadow.setAttribute('transform', `translate(${p.x + 14} 0) scale(${up})`);
    };

    let time = 0;
    let mode = 'idle';
    let move = null;
    let blend = null;
    let current = { ...STAND };
    let nextBlink = 2;
    let lift = 0;

    const startBlend = (duration) => {
      current.rot = ((current.rot % 360) + 540) % 360 - 180; // หมุนครบรอบแล้วถือเป็น 0
      blend = { from: { ...current }, left: duration, duration };
    };

    const idlePose = ({ level = 0, charge = 0, attentive = false } = {}) => {
      const p = pose();
      const wag = 9 + 16 * charge + (mode === 'cheer' ? 14 : 0);
      p.by = Math.sin(time * 2.4) * 1.6 + 12 * charge;
      p.sy = 1 - 0.035 * charge;
      p.tr = Math.sin(time * (7 + 9 * charge)) * wag;
      p.hy = Math.sin(time * 2.4 - 0.5) * 1.4;
      p.hr = (attentive ? -5 : 0) + Math.sin(time * 0.9) * 2;
      p.er = (attentive ? -8 : 0) - 10 * level + Math.sin(time * 1.7) * 1.5;
      p.mo = mode === 'cheer' ? 1 : 0.35 * charge;
      if (mode === 'cheer') {
        const hop = Math.abs(Math.sin(time * 6));
        p.y = -46 * hop;
        p.eye = 1;
        p.er = 12 * (1 - hop);
        p.sy = hop < 0.2 ? 0.95 : 1;
      }
      return p;
    };

    const dog = {
      node: holder,
      get busy() {
        return !!move;
      },
      // ระยะที่ขยับไปข้างๆ จากจุดยืน ให้กล้องตามได้
      get x() {
        return current.x;
      },
      // เล่นท่าตามชื่อใน MOVES ใช้เวลา duration วินาที
      play(id, duration = MHD.CONFIG.trick) {
        startBlend(0.08);
        move = { id, keys: MOVES[id], duration, t: 0 };
      },
      setMode(next) {
        if (mode === next) return;
        mode = next;
        startBlend(0.25);
        rocket.setAttribute('display', mode === 'ride' ? 'inline' : 'none');
        shadow.setAttribute('display', mode === 'ride' ? 'none' : 'inline');
        if (mode === 'ride') {
          move = null;
          lift = 0;
        }
      },
      tick(dt, input = {}) {
        time += dt;
        nextBlink -= dt;
        if (nextBlink < -0.13) nextBlink = 1.8 + Math.random() * 3;

        let target;
        let phase = null;
        if (move) {
          move.t += dt / move.duration;
          phase = Math.min(1, move.t);
          target = sample(move.keys, phase);
          target.tr += Math.sin(time * 14) * 10;
        } else if (mode === 'ride') {
          const thrust = input.thrust ?? 0;
          lift = lerp(lift, thrust, 1 - Math.exp(-dt * 5));
          target = pose(RIDE);
          target.rot = -8 - 34 * lift + Math.sin(time * 3) * 3;
          target.y = -20 + Math.sin(time * 2.2) * 9;
          target.tr = -12 + Math.sin(time * 18) * (6 + 14 * lift);
          target.er = -16 * lift + Math.sin(time * 16) * 5 * lift;
          target.eye = lift > 0.45 ? 1 : 0;
          target.mo = 0.3 + 0.7 * lift;
          fire.setAttribute('transform', `translate(-196 -44) scale(${0.25 + 1.15 * lift + Math.random() * 0.14} ${0.7 + 0.4 * lift}) translate(196 44)`);
        } else {
          target = idlePose(input);
        }

        if (blend) {
          blend.left -= dt;
          const k = EASE.io(clamp(1 - blend.left / blend.duration, 0, 1));
          for (const key of KEYS) target[key] = lerp(blend.from[key], target[key], k);
          if (blend.left <= 0) blend = null;
        }
        current = target;
        current.blink = nextBlink < 0 ? 0 : 1;
        draw(current);

        // ของประกอบฉาก
        const show = (node, on) => node.setAttribute('display', on ? 'inline' : 'none');
        const id = move?.id;
        show(hoopBack, id === 'hoop');
        show(hoopFront, id === 'hoop');
        show(question, id === 'puzzled');
        show(stars, id === 'flop' && phase > 0.45);
        if (id === 'hoop') {
          const k = Math.min(1, phase / 0.16, (1 - phase) / 0.12);
          for (const node of [hoopBack, hoopFront]) node.setAttribute('transform', `translate(24 -262) translate(0 262) scale(${clamp(k, 0.01, 1)}) translate(0 -262)`);
        }
        if (id === 'puzzled') question.setAttribute('transform', `translate(20 ${-300 - 8 * Math.sin(time * 6)}) scale(${clamp(phase * 6, 0.01, 1)})`);
        if (id === 'flop') stars.setAttribute('transform', `translate(92 -206) scale(1.25 .7) rotate(${time * 260})`);

        if (move && move.t >= 1) {
          move = null;
          startBlend(0.18);
        }
      },
    };
    draw(current);
    return dog;
  };

  MHD.MOVES = Object.keys(MOVES);
})();
