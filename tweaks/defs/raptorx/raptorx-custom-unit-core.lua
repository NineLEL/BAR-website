-- RaptorX registration precedes siege and hardening packs alphabetically.
-- BAR applies tweakunits BEFORE these clones exist: register their squads here.
-- Uses NuttyB/NuttyL spawn control: scaledMax caps, queenAnger timing,
-- gametype-aware pveSquad, and NuttyLLateValues metalcost preservation.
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
  local mqNumQueens = tonumber(modOptions.raptor_queen_count) or 1
  local maxAscendants = math.max(2, scaledMax(math.floor((21 * mqNumQueens + 36) / 19)))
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
  local function copy(v)
    if type(v) ~= "table" then return v end
    local out = {}
    for k, child in pairs(v) do out[copy(k)] = copy(child) end
    return out
  end
  local specs = {
    {"raptor_land_assault_basic_t2_v1","raptorx_earlycrusher","Earlycrusher",1.10,.92,.75,1.02},
    {"raptor_allterrain_assault_basic_t2_v3","raptorx_midravager","Midravager",1.25,.92,.82,.96},
    {"raptor_land_assault_basic_t4_v1","raptorx_latebehemoth","Late Behemoth",1.40,.84,.86,.94},
    {"raptor_air_fighter_basic_t1_v1","raptorx_earlytalon","Early Talon",1.10,.98,.75,1.02},
    {"raptor_air_gunship_basic_t2_v1","raptorx_midfirewing","Mid Firewing",1.25,.96,.82,.96},
    {"raptor_air_bomber_basic_t4_v1","raptorx_lateskyreaper","Late Skyreaper",1.38,.90,.85,.94},
    {"raptor_land_assault_basic_t2_v3","raptorx_ironfang","Ironfang",1.10,.92,.75,1.02},
    {"raptor_allterrain_swarmer_basic_t2_v1","raptorx_dreadrunner","Dreadrunner",1.08,.96,.75,1.02},
    {"raptor_land_swarmer_fire_t2_v1","raptorx_burnmaw","Burnmaw",1.10,.95,.76,1.00},
    {"raptor_land_assault_basic_t2_v2","raptorx_razorclaw","Razorclaw",1.08,.95,.76,1.00},
    {"raptor_allterrain_assault_basic_t2_v2","raptorx_stormmaw","Stormmaw",1.12,.94,.78,.99},
    {"raptor_land_assault_basic_t2_v1","raptorx_bonecrusher","Bonecrusher",1.15,.90,.80,.98},
    {"raptor_land_assault_basic_t4_v2","raptorx_broodlord","Broodlord",1.12,.88,.80,.98},
    {"raptor_allterrain_arty_acid_t4_v1","raptorx_acidstorm","Acidstorm",1.10,.82,.80,.98},
    {"raptor_air_bomber_basic_t2_v1","raptorx_skyscourge","Skyscourge",1.12,.90,.80,.98},
    {"raptor_land_swarmer_heal_t3_v1","raptorx_nestguardian","Nest Guardian",1.20,.88,.60,1.05},
    {"raptor_matriarch_basic","raptorx_matriarch_prime","Matriarch Prime",1.12,.86,.82,.98},
    {"raptor_matriarch_electric","raptorx_overmatriarch","Overmatriarch",1.30,.84,.85,.96},
    {"raptor_queen_normal","raptorx_elderqueen","Elder Queen",1.45,.80,.88,.94},
    {"raptor_allterrain_assault_basic_t4_v2","raptorx_apex_colossus","Apex Colossus",1.65,.78,.90,.92},
    {"raptor_matriarch_spectre","raptorx_spectre_overlord","Spectre Overlord",1.50,.82,.90,.92},
    {"raptor_queen_veryhard","raptorx_queen_ascendant","Queen Ascendant",1.75,.72,.92,.90},
    {"raptor_allterrain_arty_basic_t2_v1","raptorx_siegehowler","Siege Howler",1.20,.78,.80,.98},
    {"raptor_land_spiker_basic_t2_v1","raptorx_clusterrain","Cluster Rain",1.15,.82,.80,.98},
    {"raptor_allterrain_arty_emp_t2_v1","raptorx_disruptionmortar","Disruption Mortar",1.18,.80,.80,.98},
  }
  -- Behavior, min/max anger, amount, base weight, distance, rarity, maxAlive (nil = uncapped), fixedBaseCost (nil = unmultiplied hp * 0.5).
  -- Max anger 1000 keeps endgame squads active across long queen fights; bounded early windows stretch with queenAnger.
  local squads = {
    raptorx_earlycrusher = {"berserk",24,75,2,28,1150,"basic"},
    raptorx_midravager = {"berserk",42,1000,6,100,1600,"special",12},
    raptorx_latebehemoth = {"berserk",55,1000,5,95,2100,"special",8},
    raptorx_earlytalon = {"raider",24,85,2,30,1500,"basic"},
    raptorx_midfirewing = {"raider",42,1000,5,95,1900,"special",12},
    raptorx_lateskyreaper = {"raider",55,1000,3,85,2300,"special",8},
    raptorx_ironfang = {"berserk",28,85,4,30,1050,"basic"},
    raptorx_dreadrunner = {"raider",25,95,5,32,1200,"basic"},
    raptorx_burnmaw = {"berserk",35,105,12,100,1100,"basic"},
    raptorx_razorclaw = {"raider",35,1000,12,95,1250,"basic"},
    raptorx_stormmaw = {"raider",50,1000,7,90,1500,"special",12},
    raptorx_bonecrusher = {"berserk",55,1000,6,70,1800,"special",12},
    raptorx_broodlord = {"berserk",65,1000,4,75,1900,"special",8},
    raptorx_acidstorm = {"artillery",60,1000,2,50,2300,"special",8},
    raptorx_skyscourge = {"raider",55,1000,3,55,2000,"special",12},
    raptorx_nestguardian = {"healer",55,1000,2,60,1400,"special",8},
    raptorx_matriarch_prime = {"berserk",75,1000,1,25,2400,"special",4,36000},
    raptorx_overmatriarch = {"berserk",75,1000,2,40,2300,"special",4,45000},
    raptorx_elderqueen = {"berserk",85,1000,1,25,2700,"special",3,60000},
    raptorx_apex_colossus = {"berserk",90,1000,1,16,2800,"special",2,75000},
    raptorx_spectre_overlord = {"raider",100,1000,1,12,3000,"special",2,75000},
    raptorx_queen_ascendant = {"berserk",100,1000,1,8,3200,"special","queen",90000},
    raptorx_siegehowler = {"artillery",55,1000,2,65,7800,"special",6},
    raptorx_clusterrain = {"artillery",60,1000,3,70,6400,"special",6},
    raptorx_disruptionmortar = {"artillery",65,1000,2,60,5400,"special",6},
  }
  local languages = { "en", "de", "fr", "es", "it", "ru", "zh", "cs", "hr", "lt" }
  for _, s in ipairs(specs) do
    local source = UnitDefs[s[1]]
    if source and not UnitDefs[s[2]] then
      local unit = copy(source)
      unit.unitname, unit.name = s[2], s[3]
      unit.icontype = unit.icontype or s[1]
      unit.description = "???"
      local hp = tonumber(unit.health) or tonumber(unit.maxdamage) or 1
      unit.health, unit.maxdamage = hp * s[4], hp * s[4]
      unit.speed = (unit.speed or 1) * s[5]
      unit.buildoptions = {}
      unit.weapondefs = unit.weapondefs or {}
      unit.weapons = unit.weapons or {}
      for _, w in pairs(unit.weapondefs) do
        for armor, damage in pairs(w.damage or {}) do
          if type(damage) == "number" then w.damage[armor] = damage * s[6] end
        end
        if type(w.reloadtime) == "number" and w.reloadtime > 0 then
          local volley = math.max(0, ((tonumber(w.burst) or 1) - 1) * (tonumber(w.burstrate) or 0))
          w.reloadtime = math.max(w.reloadtime * s[7], volley + 0.05)
        end
      end
      local q = squads[s[2]]
      if q[8] == "queen" then
        unit.maxthisunit = maxAscendants
      elseif q[8] then
        unit.maxthisunit = scaledMax(q[8])
      else
        unit.maxthisunit = nil
      end
      local baseCost = q[9] or math.min(90000, (unit.health / hpMult) * 0.5)
      local cost = math.floor(baseCost * hpCostScale)
      unit.metalcost = cost
      late.values[s[2]] = { metalcost = cost }
      unit.customparams = unit.customparams or {}
      local cp = unit.customparams
      cp.israptor = true
      cp.raptorx_ultra_hardened, cp.raptorx_squadweight_adjusted, cp.raptorx_base_health = nil, nil, nil
      for _, lang in ipairs(languages) do
        cp["i18n_" .. lang .. "_humanname"] = s[3]
        cp["i18n_" .. lang .. "_tooltip"] = unit.description
      end
      local minA = queenAnger(q[2])
      local maxA = q[3] >= 1000 and 1000 or math.max(minA + 1, queenAnger(q[3]))
      applySquad(cp, minA, maxA, q[1], q[7], q[4], q[5] * 2, q[6], 0.75)
      UnitDefs[s[2]] = unit
    end
  end
end
