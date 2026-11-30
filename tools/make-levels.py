#!/usr/bin/env python3
"""Builds src/levels-data.js (ASCII maps) from the level designs below.
Levels can also be edited directly in levels-data.js; this script is just a faster way to lay them out.

Grid: 14 rows (0 = top). Ground is rows 12-13, so the ball rolls in row 11.
Jump reach: 3 tiles up (Moon: 4), gaps up to ~8 tiles at full speed (Moon: ~14).
"""
import json, os

H = 14

class L:
    def __init__(s, w, name, boss=False):
        s.w, s.name, s.boss = w, name, boss
        s.g = [[' '] * w for _ in range(H)]
        s.hints = []
    def fill(s, r0, r1, c0, c1, ch='#'):
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                if 0 <= r < H and 0 <= c < s.w: s.g[r][c] = ch
    def floor(s, c0=0, c1=None): s.fill(12, 13, c0, (s.w - 1) if c1 is None else c1)
    def gap(s, c0, c1): s.fill(12, 13, c0, c1, ' ')
    def lava(s, c0, c1): s.fill(12, 12, c0, c1, 'L'); s.fill(13, 13, c0, c1, '#')
    def ceiling(s, rows=2, c0=0, c1=None): s.fill(0, rows - 1, c0, (s.w - 1) if c1 is None else c1)
    def put(s, r, c, ch): s.g[r][c] = ch
    def row(s, r, c, text):
        for i, ch in enumerate(text):
            if ch != '.': s.g[r][c + i] = ch
    def coins(s, r, c0, c1, step=2):
        for c in range(c0, c1 + 1, step):
            if s.g[r][c] == ' ': s.g[r][c] = 'o'
    def hint(s, c, r, text): s.hints.append({'c': c, 'r': r, 'text': text})
    def out(s):
        rows = [''.join(r).rstrip() for r in s.g]
        d = {'name': s.name, 'map': rows}
        if s.hints: d['hints'] = s.hints
        if s.boss: d['boss'] = True
        return d

levels = []

# ======================================================== WORLD 1: GREEN HILLS
a = L(112, 'Rolling Start')
a.floor(); a.gap(32, 34); a.gap(82, 85)
a.put(11, 2, 'P'); a.coins(11, 6, 12)
a.hint(4, 8, '← → or A / D to roll')
a.fill(11, 11, 18, 21); a.hint(16, 7, '↑ / W / Space to jump')
a.fill(10, 11, 25, 28); a.coins(9, 25, 28, 1)
a.hint(30, 7, 'Jump over gaps!'); a.coins(9, 32, 34, 1)
a.hint(39, 7, 'Jump on cubes to squash them!'); a.put(11, 44, 'e')
a.put(11, 53, 'K')
a.row(9, 56, '====='); a.row(7, 62, '====='); a.put(5, 64, '*')
a.row(11, 72, '^^^'); a.coins(8, 71, 75, 1); a.put(7, 73, '*')
a.coins(8, 82, 85, 1)
a.put(11, 88, 'B'); a.row(8, 90, '===='); a.put(7, 92, '*'); a.hint(86, 6, 'Push boxes to climb')
a.put(11, 97, 'e'); a.put(11, 106, 'Z')
levels.append(a)

a = L(128, 'Cube Country')
a.floor(); a.gap(56, 59)
a.put(11, 2, 'P'); a.coins(11, 6, 14)
a.put(11, 16, 'e'); a.put(11, 28, 'e')
a.fill(8, 11, 40, 41); a.put(11, 34, 'B'); a.hint(33, 6, 'Push the box to the wall')
a.coins(7, 40, 41, 1)
a.put(11, 50, 'T'); a.put(3, 50, '*'); a.hint(48, 7, 'Trampoline!')
a.coins(8, 56, 59, 1); a.put(7, 58, '*')
a.row(9, 62, '======='); a.put(8, 65, 'e')
a.put(11, 72, 'K')
a.row(11, 80, '^^^'); a.put(11, 88, 'f')
a.put(11, 95, 'C'); a.put(10, 95, 'C'); a.put(11, 96, 'C'); a.hint(93, 7, 'Stomp crates for coins')
a.fill(10, 11, 100, 101); a.fill(7, 11, 103, 104); a.put(5, 104, '*'); a.coins(6, 103, 104, 1)
a.put(11, 112, 'e'); a.put(11, 122, 'Z')
levels.append(a)

