// NEON DASH RUSH: tuning in one place.
export const CONFIG = {
  WORLD_H: 600,          // world height in world units (levels are built in this space)
  MIN_VIEW_W: 820,       // always show at least this much of the level ahead/behind
  MIN_VIEW_W_PORTRAIT: 470, // same, for phones held upright
  PLAYER_X: 0.3,         // player sits at this fraction of the screen width

  PLAYER_R: 14,          // player radius
  SPEED: 290,            // forward speed, units per second
  SLIDE_BOOST: 1.15,     // speed multiplier reached while sliding on a floor or ceiling
  SLIDE_GAIN: 1.8,       // how fast the slide boost builds up (per second)
  BOOST_DECAY: 0.9,      // how fast extra speed fades after leaving a surface
  FAST_ZONE: 1.3,        // speed multiplier inside a "fast section"
  LIFT: 1900,            // upward acceleration while holding
  GRAVITY: 1900,         // downward acceleration while released
  TURN_ACCEL: 4200,      // extra-strong acceleration while reversing direction (snappy turns)
  MAX_VY: 330,           // top vertical speed

  MAGNET_TIME: 7,        // seconds a coin magnet lasts
  MAGNET_RADIUS: 190,    // coins inside this distance fly to the player
  MAGNET_FIRST: 4,       // seconds of play before the first magnet shows up
  MAGNET_COOLDOWN: 6,    // pause after a magnet runs out (or is missed) before the next one appears
  MAGNET_AHEAD: 0.75,    // new magnets appear this far ahead (fraction of the screen width)

  STEP: 1 / 120,         // fixed physics step (the test bot uses the same one)
  RESPAWN_DELAY: 0.6,    // seconds between death and respawn
  LIVES: 3,              // lives per checkpoint; losing them all restarts the level from the beginning
  RESTART_DELAY: 1.2,    // pause before a full level restart

  COLORS: {
    bgTop: '#07020f',
    bgBottom: '#170634',
    grid: 'rgba(140, 90, 255, 0.16)',
    wall: '#00f0ff',
    wallFill: 'rgba(0, 240, 255, 0.07)',
    block: '#ff2fd6',
    hazard: '#ff2f6d',
    lime: '#7dff3a',
    yellow: '#ffe14d',
    coin: '#ffc93c',
    laser: '#ff1f4b',
    fast: '#7dff3a',
  },
};
