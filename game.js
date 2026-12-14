'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const ink = '#29206b', violet = '#5141ac', white = '#fffefa';
const palette = [
  ['#ff7898', '#ff416f', '#c32264'],
  ['#5cf6ff', '#18c3f3', '#197aca'],
  ['#69ffc1', '#13d99b', '#098e89'],
  ['#cb91ff', '#a255fa', '#7034c4'],
  ['#ffbb66', '#ff8250', '#d2494e']
];
const pi = Math.PI;
const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const random = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const format = new Intl.NumberFormat('en-US');
let width, height, scale, viewTop, bottom, hudY, badgeY, meterY, compact;

function resize() {
  const aspect = innerWidth / innerHeight;
  compact = aspect < .82;
  width = Math.max(compact ? 1090 : 1230, aspect * 720);
  height = width / aspect;
  scale = Math.min(devicePixelRatio, 2, 2560 / innerWidth) * innerWidth / width;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  viewTop = 360 - height / 2;
  bottom = 360 + height / 2;
  hudY = compact ? Math.min(-135,360 - height * .32) : 91 - (height - 720) * .28;
  badgeY = compact ? 64 : 145;
  meterY = compact ? 618 + height * .055 : 635 + (height - 720) * .26;
}
addEventListener('resize', () => {
  resize();
  if (ended) draw();
});
resize();

const keys = [];
const letters = {};
for (const [row, chars] of ['QWERTY', 'ASDFGH', 'ZXCVBN'].entries()) {
  const offset = [145, 174, 214][row];
  const y = 294 + row * 102;
  keys.push({ label: ['Tab', 'Caps', 'Shift'][row], x: 153 + offset / 2, y, w: offset - 10 });
  for (const [i, label] of [...chars].entries()) {
    const key = { label, x: 153 + offset + 108 * i + 54, y, w: 98, active: row < 2 };
    keys.push(key);
    letters[label] = key;
  }
  const edge = 153 + offset + 648;
  keys.push({ label: ['Back', 'Enter', 'Paw'][row], x: (edge + 1127) / 2, y, w: 1117 - edge });
}
const playable = keys.filter(k => k.active);

// The opening plays through the same key events as live input.
const opening = [
  [0, 'E', 0, .27], [.08, 'W', 1, .64], [.34, 'D', 2, .98],
  [.7, 'F', 0, 1.55], [1.16, 'R', 1, 1.82], [1.69, 'F', 3, 2.44],
  [1.94, 'E', 0, 2.18], [2.32, 'W', 1, 2.69], [2.58, 'E', 0, 3.04],
  [3.08, 'F', 3, 3.39], [3.42, 'E', 1, 4.08], [3.73, 'S', 3, 4.3],
  [4.17, 'W', 0, 4.58], [4.39, 'E', 2, 5.14], [4.77, 'S', 0, 5.42],
  [5.2, 'R', 0, 5.85], [5.49, 'E', 2, 6.04], [5.92, 'F', 1, 6.35],
  [6.17, 'E', 0, 6.82], [6.62, 'F', 1, 7.22], [7.05, 'D', 3, 7.51],
  [7.34, 'R', 1, 8.48], [7.66, 'S', 2, 8.26], [7.84, 'D', 1, 7.98],
  [8.15, 'E', 0, 9.12], [8.56, 'G', 1, 8.94]
];
let now, demo, ended, score, combo, mult, wave, waveHits, nextSpawn, demoIndex, waveAt, thief;
let best = 9840, burstAt, hitAt, missedAt, hot, effects;
const lit = () => playable.filter(k => k.color);
function reset(preview) {
  now = 0;
  demo = preview;
  ended = false;
  score = preview ? 1976 : 0;
  combo = preview ? 193 : 0;
  wave = preview ? 5 : 1;
  mult = preview ? 8 : 1;
  nextSpawn = 0;
  demoIndex = waveHits = 0;
  waveAt = burstAt = hitAt = missedAt = -10;
  hot = 0;
  effects = [];
  for (const k of keys) {
    k.color = null;
    k.press = k.empty = k.born = -10;
    k.stolen = false;
  }
  thief = { key: letters.D, start: 1.23, stage: 0 };
  advance(0);
}

