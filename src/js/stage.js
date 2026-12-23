// ฉากงานวัด กล้อง หอวัดเสียง และเอฟเฟกต์
// พิกัดโลก: กว้าง 1600 สูง 900 พื้นเวทีที่น้องหมายืนอยู่ที่ y = 752
(() => {
  const MHD = (globalThis.MHD ??= {});
  const NS = 'http://www.w3.org/2000/svg';
  const FLOOR = 752;
  const SKY_PAN = 1500; // ช่วงโชว์: กล้องลอยขึ้นได้สูงสุดเท่านี้

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  let seed = 11;
  const rnd = (lo = 0, hi = 1) => lo + (((seed = (seed * 16807) % 2147483647) / 2147483647) * (hi - lo));

  const BULB = ['#fff3c4', '#ff8fb5', '#ffd84a', '#8df0d2', '#ff9a5c'];
  // แบ่งเป็น 3 กลุ่ม กะพริบสลับกันตาม data-beat ของชั้นภาพ
  const bulbs = (points, r = 7) =>
    [0, 1, 2]
      .map((k) => `<g class="b${k}">${points.map(([x, y], i) => (i % 3 === k ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${BULB[i % BULB.length]}"/>` : '')).join('')}</g>`)
      .join('');
  // สายไฟห้อยระหว่าง 2 จุด
  const garland = (x0, y0, x1, y1, sag, n, r) => {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 + sag;
    const at = (t) => [(1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1];
    return `<path d="M${x0},${y0} Q${cx},${cy} ${x1},${y1}" fill="none" stroke="#06202b" stroke-width="3"/>${bulbs(range(n).map((i) => at((i + 0.5) / n)), r)}`;
  };
  const line = (x0, y0, x1, y1, n) => range(n).map((i) => [lerp(x0, x1, i / (n - 1)), lerp(y0, y1, i / (n - 1))]);
  // ชายผ้าหยักโค้ง
  const scallops = (x0, x1, top, depth, n) => {
    const w = (x1 - x0) / n;
    return `M${x0},${top} ${range(n).map((i) => `Q${x0 + w * (i + 0.5)},${top + depth * 2} ${x0 + w * (i + 1)},${top}`).join(' ')}`;
  };
  const cloud = (x, y, s, fill, edge) =>
    `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-120,30 C-150,30 -152,-8 -118,-8 C-112,-46 -58,-52 -44,-22 C-26,-66 44,-62 48,-16 C74,-36 116,-18 106,8 C134,8 134,30 112,30Z" fill="${fill}"/><path d="M-96,6 C-92,-22 -56,-24 -50,0 M-22,2 C-20,-36 34,-34 32,2 M58,8 C62,-10 90,-8 88,10" fill="none" stroke="${edge}" stroke-width="7" stroke-linecap="round"/></g>`;

  // ---------- ท้องฟ้าและวัดไกลๆ ----------
  const chedi = (x, base, h, fill, trim) => `<g transform="translate(${x} ${base}) scale(${h / 500})">
    <path d="M-150,0 L-150,-34 L-128,-34 L-128,-66 L-106,-66 L-106,-96 C-112,-150 -74,-176 -62,-230 L-40,-230 L-40,-252 L-26,-252 C-18,-330 -8,-420 0,-500 C8,-420 18,-330 26,-252 L40,-252 L40,-230 L62,-230 C74,-176 112,-150 106,-96 L106,-66 L128,-66 L128,-34 L150,-34 L150,0Z" fill="${fill}"/>
    <path d="M-128,-50H128M-106,-82H106M-40,-241H40M-24,-276H24M-20,-300H20M-16,-326H16" stroke="${trim}" stroke-width="6" opacity=".75"/></g>`;
  const trees = (y, fill, n, r) => `<g fill="${fill}">${range(n).map((i) => `<circle cx="${-420 + (i * 2440) / n + rnd(-20, 20)}" cy="${y + rnd(-18, 18)}" r="${r + rnd(-14, 22)}"/>`).join('')}<rect x="-900" y="${y}" width="3400" height="420"/></g>`;

  const FAR = () => `
    <defs>
      <linearGradient id="sky" gradientUnits="userSpaceOnUse" x1="0" y1="-1100" x2="0" y2="780"><stop offset="0" stop-color="#04131f"/><stop offset=".55" stop-color="#0a3044"/><stop offset="1" stop-color="#1c6572"/></linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="#ff9d6e" stop-opacity=".55"/><stop offset="1" stop-color="#ff9d6e" stop-opacity="0"/></radialGradient>
    </defs>
    <rect x="-1200" y="-2600" width="4000" height="5200" fill="url(#sky)"/>
    <g data-depth=".45">
      <g fill="#e9fbff">${range(110).map(() => `<circle cx="${rnd(-300, 1900).toFixed(0)}" cy="${rnd(-760, 460).toFixed(0)}" r="${rnd(1.4, 3.6).toFixed(1)}"/>`).join('')}</g>
      <g transform="translate(960 -420)"><circle r="150" fill="#fff0c2" opacity=".16"/><circle r="122" fill="#fff2cc"/><g fill="#ecd9a2"><circle cx="-52" cy="-48" r="17"/><circle cx="66" cy="36" r="13"/><circle cx="-70" cy="34" r="9"/>
        <path d="M-14,64 C-34,40 -20,10 4,12 C0,-2 6,-14 16,-16 C6,-36 6,-60 16,-62 C26,-60 26,-36 26,-18 C34,-40 46,-56 54,-50 C60,-42 46,-20 38,-10 C50,0 48,16 36,20 C44,40 36,60 22,66Z"/></g></g>
    </g>
    <g data-depth=".7">
      ${cloud(520, -250, 1.25, '#1a5a6b', '#2f7d8c')}${cloud(1180, -120, 0.9, '#1a5a6b', '#2f7d8c')}${cloud(1080, -640, 1.4, '#164f61', '#2a7383')}${cloud(430, -760, 1, '#164f61', '#2a7383')}${cloud(800, -1020, 1.6, '#123f52', '#245f70')}
      <ellipse cx="800" cy="770" rx="1250" ry="330" fill="url(#glow)"/>
      ${chedi(96, 770, 500, '#1f6b78', '#f1c768')}${chedi(330, 780, 330, '#195b69', '#f1c768')}
      ${trees(752, '#124a57', 34, 52)}
      <path d="M1370,410 L1276,790 M1370,410 L1464,790 M1310,650H1430" stroke="#0c3340" stroke-width="16" stroke-linecap="round"/>
    </g>`;

  // ---------- ชิงช้าสวรรค์ แยกชั้นเพื่อให้หมุนลื่น ----------
  const WHEEL = [1370, 410];
  const WHEEL_SIZE = 302;
  const WHEEL_ART = () => {
    const spokes = range(12).map((i) => {
      const a = (i * Math.PI) / 6;
      return [Math.cos(a), Math.sin(a)];
    });
    return `<g fill="none" stroke="#e8517f" stroke-width="5">${spokes.map(([x, y]) => `<path d="M0,0L${(x * 246).toFixed(1)},${(y * 246).toFixed(1)}"/>`).join('')}<circle r="150"/></g>
      <circle r="246" fill="none" stroke="#ffd15c" stroke-width="9"/>
      ${bulbs(range(48).map((i) => [Math.cos((i * Math.PI) / 24) * 246, Math.sin((i * Math.PI) / 24) * 246]), 5.5)}
      ${spokes.map(([x, y], i) => `<g transform="translate(${(x * 270).toFixed(1)} ${(y * 270).toFixed(1)})"><circle r="27" fill="${['#ff5d8f', '#2fb8a6', '#ffc93c', '#5aa9ff'][i % 4]}"/><circle r="27" fill="none" stroke="#fff" stroke-width="4"/><circle r="10" fill="#fff6d8"/></g>`).join('')}
      <circle r="34" fill="#ffd15c"/><circle r="17" fill="#e0216b"/>`;
  };

  // ---------- เวที ----------
  const stall = (x, w, name, a, b, goods) => {
    const n = 7;
    const s = w / n;
    return `<g transform="translate(${x} 0)">
      <rect x="10" y="640" width="${w - 20}" height="170" fill="#7a3a22"/><rect x="18" y="648" width="${w - 36}" height="110" fill="#ffcf73"/>${goods}
      <rect x="4" y="752" width="${w - 8}" height="66" fill="${a}"/><rect x="4" y="752" width="${w - 8}" height="12" fill="#fff" opacity=".55"/>
      ${range(n).map((i) => `<path d="M${i * s},584 L${(i + 1) * s},584 L${(i + 1) * s + (i + 1 - n / 2) * 4},652 Q${(i + 0.5) * s + (i + 0.5 - n / 2) * 4},676 ${i * s + (i - n / 2) * 4},652Z" fill="${i % 2 ? '#fff7ea' : b}"/>`).join('')}
      <rect x="${w / 2 - 78}" y="522" width="156" height="58" rx="10" fill="${a}" stroke="#ffe08a" stroke-width="5"/><text x="${w / 2}" y="562" text-anchor="middle" font-family="Pattaya" font-size="38" fill="#fff">${name}</text>
      ${bulbs(line(6, 586, w - 6, 586, 9), 6)}</g>`;
  };
  const candy = range(6).map((i) => `<g transform="translate(${44 + i * 33} ${712 - (i % 2) * 16})"><path d="M0,8V44" stroke="#b98a4a" stroke-width="4"/><circle cy="-6" r="19" fill="${i % 3 ? '#ff9cc0' : '#9be3ff'}"/><circle cx="-5" cy="-12" r="7" fill="#fff" opacity=".5"/></g>`).join('');
  const balloons = range(18).map((i) => `<ellipse cx="${46 + (i % 6) * 34}" cy="${676 + Math.floor(i / 6) * 30}" rx="13" ry="15" fill="${['#e8384a', '#2f86d6', '#ffc93c', '#1fa38a'][(i * 7) % 4]}"/>`).join('');

  // โบสถ์ไทยในฉากวาด: หลังคาจั่วแอ่นซ้อน 3 ชั้น ช่อฟ้า หางหงส์
  const gable = (w, h, k = 1) =>
    `M0,${-h * k} C${-w * 0.13 * k},${-h * 0.52 * k} ${-w * 0.52 * k},${-h * 0.17 * k} ${-w * k},0 H${w * k} C${w * 0.52 * k},${-h * 0.17 * k} ${w * 0.13 * k},${-h * 0.52 * k} 0,${-h * k}Z`;
  const roof = (y, w, h) => `<g transform="translate(0 ${y})">
    <path d="${gable(w, h)}" fill="#e8662c"/><path d="${gable(w, h, 0.84)}" fill="#1c8a68"/><path d="${gable(w, h, 0.7)}" fill="#f0843a"/>
    <path d="M${-w - 13},-20 C${-w - 14},-6 ${-w - 6},1 ${-w},0 C${-w * 0.52},${-h * 0.17} ${-w * 0.13},${-h * 0.52} 0,${-h} C${w * 0.13},${-h * 0.52} ${w * 0.52},${-h * 0.17} ${w},0 C${w + 6},1 ${w + 14},-6 ${w + 13},-20" fill="none" stroke="#ffd15c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-5,${-h + 6} C-9,${-h - 10} 5,${-h - 20} -3,${-h - 42} C11,${-h - 28} 10,${-h - 8} 6,${-h + 6}Z" fill="#ffd15c"/></g>`;
  const temple = (x) => `<g transform="translate(${x} 652)">
    ${roof(-166, 60, 128)}${roof(-134, 80, 134)}
    <rect x="-84" y="-98" width="168" height="110" fill="#fff4dc"/><rect x="-84" y="-98" width="168" height="14" fill="#d9b98a"/>
    <path d="M-17,12 V-46 C-17,-62 -8,-66 0,-80 C8,-66 17,-62 17,-46 V12Z" fill="#a5142b" stroke="#ffd15c" stroke-width="6"/>
    <g fill="#c9403a"><rect x="-80" y="-98" width="15" height="110"/><rect x="-45" y="-98" width="15" height="110"/><rect x="30" y="-98" width="15" height="110"/><rect x="65" y="-98" width="15" height="110"/></g>
    ${roof(-94, 104, 142)}<path d="${gable(104, 142, 0.56)}" transform="translate(0 -96)" fill="#a5142b"/><circle cy="-116" r="10" fill="#ffd15c"/><circle cy="-116" r="4.5" fill="#a5142b"/></g>`;

  const curtain = (flip) => `<g transform="translate(800 0) scale(${flip} 1)">
    <path d="M-372,176 L-208,176 C-214,300 -262,392 -330,468 C-318,560 -322,640 -330,704 L-372,704Z" fill="#c2182f"/>
    <path d="M-340,176 C-340,300 -352,400 -360,470 L-372,470 L-372,176Z M-286,176 C-290,290 -318,390 -344,462 L-352,462 C-326,380 -312,280 -314,176Z M-236,176 C-244,290 -286,390 -332,460 L-338,462 C-300,380 -266,280 -262,176Z" fill="#8c0f26"/>
    <path d="M-352,476 C-346,560 -350,640 -354,704 L-342,704 C-336,640 -334,560 -340,476Z" fill="#8c0f26"/>
    <path d="M-374,456 C-354,470 -340,470 -324,458 L-320,476 C-338,490 -356,490 -374,476Z" fill="#ffd15c"/><path d="M-346,484 l-8,34 h18z" fill="#ffd15c"/></g>`;

  const horn = (flip) => `<g transform="translate(${flip > 0 ? 1206 : 394} 262) scale(${flip} 1)">
    <path d="M-6,-10 h22 v20 h-22z" fill="#5d6a72"/><path d="M14,-13 C34,-15 52,-34 66,-52 L66,52 C52,34 34,15 14,13Z" fill="#c9d3d8"/><path d="M14,2 C34,4 52,22 66,40 L66,52 C52,34 34,15 14,13Z" fill="#8f9ca3"/><ellipse cx="67" cy="0" rx="13" ry="53" fill="#eef3f5"/><ellipse cx="68" cy="0" rx="8" ry="42" fill="#3f4b52"/></g>`;

  const STAGE = () => `
    <defs>
      <linearGradient id="paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#39b3b4"/><stop offset="1" stop-color="#cdf0da"/></linearGradient>
      <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf" stop-opacity=".55"/><stop offset="1" stop-color="#fff6cf" stop-opacity="0"/></linearGradient>
      <clipPath id="canvas"><rect x="428" y="150" width="744" height="556"/></clipPath>
    </defs>
    <g data-depth="1">
      <rect x="-1200" y="786" width="4000" height="1600" fill="#0e3541"/>
      <path d="M-1200,786 H2800 V812 C2200,836 1900,806 1500,826 C1100,840 500,836 100,822 C-200,812 -700,834 -1200,812Z" fill="#164a56"/>
      ${garland(800, 40, -60, 330, 150, 16, 8)}${garland(800, 40, 60, 90, 130, 14, 8)}${garland(800, 40, 1660, 330, 150, 16, 8)}${garland(800, 40, 1540, 90, 130, 14, 8)}
      ${stall(-62, 236, 'สายไหม', '#e0216b', '#ff7aa8', candy)}${stall(1392, 236, 'ปาโป่ง', '#1d7fc4', '#4cb2f0', balloons)}

      <g clip-path="url(#canvas)">
        <rect x="428" y="150" width="744" height="556" fill="url(#paint)"/>
        <circle cx="800" cy="470" r="236" fill="#ffeeb0"/><circle cx="800" cy="470" r="190" fill="#fff7d8"/>
        ${cloud(620, 300, 0.95, '#ffb9c9', '#fff0f2')}${cloud(1006, 270, 0.8, '#ffb9c9', '#fff0f2')}
        ${temple(556)}${temple(1044)}
        <path d="M400,652 C500,596 600,640 700,646 C800,652 900,650 960,630 C1040,606 1120,612 1200,650 V720 H400Z" fill="#2aa37a"/><path d="M400,684 C520,650 660,676 800,680 C940,684 1080,656 1200,682 V720 H400Z" fill="#1c7f61"/>
      </g>
      ${curtain(1)}${curtain(-1)}

      <path d="M388,704 H1212 L1300,806 H300Z" fill="#b9683a"/>
      <path d="M388,704 H1212 L1224,718 H376Z" fill="#7f3f22"/>
      <g stroke="#94502a" stroke-width="4">${range(13).map((i) => `<path d="M${420 + i * 63},718 L${(300 + ((420 + i * 63 - 376) / 848) * 1000).toFixed(0)},806"/>`).join('')}<path d="M356,744H1244M328,774H1272"/></g>
      <ellipse cx="800" cy="${FLOOR + 6}" rx="300" ry="42" fill="#ffd9a0" opacity=".42"/>
      <rect x="292" y="800" width="1016" height="22" fill="#e9a94f"/><rect x="292" y="800" width="1016" height="7" fill="#ffe08a"/>
      <rect x="300" y="822" width="1000" height="500" fill="#e0216b"/>
      ${range(20).map((i) => `<path d="M${300 + i * 50},822 h25 v500 h-25z" fill="${i % 2 ? '#ff6d9f' : '#c2145a'}"/>`).join('')}
      <path d="${scallops(300, 1300, 822, 34, 8)}Z" fill="#ffd15c"/><path d="${scallops(300, 1300, 822, 23, 8)}Z" fill="#fff7ea"/>
      ${bulbs(line(312, 811, 1288, 811, 25), 7)}

      <path class="beam" d="M700,176 L900,176 L1080,${FLOOR + 20} L520,${FLOOR + 20}Z" fill="url(#beam)"/>
      ${[404, 1196].map((x) => `<rect x="${x - 20}" y="120" width="40" height="590" fill="#fff3da"/>${range(10).map((i) => `<path d="M${x - 20},${136 + i * 58} l40,-22 v28 l-40,22z" fill="#e0216b"/>`).join('')}<path d="M${x + 12},120 h8 v590 h-8z" fill="#7a2a1c" opacity=".28"/><rect x="${x - 27}" y="694" width="54" height="20" rx="4" fill="#f4b63f"/>`).join('')}
      <path d="M336,122 L800,16 L1264,122Z" fill="#a5142b"/><path d="M336,122 L800,16 L1264,122" fill="none" stroke="#ffd15c" stroke-width="13" stroke-linejoin="round"/>
      <path d="M336,122 C312,116 296,96 300,70 C318,92 336,100 360,108Z M1264,122 C1288,116 1304,96 1300,70 C1282,92 1264,100 1240,108Z M800,16 C786,-14 806,-36 800,-70 C820,-38 816,-14 800,16Z" fill="#ffd15c"/>
      <path d="M356,122 H1244 V170 ${range(9).map((i) => { const w = 888 / 9; const x = 1244 - w * i; return `Q${x - w / 2},244 ${x - w},170`; }).join(' ')}Z" fill="#c2182f"/>
      <path d="M1244,170 ${range(9).map((i) => { const w = 888 / 9; const x = 1244 - w * i; return `Q${x - w / 2},244 ${x - w},170`; }).join(' ')}" fill="none" stroke="#ffd15c" stroke-width="10"/>
      <rect x="348" y="116" width="904" height="16" rx="6" fill="#ffd15c"/>${bulbs(line(364, 124, 1236, 124, 25), 7)}
      ${horn(1)}${horn(-1)}
    </g>`;

  const heads = (list) => list.map(([x, y, r, kind]) => `<g transform="translate(${x} ${y})"><circle r="${r}"/><path d="M${-r * 1.7},${r * 3} C${-r * 1.7},${r * 1.1} ${r * 1.7},${r * 1.1} ${r * 1.7},${r * 3} V900 H${-r * 1.7}Z"/>${kind === 'bun' ? `<circle cy="${-r * 1.1}" r="${r * 0.45}"/>` : ''}${kind === 'dog' ? `<path d="M${-r * 0.9},${-r * 0.2} L${-r * 0.8},${-r * 1.7} L${-r * 0.1},${-r * 0.8}Z M${r * 0.9},${-r * 0.2} L${r * 0.8},${-r * 1.7} L${r * 0.1},${-r * 0.8}Z"/>` : ''}</g>`).join('');
  const CROWD = `<g data-depth="1.15" fill="#07222d">${heads([[60, 868, 34, ''], [170, 884, 30, 'bun'], [396, 892, 26, 'dog'], [1216, 890, 28, ''], [1424, 872, 32, 'dog'], [1540, 886, 34, 'bun']])}</g>`;

  // ---------- หอวัดเสียง ----------
  const SCALE_LO = -8;
  const SCALE_HI = 21;
  const TRACK = 560;
  const towerY = (st) => -34 - ((clamp(st, SCALE_LO, SCALE_HI) - SCALE_LO) / (SCALE_HI - SCALE_LO)) * TRACK;
  const ZONE = [['#1f74c4', '#fff'], ['#0f7f6b', '#fff'], ['#ffc02e', '#3d1a06'], ['#d2500d', '#fff'], ['#c9163e', '#fff']];
  const TOWER = () => {
    const top = towerY(SCALE_HI);
    return `
      <ellipse cx="0" cy="8" rx="104" ry="16" fill="#04161e" opacity=".45"/>
      <path d="M-86,6 L-66,-40 H66 L86,6Z" fill="#7a0f24"/><path d="M-86,6 H86 V-8 H-86Z" fill="#ffd15c"/>
      <rect x="-68" y="${top - 26}" width="136" height="${-top + 6}" rx="16" fill="#8e1230" stroke="#ffd15c" stroke-width="8"/>
      <path d="M-68,${top - 18} C-60,${top - 78} 60,${top - 78} 68,${top - 18}Z" fill="#c2182f" stroke="#ffd15c" stroke-width="8" stroke-linejoin="round"/>
      <g data-part="bell"><path d="M-30,${top - 70} C-28,${top - 116} 28,${top - 116} 30,${top - 70} L38,${top - 58} H-38Z" fill="#ffd15c" stroke="#7a3a12" stroke-width="5" stroke-linejoin="round"/><path d="M-18,${top - 74} C-18,${top - 98} -6,${top - 102} 0,${top - 102}" fill="none" stroke="#fff3c4" stroke-width="6" stroke-linecap="round"/><circle cy="${top - 50}" r="9" fill="#7a3a12"/></g>
      <rect x="-50" y="${top}" width="100" height="${TRACK}" fill="#3c0716"/>
      ${MHD.TIERS.map((t, i) => `<rect class="zone" data-tier="${t.id}" x="-48" y="${(towerY(t.hi) + 2).toFixed(1)}" width="96" height="${(towerY(t.lo) - towerY(t.hi) - 4).toFixed(1)}" rx="7" fill="${ZONE[i][0]}"/>`).join('')}
      <path data-part="thread" d="M-50,0H60" stroke="#fff" stroke-width="6"/>
      ${MHD.TIERS.map((t, i) => {
        const y1 = towerY(t.hi);
        const y0 = towerY(t.lo);
        const mid = (y0 + y1) / 2;
        return `<g class="zone" data-tier="${t.id}"><g text-anchor="middle" font-family="Mitr" fill="${ZONE[i][1]}" stroke="${ZONE[i][0]}" stroke-width="7" stroke-linejoin="round" paint-order="stroke"><text y="${(mid + 1).toFixed(1)}" font-weight="600" font-size="25">${t.name}</text><text y="${(mid + 25).toFixed(1)}" font-size="20">${t.points}</text></g>
          <rect class="ring" x="-52" y="${(y1 - 1).toFixed(1)}" width="104" height="${(y0 - y1 + 2).toFixed(1)}" rx="10" fill="none" stroke="#fff" stroke-width="7"/><path class="ring" d="M-60,${mid.toFixed(1)} l-34,-22 v44z" fill="#fff" stroke="#8e1230" stroke-width="5" stroke-linejoin="round"/></g>`;
      }).join('')}
      ${bulbs([...line(-59, top, -59, -34, 14), ...line(59, top, 59, -34, 14)], 5)}
      <g data-part="bone"><g transform="translate(94 0)"><path d="M-30,-9 C-34,-24 -14,-28 -10,-14 L22,-14 C26,-28 46,-24 42,-9 C46,-6 46,6 42,9 C46,24 26,28 22,14 L-10,14 C-14,28 -34,24 -30,9 C-34,6 -34,-6 -30,-9Z" fill="#fff" stroke="#2b120c" stroke-width="6" stroke-linejoin="round"/></g></g>`;
  };

  const el = (tag, parent, attrs = {}) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent.append(node);
    return node;
  };

  MHD.createStage = (host) => {
    const layer = (name, html) => {
      const svg = el('svg', host, { class: `layer ${name}`, 'aria-hidden': 'true' });
      svg.innerHTML = html;
      return svg;
    };
    const layers = [layer('far', FAR()), layer('wheel', WHEEL_ART()), layer('stage', STAGE())];
    const actors = layer('actors', `<g data-slot="waves"></g><g data-slot="popups"></g><g data-slot="dog"></g><g data-slot="tower">${TOWER()}</g><g data-slot="fx"></g>${CROWD}`);
    layers.push(actors);
    // ชิงช้าเป็นชั้นเล็กเท่าตัวเอง browser จะได้หมุนโดยไม่ต้องวาดทั้งจอใหม่
    const [wheel] = layers.splice(1, 1);
    wheel.setAttribute('viewBox', `${-WHEEL_SIZE} ${-WHEEL_SIZE} ${WHEEL_SIZE * 2} ${WHEEL_SIZE * 2}`);
    const slot = (name) => actors.querySelector(`[data-slot=${name}]`);
    const depths = layers.flatMap((s) => [...s.querySelectorAll('[data-depth]')]).map((g) => [g, Number(g.dataset.depth)]);
    const dogSlot = slot('dog');
    const towerSlot = slot('tower');
    const bone = towerSlot.querySelector('[data-part=bone]');
    const thread = towerSlot.querySelector('[data-part=thread]');
    const bell = towerSlot.querySelector('[data-part=bell]');
    const zones = [...towerSlot.querySelectorAll('.zone')];

    // คลื่นเสียงจากลำโพงฮอร์น สว่างตามความดัง
    const waves = slot('waves');
    waves.innerHTML = [-1, 1].map((f) => `<g transform="translate(${f > 0 ? 1206 : 394} 262) scale(${f} 1)" fill="none" stroke="#fff3c4" stroke-width="8" stroke-linecap="round">${[0, 1, 2].map((i) => `<path d="M${98 + i * 24},${-30 - i * 15} Q${116 + i * 28},0 ${98 + i * 24},${30 + i * 15}"/>`).join('')}</g>`).join('');
    const wavePaths = [...waves.querySelectorAll('path')];

    // ---------- กล้อง ----------
    let size = { w: 1280, h: 720 };
    let shot = 'home';
    let cam = null;
    let altitude = 0;
    let loud = 0;
    let boneAt = SCALE_LO;
    let towerShown = 0;
    let swing = 0;
    let beat = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let place = { dogX: 800, dogScale: 1.35, towerX: 270, towerScale: 1, follow: 0 };

    // กล้องและตำแหน่งของแต่ละหน้า จอแนวนอนเห็นเวทีสูง 900 เต็มจอเสมอ
    const frame = () => {
      const aspect = size.w / size.h;
      const narrow = aspect < 1.05;
      const panels = shot === 'home' || shot === 'result';
      let h = Math.max(900, 430 / aspect);
      let bottom = 900;
      const p = { dogX: 800, dogScale: panels ? 1.35 : 1.14, towerX: 0, towerScale: 1.02 };
      if (narrow && panels) {
        // น้องหมาอยู่ครึ่งบน แผงข้อมูลอยู่ครึ่งล่าง
        h = Math.max(1240, 540 / aspect);
        bottom = FLOOR + 40 + h * (shot === 'home' ? 0.54 : 0.6);
        p.dogScale = 1.2;
      }
      const w = Math.min(2160, h * aspect);
      const left = 800 - w / 2;
      p.towerX = left + Math.max(120, w * 0.155);
      if (narrow && !panels) {
        p.towerX = left + 82;
        p.towerScale = 0.82;
        const from = shot === 'live' ? 200 : 8; // เว้นที่ให้หอวัดเสียงและกระดูก
        const room = w - from - 12;
        p.dogScale = clamp(room / 285, 0.7, 1.14);
        p.dogX = left + from + 136 * p.dogScale + (room - 285 * p.dogScale) / 2;
      }
      // จอแคบ: ท่าที่วิ่งไปข้างๆ กล้องเลื่อนตาม น้องหมาจะได้ไม่หลุดขอบ
      const margin = left + w - (p.dogX + 149 * p.dogScale);
      p.follow = clamp(1 - margin / (160 * p.dogScale), 0, 0.9);
      return { cam: { x: left, w, bottom }, place: p };
    };

    const apply = () => {
      const h = (cam.w * size.h) / size.w;
      const box = `${cam.x.toFixed(2)} ${(cam.bottom - h).toFixed(2)} ${cam.w.toFixed(2)} ${h.toFixed(2)}`;
      for (const s of layers) s.setAttribute('viewBox', box);
      const pan = altitude * SKY_PAN;
      for (const [g, d] of depths) g.setAttribute('transform', `translate(0 ${(pan * d).toFixed(1)})`);
      const k = size.w / cam.w;
      wheel.style.width = wheel.style.height = `${(WHEEL_SIZE * 2 * k).toFixed(1)}px`;
      wheel.style.translate = `${((WHEEL[0] - WHEEL_SIZE - cam.x) * k).toFixed(1)}px ${((WHEEL[1] - WHEEL_SIZE + pan * 0.7 - (cam.bottom - h)) * k).toFixed(1)}px`;
    };

    // ---------- เอฟเฟกต์ ----------
    const fxSlot = slot('fx');
    const pool = range(110).map(() => ({ node: el('circle', fxSlot, { r: 0 }), life: 0 }));
    let cursor = 0;
    const burst = (x, y, { n = 14, colors = BULB, speed = 380, size: r = 8, life = 0.9, gravity = 700, up = 0, drag = 0.985 } = {}) => {
      for (let i = 0; i < n; i++) {
        const p = pool[(cursor = (cursor + 1) % pool.length)];
        const a = Math.random() * Math.PI * 2;
        const v = speed * (0.35 + Math.random() * 0.65);
        Object.assign(p, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, r: r * (0.6 + Math.random() * 0.8), life: life * (0.7 + Math.random() * 0.5), age: 0, gravity, drag });
        p.node.setAttribute('fill', colors[Math.floor(Math.random() * colors.length)]);
      }
    };
    const popups = [];
    const popupSlot = slot('popups'); // อยู่หลังน้องหมา ชื่อท่าจะได้ไม่บังตัว
    // [x, y, ขนาด, ลอยขึ้นเร็วแค่ไหน] ลอยข้างน้องหมา จอแคบใช้ที่ว่างเหนือหัวแทน ชิดใต้ป้ายคำสั่ง (under = ขอบล่างของป้าย หน่วย px)
    const spot = (under) => {
      if (place.dogX + 420 * place.dogScale < cam.x + cam.w) return [place.dogX + 325 * place.dogScale, FLOOR - 270 * place.dogScale, 1, 46];
      const y = cam.bottom - (size.h - under) * (cam.w / size.w) + 104;
      return [cam.x + cam.w * 0.66, Math.min(y, FLOOR - 360), 0.78, 16];
    };
    const popup = (big, small, color, under) => {
      const [middle, y, most, rise] = spot(under);
      const g = el('g', popupSlot, { 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: '#4a0a1c', 'stroke-linejoin': 'round' });
      const a = el('text', g, { 'font-family': 'Pattaya', 'font-size': 92, fill: color, 'stroke-width': 18 });
      a.textContent = big;
      const b = el('text', g, { y: 58, 'font-family': 'Mitr', 'font-weight': 600, 'font-size': 48, fill: '#fff', 'stroke-width': 14 });
      b.textContent = small;
      // ชื่อยาวบนจอแคบ: ย่อและเลื่อนให้อยู่ระหว่างหอวัดเสียงกับขอบจอ
      const wide = a.getBBox().width + 20;
      const [left, right] = [cam.x + 140, cam.x + cam.w - 8];
      const size = Math.min(most, (right - left) / wide);
      const x = clamp(middle, left + (wide * size) / 2, right - (wide * size) / 2);
      popups.push({ g, x, y, size, rise, age: 0 });
    };

    const stage = {
      dogSlot,
      setShot(name) {
        shot = name;
        actors.classList.toggle('tower-on', name === 'live'); // หน้าอื่นหอเลื่อนออกนอกจอ
        stage.setTarget(0);
      },
      resize(w, h) {
        size = { w: Math.max(1, w), h: Math.max(1, h) };
        const f = frame();
        cam = f.cam;
        place = f.place;
        apply();
      },
      // tierId = 0 คือไม่มีเป้า, soon = เป้าของคำสั่งถัดไป ให้เตรียมเสียง
      setTarget(tierId, soon = false) {
        towerSlot.classList.toggle('aiming', !!tierId);
        towerSlot.classList.toggle('soon', soon);
        for (const z of zones) z.classList.toggle('on', Number(z.dataset.tier) === tierId);
      },
      ring() {
        swing = 0.9;
      },
      get altitude() {
        return altitude;
      },
      popup,
      sparkle(under) {
        const [x, y] = spot(under);
        burst(x, y, { n: 16, speed: 460 });
        burst(place.dogX, FLOOR - 10, { n: 8, speed: 220, size: 6, colors: ['#ffe9c4', '#d9a066'], up: 60, life: 0.5 });
      },
      dust() {
        burst(place.dogX, FLOOR - 6, { n: 12, speed: 260, size: 9, colors: ['#e9c79a', '#c08a55'], up: 40, life: 0.55 });
      },
      firework() {
        const h = (cam.w * size.h) / size.w;
        const color = BULB[1 + Math.floor(Math.random() * (BULB.length - 1))];
        burst(cam.x + cam.w * (0.12 + Math.random() * 0.76), cam.bottom - h * (0.5 + Math.random() * 0.42), { n: 18, speed: 430, size: 7, colors: [color, '#fff3c4'], gravity: 240, life: 1 });
      },
      confetti() {
        const h = (cam.w * size.h) / size.w;
        for (const side of [0.08, 0.92]) burst(cam.x + cam.w * side, cam.bottom - h * 0.55, { n: 7, speed: 520, size: 9, up: 420, gravity: 620, life: 1.9, drag: 0.98 });
      },
      tick(dt, { semis = null, level = 0, altitude: goal = 0, aside = 0 } = {}) {
        const f = frame();
        const ease = 1 - Math.exp(-dt * 6);
        const moving = Math.abs(cam.x - f.cam.x) + Math.abs(cam.w - f.cam.w) + Math.abs(cam.bottom - f.cam.bottom) > 0.2;
        for (const key of ['x', 'w', 'bottom']) cam[key] = moving ? lerp(cam[key], f.cam[key], ease) : f.cam[key];
        for (const key of Object.keys(place)) place[key] = lerp(place[key], f.place[key], ease);
        const before = altitude;
        altitude = Math.abs(goal - altitude) < 0.0005 ? goal : lerp(altitude, goal, 1 - Math.exp(-dt * (goal > altitude ? 2.2 : 2.6)));
        if (moving || altitude !== before) apply();

        const lit = still.matches ? 3 : Math.floor(performance.now() / 600) % 3;
        if (lit !== beat) {
          beat = lit;
          for (const s of [...layers, wheel]) s.dataset.beat = beat;
        }

        // น้องหมาอยู่กลางจอเสมอแม้กล้องลอยขึ้นฟ้า
        const rise = clamp(altitude * 5, 0, 1) * 60;
        dogSlot.setAttribute('transform', `translate(${(place.dogX - (26 + aside * place.follow) * place.dogScale).toFixed(2)} ${(FLOOR - rise).toFixed(2)}) scale(${place.dogScale.toFixed(3)})`);

        towerShown = lerp(towerShown, actors.classList.contains('tower-on') ? 1 : 0, ease);
        towerSlot.setAttribute('transform', `translate(${(place.towerX - (1 - towerShown) * 460).toFixed(2)} 826) scale(${place.towerScale.toFixed(3)})`);
        towerSlot.setAttribute('visibility', towerShown < 0.01 ? 'hidden' : 'visible');
        boneAt = lerp(boneAt, semis ?? SCALE_LO, 1 - Math.exp(-dt * (semis == null ? 7 : 22)));
        for (const node of [bone, thread]) {
          node.setAttribute('transform', `translate(0 ${towerY(boneAt).toFixed(1)})`);
          node.setAttribute('opacity', semis == null ? 0.5 : 1);
        }
        if (swing > 0) {
          swing = Math.max(0, swing - dt);
          bell.setAttribute('transform', `rotate(${(Math.sin(swing * 34) * 20 * swing).toFixed(2)} 0 ${towerY(SCALE_HI) - 112})`);
        }

        loud = lerp(loud, level, 1 - Math.exp(-dt * 14));
        waves.setAttribute('transform', `translate(0 ${(altitude * SKY_PAN).toFixed(1)})`);
        wavePaths.forEach((w, i) => w.setAttribute('opacity', clamp(loud * 3 - (i % 3), 0, 1).toFixed(2)));

        for (const p of pool) {
          if (p.life <= 0) continue;
          p.age += dt;
          if (p.age >= p.life) {
            p.life = 0;
            p.node.setAttribute('r', 0);
            continue;
          }
          p.vx *= p.drag;
          p.vy = p.vy * p.drag + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.node.setAttribute('cx', p.x.toFixed(1));
          p.node.setAttribute('cy', p.y.toFixed(1));
          p.node.setAttribute('r', (p.r * (1 - (p.age / p.life) ** 2)).toFixed(1));
        }
        for (let i = popups.length - 1; i >= 0; i--) {
          const p = popups[i];
          p.age += dt;
          if (p.age > 1.25) {
            p.g.remove();
            popups.splice(i, 1);
            continue;
          }
          const pop = p.age < 0.16 ? 0.5 + (p.age / 0.16) * 0.62 : 1.12 - Math.min(0.12, (p.age - 0.16) * 1.2);
          p.g.setAttribute('transform', `translate(${p.x} ${(p.y - p.age * p.rise).toFixed(1)}) scale(${(pop * p.size).toFixed(3)})`);
          p.g.setAttribute('opacity', clamp((1.25 - p.age) * 4, 0, 1).toFixed(2));
        }
      },
    };
    stage.resize(host.clientWidth, host.clientHeight);
    return stage;
  };
})();