a = L(130, 'Seesaw Meadow')
a.floor(); a.put(11, 2, 'P'); a.coins(11, 6, 14)
a.row(11, 24, '^^^^^'); a.put(10, 26, 'W'); a.hint(21, 6, 'Seesaw!')
a.put(11, 33, 'e')
a.gap(40, 50); a.fill(13, 13, 40, 50); a.fill(10, 12, 40, 50, '~'); a.put(12, 45, '*'); a.hint(38, 6, 'Hold jump to swim up')
a.coins(11, 42, 48, 3)
a.gap(58, 67); a.put(9, 62, 'M'); a.row(6, 64, '==='); a.put(5, 65, '*'); a.coins(8, 59, 66, 2)
a.put(11, 72, 'K')
a.put(11, 78, 'j')
a.put(8, 86, 'V'); a.fill(6, 11, 89, 95); a.put(5, 94, '*'); a.coins(5, 90, 93, 1)
a.put(11, 103, 'e'); a.row(11, 110, '^^'); a.put(11, 116, 'f')
a.put(11, 124, 'Z')
levels.append(a)

a = L(140, 'Windy Bridges')
a.floor(); a.put(11, 2, 'P'); a.coins(11, 6, 12)
a.gap(20, 33); a.row(10, 22, 'FF'); a.row(10, 26, 'FF'); a.row(10, 30, 'FF'); a.put(8, 28, '*'); a.hint(18, 6, 'Falling platforms - keep moving!')
a.gap(44, 53); a.put(6, 47, 'U'); a.put(5, 52, '*'); a.coins(8, 44, 52, 2)
a.put(11, 60, 'C'); a.put(10, 60, 'C'); a.put(11, 61, 'C')
a.put(11, 66, 'f'); a.put(11, 72, 'j'); a.put(11, 78, 'f')
a.put(11, 84, 'K')
a.put(8, 92, 'V'); a.row(5, 95, '================'); a.put(4, 108, '*'); a.coins(4, 96, 106, 2)
a.row(11, 96, '^^^^'); a.put(11, 104, 'f'); a.row(11, 112, '^^')
a.put(11, 120, 'e'); a.put(11, 134, 'Z')
levels.append(a)

def boss_arena(name, ceiling=False):
    a = L(44, name, boss=True)
    a.floor(); a.fill(0, 11, 0, 0); a.fill(0, 11, 43, 43)
    if ceiling: a.ceiling(1)
    a.put(11, 8, 'P')
    a.row(7, 4, '===='); a.put(6, 6, 'B'); a.put(11, 2, 'T')
    a.row(7, 36, '===='); a.put(6, 37, 'B'); a.put(11, 41, 'T')
    a.put(5, 5, '*'); a.put(5, 38, '*'); a.put(4, 22, '*')
    a.put(11, 24, 'H'); a.put(11, 32, 'Z')
    a.hint(12, 4, 'Stomp the boss or drop boxes on it!')
    return a

levels.append(boss_arena('Boss: King Cube'))

# ======================================================== WORLD 2: UNDERGROUND CAVES
a = L(130, 'Crystal Caves')
a.floor(); a.ceiling(2); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.lava(18, 20); a.coins(9, 18, 20, 1); a.hint(15, 7, 'Lava burns - jump over!')
a.row(2, 26, 'vvvv'); a.put(11, 30, 'e')
a.put(2, 38, 'Y'); a.put(2, 41, 'Y'); a.hint(35, 7, 'Falling rocks!')
a.fill(9, 11, 48, 50); a.put(8, 49, 'j')
a.lava(52, 55); a.put(8, 53, '*')
a.put(11, 62, 'K')
a.fill(5, 5, 66, 70, '='); a.put(4, 68, '*'); a.fill(9, 11, 64, 64)
a.put(11, 74, 'e'); a.lava(80, 82)
a.put(2, 88, 'Y'); a.put(2, 90, 'Y'); a.put(2, 92, 'Y')
a.row(2, 96, 'vvvvv'); a.put(11, 98, 'f')
a.fill(10, 11, 104, 105); a.fill(7, 11, 107, 108); a.put(5, 108, '*')
a.put(11, 115, 'e'); a.put(11, 124, 'Z')
levels.append(a)

