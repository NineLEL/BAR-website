-- Unique RaptorX enemy squads: standalone tweakdefs with BAR gadget mechanics.
-- Uses NuttyB/NuttyL spawn control: scaledMax caps, queenAnger timing,
-- gametype-aware pveSquad, matriarch-relative HP, and NuttyLLateValues costs.
do
  local U, S = UnitDefs, Spring
  local mo = S and S.GetModOptions and S.GetModOptions() or {}
  local u = (BAR and BAR.Utilities) or (S and S.Utilities)
  local g = u and u.Gametype
  local isR, isS = not g or g.IsRaptors(), g and g.IsScavengers() or false
  local pcs = ((isR or isS) and S and S.GetTeamList) and ((#S.GetTeamList() - 2) / 12) or 1
  local sc = pcs * ((tonumber(mo.raptor_spawncountmult) or 3) / 3)
  local function sMax(b) return math.max(1, math.ceil(b * sc)) end
  local qm = math.max(1, tonumber(mo.raptor_queentimemult) or 1.3)
  local qf = (qm * 125 / 1.3 - 70) / 55
  local function qA(a) return a <= 70 and a or math.floor(70 + (a - 70) * qf) end
  local m = U.raptor_matriarch_basic
  local mc = m and m.customparams
  local hpM = ((mc and tonumber(mc.raptorx_base_health)) or (m and tonumber(m.health)) or 60000) / 60000
  local hpC = hpM > 1.3 and (hpM / 1.3) or 1
  local px = isR and "raptor" or "scav"
  local L = NuttyLLateValues
  if not L then
    L = { unitDefs = U or {}, rules = {}, values = {} }
    NuttyLLateValues = L
    if S and S.GetModOptions then
      local gm = S.GetModOptions
      S.GetModOptions = function(...)
        local d = UnitDefs or L.unitDefs
        for _, r in ipairs(L.rules) do for n, ud in pairs(d) do r(n, ud) end end
        for n, vs in pairs(L.values) do
          local ud = d[n]
          if ud then for k, v in pairs(vs) do ud[k] = v end end
        end
        return gm(...)
      end
    end
  end
  L.unitDefs = U or L.unitDefs
  local function cp(v)
    if type(v) ~= "table" then return v end
    local o = {}
    for k, c in pairs(v) do o[k] = cp(c) end
    return o
  end
  local function wd(nm, wt, rng, rel, vel, aoe, dd, ds, t)
    t = t or {}
    t.name, t.weapontype, t.range, t.areaofeffect = nm, wt or "Cannon", rng, aoe
    if rel then t.reloadtime = rel end
    if vel then t.weaponvelocity = vel end
    t.damage = t.damage or { default = dd, shields = ds }
    t.avoidfeature, t.avoidfriendly, t.collidefriendly, t.noselfdamage = false, false, false, true
    t.castshadow, t.craterboost, t.cratermult = false, 0, 0
    if t.turret == nil then t.turret = true end
    return t
  end
  local function mt(def, ang, cat, bad)
    local t = { def = def, onlytargetcategory = cat or "NOTAIR" }
    if ang then t.maindir, t.maxangledif = "0 0 1", ang end
    if bad then t.badtargetcategory = bad end
    return t
  end
  local RA, RF = "_RAPTORACID_", "_RAPTORFIRE_"
  local LA, LF = "LuaAreaDamage_" .. RA, "LuaAreaDamage_" .. RF
  local C, GE, BT = "custom:", "genericshellexplosion-", "blob_trail_"
  local EB, EL, AP, RW = "raptor_empdeath_big", C .. GE .. "medium-lightning2", "arty-heavy-purple", "Raptors/s_raptor_white.s3o"
  local AT, RL, RI, BA, AB, BS = "raptor_allterrain_arty_", "raptor_land_", "raptor_air_", "bugarty", "alien_bombrel", "bloodsplash3"
  local function ah(k, dur, dmg, rad)
    local a = k == "acid"
    return {
      area_onhit_ceg = k .. "-area-" .. rad .. "-repeat",
      area_onhit_damageceg = a and "acid-damage-gen" or "burnthermite",
      area_onhit_time = dur, area_onhit_damage = dmg, area_onhit_range = rad,
      area_onhit_resistance = a and RA or RF, nofire = a or nil, water_splash = 0,
    }
  end
  local function ad(c, k, dur, dmg, rad)
    local a = k == "acid"
    c.area_ondeath_ceg = k .. "-area-" .. rad .. "-repeat"
    c.area_ondeath_damageceg = a and "acid-damage-gen" or "burnthermite"
    c.area_ondeath_time, c.area_ondeath_damage, c.area_ondeath_range = dur, dmg, rad
    c.area_ondeath_resistance = a and RA or RF
  end
  local function spore(nm, rng, rel, vel, sv, acc, tr, aoe, ex, hit, vtol, para)
    local t = {
      startvelocity = sv, weaponacceleration = acc, flighttime = 4, turnrate = tr, tracks = true, burnblow = true,
      model = "SimpleFlareXL.s3o", texture1 = "orangenovaexplo", texture2 = "sporetrail_xl",
      explosiongenerator = ex, soundstart = "spore_xl", soundhit = hit, damage = { default = 1, vtol = vtol },
    }
    if para then t.paralyzer, t.paralyzetime = true, para end
    return wd(nm, "MissileLauncher", rng, rel, vel, aoe, nil, nil, t)
  end
  -- squad = { behavior, dist, minAnger, amount, baseWeight, maxAlive, baseCost, rarity }
  local function reg(base, id, name, desc, hp, spd, q, setup)
    local src = U[base]
    if not src or U[id] or type(src.weapondefs) ~= "table" or type(src.weapons) ~= "table" then return end
    local d = cp(src)
    local shp = math.floor(hp * hpM + 0.5)
    local cost = math.floor((q[7] or (hp * 0.5)) * hpC)
    d.unitname, d.name, d.description, d.icontype = id, name, desc, d.icontype or base
    d.health, d.maxdamage, d.speed, d.metalcost = shp, shp, spd, cost
    d.builder, d.buildoptions, d.maxthisunit = false, {}, sMax(q[6])
    d.canrepair, d.canreclaim, d.workertime = false, false, 0
    d.autoheal = math.max(tonumber(d.autoheal) or 0, math.floor(shp * 0.002))
    d.sightdistance = math.max(tonumber(d.sightdistance) or 0, 900)
    local c = d.customparams or {}
    d.customparams = c
    c.israptor, c.raptorx_unique = true, 1
    c.raptorx_ultra_hardened, c.raptorx_squadweight_adjusted, c.raptorx_base_health = nil, nil, nil
    for _, o in ipairs({"raptor", "scav"}) do
      c[o .. "customsquad"], c[o .. "squadforceair"], c[o .. "squadforcesurface"] = nil, nil, nil
    end
    c[px .. "customsquad"], c[px .. "squadrarity"] = "1", q[8] or "special"
    c[px .. "squadbehavior"], c[px .. "squadbehaviorchance"] = q[1], 0.75
    c[px .. "squadbehaviordistance"], c[px .. "squadminanger"], c[px .. "squadmaxanger"] = q[2], qA(q[3]), 1000
    c[px .. "squadunitsamount"], c[px .. "squadweight"] = q[4], q[5] * 3
    for l in ("en de fr es it ru zh cs hr lt"):gmatch("%S+") do
      c["i18n_" .. l .. "_humanname"], c["i18n_" .. l .. "_tooltip"] = name, desc
    end
    local lv = { metalcost = cost, autoheal = d.autoheal }
    setup(d, c, lv)
    L.values[id] = lv
    U[id] = d
  end

  -- 1. Voidlance Piercer
  reg(RL .. "spiker_spectre_t4_v1", "raptorx_voidlance_piercer", "Voidlance Piercer",
    "Cloaked rail-spitter whose overpenetrating beam punches through slain frontliners and walls.",
    2800, 145, { "skirmisher", 580, 45, 2, 16, 10, 1400 },
    function(d, _, lv)
      d.cancloak, d.initcloak, d.stealth, d.decloakonfire = true, true, true, true
      d.cloakcost, d.cloakcostmoving, d.mincloakdistance, d.cloaktimeout = 0, 0, 200, 150
      lv.mincloakdistance = 200
      d.weapondefs = {
        voidlance = wd("Overpenetrating Voidlance", "LaserCannon", 980, 5.8, 3200, 16, nil, nil, {
          duration = 0.11, impactonly = true, noexplode = true, hardstop = true,
          intensity = 0.9, thickness = 3.2, rgbcolor = "0.75 0.25 1.0", cegtag = "railgun",
          explosiongenerator = C .. "plasmahit-sparkonly", soundstart = "heavyrailgun", soundhit = "mavgun3",
          customparams = { overpenetrate = true, overpenetrate_penalty = 0.05 },
          damage = { default = 620, commanders = 320, shields = 1050 },
        }),
      }
      d.weapons = { mt("VOIDLANCE", 180) }
    end)

  -- 2. Arcweaver Conduit
  reg(RL .. "assault_emp_t2_v1", "raptorx_arcweaver_conduit", "Arcweaver Conduit",
    "Chain-lightning stalker that arcs across up to 5 nearby units and fires AA EMP spores.",
    10500, 46, { "berserk", 1200, 50, 2, 15, 10, 5250 },
    function(d, c)
      c.paralyzemultiplier, d.explodeas, d.selfdestructas, d.airsightdistance = 0.1, EB, EB, 1200
      d.weapondefs = {
        arclance = wd("Lethal Chain Lightning", "LightningCannon", 440, 3.4, 450, 16, 147, 333, {
          duration = 1.2, beamttl = 1, burst = 3, burstrate = 0.09, impactonly = 1,
          intensity = 26, thickness = 1.8, rgbcolor = "0.45 0.7 1.0",
          explosiongenerator = EL, soundstart = "electric2", soundhit = "lashit", soundtrigger = true,
          customparams = { spark_ceg = GE .. "splash-large-lightning", spark_forkdamage = "0.55", spark_maxunits = "5", spark_range = "145" },
        }),
        aa_emp = spore("Static Spore Pod", 900, 5.5, 1800, 900, 60, 55000, 160, EL, "empbomb", 1100, 5),
      }
      d.weapons = { mt("ARCLANCE", 135), mt("AA_EMP", nil, "VTOL") }
    end)

  -- 3. Broodscatter Mortar
  reg(AT .. "brood_t4_v1", "raptorx_broodscatter_mortar", "Broodscatter Mortar",
    "All-terrain mortar whose shells split mid-air, raining live EMP and Acid swarmers behind walls.",
    9500, 54, { "artillery", 1800, 55, 1, 13, 6, 4750 },
    function(d)
      d.sightdistance = 1400
      d.weapondefs = {
        splitpod = wd("Broodscatter Egg Pod", nil, 1850, 14.0, 560, 96, 90, 210, {
          hightrajectory = 1, accuracy = 850, sprayangle = 650, model = "Raptors/SGreyRock1.S3O", cegtag = AP,
          explosiongenerator = C .. "dirt", soundstart = BA, soundhit = "smallraptorattack",
          customparams = {
            speceffect = "split", speceffect_def = "raptorx_broodscatter_mortar_hatchpod",
            number = "4", splitexplosionceg = GE .. "medium", cegtag = AP, model = RW,
          },
        }),
        hatchpod = wd("Hatchling Pod", nil, 1850, 10, 420, 96, 65, 175, {
          turret = false, model = RW, cegtag = AP,
          explosiongenerator = C .. "blood_explode", soundhit = "smallraptorattack",
          customparams = {
            spawns_name = RL .. "swarmer_emp_t2_v1 " .. RL .. "swarmer_acids_t2_v1",
            spawns_mode = "random", spawns_surface = "LAND SEA", spawns_expire = 45, spawns_stun = 0.5,
          },
        }),
      }
      d.weapons = { mt("SPLITPOD", 65, "NOTAIR", "MOBILE") }
    end)

  -- 4. Pyreburst Lobber
  reg(AT .. "basic_t4_v1", "raptorx_pyreburst_lobber", "Pyreburst Lobber",
    "All-terrain artillery firing cluster shells that scatter 7 thermite fire-pool bomblets on impact.",
    10500, 50, { "artillery", 1900, 60, 1, 12, 6, 5250 },
    function(d, c)
      c.areadamageresistance, d.sightdistance = LA .. " " .. LF, 1400
      d.weapondefs = {
        pyreshell = wd("Pyreburst Cluster Shell", nil, 1950, 12.0, 540, 150, 360, 700, {
          accuracy = 750, cegtag = BT .. "red", explosiongenerator = C .. GE .. "large",
          soundstart = BA, soundhit = "xplomed4",
          customparams = { cluster_def = "pyre_bomblet", cluster_number = 7 },
        }),
        pyre_bomblet = wd("Thermite Spore Bomblet", nil, 140, nil, nil, 100, 115, 230, {
          turret = false, cegtag = "burnflamexm", explosiongenerator = C .. "burnthermite",
          soundhit = "flamhit1", soundhitwet = "sizzle", customparams = ah("fire", 7, 45, 75),
        }),
      }
      d.weapons = { mt("PYRESHELL", 65, "NOTAIR", "MOBILE") }
    end)

  -- 5. Tempest Swooper
  reg(RI .. "gunship_emp_t2_v1", "raptorx_tempest_swooper", "Tempest Swooper",
    "Heavy hover-gunship that strips shields and chain-paralyzes clustered defenses.",
    2600, 225, { "raider", 1600, 65, 2, 14, 12, 1300 },
    function(d, c)
      c.paralyzemultiplier = 0.25
      d.explodeas, d.selfdestructas = "raptor_empdeath_small", "raptor_empdeath_small"
      d.weapondefs = {
        skyarc = wd("Tempest Arc Cannon", "LightningCannon", 460, 3.6, 450, 48, 2125, 5250, {
          duration = 1, beamttl = 1, burst = 4, burstrate = 0.08, paralyzer = true, paralyzetime = 5,
          intensity = 22, thickness = 1.6, rgbcolor = "0.35 0.85 1.0",
          explosiongenerator = EL, soundstart = "alien_electric_xl", soundtrigger = true,
          customparams = { spark_ceg = GE .. "splash-lightning", spark_forkdamage = "0.50", spark_maxunits = "3", spark_range = "100" },
        }),
      }
      d.weapons = { mt("SKYARC", 140) }
    end)

  -- 6. Miasma Sector-Crawler
  reg(RL .. "swarmer_fire_t4_v1", "raptorx_miasma_crawler", "Miasma Sector-Crawler",
    "Three-weapon crawler: carpets sectors in acid, scorches blockers, and leaves a fire pool on death.",
    13000, 84, { "berserk", 1350, 70, 1, 12, 6, 6500 },
    function(d, c)
      c.areadamageresistance, d.airsightdistance = LA .. " " .. LF, 1100
      ad(c, "fire", 8, 70, 150)
      local ac = ah("acid", 10, 55, 100)
      ac.speceffect, ac.max_range_reduction, ac.spread_angle = "sector_fire", "0.45", "40"
      d.weapondefs = {
        acid_sector = wd("Acid Sector Salvo", nil, 720, 6.5, 440, 130, 60, 240, {
          burst = 4, burstrate = 0.08, cegtag = BT .. "green", rgbcolor = "0.8 0.99 0.11",
          explosiongenerator = C .. "acid-explosion-xl", soundstart = AB, soundhit = BS, customparams = ac,
        }),
        thermite_maw = wd("Thermite Maw", "Flame", 360, 2.2, 285, 72, 120, nil, {
          burst = 4, burstrate = 0.08, sizegrowth = 1.6, sprayangle = 120,
          cegtag = "burnflamethermite", explosiongenerator = C .. "burnthermite",
          soundstart = "cflamhvy1", soundhitwet = "sizzle", customparams = ah("fire", 4, 112, 75),
        }),
        aa_spores = spore("Spore Interceptor", 850, 3.8, 1900, 950, 50, 58000, 150, C .. GE .. "medium", "spore_explo", 500),
      }
      d.weapons = { mt("ACID_SECTOR", 120), mt("THERMITE_MAW", 120, "SURFACE"), mt("AA_SPORES", nil, "VTOL") }
    end)

  -- 7. Abyssal Sky-Nest
  reg(RI .. "bomber_brood_t4_v2", "raptorx_abyssal_skynest", "Abyssal Sky-Nest",
    "Armored brood bomber dropping sequential pods of acid swarmers and EMP or blast dodos.",
    8000, 185, { "raider", 2200, 75, 1, 8, 6, 4000 },
    function(d)
      d.weapondefs = {
        vanguard_pods = wd("Vanguard Drop Pods", "AircraftBomb", 1500, 0.6, nil, 130, 420, 800, {
          turret = false, burst = 4, burstrate = 0.14, mygravity = 0.45, accuracy = 12000, sprayangle = 16000,
          model = "Raptors/raptoregg_l_darkgreen.s3o", explosiongenerator = C .. "blood_explode_xl",
          soundstart = AB, soundhit = BS,
          customparams = {
            spawns_name = RL .. "swarmer_acids_t2_v1 " .. RL .. "kamikaze_emp_t2_v1 " .. RL .. "kamikaze_basic_t2_v1",
            spawns_mode = "sequential", spawns_surface = "LAND SEA", spawns_expire = 40, spawns_stun = 1.5,
          },
        }),
      }
      d.weapons = { { def = "VANGUARD_PODS" } }
    end)

  -- 8. Chronovore Apex
  reg(AT .. "emp_t4_v1", "raptorx_chronovore_apex", "Chronovore Apex",
    "Endgame siege leviathan: EMP shells disable shields before 8 cluster shards detonate beneath.",
    36000, 58, { "artillery", 2200, 85, 1, 5, 4, 15000 },
    function(d, c)
      c.paralyzemultiplier, c.areadamageresistance = 0.2, LA
      ad(c, "acid", 12, 90, 200)
      d.sightdistance, d.explodeas, d.selfdestructas = 1600, EB, EB
      d.weapondefs = {
        chrono_shell = wd("Chronovore EMP Cluster Shell", nil, 2150, 13.0, 580, 210, 3100, 4200, {
          accuracy = 700, burst = 2, burstrate = 0.35, paralyzer = true, paralyzetime = 8,
          cegtag = BT .. "blue", explosiongenerator = C .. GE .. "large-lightning",
          soundstart = BA, soundhit = "empbomb", customparams = { cluster_def = "chrono_shard", cluster_number = 8 },
        }),
        chrono_shard = wd("Chronovore Kinetic Shard", nil, 160, nil, nil, 120, 450, 700, {
          turret = false, cegtag = "ministarfire", explosiongenerator = C .. "ministarfire-explosion",
          soundhit = "xplomed2", soundhitwet = "splsmed",
        }),
      }
      d.weapons = { mt("CHRONO_SHELL", 65, "NOTAIR", "MOBILE") }
    end)
end
