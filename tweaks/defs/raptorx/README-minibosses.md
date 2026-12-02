# Raptor mini-boss specialists

Enable `raptorx-miniboss-specialists.lua` in the tweakdefs library, then Auto Pack
and copy the generated lobby commands. The pack is enabled by default and works
without the other RaptorX packs. Use a **Raptors** game: these are enemy wave
squads, not player-buildable units or replacements for the final queen.

| Boss | Anger unlock | Base HP | Cap (12P / 3x) | Base metalcost | Signature skills |
| --- | ---: | ---: | ---: | ---: | --- |
| Ironhide Juggernaut | 50% | 120,000 | 4 | 36,000 | Repulsor claws, three-shot shockwave volley, 450 HP/s regeneration |
| Miremaw Plague Matriarch | 60% | 140,000 | 4 | 40,000 | Five-shot siege volley; 150-radius acid pools last 15 seconds; corrosive defensive spikes |
| Stormlock Tyrant | 70%† | 170,000 | 3 | 45,000 | Six-shot lightning bursts, three-shot 260-AoE EMP volley; 6-second paralysis; EMP death explosion |
| Cindermaw Incinerator | 80%† | 195,000 | 3 | 50,000 | Ten-shot breath volley; 100-radius burning ground lasts 7 seconds |
| Veilfang Stalker | 90%† | 115,000 | 4 | 36,000 | Free moving cloak, radar stealth, fast movement, 2,500-damage claw strike; 250-distance proximity reveal |

Each boss follows NuttyB/NuttyL custom unit control:

- **Gametype-aware squads**: checks `BAR.Utilities.Gametype` (falling back to `Spring.Utilities.Gametype`) and registers `raptorcustomsquad = "1"` in Raptors or `scavcustomsquad = "1"` in Scavengers (special rarity, weight 6, 1 unit per squad, eligible through 1000% anger).
- **Scaled alive caps**: sets `maxthisunit = scaledMax(base)` using player count `(#Spring.GetTeamList() - 2) / 12` and `raptor_spawncountmult / 3` (minimum 1).
- **Queen-time anger scaling (†)**: unlocks above 70% stretch with `raptor_queentimemult` (default 1.3).
- **Matriarch-relative HP**: scales base HP from `raptor_matriarch_basic.health / 60000` (using pre-hardening health if Ultra Nightmare hardening loads first) so NuttyB/NuttyL Raptor HP multipliers apply cleanly.
- **Late value preservation**: shares NuttyL's `NuttyLLateValues` `Spring.GetModOptions` wrapper so controlled `metalcost` (plus Ironhide's `autoheal = 450` and Veilfang's `mincloakdistance = 250`) survive BAR's post-tweak `raptor_unitdefs_post.lua` pass.

Native miniqueen models and `Raptors/raptor_miniqueen.cob` are retained. Slots
1 and 5 target ground; slots 2–4 retain their native defensive roles. Fire is
ground-only. Acid uses BAR's timed-area gadget and existing acid effects; fire
uses its fire-area effects and `burnthermite`. Area damage is subject to BAR's
stacking/shield rules and can affect units without the matching resistance,
including other Raptors. Miremaw and Cindermaw resist their own area types.
Stormlock can be EMP'd: inherited immunity is explicitly removed.

The Ultra Nightmare hardening pack excludes these specialists, preserving
their documented health, regeneration, cooldown windows and low spawn weights.
Existing units are not modified. Reapplying the pack does not multiply stats
or overwrite an already registered boss. Missing/incompatible bases are skipped.

## Verification

- `npm run test:tweaks`: packability, BAR sources, squad metadata, and Lua runtime checks.
- With Lua 5.1+ installed: `lua tests/raptor-minibosses.lua`. Also run automatically
  by the Node test when `lua` is available; set `LUA` to another executable path.
  Checks deep-copy isolation, actual registration, weapon slots, cooldowns,
  hardening exclusion, repeated execution and absent/incompatible bases using
  representative native definition fixtures. It does not simulate Spring.
- In BAR: apply the packed commands to a Raptors lobby; verify wave eligibility
  at the five anger gates. Spawn each boss in a developer test match; confirm
  slot aiming, acid/fire persistence and effects, EMP recovery, knockback on
  mobile targets, regeneration, and cloak reveal/recloak. Confirm air units
  cannot be hit by ground-only weapons. Test with hardening both off and on.

Engine behavior and combat balance require the in-game checks; repository tests
alone cannot establish them.
