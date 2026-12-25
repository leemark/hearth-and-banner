# Sim bugs found while testing the AI (js/sim.js not edited by the ai agent)

1. **SERIOUS: units freeze forever beside a building/node corner** (`goTo`/`findPath`). Up to half of all farmers stood idle with `ord.ret=true`.
   Standing on the tile diagonal to a target's corner, the tile CENTRE is .707 away (<= R=.76) so `findPath` returns goal = start tile and `pts` is empty,
   but the unit's real position is > .8 away. `goTo` sees no points, fails, and `gather` resets fail=0 and retries for ever.
   Fix, in `findPath` just before the straightening (`const out = []`): `if (goal >= 0 && pts.length === 1) pts.push([(x | 0) + .5, (y | 0) + .5]);`
   (at range < .71 the existing branch already pushes the exact point; keep `pts[0] = [x, y]`.)
   Repro: `node test/ai/dbg.js`.
2. Speed: `dropFor` is the hottest function in the sim (every returning villager, every tick, calls `dist` -> spread `rect` over all buildings).
   Cache the drop id on the order (`o.d`) and look again only when that building is gone or on starting to return.
