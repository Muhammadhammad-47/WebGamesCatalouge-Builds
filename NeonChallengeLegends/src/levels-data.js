// NEON DASH RUSH: level data. To add a level, add an entry to LEVELS.
//
// A level is a list of sections laid out left to right. World height is 600.
//   S(length, ceilingY, floorY, ...items)
// Item x values are offsets from the start of their section; y values are absolute.
//   spk(x, width, 'floor' | 'ceil')     row of spikes on the floor or ceiling
//   saw(x, y, radius, bobAmount?, bobSpeed?, phase?)
//   bar(x, y, length, spinSpeed, phase?)  spinning bar (radians per second)
//   mov(x, y, w, h, moveAmount, moveSpeed, phase?)  block sliding up and down (y is its top edge at rest)
//   las(x, period, onFraction, phase?, part?)  laser that switches on and off; part = 'top' | 'bot' | 'full'
//   lasPair(x, period, phase?)           top and bottom lasers that take turns (one side is always open)
//   blk(x, y, w, h)                      solid neon block (splits the tunnel into two paths)
//   fast(x, length)                      fast section (speed boost)
//   coin(x, y, count?, dx?, dy?)         a line of coins
//   star(x, y)                           one of the level's 3 stars
//   mag(x, y)                            optional fixed coin magnet (magnets also appear on their own during a run)
//   cp(x)                                checkpoint

// (lasPair returns two items, so nested lists are flattened)
const S = (len, top, bot, ...items) => ({ len, top, bot, items: items.flatMap(i => Array.isArray(i[0]) ? i : [i]) });
const spk = (x, w, side) => ['spk', x, w, side];
const saw = (x, y, r, dy = 0, spd = 0, ph = 0) => ['saw', x, y, r, dy, spd, ph];
const bar = (x, y, len, spd, ph = 0) => ['bar', x, y, len, spd, ph];
const mov = (x, y, w, h, dy, spd, ph = 0) => ['mov', x, y, w, h, dy, spd, ph];
const las = (x, period, on, ph = 0, part = 'full') => ['las', x, period, on, ph, part];
const lasPair = (x, period, ph = 0) => [las(x, period, 0.5, ph, 'top'), las(x, period, 0.5, ph + period / 2, 'bot')];
const blk = (x, y, w, h) => ['blk', x, y, w, h];
const fast = (x, len) => ['fast', x, len];
const coin = (x, y, n = 1, dx = 50, dy = 0) => ['coin', x, y, n, dx, dy];
const star = (x, y) => ['star', x, y];
const mag = (x, y) => ['mag', x, y];
const cp = x => ['cp', x];