a = L(140, 'Lava Run')
a.floor(); a.ceiling(2); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.lava(14, 125)
for c in (16, 22, 28, 35): a.fill(10, 12, c, c + 1); a.put(9, c, 'o')
a.put(9, 28, ' '); a.put(9, 29, 'j')
a.put(9, 44, 'M'); a.put(7, 44, '*')
a.fill(10, 12, 52, 56); a.put(9, 54, 'e'); a.put(9, 52, 'K')
a.put(9, 63, 'M'); a.put(9, 72, 'M')
a.fill(10, 12, 78, 80); a.put(5, 79, '*')
for c in (85, 91, 97): a.fill(10, 12, c, c + 1)
a.put(9, 91, 'j')
a.put(8, 106, 'V'); a.row(5, 108, '=='); a.put(4, 109, '*')
a.fill(10, 12, 110, 112); a.put(9, 118, 'M')
a.fill(10, 11, 126, 139); a.put(9, 134, 'Z')
levels.append(a)

a = L(140, 'Spiky Depths')
a.floor(); a.ceiling(2); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.put(11, 18, 'x'); a.hint(14, 7, "Spiky cubes can't be stomped!")
a.row(7, 24, '====='); a.put(6, 26, 'B'); a.put(11, 30, 'x'); a.hint(23, 4, 'Drop a box on it')
a.fill(9, 11, 21, 22)
a.lava(36, 47); a.row(10, 38, 'FF'); a.row(10, 42, 'FF'); a.put(8, 41, '*')
a.put(11, 52, 'g'); a.put(11, 58, 'K')
a.fill(8, 11, 64, 65); a.put(7, 64, 'x')
a.row(11, 70, '^^^'); a.put(11, 78, 'g')
a.fill(9, 11, 84, 86); a.row(6, 88, '======'); a.put(5, 92, '*'); a.put(5, 89, 'e')
a.lava(96, 101); a.put(9, 98, 'M')
a.put(11, 106, 'x'); a.put(11, 114, 'f'); a.fill(10, 11, 120, 121); a.put(7, 121, '*')
a.put(11, 133, 'Z')
levels.append(a)

a = L(146, 'Rockfall')
a.floor(); a.ceiling(2); a.put(11, 2, 'P'); a.coins(11, 5, 11)
for c in (16, 19, 22, 25): a.put(2, c, 'Y')
a.coins(11, 16, 25, 3)
a.put(6, 32, 'S'); a.put(11, 36, 'g'); a.put(10, 33, '*')
a.lava(44, 49); a.coins(9, 44, 49, 2)
a.put(11, 56, 'K')
a.put(9, 62, 's'); a.put(11, 66, 'j')
for c in (72, 74, 76, 78, 80): a.put(2, c, 'Y')
a.put(6, 76, '*')
a.fill(9, 11, 88, 89); a.lava(90, 96); a.fill(9, 11, 97, 98); a.put(6, 93, 'S')
a.put(11, 104, 'g'); a.put(11, 110, 'K')
a.fill(10, 11, 116, 117); a.fill(7, 11, 119, 120); a.put(4, 120, '*'); a.put(2, 124, 'Y'); a.put(2, 127, 'Y')
a.put(11, 130, 'x'); a.put(11, 140, 'Z')
levels.append(a)

levels.append(boss_arena('Boss: Magma Cube', ceiling=True))

# ======================================================== WORLD 3: ROBO FACTORY
a = L(140, 'Assembly Line')
a.floor(); a.ceiling(1); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.fill(12, 12, 14, 25, '>'); a.hint(13, 7, 'Conveyor belts push you')
a.put(11, 20, 'B'); a.coins(11, 15, 25, 2)
a.put(1, 32, 'l'); a.hint(30, 6, 'Wait for the laser to switch off')
a.put(11, 38, 'e')
a.fill(12, 12, 44, 56, '<'); a.put(8, 50, '*'); a.row(9, 48, '===')
a.put(11, 62, 'K')
a.put(1, 68, 'l'); a.put(1, 72, 'l')
a.fill(9, 11, 78, 79); a.row(6, 82, '====='); a.put(5, 86, '*'); a.fill(9, 11, 82, 82)
a.fill(12, 12, 90, 104, '>'); a.row(11, 106, '^^^'); a.put(11, 112, 'f')
a.put(1, 118, 'l'); a.put(8, 118, '*')
a.put(11, 134, 'Z')
levels.append(a)

