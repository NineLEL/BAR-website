local ladderPath = arg[1] or "tweaks/defs/economy/economy-t5-t8-manual-ladder.lua"
local upperPackPath = arg[2] or "tweaks/defs/economy/economy-t3-t4-upper-tier-pack.lua"
local applyLadder = assert(loadfile(ladderPath))
local applyUpper = assert(loadfile(upperPackPath))

local function hasOpt(builderId, optName)
	local bo = UnitDefs[builderId] and UnitDefs[builderId].buildoptions or {}
	for _, v in ipairs(bo) do
		if v == optName then return true end
	end
	return false
end

local function seedStock()
	UnitDefs, UnitDefNames = {}, {}
	local function add(id, extra)
		local def = {
			unitname = id, name = id, description = id,
			metalcost = 100, energycost = 1000, buildtime = 2000,
			health = 1000, idleautoheal = 5, customparams = {},
		}
		if extra then for k, v in pairs(extra) do def[k] = v end end
		UnitDefs[id] = def
		UnitDefNames[id] = def
	end

	local stockIds = {
		"armafust3", "corafust3", "legafust3",
		"armmmkr", "cormmkr", "legadveconv",
		"armmoho", "cormoho", "legmoho",
		"armuwadvms", "coruwadvms", "legamstor",
		"armuwadves", "coruwadves", "legadvestore",
		"armnanotct2", "cornanotct2", "legnanotct2",
		"armrespawn", "correspawn", "legnanotcbase",
		"armack", "armacv", "armaca", "corack", "coracv", "coraca", "legack", "legacv", "legaca",
		"armacsub", "coracsub", "leganavyconsub",
		"armshltx", "corgant", "leggant", "armanni", "cordoom", "legbastion",
	}
	for _, id in ipairs(stockIds) do add(id) end
end

local function verifyLadder(mode)
	local convBase = { arm = "armmmkr", cor = "cormmkr", leg = "legadveconv" }
	local mStorBase = { arm = "armuwadvms", cor = "coruwadvms", leg = "legamstor" }
	local eStorBase = { arm = "armuwadves", cor = "coruwadves", leg = "legadvestore" }

	-- Pure manual: no automatic evolution_target anywhere
	for id, def in pairs(UnitDefs) do
		assert(not (def.customparams and def.customparams.evolution_target), mode .. ": " .. id .. " must not auto-evolve")
	end

	for _, p in ipairs({ "arm", "cor", "leg" }) do
		local conv, ms, es = convBase[p], mStorBase[p], eStorBase[p]
		local n3, n4 = p .. "nanotct3", p .. "nanotct4"

		-- T2 builders -> T3 con turret only
		for _, b in ipairs({ p .. "ack", p .. "acv", p .. "aca", p .. "nanotct2" }) do
			assert(hasOpt(b, n3), mode .. ": " .. b .. " must build " .. n3)
			assert(not hasOpt(b, n4) and not hasOpt(b, p .. "nanotct5"), mode .. ": " .. b .. " must not skip to T4/T5")
		end

		-- T3 con turret -> T3 eco + T3/T4 con turret, not T4 eco or T5
		assert(hasOpt(n3, p .. "afust3") and hasOpt(n3, p .. "moho_t3") and hasOpt(n3, n3) and hasOpt(n3, n4), mode .. ": " .. n3 .. " missing T3 ladder")
		assert(not hasOpt(n3, p .. "afust4") and not hasOpt(n3, p .. "nanotct5"), mode .. ": " .. n3 .. " skipped ladder")

		-- T4 con turret -> T3/T4 eco + T4/T5 con turret, not T5 eco or T6
		assert(hasOpt(n4, p .. "afust4") and hasOpt(n4, p .. "moho_t4") and hasOpt(n4, n4) and hasOpt(n4, p .. "nanotct5"), mode .. ": " .. n4 .. " missing T4->T5 ladder")
		assert(not hasOpt(n4, p .. "afust5") and not hasOpt(n4, p .. "nanotct6"), mode .. ": " .. n4 .. " skipped to T5 eco or T6")

		-- Simulate later packs (defs/player/*) appending custom structures to T4's buildoptions
		local lateStruct = "player_" .. p .. "_late_turret"
		UnitDefs[lateStruct] = { unitname = lateStruct }
		UnitDefs[n4].buildoptions[#UnitDefs[n4].buildoptions + 1] = lateStruct

		-- T5..T8 con turrets -> full T4 menu (including late packs) + own tier eco + own/next con turret
		for tier = 5, 8 do
			local nt = p .. "nanotct" .. tier
			assert(hasOpt(nt, p .. "afust4") and hasOpt(nt, lateStruct), mode .. ": " .. nt .. " missing T4 base/late menu")
			assert(hasOpt(nt, p .. "afust" .. tier), mode .. ": " .. nt .. " missing T" .. tier .. " fusion")
			assert(hasOpt(nt, conv .. "_t" .. tier), mode .. ": " .. nt .. " missing T" .. tier .. " converter")
			assert(hasOpt(nt, p .. "moho_t" .. tier), mode .. ": " .. nt .. " missing T" .. tier .. " moho")
			assert(hasOpt(nt, ms .. "t" .. tier), mode .. ": " .. nt .. " missing T" .. tier .. " metal storage")
			assert(hasOpt(nt, es .. "t" .. tier), mode .. ": " .. nt .. " missing T" .. tier .. " energy storage")
			assert(hasOpt(nt, nt), mode .. ": " .. nt .. " must build itself")

			if tier < 8 then
				assert(hasOpt(nt, p .. "nanotct" .. (tier + 1)), mode .. ": " .. nt .. " must unlock T" .. (tier + 1) .. " con turret")
				assert(not hasOpt(nt, p .. "afust" .. (tier + 1)), mode .. ": " .. nt .. " must not build T" .. (tier + 1) .. " eco")
			end
			if tier + 2 <= 8 then
				assert(not hasOpt(nt, p .. "nanotct" .. (tier + 2)), mode .. ": " .. nt .. " must not skip to T" .. (tier + 2))
			end

			local prevF, curF = UnitDefs[p .. "afust" .. (tier - 1)], UnitDefs[p .. "afust" .. tier]
			assert(curF.energymake > prevF.energymake and curF.health > prevF.health, p .. "afust" .. tier .. " did not scale")
			assert(curF.customparams.i18n_de_humanname == curF.name, p .. "afust" .. tier .. " i18n mismatch")
			local prevN, curN = UnitDefs[p .. "nanotct" .. (tier - 1)], UnitDefs[nt]
			assert(curN.workertime > prevN.workertime and curN.builddistance > prevN.builddistance, nt .. " did not scale")
		end
	end
end

-- 1. Standalone (without economy-t3-t4-upper-tier-pack.lua)
seedStock()
applyLadder()
verifyLadder("standalone")

-- 2. Combined (after economy-t3-t4-upper-tier-pack.lua)
seedStock()
applyUpper()
applyLadder()
verifyLadder("combined")

print("manual T5-T8 ladder runtime checks passed")