function light(k, color, until) {
  k.color = palette[color];
  k.born = now;
  k.until = until;
}

function hit(k) {
  const color = k.color;
  k.color = null;
  k.empty = now;
  hitAt = now;
  score += mult;
  combo++;
  mult = Math.min(8, 1 + Math.floor(combo / 5));
  best = Math.max(score, best);
  effects.push({ type: 'pop', time: now, x: k.x, y: k.y, color, label: k.label,
    vx: random(-680, 680), vy: random(-1610, -1350), spin: random(-9, 9) });
  if (combo % 50 === 0) {
    burstAt = now;
    celebrate(k.x, k.y, combo + ' combo!');
  }
  if (!demo) sound('tap');
}

function celebrate(x, y, text) {
  effects.push({ type: 'message', time: now, x, y, text });
  for (let i = 0; i < 85; i++) {
    effects.push({ type: 'confetti', time: now, x, y, color: pick(palette)[0],
      vx: random(-950, 950), vy: random(-1100, -140), spin: random(-12, 12) });
  }
}

function waveUp() {
  score += 250;
  best = Math.max(score, best);
  wave++;
  waveAt = now;
  nextSpawn = now + 1;
  celebrate(640, 346, 'Wave ' + wave + '!');
  effects.push({ type: 'message', time: now, x: 365, y: hudY, text: '+250' });
}

function advance(dt) {
  now += dt;
  if (demo && now >= 10.35) return reset(true);
  const elapsed = now - thief.start;
  if (elapsed >= .85 && thief.stage === 0) {
    thief.key.color = null;
    thief.key.stolen = true;
    thief.stage = 1;
    if (!demo) sound('swipe');
  }
  if (elapsed >= 5.3 && thief.stage === 1) {
    thief.key.stolen = false;
    thief.key.press = now;
    thief.stage = 2;
    if (!demo) sound('tap');
  }
  if (elapsed > 5.87 && !demo) {
    const candidates = playable.filter(k => !k.color && now - k.empty > .4);
    if (candidates.length) thief = { key: pick(candidates), start: now + 2, stage: 0 };
  }
  if (demo) {
    while (demoIndex < opening.length && opening[demoIndex][0] <= now) {
      const [, letter, color, until] = opening[demoIndex++];
      light(letters[letter], color, until);
    }
    for (const k of lit()) if (now >= k.until) hit(k);
    if (wave === 5 && now >= 8.94) waveUp();
  } else if (now >= nextSpawn) {
    const available = playable.filter(k => !k.stolen && !k.color && now - k.empty > .46 &&
      (k !== thief.key || thief.stage === 2));
    if (available.length) {
      light(pick(available), Math.floor(random(0, palette.length)), now + 1.5);
      if (lit().length >= 10) ended = true;
    }
    nextSpawn = now + Math.max(.33, .88 - wave * .055);
  }
  hot += (Number(combo >= 200) - hot) * (1 - Math.exp(-dt * 14));
  effects = effects.filter(e => now - e.time < 1.65);
}

// Short noise transients for the key switch and paw, unlocked on input.
let audio;
function sound(kind) {
  if (!audio) return;
  const duration = kind === 'swipe' ? .2 : .055;
  const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * duration), audio.sampleRate);
  const data = buffer.getChannelData(0);
  let noise = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / data.length;
    noise = .74 * noise + random(-.26, .26);
    data[i] = noise * (kind === 'swipe' ? .33 * Math.sin(t * pi) : Math.exp(-9*t) + .44 * Math.exp(-25*Math.abs(t-.58)));
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
}

function play(k) {
  if (ended) {
    reset(false);
    return;
  }
  if (!k?.active || k.stolen) return;
  if (demo) {
    demo = false;
    nextSpawn = now + .5;
    for (const key of lit()) key.until = now + 1.5;
  }
  if (window.AudioContext) audio ??= new AudioContext();
  k.press = now;
  if (k.color) {
    hit(k);
    if (++waveHits >= 25 && !lit().length) {
      waveHits = 0;
      waveUp();
    }
  } else if (now - k.empty > .4) {
    combo = 0;
    mult = 1;
    missedAt = now;
  }
}

