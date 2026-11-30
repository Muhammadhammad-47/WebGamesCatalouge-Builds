// BOUNCE HERO: every tuning value in one place.
export const CONFIG = {
  TILE: 40,               // level grid size in pixels
  ROWS: 14,               // level height in tiles
  STEP: 1000 / 60,        // fixed physics step (ms)
  VIEW_H: 560,            // world pixels shown vertically (the canvas is scaled to fit)
  MIN_VIEW_W: 760,        // at least this much shown horizontally
  MIN_VIEW_W_PORTRAIT: 440, // same, on screens taller than wide

  // the ball
  BALL_R: 17,
  BALL: { density: 0.0016, friction: 0.9, frictionStatic: 1.2, frictionAir: 0.004, restitution: 0.22 },
  SPIN: 0.36,             // target spin (radians per step) when rolling
  SPIN_GAIN: 0.12,        // how quickly spin builds up (speed builds gradually)
  PUSH: 0.00042,          // extra push force per mass on the ground
  AIR_PUSH: 0.00028,      // slight air control
  MAX_VX: 6.2,            // top horizontal speed (px per step)
  JUMP: 9.6,              // jump speed (px per step): about 3.7 tiles high
  JUMP_CUT: 0.55,         // releasing jump early cuts the rise (variable jump height)
  COYOTE: 6,              // steps after leaving a ledge where a jump still works
  JUMP_BUFFER: 7,         // steps a jump press is remembered before landing
  STOMP_BOUNCE: 7.6,      // bounce after squashing a cube
  TRAMPOLINE: 14.5,       // trampoline launch speed: about 8 tiles high
  CONVEYOR: 2.6,          // conveyor belt speed
  SWIM_UP: 0.75,          // upward push per step while holding jump in water
  LIVES: 3,
  INVULN: 60,             // steps of safety after a stomp bounce on a boss

  // the four worlds
  WORLDS: [
    { name: 'Green Hills', gravity: 1, jump: 1,
      sky: ['#5ec8ff', '#c9f0ff'], ground: '#6b4423', groundDark: '#4a2e16', top: '#55c43c', topDark: '#3a9a2a',
      far: '#8fd9a8', near: '#5bbf7a', accent: '#ffcc33', music: 0 },
    { name: 'Underground Caves', gravity: 1, jump: 1,
      sky: ['#1a1033', '#3b2463'], ground: '#4b3a5c', groundDark: '#2f2340', top: '#7a6299', topDark: '#5a4775',
      far: '#2a1d45', near: '#3b2a5c', accent: '#5ef2ff', music: 1 },
    { name: 'Robo Factory', gravity: 1, jump: 1,
      sky: ['#ffb067', '#ffe0b3'], ground: '#5d6675', groundDark: '#3e4552', top: '#9aa4b5', topDark: '#727c8d',
      far: '#c98a5a', near: '#a66d45', accent: '#ff5a3c', music: 2 },
    { name: 'Moon Base', gravity: 0.45, jump: 0.77,
      sky: ['#060818', '#1b2350'], ground: '#9a9cb0', groundDark: '#6e7087', top: '#c9cbdb', topDark: '#a3a5ba',
      far: '#2b3366', near: '#3c4580', accent: '#b8ff5e', music: 3 },
  ],

  COLORS: { outline: '#1b1530', ball: '#ff3b3b', ballDark: '#c0182a', coin: '#ffcc22', star: '#ffe14d' },
};
