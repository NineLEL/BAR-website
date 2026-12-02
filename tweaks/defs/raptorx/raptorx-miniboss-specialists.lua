-- Standalone mini-boss squads; no core pack or tweakunits dependency.
-- Native miniqueen script supports slots 1 (claws), 2-4 (spikes), 5 (breath).
-- Uses NuttyB/NuttyL spawn control: scaledMax caps, queenAnger timing,
-- gametype-aware pveSquad, matriarch-relative HP, and NuttyLLateValues costs.
do
  local spring = Spring
  local modOptions = spring and spring.GetModOptions and spring.GetModOptions() or {}
  local utils = (BAR and BAR.Utilities) or (spring and spring.Utilities)
  local gametype = utils and utils.Gametype
  local isRaptors = not gametype or gametype.IsRaptors()
  local isScavengers = gametype and gametype.IsScavengers() or false
  local playerCountScale = 1
  if (isRaptors or isScavengers) and spring and spring.GetTeamList then
    playerCountScale = (#spring.GetTeamList() - 2) / 12
  end
  local spawnCountMult = tonumber(modOptions.raptor_spawncountmult) or 3
  local totalSpawnScale = playerCountScale * (spawnCountMult / 3)
  local function scaledMax(base)
    return math.max(1, math.ceil(base * totalSpawnScale))
  end
  local mqStart, mqLast = 70, 125
  local mqTimeMult = math.max(1, tonumber(modOptions.raptor_queentimemult) or 1.3)
  local mqFactor = (mqTimeMult * mqLast / 1.3 - mqStart) / (mqLast - mqStart)
  local function queenAnger(anger)
    if anger <= mqStart then return anger end
    return math.floor(mqStart + (anger - mqStart) * mqFactor)
  end
  local matriarch = UnitDefs.raptor_matriarch_basic
  local mCp = matriarch and matriarch.customparams
  local baseHealth = (mCp and tonumber(mCp.raptorx_base_health))
    or (matriarch and tonumber(matriarch.health))
    or 60000
  local hpMult = baseHealth / 60000
  local hpCostScale = hpMult > 1.3 and (hpMult / 1.3) or 1
  local prefix = isRaptors and "raptor" or "scav"
  local function applySquad(cp, minAnger, maxAnger, behavior, rarity, amount, weight, distance, chance)
    for _, old in ipairs({"raptor", "scav"}) do
      cp[old .. "customsquad"] = nil
      cp[old .. "squadforceair"], cp[old .. "squadforcesurface"] = nil, nil
    end
    cp[prefix .. "customsquad"] = "1"
    cp[prefix .. "squadunitsamount"] = amount or 1
    cp[prefix .. "squadminanger"] = minAnger
    cp[prefix .. "squadmaxanger"] = maxAnger
    cp[prefix .. "squadweight"] = weight or 5
    cp[prefix .. "squadrarity"] = rarity or "basic"
    cp[prefix .. "squadbehavior"] = behavior
    cp[prefix .. "squadbehaviordistance"] = distance or 500
    cp[prefix .. "squadbehaviorchance"] = chance or 0.75
  end
  -- Share NuttyL's Spring.GetModOptions hook so values survive BAR's raptor_unitdefs_post.
  local late = NuttyLLateValues
  if not late then
    late = { unitDefs = UnitDefs or {}, rules = {}, values = {} }
    NuttyLLateValues = late
    if spring and spring.GetModOptions then
      local getModOptions = spring.GetModOptions
      spring.GetModOptions = function(...)
        local defs = UnitDefs or late.unitDefs
        for _, rule in ipairs(late.rules) do
          for unitName, unitDef in pairs(defs) do
            rule(unitName, unitDef)
          end
        end
        for unitName, values in pairs(late.values) do
          local unitDef = defs[unitName]
          if unitDef then
            for key, value in pairs(values) do
              unitDef[key] = value
            end
          end
        end
        return getModOptions(...)
      end
    end
  end
  late.unitDefs = UnitDefs or late.unitDefs
  local function copy(value)
    if type(value) ~= "table" then return value end
    local result = {}
    for key, child in pairs(value) do result[key] = copy(child) end
    return result
  end
  -- base, id, name, minAnger, behavior, baseHp, speed, tooltip, maxAlive, baseMetalCost
  local specs = {
    {"raptor_matriarch_basic", "raptorx_miniboss_ironhide", "Ironhide Juggernaut", 50, "berserk", 120000, 46, "Knockback claws and shockwave volleys; regenerates 450 HP/s. Focus fire to overcome regeneration.", 4, 36000},
    {"raptor_matriarch_acid", "raptorx_miniboss_miremaw", "Miremaw Plague Matriarch", 60, "artillery", 140000, 43, "Five-shot acid siege leaves 15-second pools. Keep moving and use shields to contain the corrosion.", 4, 40000},
    {"raptor_matriarch_electric", "raptorx_miniboss_stormlock", "Stormlock Tyrant", 70, "berserk", 170000, 50, "Short lightning bursts and an EMP bombardment disable clustered armies. Spread out and attack between volleys.", 3, 45000},
    {"raptor_matriarch_fire", "raptorx_miniboss_cindermaw", "Cindermaw Incinerator", 80, "berserk", 195000, 54, "Flame volleys leave 7-second burning ground. Kite beyond its breath range; aircraft avoid the ground fire.", 3, 50000},
    {"raptor_matriarch_spectre", "raptorx_miniboss_veilfang", "Veilfang Stalker", 90, "raider", 115000, 84, "Cloaked, radar-stealth ambusher with a heavy claw strike. Proximity reveals it; firing breaks cloak before it can recloak.", 4, 36000},
  }
  local function tune(weapon, name, range, reload, burst, rate, damage, aoe)
    weapon.name, weapon.range, weapon.reloadtime = name, range, reload
    weapon.burst, weapon.burstrate, weapon.areaofeffect = burst, rate, aoe
    weapon.damage = { default = damage, shields = damage * 2 }
    weapon.energypershot, weapon.metalpershot = 0, 0
    weapon.avoidfriendly, weapon.collidefriendly, weapon.noselfdamage = true, false, true
    weapon.castshadow, weapon.craterboost, weapon.cratermult = false, 0, 0
  end
  local function area(weapon, kind, duration, damage, radius)
    weapon.customparams = weapon.customparams or {}
    local cp = weapon.customparams
    cp.area_onhit_ceg = kind .. "-area-" .. radius .. "-repeat"
    cp.area_onhit_damageceg = kind == "acid" and "acid-damage-gen" or "burnthermite"
    cp.area_onhit_time, cp.area_onhit_damage, cp.area_onhit_range = duration, damage, radius
    cp.area_onhit_resistance = kind == "acid" and "_RAPTORACID_" or "_RAPTORFIRE_"
  end
  for _, spec in ipairs(specs) do
    local source = UnitDefs[spec[1]]
    local required = spec[1] == "raptor_matriarch_fire" and {"flamethrowerspike", "flamethrowermain"}
      or spec[1] == "raptor_matriarch_acid" and {"melee", "acidgoo", "spike_acid_blob"}
      or spec[1] == "raptor_matriarch_electric" and {"melee", "goo"}
      or {"melee", "goo", "yellow_missile"}
    local compatible = source and type(source.weapondefs) == "table" and type(source.weapons) == "table"
    if compatible then
      for _, key in ipairs(required) do
        if type(source.weapondefs[key]) ~= "table" then compatible = false end
      end
      for slot = 1, 5 do
        if type(source.weapons[slot]) ~= "table" then compatible = false end
      end
    end
    -- Skip absent/incompatible bases rather than register an unarmed boss.
    if compatible and not UnitDefs[spec[2]] then
      local unit = copy(source)
      local hp = math.floor(spec[6] * hpMult + 0.5)
      local cost = math.floor(spec[10] * hpCostScale)
      unit.unitname, unit.name, unit.description = spec[2], spec[3], spec[8]
      unit.icontype = unit.icontype or spec[1]
      unit.health, unit.maxdamage, unit.speed = hp, hp, spec[7]
      unit.metalcost = cost
      unit.builder, unit.buildoptions, unit.maxthisunit = false, {}, scaledMax(spec[9])
      unit.canrepair, unit.canreclaim, unit.workertime = false, false, 0
      unit.autoheal, unit.idleautoheal, unit.sightdistance = 5, 0, 1200
      local cp = unit.customparams or {}
      unit.customparams = cp
      cp.raptorx_miniboss, cp.israptor = 1, true
      -- Do not inherit hardening guards, EMP immunity or a base's forced squad pool.
      cp.raptorx_ultra_hardened, cp.raptorx_squadweight_adjusted, cp.raptorx_base_health = nil, nil, nil
      cp.paralyzemultiplier = 1
      applySquad(cp, queenAnger(spec[4]), 1000, spec[5], "special", 1, 6, spec[5] == "artillery" and 1100 or 700, 0.75)
      for _, lang in ipairs({"en", "de", "fr", "es", "it", "ru", "zh", "cs", "hr", "lt"}) do
        cp["i18n_" .. lang .. "_humanname"] = unit.name
        cp["i18n_" .. lang .. "_tooltip"] = unit.description
      end
      local lateVals = { metalcost = cost }
      local weapons = unit.weapondefs
      unit.weapons[1].onlytargetcategory, unit.weapons[5].onlytargetcategory = "NOTAIR", "NOTAIR"
      if spec[1] == "raptor_matriarch_basic" then
        tune(weapons.melee, "Ironhide Repulsor Claws", 400, 2.6, 1, 0, 750, 140)
        weapons.melee.impulsefactor = 4
        tune(weapons.goo, "Seismic Shockwave Volley", 1200, 14, 3, 0.4, 380, 240)
        weapons.goo.impulsefactor, weapons.goo.weaponvelocity = 3, 600
        unit.autoheal = 450
        lateVals.autoheal = 450
        tune(weapons.yellow_missile, "Ironhide Air Spores", 900, 6.5, 1, 0, 1, 128)
        weapons.yellow_missile.damage.vtol = 420
      elseif spec[1] == "raptor_matriarch_acid" then
        unit.sightdistance = 1400
        tune(weapons.melee, "Miremaw Claws", 400, 2.2, 1, 0, 450, 60)
        tune(weapons.acidgoo, "Plague Pool Bombardment", 1800, 18, 5, 0.3, 95, 160)
        weapons.acidgoo.weaponvelocity, weapons.acidgoo.sprayangle = 750, 900
        weapons.acidgoo.damage.shields = 2800
        area(weapons.acidgoo, "acid", 15, 105, 150)
        tune(weapons.spike_acid_blob, "Corrosive Defensive Spikes", 750, 10, 1, 0, 35, 100)
        weapons.spike_acid_blob.damage.shields = 1000
        area(weapons.spike_acid_blob, "acid", 6, 40, 75)
        cp.areadamageresistance = "LuaAreaDamage__RAPTORACID_"
      elseif spec[1] == "raptor_matriarch_electric" then
        tune(weapons.melee, "Stormlock Lightning Burst", 500, 9, 6, 0.12, 220, 50)
        weapons.melee.paralyzer, weapons.melee.paralyzetime = true, 4
        tune(weapons.goo, "Lockdown EMP Volley", 1400, 22, 3, 0.5, 1950, 260)
        weapons.goo.paralyzer, weapons.goo.paralyzetime = true, 6
        weapons.goo.weaponvelocity, weapons.goo.sprayangle = 650, 600
        unit.explodeas, unit.selfdestructas = "raptor_empdeath_big", "raptor_empdeath_big"
      elseif spec[1] == "raptor_matriarch_fire" then
        tune(weapons.flamethrowerspike, "Cindermaw Flame Jets", 350, 3.5, 8, 0.1, 32, 64)
        tune(weapons.flamethrowermain, "Scorched Earth Breath", 700, 10, 4, 0.25, 140, 100)
        weapons.flamethrowermain.weaponvelocity = 500
        area(weapons.flamethrowermain, "fire", 7, 175, 100)
        cp.areadamageresistance = "LuaAreaDamage__RAPTORFIRE_"
        for _, slot in ipairs(unit.weapons) do slot.onlytargetcategory = "NOTAIR" end
      else
        tune(weapons.melee, "Veilfang Ambush Claws", 350, 5.5, 1, 0, 2500, 60)
        tune(weapons.goo, "Veilfang Precision Spit", 1000, 15, 1, 0, 720, 80)
        weapons.goo.sprayangle, weapons.goo.weaponvelocity = 0, 650
        tune(weapons.yellow_missile, "Veilfang Air Spores", 900, 8.5, 1, 0, 1, 128)
        weapons.yellow_missile.damage.vtol = 620
        unit.cancloak, unit.initcloak, unit.stealth = true, true, true
        unit.cloakcost, unit.cloakcostmoving, unit.mincloakdistance = 0, 0, 250
        unit.decloakonfire, unit.cloaktimeout = true, 180
        lateVals.mincloakdistance = 250
      end
      late.values[spec[2]] = lateVals
      UnitDefs[spec[2]] = unit
    end
  end
end