function keyAt(event) {
  const x = (event.clientX / innerWidth - .5) * width + 640;
  const y = event.clientY / innerHeight * height + viewTop;
  return keys.find(k => Math.abs(x - k.x) < k.w / 2 + 4 && Math.abs(y - k.y) < 51);
}
canvas.addEventListener('pointermove', e => {
  canvas.style.cursor = keyAt(e)?.active || ended ? 'pointer' : 'default';
});
canvas.addEventListener('pointerdown', e => {
  if (e.button === 0) play(keyAt(e));
});
addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (ended && e.code === 'Enter') play();
  else if (e.code.startsWith('Key')) play(letters[e.code.slice(3)]);
});

function fill(color, outline, line) {
  if (color) { ctx.fillStyle = color; ctx.fill(); }
  if (outline) { ctx.lineWidth = line; ctx.strokeStyle = outline; ctx.stroke(); }
}
function rect(x, y, w, h, r, ...paint) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  fill(...paint);
}
function oval(x, y, rx, ry, color, outline, line, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, 2*pi);
  fill(color, outline, line);
}
function path(d, color, outline, line) {
  const shape = new Path2D(d);
  if (color) { ctx.fillStyle = color; ctx.fill(shape); }
  if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = line; ctx.stroke(shape); }
}
function gradient(y, h, ...colors) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  colors.forEach((c,i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}
function label(str, x, y, size, color = ink, outline, stroke = 0, weight = 700) {
  ctx.font = weight + ' ' + size + 'px Fredoka, sans-serif';
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = stroke;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function star(x,y,points,r,inner, ...paint) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = i * pi / points, radius = i % 2 ? inner : r;
    ctx.lineTo(x + Math.sin(a)*radius, y - Math.cos(a)*radius);
  }
  ctx.closePath();
  fill(...paint);
}
function sparkle(x, y, size, color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size, size);
  path('M0 -1 Q.14 -.12 .78 0 Q.12 .1 0 1 Q-.13 .1 -.78 0 Q-.13 -.12 0 -1',color);
  ctx.restore();
}
function background() {
  const left = 640 - width / 2;
  for (let i=0; i<2; i++) {
    if (i && hot < .001) break;
    ctx.globalAlpha = i ? hot : 1;
    const g = ctx.createRadialGradient(640,380,30,640,380,Math.max(width*.57,height*.54));
    g.addColorStop(0,i ? '#ffe769' : '#66f8ff');
    g.addColorStop(.54,i ? '#ff8a32' : '#228bff');
    g.addColorStop(1,i ? '#d63143' : '#3424b7');
    ctx.fillStyle = g;
    ctx.fillRect(left,viewTop,width,height);
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.translate(640,380);
  ctx.rotate(now*.028);
  const radius = width + height;
  for (let i=0;i<19;i++) {
    ctx.rotate(2*pi/19);
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(radius,-.084*radius);
    ctx.lineTo(radius,.084*radius);
    fill('#ffffff19');
  }
  ctx.restore();
  // Halftone at the edges of the playfield.
  ctx.beginPath();
  for (let i=0; i<11; i++) {
    for (let j=0; j<height/19+1; j++) {
      const y = viewTop + j*19;
      const x = left + i*19 + j%2*9;
      const r = Math.max(.1, 5 - i*.52 - Math.sin(j*.12)*1.3);
      ctx.moveTo(x+r,y); ctx.arc(x,y,r,0,2*pi);
      ctx.moveTo(1280-x+r,y); ctx.arc(1280-x,y,r,0,2*pi);
    }
  }
  fill('#2b177926');
  const glints = [[105,150,18],[176,110,8],[292,161,11],[862,171,8],[1170,74,14],
    [1218,339,10],[75,496,9],[192,635,13],[1023,622,18],[1158,595,8],[41,308,7],[978,60,10]];
  for (const [x,y,r] of glints) {
    sparkle(x,360 + (y-360)*height/720,r*(.88+.22*Math.sin(now*3+x)),'#ffffffba');
  }
}

function pawPrint(color) {
  path('M-15 8 Q-14 3 -6 -3 Q0 -9 6 -3 Q14 3 15 8 Q16 15 8 14 Q0 11 -8 14 Q-16 15 -15 8',color);
  for (const side of [-1,1]) {
    oval(side*14,-6,4,5.8,color,null,0,side*.4);
    oval(side*5,-13,4,5.8,color,null,0,side*.18);
  }
}

function cap(k, color, press = 0) {
  const {label: text, active, w} = k;
  const x = -w/2;
  const paint = color || (active ? ['#ffffff','#f1efff','#b6a8ef'] : ['#edeaff','#d5d0ff','#a599e7']);
  const offset = press*9;
  const textColor = color ? white : active ? '#49399d' : '#8374c7';
  rect(x,-45+offset,w,91-offset,17,paint[2],'#43318e',3);
  rect(x+2,-44+offset,w-4,77,15,gradient(-44,74,paint[0],paint[1]),paint[0],2);
  rect(x+5,-41+offset,w-10,69,12,null, color ? '#ffffff64' : '#ffffffad',2);
  ctx.save();
  ctx.translate(0,-5+offset);
  if (text.length === 1) {
    if (color) label(text,0,3,48,ink,ink,7);
    label(text,0,0,active ? 46 : 37,textColor,color ? ink : null,4);
    if ('FJ'.includes(text)) rect(-10,24,20,4,2,color ? '#fff9' : '#cbc3ee');
    if (color) {
      const amount = clamp((k.until - now) / (k.until - k.born));
      rect(-31,28,62,4,2,'#32187b47');
      if (amount) rect(-31,28,62*amount,4,2,white);
    }
  } else if (text === 'Back') {
    path('M-24 0 L-11 -14 H22 V14 H-11 Z M-2 -6 L10 6 M10 -6 L-2 6',null,textColor,5);
  } else if (text === 'Enter') {
    path('M20 -11 V3 H-19 M-10 -6 L-19 3 L-10 12',null,textColor,6);
  } else if (text === 'Paw') {
    ctx.scale(1.26,1.26);
    pawPrint(textColor);
  } else {
    label(text,0,0,27,textColor,null,0,600);
  }
  ctx.restore();
}

function keyboard() {
  rect(128,228,1024,358,41,'#23106c55');
  rect(127,214,1026,360,40,'#6350c3',ink,7);
  rect(128,211,1024,348,39,gradient(211,370,'#ffffff','#eae3ff','#afa1fe'),ink,6);
  rect(135,218,1010,332,32,null,'#fffaff',4);
  rect(148,241,984,308,21,gradient(230,300,'#7762ca','#a294eb'),'#6553b9',4);
  for (let i=0; i<3; i++) {
    oval(174+i*17,228,5,5,['#ff6994','#ffc846','#25dca1'][i],'#6954b4',1.5);
  }
  for (let i=-2;i<=2;i++) rect(635+i*16,225,10,5,2.5,'#cfc4f6');
  for (const k of keys) {
    ctx.save();
    ctx.translate(k.x,k.y);
    const age = now - k.empty;
    rect(-k.w/2, -44,k.w,93,16,k.stolen ? '#463896' : '#9787dc');
    if (k.stolen || age < .45) {
      rect(-22,-24,44,44,9,k.stolen ? '#9a8ae0' : '#d8d1ff','#8071c8',4);
      if (k.stolen) path('M-10 0 H10 M0 -10 V10',null,'#5748a9',8);
    }
    if (!k.color && !k.stolen && age >= .28) {
      const drop = clamp((age-.28)/.17);
      if (drop < 1) {
        ctx.translate(0,-28*(1-drop));
        ctx.globalAlpha = drop;
        ctx.scale(.7+.3*drop,.7+.3*drop);
      }
      cap(k,null,clamp(1-(now-k.press)*7));
    }
    ctx.restore();
  }
  for (const k of lit()) {
    ctx.save();
    ctx.translate(k.x,k.y-4);
    const growth = 1.04 + .14*Math.sin(pi*clamp((now-k.born)*5.5)) + .025*Math.sin((now-k.born)*11);
    ctx.scale(growth,growth);
    ctx.shadowColor = k.color[1];
    ctx.shadowBlur = 24*scale;
    rect(-51,-46,102,93,17,k.color[1]);
    ctx.shadowBlur = 0;
    cap(k,k.color);
    ctx.restore();
  }
}

function icon(i) {
  ctx.save();
  ctx.scale(.88,.88);
  if (i === 0) {
    ctx.rotate(-.15);
    star(0,0,5,23,12,'#ffcf31',ink,4);
    sparkle(-4,-6,5,white);
  } else if (i === 1) {
    path('M-2 -20 H15 L4 -4 H16 L-11 22 L-5 5 H-17 Z','#ff6891',ink,4);
  } else if (i === 2) {
    path('M-14 18 V-17 Q-6 -24 3 -18 T19 -17 V3 Q10 9 1 3 T-14 4','#44ecca',ink,4);
  } else {
    path('M-18 11 L-22 -12 L-10 -4 L0 -19 L10 -4 L22 -12 L18 11 Z M-16 18 H16','#ffbd30',ink,4);
    oval(0,2,3.5,3.5,white);
  }
  ctx.restore();
}
function hud() {
  ctx.save();
  ctx.translate(compact ? 640 : 609,hudY);
  if (compact) ctx.scale(1.18,1.18);
  rect(-350,-43,700,103,38,'#2f156e64');
  rect(-350,-49,700,101,35,'#ab95f3',ink,6);
  rect(-349,-51,698,94,34,gradient(-52,95,'#fff','#f3efff'),ink,5);
  const stats = [
    ['SCORE',format.format(score),-264], ['MULT','×'+mult,-87],
    ['WAVE',wave,76], ['BEST',format.format(best),255]
  ];
  for (let i=0;i<4;i++) {
    const [name,n,x] = stats[i];
    ctx.save();
    ctx.translate(x+5,0);
    if (i) rect(-90,-27,4,48,2,'#dad4fa');
    ctx.save();
    ctx.translate(-35,-24);
    ctx.scale(.63,.63);
    icon(i);
    ctx.restore();
    label(name,10,-23,19,'#7462be');
    const pop = 1 + .12 * Math.sin(pi*clamp((now - (i===0 ? hitAt : waveAt))*5));
    label(n,0,11,42*pop,ink);
    ctx.restore();
  }
  ctx.restore();
}

function badge() {
  ctx.save();
  ctx.translate(compact ? 640 : 1084, badgeY);
  const pop = Math.sin(pi*clamp((now-hitAt)*5));
  const size = (compact ? 1.07 : .93) + .08*pop;
  ctx.rotate(.11 + .045*Math.sin(now*4) + 2*pi*smooth((now-waveAt)/.38));
  ctx.scale(size,size);
  ctx.translate(0,8);
  star(0,0,11,116,88,'#33146865');
  ctx.translate(0,-8);
  star(0,0,11,116,88,'#ff9425',ink,6);
  star(0,-4,11,109,84,gradient(-100,180,'#fff785','#ffcf24'),'#fff391',4);
  const purple = '#452184';
  label('×'+combo,0,-22,combo > 999 ? 43 : 55,purple);
  label('COMBO',0,19,25,purple);
  for (let i=0;i<5;i++) {
    const x = (i-2)*17;
    oval(x,45,6,6,i < combo%5 ? purple : '#ed9935');
  }
  sparkle(69,-50,13,white);
  sparkle(-68,24,8,white);
  ctx.restore();
}
function meter() {
  const count = lit().length;
  ctx.save();
  ctx.translate(640,meterY);
  if (compact) ctx.scale(1.42,1.42);
  rect(-278,-17,556,38,19,'#24196e',white,4);
  for (let i=0;i<10;i++) {
    const x = -271+i*54.5;
    rect(x,-10,51,24,12,i<count ? gradient(-10,22,'#ffec65',count>6 ? '#ff3265' : '#ff9c19') : '#584ba3');
    if (i<count) rect(x+7,-7,36,5,3,'#fff8');
  }
  const tip = demo ? 'PRESS A LIT KEY TO PLAY' : 'DON’T LET IT FILL UP!';
  label(tip,0,49,22,white,'#292071',5);
  ctx.restore();
}

function paw(closed, reach, squeeze) {
  const fur = gradient(-30,120,'#ffcf61','#ff9b31');
  const cream = gradient(-68,120,'#fffef0','#ffe2bf');
  // Striped foreleg, with the end always outside the viewport.
  const length = Math.max(160,reach+120);
  rect(-35,0,70,length,25,fur,ink,6);
  for (let y=95; y<length-30; y+=84) {
    ctx.save();
    ctx.translate(0,y);
    path('M-32 0 Q21 15 -32 26 M32 40 Q-14 53 32 64','#f26e26');
    ctx.restore();
  }
  rect(-26,58,7,length-75,3.5,'#fff7ad90');
  rect(-39,34,78,27,10,'#11ccbc',ink,5);
  rect(-32,39,64,6,3,'#93ffdb');
  oval(20,62,15,15,'#ffca2b',ink,4);
  oval(20,65,4,4,ink);
  path('M20 66 V75',null,ink,3);
  oval(16,56,4,3,white);
  ctx.translate(0,35);
  ctx.scale(1+.07*squeeze,1-.23*squeeze);
  ctx.translate(0,-35);
  if (closed) {
    path('M-37 35 Q-56 27 -50 2 Q-50 -16 -33 -17 Q-19 -31 -3 -21 Q13 -32 26 -19 Q48 -20 49 1 Q54 34 36 38 Q0 48 -37 35',cream,ink,6);
    path('M-29 -16 Q-37 -3 -29 7 M-3 -21 Q-9 -3 -3 8 M24 -19 Q18 -5 24 5',null,'#dc9157',4);
    for (const x of [-35,-9,18,40]) oval(x,-7,5,4,'#fff');
  } else {
    path('M-31 41 Q-59 25 -50 -7 C-73 -35 -48 -56 -33 -42 C-37 -69 -10 -79 0 -58 C12 -80 38 -67 34 -42 C58 -56 70 -29 50 -8 Q58 24 31 41 Q0 51 -31 41',cream,ink,6);
    for (const s of [-1,1]) {
      oval(41*s,-27,9,13,'#ff89a0','#ec5678',3,s*.55);
      oval(16*s,-44,10,14,'#ff89a0','#ec5678',3,s*.15);
      oval(16*s-2,-49,3,4,'#ffd7e1');
    }
    path('M-23 1 C-17 -4 -13 -20 0 -18 C13 -20 17 -4 23 1 C38 19 20 28 10 23 Q0 18 -10 23 C-20 28 -38 19 -23 1','#ff89a0','#ec5678',3);
    oval(-6,-8,5,4,'#ffc8d5');
  }
}

function drawThief() {
  const t = now-thief.start;
  if (t<0 || t>5.87 || (t>1.24 && t<4.96)) return;
  const k = thief.key;
  const travel = bottom - k.y + 135;
  const closed = t >= .74 && t < 5.3;
  const carrying = thief.stage === 1;
  let y, tilt;
  if (t < .74) {
    y = travel + (153-travel)*smooth(t/.25) - 10*Math.sin(12*t) - 97*smooth((t-.51)/.23);
    tilt = .12*Math.sin(t*16);
  } else if (t < 1.24) {
    y = 51 - 18*smooth((t-.76)/.13) + travel*clamp((t-.92)/.32)**2;
    tilt = .19*Math.sin((t-.8)*17);
  } else {
    y = 51 + travel*(1-smooth((t-4.96)/.34)) + travel*smooth((t-5.53)/.34);
    tilt = -.17*Math.sin((t-5.3)*14);
  }
  ctx.save();
  ctx.translate(k.x + 11*Math.sin(t*15)*clamp(Math.abs(y-46)/100),k.y+y);
  if (carrying) {
    ctx.save();
    ctx.rotate(tilt);
    ctx.translate(0,-51);
    ctx.scale(1.06,1.06);
    cap(k,null);
    ctx.restore();
  }
  ctx.rotate(tilt*.47);
  // Squash the pads into the grip and unfold again on release.
  const squeeze = Math.max(0,1 - Math.min(Math.abs(t-.74), Math.abs(t-5.3))/.085);
  paw(closed,bottom-k.y-y,squeeze);
  ctx.restore();
  const flash = (t < 2 ? t-.84 : t-5.29) * 4;
  if (flash>0 && flash<1) {
    const r = 48+flash*48;
    for (const s of [-1,1]) sparkle(k.x+s*r,k.y-32,25*Math.sin(pi*flash),'#fff588');
  }
}

function particles() {
  for (const e of effects) {
    const age = now - e.time;
    ctx.save();
    ctx.translate(e.x,e.y);
    if (e.type === 'pop') {
      const p = clamp(age/.38);
      const radius = 29+114*(1-(1-p)**2);
      if (p<1) {
        ctx.globalAlpha = 1-p;
        oval(0,0,radius,radius,null,e.color[0],15*(1-p));
        for (let i=0;i<12;i++) {
          ctx.rotate(pi/6);
          const d = radius*(1+.24*Math.cos(i*15));
          rect(-10,d,20,20,4,e.color[1]);
        }
      }
      ctx.globalAlpha = (.87-.67*smooth((age-.14)/.23))*clamp((1.55-age)*3);
      ctx.translate(e.vx*age, e.vy*age + 1210*age*age);
      ctx.rotate(e.spin*age);
      const size = 1+.27*Math.sin(pi*clamp(age*2));
      ctx.scale(size,size);
      cap({ label:e.label, w:98, active:true, until:0, born:-1 },e.color);
    } else if (e.type === 'confetti') {
      ctx.globalAlpha = clamp((1.45-age)*2);
      ctx.translate(e.vx*age,e.vy*age+865*age*age);
      ctx.rotate(e.spin*age);
      ctx.scale(Math.cos(e.spin*age),1);
      rect(-7,-9,14,18,2,e.color);
    } else {
      const size = Math.min(1,age*10) + .2*Math.sin(pi*clamp(age*4));
      ctx.translate(0,-62*age);
      ctx.scale(size,size);
      ctx.globalAlpha = clamp((1.13-age)*3);
      label(e.text,0,6,54,ink,ink,11);
      label(e.text,0,0,54,'#fffcae',ink,9);
    }
    ctx.restore();
  }
}

function draw() {
  ctx.setTransform(scale,0,0,scale,(width/2-640)*scale,-viewTop*scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = ctx.lineCap = 'round';
  background();
  ctx.save();
  ctx.translate(Math.sin(now*100)*9*clamp(1-(now-missedAt)*4), 3*clamp(1-(now-hitAt)*14));
  keyboard();
  ctx.restore();
  hud();
  badge();
  meter();
  drawThief();
  particles();
  const flash = clamp(1-(now-Math.max(waveAt,burstAt))*3);
  if (flash) {
    ctx.fillStyle = 'rgba(255,239,140,'+flash*.38+')';
    ctx.fillRect(640-width/2,viewTop,width,height);
  }
  if (ended) {
    rect(640-width/2,viewTop,width,height,0,'#1808519e');
    rect(364,242,552,241,48,'#a48bec',ink,7);
    rect(364,231,552,235,48,white,ink,7);
    label('Meter full!',640,291,61);
    label('Score  '+format.format(score),640,350,38,violet);
    rect(450,388,380,56,26,'#ffcf31',ink,4);
    label('TAP OR ENTER TO RETRY',640,415,25);
  }
}

let previous;
function frame(time) {
  if (!ended) {
    advance(previous ? Math.min(.06,(time-previous)/1000) : 0);
    draw();
  }
  previous = time;
  requestAnimationFrame(frame);
}
document.fonts.load('700 48px Fredoka').catch(() => {}).then(() => {
  reset(true);
  requestAnimationFrame(frame);
});