a = L(140, 'Laser Hall')
a.floor(); a.ceiling(1); a.put(11, 2, 'P'); a.coins(11, 5, 11)
for c in (14, 20, 26): a.put(1, c, 'l')
a.put(10, 20, '*')
a.put(11, 34, 'B'); a.put(11, 40, 'b'); a.fill(7, 11, 46, 46, 'D'); a.fill(2, 6, 46, 46); a.hint(33, 6, 'Buttons open doors')
a.put(11, 52, 'e'); a.put(11, 58, 'K')
a.gap(62, 71); a.put(9, 66, 'V'); a.row(4, 68, '==='); a.put(3, 69, '*'); a.coins(7, 62, 70, 2)
a.put(1, 78, 'l'); a.put(1, 84, 'l'); a.put(11, 81, 'e')
a.put(11, 92, 'B'); a.row(11, 95, '^^'); a.put(11, 100, 'b'); a.fill(5, 11, 106, 106, 'D'); a.fill(1, 4, 106, 106)
a.put(11, 112, 'f'); a.put(1, 120, 'l'); a.put(1, 124, 'l'); a.put(10, 122, '*')
a.put(11, 134, 'Z')
levels.append(a)

a = L(146, 'Pressure Plates')
a.floor(); a.ceiling(1); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.fill(9, 11, 18, 19); a.row(8, 14, '===='); a.put(7, 15, 'B'); a.put(11, 24, 'b'); a.fill(6, 11, 30, 30, 'D'); a.fill(1, 5, 30, 30)
a.put(5, 16, '*'); a.hint(12, 5, 'Boxes can press buttons too')
a.fill(12, 12, 36, 50, '>'); a.put(11, 40, 'B'); a.put(11, 54, 'b'); a.fill(6, 11, 58, 58, 'D'); a.fill(1, 5, 58, 58)
a.put(11, 62, 'K')
a.gap(66, 74); a.put(9, 70, 'M'); a.put(6, 70, '*')
a.put(1, 80, 'l'); a.put(11, 84, 'j'); a.put(1, 88, 'l')
a.fill(12, 12, 94, 108, '<'); a.put(11, 100, 'e'); a.row(8, 104, '===='); a.put(7, 106, '*')
a.put(11, 112, 'K')
a.put(11, 116, 'B'); a.put(11, 124, 'b'); a.fill(6, 11, 130, 130, 'D'); a.fill(1, 5, 130, 130)
a.put(11, 140, 'Z')
levels.append(a)

a = L(150, 'Gear Works')
a.floor(); a.ceiling(1); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.put(10, 18, 's'); a.coins(7, 15, 21, 2)
a.fill(12, 12, 26, 40, '>'); a.row(11, 30, '^^'); a.row(11, 36, '^^'); a.put(8, 33, '*')
a.put(11, 46, 'f'); a.put(11, 52, 'f')
a.gap(58, 67); a.put(5, 61, 'U'); a.put(1, 66, 'l')
a.put(11, 72, 'K')
a.put(10, 80, 's'); a.put(10, 90, 's'); a.put(11, 85, 'j'); a.put(8, 85, '*')
a.fill(12, 12, 96, 112, '<'); a.put(11, 104, 'g'); a.put(1, 100, 'l'); a.put(1, 108, 'l')
a.put(11, 118, 'K')
a.fill(9, 11, 124, 126); a.row(6, 128, '====='); a.put(5, 131, '*'); a.put(10, 134, 'S')
a.put(11, 140, 'f'); a.put(11, 144, 'Z')
levels.append(a)

levels.append(boss_arena('Boss: Mecha Cube', ceiling=True))

# ======================================================== WORLD 4: MOON BASE (low gravity)
a = L(150, 'Moonwalk')
a.floor(); a.put(11, 2, 'P'); a.coins(11, 5, 11); a.hint(4, 7, 'Low gravity: big floaty jumps!')
a.gap(16, 23); a.coins(7, 16, 23, 2)
a.row(8, 30, '====='); a.row(5, 38, '===='); a.put(4, 40, '*')
a.gap(46, 55); a.put(11, 60, 'e')
a.put(11, 66, 'K')
a.gap(70, 80); a.row(8, 74, '==='); a.put(5, 75, '*')
a.put(11, 86, 'j'); a.row(11, 92, '^^^^')
a.gap(100, 110); a.put(9, 105, 'M')
a.fill(8, 11, 116, 119); a.put(3, 118, '*'); a.put(7, 118, 'e')
a.put(11, 128, 'f'); a.put(11, 144, 'Z')
levels.append(a)

