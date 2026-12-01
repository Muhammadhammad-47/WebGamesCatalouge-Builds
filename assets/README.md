# Optional 3D models

The game runs without any files here: every model that is missing falls back to the built-in
primitive shapes. To use real models, drop **.glb** files into `assets/models/` with these names
(or change the paths in `models.json`):

| Key      | File                         | Used for                                        |
|----------|------------------------------|-------------------------------------------------|
| `runner` | `models/runner.glb`          | the player character (animated)                 |
| `tree`   | `models/tree.glb`            | big trees in the jungle beside the path         |
| `pillar` | `models/pillar.glb`          | tall pillars beside the path and at junctions   |

Each entry can also have a `themes` map with a different file per map, e.g. a snowy tree for
`frozen`. If that file is missing the default file is used.

## Runner settings
- `height`: the character is scaled to this height (the path is 7.2 units wide, ~1.9 fits well).
- `rotateY`: degrees to turn the model so it faces away from the camera. Most models face +Z and need `180`.
- `runSpeed`: game speed at which the run clip plays at its normal rate.
- `clips`: exact animation names. Leave a name empty to find the clip by keywords:
  run (run/sprint/jog/walk), jump, slide (slide/roll/crouch), idle, death (death/die/fall),
  sit (used in the mine cart), hang (used on the zipline). Only `run` or `idle` is required;
  missing clips use a simple tilt of the run pose instead.

Props (`tree`, `pillar`) are scaled to fit automatically and do not need animations.

## Free CC0 sources
- Quaternius: https://quaternius.com (animated characters, nature packs, CC0)
- Kenney: https://kenney.nl/assets (nature kit, CC0)
- Poly Pizza: https://poly.pizza (filter by CC0 licence)

Check each model's licence before adding it. Keep files small (under ~2 MB each) for the web.