export const LEVELS = [
  // ---------------- 1-3: tutorial ----------------
  {
    name: 'Hello Neon', hint: 'HOLD to go UP · RELEASE to go DOWN',
    sections: [
      S(700, 100, 500, coin(150, 300, 8, 60)),
      S(600, 100, 500, spk(200, 160, 'floor'), coin(200, 360, 4, 45), star(280, 438)),
      S(600, 100, 500, spk(150, 160, 'ceil'), coin(150, 250, 4, 45, 0)),
      S(700, 140, 460, coin(80, 300, 5, 70), spk(380, 220, 'floor'), star(490, 172)),
      S(600, 100, 500, spk(80, 140, 'floor'), spk(360, 140, 'ceil'), coin(100, 300, 8, 60)),
      S(500, 150, 450, spk(180, 120, 'floor'), star(240, 300), coin(20, 300, 3, 50)),
    ],
  },
  {
    name: 'Spike Alley', hint: 'Hold to rise, let go to fall. Dodge the pink spikes!',
    sections: [
      S(600, 110, 490, coin(150, 300, 6, 60)),
      S(700, 110, 490, spk(100, 180, 'floor'), spk(380, 180, 'ceil'), coin(130, 340, 4, 40), coin(410, 260, 4, 40), star(460, 160)),
      S(600, 140, 460, spk(0, 260, 'ceil'), spk(340, 260, 'floor'), coin(40, 380, 5, 50), coin(380, 220, 5, 50)),
      S(700, 120, 480, spk(60, 140, 'floor'), spk(280, 140, 'ceil'), spk(500, 140, 'floor'), star(520, 405), coin(80, 300, 10, 60)),
      S(600, 160, 440, spk(120, 360, 'floor'), coin(140, 330, 6, 55), star(330, 390)),
      S(500, 140, 460, spk(60, 160, 'ceil'), spk(300, 160, 'floor'), coin(60, 300, 8, 55)),
    ],
  },
  {
    name: 'Slide & Glide', hint: 'Slide along floors and ceilings for a SPEED BOOST!',
    sections: [
      S(700, 110, 490, coin(120, 470, 8, 60)),
      S(500, 110, 400, coin(40, 380, 7, 60), star(380, 345)),
      S(500, 200, 400, spk(200, 120, 'floor'), coin(20, 220, 8, 55)),
      S(500, 200, 490, spk(240, 120, 'ceil'), coin(60, 470, 7, 60)),
      S(500, 110, 300, coin(60, 130, 7, 60), star(250, 280)),
      S(600, 110, 490, spk(120, 200, 'floor'), spk(380, 160, 'ceil'), coin(100, 300, 9, 55)),
      S(500, 250, 490, spk(150, 200, 'floor'), coin(40, 300, 4, 50), star(250, 440)),
      S(500, 150, 450, coin(60, 300, 8, 55)),
    ],
  },

  // ---------------- 4-8: narrow paths and spinners ----------------
  {
    name: 'Spinners', hint: 'Spinning bars! Slip past while they turn.',
    sections: [
      S(600, 140, 460, coin(150, 300, 6, 60)),
      S(600, 140, 460, bar(300, 300, 160, 2.2), coin(60, 445, 4, 50), star(300, 200)),
      S(600, 160, 440, spk(80, 140, 'ceil'), bar(380, 300, 150, -2.4, 1), coin(380, 420, 3, 40)),
      S(700, 140, 460, bar(200, 260, 170, 2.6), bar(480, 340, 170, -2.6), spk(160, 90, 'floor'), spk(440, 90, 'ceil'), coin(60, 300, 10, 60), star(480, 200)),
      S(600, 170, 430, spk(100, 120, 'floor'), spk(340, 120, 'ceil'), coin(100, 300, 9, 55)),
      S(600, 140, 460, bar(300, 300, 200, 2.0, 0.5), coin(20, 300, 4, 50), star(580, 215)),
    ],
  },
  {
    name: 'Saw Mill', hint: 'Saws spin and bob. Watch their rhythm.',
    sections: [
      S(600, 130, 470, coin(150, 300, 6, 60)),
      S(700, 130, 470, saw(200, 470, 46), saw(480, 130, 46), coin(160, 300, 8, 50), star(200, 360)),
      S(600, 150, 450, saw(250, 300, 30, 110, 2.4), coin(30, 300, 3, 50), coin(400, 300, 4, 45)),
      S(700, 130, 470, saw(150, 130, 50), saw(380, 470, 50), saw(600, 130, 50), coin(120, 340, 10, 55), star(380, 345)),
      S(600, 160, 440, spk(80, 160, 'floor'), saw(420, 300, 28, 100, -2.8, 1), coin(80, 280, 4, 50)),
      S(600, 130, 470, saw(300, 300, 36, 120, 2.0), coin(40, 300, 4, 50), star(300, 160)),
    ],
  },
  {
    name: 'Zigzag Halls', hint: '',
    sections: [
      S(500, 120, 480, coin(150, 300, 5, 60)),
      S(400, 120, 330, coin(40, 300, 6, 60)),
      S(400, 270, 480, coin(40, 300, 6, 60), star(200, 455)),
      S(400, 120, 330, spk(160, 120, 'ceil'), coin(40, 300, 6, 60)),
      S(400, 270, 480, spk(160, 120, 'floor'), coin(40, 300, 6, 60)),
      S(600, 120, 480, cp(40), bar(320, 300, 180, 2.6), coin(60, 300, 4, 50), star(320, 300)),
      S(400, 120, 330, coin(40, 230, 6, 60)),
      S(400, 270, 480, spk(100, 200, 'floor'), coin(40, 380, 6, 60)),
      S(400, 120, 330, spk(100, 200, 'ceil'), coin(40, 230, 6, 60), star(360, 305)),
      S(500, 150, 450, bar(260, 300, 170, -2.4), coin(30, 300, 4, 50)),
    ],
  },
  {
    name: 'Fork Road', hint: 'Two paths! The risky one hides a star.',
    sections: [
      S(600, 100, 500, coin(150, 300, 6, 60)),
      S(900, 100, 500, blk(100, 270, 700, 60), spk(250, 120, 'ceil'), spk(500, 120, 'ceil'), bar(420, 190, 100, 2.0),
        coin(120, 420, 10, 65), star(300, 200)),
      S(600, 130, 470, saw(300, 470, 44), saw(300, 130, 44), coin(60, 300, 10, 55)),
      S(800, 100, 500, cp(40), blk(150, 250, 600, 90), saw(350, 420, 28, 40, 3), spk(500, 120, 'floor'),
        coin(160, 180, 10, 60), star(600, 420)),
      S(600, 140, 460, bar(300, 300, 190, 2.4), coin(30, 300, 4, 50), star(540, 165)),
    ],
  },
  {
    name: 'Whirlwind', hint: '',
    sections: [
      S(500, 150, 450, coin(150, 300, 6, 55)),
      S(600, 150, 450, bar(150, 300, 180, 2.8), bar(420, 300, 180, -2.8, 1.2), coin(10, 300, 3, 50), star(285, 300)),
      S(600, 170, 430, saw(140, 170, 40), saw(320, 430, 40), saw(500, 170, 40), coin(100, 330, 10, 45)),
      S(600, 150, 450, cp(40), spk(100, 160, 'floor'), bar(380, 260, 160, 3.0), spk(330, 150, 'floor'), coin(80, 260, 5, 50)),
      S(700, 150, 450, saw(200, 300, 30, 100, 2.8), saw(450, 300, 30, 100, 2.8, Math.PI), bar(620, 300, 150, -3), coin(40, 300, 3, 50), star(450, 175)),
      S(500, 170, 430, spk(60, 160, 'ceil'), spk(300, 160, 'floor'), coin(40, 300, 8, 55)),
    ],
  },

  // ---------------- 9-15: moving walls, lasers, fast sections ----------------
  {
    name: 'Pistons', hint: 'Moving blocks! Pass on the open side.',
    sections: [
      S(600, 120, 480, coin(150, 300, 6, 60)),
      S(600, 120, 480, mov(300, 225, 60, 150, 105, 2.0), coin(40, 300, 4, 50), star(240, 455)),
      S(600, 120, 480, mov(180, 225, 60, 150, 105, 2.0, 2), mov(440, 225, 60, 150, 105, 2.0, 0), coin(60, 300, 10, 50)),
      S(600, 140, 460, cp(40), spk(120, 140, 'floor'), mov(420, 220, 60, 160, 80, 2.6), coin(100, 280, 4, 50)),
      S(700, 120, 480, mov(150, 225, 60, 150, 105, 2.2), mov(380, 225, 60, 150, 105, 2.2, 2.2), mov(610, 225, 60, 150, 105, 2.2, 4.4), coin(20, 300, 12, 55), star(500, 300)),
      S(500, 140, 460, bar(250, 300, 170, 2.4), coin(30, 300, 4, 50)),
    ],
  },
  {
    name: 'Laser Lab', hint: 'Lasers blink on and off. A dotted line means it is about to fire!',
    sections: [
      S(600, 130, 470, coin(150, 300, 6, 60)),
      S(600, 130, 470, las(300, 2.0, 0.5, 0, 'bot'), coin(60, 200, 10, 55), star(370, 380)),
      S(600, 130, 470, las(150, 2.0, 0.5, 0.5, 'top'), lasPair(450, 2.0, 1.1), coin(60, 300, 10, 55)),
      S(600, 150, 450, cp(40), spk(100, 140, 'floor'), spk(340, 140, 'ceil'), coin(80, 300, 9, 55)),
      S(700, 130, 470, lasPair(200, 1.8), bar(450, 300, 170, 2.4), lasPair(650, 1.8, 0.6), coin(40, 300, 12, 55), star(450, 200)),
      S(600, 130, 470, fast(0, 600), spk(150, 160, 'ceil'), spk(400, 160, 'floor'), coin(60, 300, 10, 55), star(520, 430)),
      S(400, 150, 450, coin(40, 300, 6, 55)),
    ],
  },
  {
    name: 'Rush Hour', hint: 'Green arrows mean FAST. Hang on!',
    sections: [
      S(600, 120, 480, coin(150, 300, 6, 60)),
      S(900, 120, 480, fast(0, 900), spk(150, 160, 'floor'), spk(420, 160, 'ceil'), spk(680, 160, 'floor'), coin(100, 300, 14, 55), star(470, 300)),
      S(600, 150, 450, saw(300, 150, 44), saw(300, 450, 44), coin(40, 300, 10, 55)),
      S(900, 120, 480, cp(40), fast(100, 800), bar(350, 300, 170, 2.6), spk(600, 220, 'floor'), coin(120, 300, 14, 55), star(700, 160)),
      S(600, 140, 460, mov(300, 220, 60, 160, 80, 2.4), coin(40, 300, 10, 55)),
      S(900, 120, 480, cp(40), fast(100, 800), spk(200, 140, 'ceil'), saw(450, 300, 30, 100, 3), spk(650, 140, 'floor'), coin(120, 300, 14, 55), star(860, 440)),
      S(400, 150, 450, coin(40, 300, 6, 55)),
    ],
  },
  {
    name: 'Crusher', hint: '',
    sections: [
      S(600, 120, 480, coin(150, 300, 6, 60)),
      S(600, 120, 480, mov(300, -20, 70, 200, 80, 2.4), mov(300, 520, 70, 200, -80, 2.4), coin(40, 300, 10, 55), star(335, 300)),
      S(600, 120, 480, lasPair(250, 1.8), spk(400, 160, 'floor'), coin(40, 300, 10, 55)),
      S(700, 120, 480, cp(40), mov(200, -20, 70, 200, 80, 2.4, 1), mov(200, 520, 70, 200, -80, 2.4, 1),
        mov(500, -20, 70, 200, 80, 2.4, 2.5), mov(500, 520, 70, 200, -80, 2.4, 2.5), coin(40, 300, 12, 55)),
      S(600, 140, 460, bar(200, 300, 170, 2.8), lasPair(450, 1.8, 0.4), coin(40, 300, 10, 55), star(200, 195)),
      S(600, 120, 480, cp(40), mov(300, 225, 60, 150, 105, 2.6), spk(100, 120, 'ceil'), spk(450, 120, 'floor'), coin(40, 300, 10, 55), star(490, 205)),
      S(400, 150, 450, coin(40, 300, 6, 55)),
    ],
  },
  {
    name: 'Maze Runner', hint: '',
    sections: [
      S(600, 100, 500, coin(150, 300, 6, 60)),
      S(800, 100, 500, blk(100, 230, 600, 50), blk(100, 360, 600, 50), spk(250, 120, 'ceil'), saw(400, 500, 40), spk(550, 100, 'ceil'),
        coin(120, 320, 12, 50), star(450, 165)),
      S(700, 120, 480, bar(200, 300, 180, 2.6), saw(500, 120, 40), saw(500, 480, 40), coin(40, 300, 12, 55)),
      S(800, 100, 500, cp(40), blk(120, 290, 560, 40), mov(300, 190, 50, 90, 40, 2.6), mov(500, 410, 50, 90, 40, 2.6, 1.5),
        coin(140, 160, 8, 60), coin(140, 450, 8, 60), star(600, 450)),
      S(700, 130, 470, lasPair(200, 1.8), spk(300, 160, 'floor'), lasPair(550, 1.8, 1.7), coin(40, 300, 12, 55)),
      S(700, 100, 500, cp(40), blk(150, 200, 450, 40), blk(150, 380, 450, 40), bar(375, 300, 110, 3.0), spk(200, 150, 'floor'), spk(350, 150, 'ceil'),
        coin(150, 300, 9, 50), star(420, 160)),
      S(400, 150, 450, coin(40, 300, 6, 55)),
    ],
  },
  {
    name: 'Neon Storm', hint: '',
    sections: [
      S(600, 130, 470, coin(150, 300, 6, 60)),
      S(700, 130, 470, fast(0, 700), bar(200, 300, 170, 2.8), spk(420, 180, 'floor'), saw(620, 130, 44), coin(40, 300, 12, 55), star(200, 190)),
      S(600, 150, 450, lasPair(150, 1.7), mov(400, 225, 60, 150, 75, 2.6), coin(40, 300, 10, 55)),
      S(800, 120, 480, cp(40), blk(150, 260, 500, 80), saw(400, 190, 26, 40, 3.2), spk(300, 140, 'floor'), spk(500, 140, 'floor'),
        coin(160, 190, 8, 60), coin(160, 420, 8, 60), star(650, 160)),
      S(700, 140, 460, mov(200, -40, 70, 200, 80, 2.6), mov(200, 500, 70, 200, -80, 2.6), lasPair(450, 1.7, 1.15), bar(620, 300, 150, -3), coin(40, 300, 12, 55)),
      S(800, 120, 480, cp(40), fast(100, 700), spk(200, 160, 'ceil'), spk(420, 160, 'floor'), saw(650, 300, 30, 110, 3), coin(100, 300, 12, 55), star(780, 380)),
      S(400, 150, 450, coin(40, 300, 6, 55)),
    ],
  },
  {
    name: 'Final Rush', hint: 'The last run. Everything you learned!',
    sections: [
      S(600, 120, 480, coin(150, 300, 6, 60)),
      S(600, 120, 340, coin(40, 300, 6, 60)),
      S(600, 260, 480, spk(150, 140, 'floor'), coin(40, 330, 6, 60), star(220, 300)),
      S(700, 120, 480, bar(200, 300, 180, 3.0), bar(500, 300, 180, -3.0, 1), coin(40, 300, 12, 55)),
      S(700, 130, 470, cp(40), lasPair(200, 1.6), mov(450, 225, 60, 150, 80, 2.8), lasPair(650, 1.6, 0.75), coin(40, 300, 12, 55), star(330, 405)),
      S(800, 110, 490, blk(150, 270, 520, 60), spk(250, 140, 'ceil'), saw(450, 160, 26, 40, 3.4), spk(300, 160, 'floor'), saw(550, 450, 26, 30, 3.4, 1),
        coin(160, 190, 8, 60), coin(160, 420, 8, 60), star(600, 190)),
      S(900, 120, 480, cp(40), fast(100, 800), spk(200, 160, 'ceil'), saw(450, 480, 46), saw(450, 120, 46), spk(700, 160, 'floor'), coin(100, 300, 15, 55)),
      S(700, 140, 460, mov(200, -40, 70, 200, 80, 2.8), mov(200, 500, 70, 200, -80, 2.8), bar(480, 300, 170, 3.2), coin(40, 300, 12, 55), star(640, 165)),
      S(700, 120, 480, cp(40), lasPair(250, 1.5), spk(400, 140, 'ceil'), spk(400, 140, 'floor'), lasPair(600, 1.5, 0.7), coin(40, 300, 12, 55)),
      S(500, 150, 450, coin(40, 300, 8, 55)),
    ],
  },
];