a = L(150, 'Crater Hop')
a.floor(); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.put(11, 14, 'T'); a.put(2, 14, '*'); a.row(5, 18, '====='); a.put(4, 20, 'e')
a.gap(26, 36); a.put(6, 31, 'S')
a.put(11, 42, 'j'); a.put(11, 48, 'j')
a.put(11, 54, 'K')
a.gap(58, 70); a.put(11, 57, 'T'); a.put(3, 64, '*'); a.put(7, 64, 'S')
a.put(11, 76, 'x'); a.row(11, 82, '^^^')
a.fill(7, 11, 90, 92); a.put(11, 94, 'T'); a.row(3, 96, '====='); a.put(2, 99, '*')
a.gap(104, 114); a.put(9, 109, 's')
a.put(11, 120, 'g'); a.put(11, 128, 'j'); a.put(11, 144, 'Z')
levels.append(a)

a = L(156, 'Asteroid Belt')
a.floor(); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.gap(14, 40); a.put(9, 18, 'M'); a.put(8, 27, 'V'); a.put(9, 35, 'M'); a.put(4, 27, '*')
a.put(11, 46, 'e'); a.put(11, 50, 'K')
a.gap(56, 74); a.row(10, 58, 'FF'); a.row(9, 63, 'FF'); a.row(8, 68, 'FF'); a.put(6, 66, '*')
a.put(11, 80, 'x'); a.row(11, 86, '^^^^')
a.put(11, 94, 'K')
a.gap(98, 120); a.put(8, 103, 'V'); a.put(9, 110, 'M'); a.put(8, 117, 'V'); a.put(3, 110, '*')
a.put(11, 126, 'f'); a.put(11, 132, 'j'); a.put(11, 150, 'Z')
levels.append(a)

a = L(156, 'Zero Hour')
a.floor(); a.ceiling(1); a.put(11, 2, 'P'); a.coins(11, 5, 11)
a.put(1, 16, 'l'); a.put(1, 20, 'l'); a.put(11, 24, 'g')
a.gap(30, 40); a.put(9, 35, 'S'); a.put(6, 35, '*')
a.fill(12, 12, 46, 60, '>'); a.row(11, 52, '^^'); a.put(11, 58, 'x')
a.put(11, 64, 'K')
a.put(11, 70, 'B'); a.put(11, 76, 'b'); a.fill(6, 11, 82, 82, 'D'); a.fill(1, 5, 82, 82)
a.put(1, 86, 'l'); a.gap(88, 100); a.put(9, 94, 'M'); a.put(6, 94, '*')
a.put(11, 106, 'g'); a.put(11, 112, 'K')
a.put(10, 118, 's'); a.put(11, 124, 'j'); a.row(11, 130, '^^^'); a.put(6, 134, '*')
a.put(11, 150, 'Z')
levels.append(a)

levels.append(boss_arena('Boss: Cosmic Cube'))

# -------------------------------------------------------- write levels-data.js
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', 'src', 'levels-data.js')
with open(out, 'w') as f:
    f.write('''// BOUNCE HERO: level data. Generated by tools/make-levels.py, but plain data, so it can be edited by hand.
//
// Each level is an ASCII map, 14 rows (top to bottom), 1 character = 1 tile (40 px). Ground is usually rows 12-13.
//   #  ground            =  wooden platform     ^  spikes (floor)   v  spikes (ceiling)
//   L  lava / acid       ~  water (float)       S  saw   s  moving saw   l  laser (fires downward)
//   B  box (push)        C  crate (breakable)   O  loose ball           T  trampoline
//   >  <  conveyor belt  M  moving platform (side to side)   V  moving platform (up and down)
//   F  falling platform  W  seesaw              U  swinging platform (rope anchor)
//   b  button            D  door (opened by the nearest button to its left)   Y  falling block / rock
//   P  start   K  checkpoint   Z  finish flag   *  star (3 per level)   o  coin
//   e  slow cube   f  fast cube   j  jumping cube   g  big cube (2 stomps)   x  spiky cube   H  boss
// Levels 5, 10, 15, 20... are boss levels (boss: true). Every 5 levels make a world.
export const LEVELS = ''')
    f.write(json.dumps([l.out() for l in levels], ensure_ascii=False, indent=1))
    f.write(';\n')
print('wrote', len(levels), 'levels')
for i, l in enumerate(levels):
    stars = sum(r.count('*') for r in l.g)
    assert stars == 3, (i + 1, l.name, stars)
