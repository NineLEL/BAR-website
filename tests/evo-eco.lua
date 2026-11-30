local evoPath = arg[1] or "tweaks/defs/economy/evo-eco.lua"
local upperPackPath = arg[2] or "tweaks/defs/economy/economy-t3-t4-upper-tier-pack.lua"
local applyEvo = assert(loadfile(evoPath))
local applyUpper = assert(loadfile(upperPackPath))

local function hasOpt(builderId, optName)
	local bo = UnitDefs[builderId] and UnitDefs[builderId].buildoptions or {}
	for _, v in ipairs(bo) do
		if v == optName then
			return true
		end
	end
	return false
end

local function seedStock()
	UnitDefs, UnitDefNames = {}, {}
	local function add(id, extra)
		local def = {
			unitname = id,
			name = id,
			description = id,
			metalcost = 100,
			energycost = 1000,
			buildtime = 2000,
			health = 1000,
			idleautoheal = 5,
			customparams = {},
		}
		if extra then
			for k, v in pairs(extra) do
				def[k] = v
			end
		end
		UnitDefs[id] = def
		UnitDefNames[id] = def
	end

	local stockIds = {
		"armwin", "armsolar", "armadvsol", "armwint2", "armfus", "armafus", "armafust3",
		"corwin", "corsolar", "coradvsol", "corwint2", "corfus", "corafus", "corafust3",
		"legwin", "legsolar", "legadvsol", "legwint2", "legfus", "legafus", "legafust3",
		"armtide", "armuwfus", "cortide", "coruwfus", "legtide", "leganavalfusion",
		"armmakr", "armmmkr", "cormakr", "cormmkr", "legeconv", "legadveconv",
		"armfmkr", "armuwmmm", "corfmkr", "coruwmmm", "legfeconv", "leganavaleconv",
		"armmstor", "armuwms", "armuwadvms", "cormstor", "coruwms", "coruwadvms", "legmstor", "leguwmstore", "legamstor",
		"armestor", "armuwes", "armuwadves", "corestor", "coruwes", "coruwadves", "legestor", "leguwestore", "legadvestore",
		"armnanotc", "armnanotct2", "cornanotc", "cornanotct2", "legnanotc", "legnanotct2",
		"armnanotcplat", "armnanotc2plat", "cornanotcplat", "cornanotc2plat", "legnanotcplat", "legnanotct2plat",
		"armrespawn", "correspawn", "legnanotcbase",
		"armack", "armacv", "armaca", "corack", "coracv", "coraca", "legack", "legacv", "legaca",
		"armacsub", "coracsub", "leganavyconsub",
		-- Representative T3/T2 con turret menu targets
		"armshltx", "corgant", "leggant", "armanni", "cordoom", "legbastion",
	}
	for _, id in ipairs(stockIds) do
		add(id)
	end

	for _, id in ipairs({ "armmex", "cormex", "legmex", "legmext15", "armmoho", "cormoho", "legmoho" }) do
		add(id, {
			extractsmetal = 0.002,
			makesmetal = 1,
			customparams = { metal_extractor = 2, standardextractor = true },
		})
	end

	for _, id in ipairs({
		"armgeo", "corgeo", "leggeo", "armageo", "corageo", "legageo",
		"armuwgeo", "coruwgeo", "leguwgeo", "armuwageo", "coruwageo", "leganavaladvgeo",
	}) do
		add(id, {
			yardmap = "ooooo ooGoo ooooo",
			customparams = { geothermal = 1 },
		})
	end
end

local function assertChain(startId, expectedTargets)
	local cur = startId
	local seen = { [cur] = true }
	for _, expected in ipairs(expectedTargets) do
		local def = assert(UnitDefs[cur], "missing unit: " .. cur)
		local cp = assert(def.customparams, cur .. " missing customparams")
		assert(cp.evolution_target == expected, cur .. " -> expected " .. expected .. ", got " .. tostring(cp.evolution_target))
		assert(cp.evolution_condition == "timer", cur .. " condition must be timer")
		assert(type(cp.evolution_timer) == "number" and cp.evolution_timer > 0, cur .. " timer invalid")
		assert(cp.evolution_health_transfer == "percentage", cur .. " health transfer must be percentage")
		assert(UnitDefs[expected], "target missing: " .. expected)
		assert(not seen[expected], "cycle detected at " .. expected)
		seen[expected] = true
		cur = expected
	end
	local finalCp = UnitDefs[cur].customparams or {}
	assert(finalCp.evolution_target == nil, cur .. " should be terminal, got " .. tostring(finalCp.evolution_target))
end

local function assertAcyclic()
	for id in pairs(UnitDefs) do
		local cur, seen = id, {}
		while cur do
			assert(not seen[cur], "evolution cycle involving " .. cur)
			seen[cur] = true
			local def = UnitDefs[cur]
			local nextId = def and def.customparams and def.customparams.evolution_target
			if nextId then
				assert(UnitDefs[nextId], cur .. " points to missing target " .. nextId)
			end
			cur = nextId
		end
	end
end

local function verifyFullT1ToT8(mode)
	assertAcyclic()

	assertChain("armwin", { "armsolar", "armadvsol", "armfus", "armafus", "armafust3", "armafust4", "armafust5", "armafust6", "armafust7", "armafust8" })
	assertChain("corwin", { "corsolar", "coradvsol", "corfus", "corafus", "corafust3", "corafust4", "corafust5", "corafust6", "corafust7", "corafust8" })
	assertChain("legwin", { "legsolar", "legadvsol", "legfus", "legafus", "legafust3", "legafust4", "legafust5", "legafust6", "legafust7", "legafust8" })
	assertChain("armwint2", { "armfus", "armafus", "armafust3", "armafust4", "armafust5", "armafust6", "armafust7", "armafust8" })
	assertChain("armtide", { "armuwfus" })
	assertChain("cortide", { "coruwfus" })
	assertChain("legtide", { "leganavalfusion" })
	assertChain("armgeo", { "armfakegeo", "armageo" })
	assertChain("corgeo", { "corfakegeo", "corageo" })
	assertChain("leggeo", { "legfakegeo", "legageo" })
	assertChain("armuwgeo", { "armfakeuwgeo", "armuwageo" })
	assertChain("coruwgeo", { "corfakeuwgeo", "coruwageo" })
	assertChain("leguwgeo", { "legfakeuwgeo", "leganavaladvgeo" })
	assertChain("armmex", {
		"armfakemex", "armmoho",
		"armfakemoho_t3", "armmoho_t3",
		"armfakemoho_t4", "armmoho_t4",
		"armfakemoho_t5", "armmoho_t5",
		"armfakemoho_t6", "armmoho_t6",
		"armfakemoho_t7", "armmoho_t7",
		"armfakemoho_t8", "armmoho_t8",
	})
	assertChain("cormex", {
		"corfakemex", "cormoho",
		"corfakemoho_t3", "cormoho_t3",
		"corfakemoho_t4", "cormoho_t4",
		"corfakemoho_t5", "cormoho_t5",
		"corfakemoho_t6", "cormoho_t6",
		"corfakemoho_t7", "cormoho_t7",
		"corfakemoho_t8", "cormoho_t8",
	})
	assertChain("legmex", {
		"legfakemex", "legmoho",
		"legfakemoho_t3", "legmoho_t3",
		"legfakemoho_t4", "legmoho_t4",
		"legfakemoho_t5", "legmoho_t5",
		"legfakemoho_t6", "legmoho_t6",
		"legfakemoho_t7", "legmoho_t7",
		"legfakemoho_t8", "legmoho_t8",
	})
	assertChain("legmext15", {
		"legfakemex", "legmoho",
		"legfakemoho_t3", "legmoho_t3",
		"legfakemoho_t4", "legmoho_t4",
		"legfakemoho_t5", "legmoho_t5",
		"legfakemoho_t6", "legmoho_t6",
		"legfakemoho_t7", "legmoho_t7",
		"legfakemoho_t8", "legmoho_t8",
	})
	assertChain("armmakr", { "armmmkr", "armmmkr_t3", "armmmkr_t4", "armmmkr_t5", "armmmkr_t6", "armmmkr_t7", "armmmkr_t8" })
	assertChain("cormakr", { "cormmkr", "cormmkr_t3", "cormmkr_t4", "cormmkr_t5", "cormmkr_t6", "cormmkr_t7", "cormmkr_t8" })
	assertChain("legeconv", { "legadveconv", "legadveconv_t3", "legadveconv_t4", "legadveconv_t5", "legadveconv_t6", "legadveconv_t7", "legadveconv_t8" })
	assertChain("armfmkr", { "armuwmmm" })
	assertChain("corfmkr", { "coruwmmm" })
	assertChain("legfeconv", { "leganavaleconv" })
	assertChain("armmstor", { "armuwadvms", "armuwadvmst3", "armuwadvmst4", "armuwadvmst5", "armuwadvmst6", "armuwadvmst7", "armuwadvmst8" })
	assertChain("cormstor", { "coruwadvms", "coruwadvmst3", "coruwadvmst4", "coruwadvmst5", "coruwadvmst6", "coruwadvmst7", "coruwadvmst8" })
	assertChain("legmstor", { "legamstor", "legamstort3", "legamstort4", "legamstort5", "legamstort6", "legamstort7", "legamstort8" })
	assertChain("armestor", { "armuwadves", "armuwadvest3", "armuwadvest4", "armuwadvest5", "armuwadvest6", "armuwadvest7", "armuwadvest8" })
	assertChain("corestor", { "coruwadves", "coruwadvest3", "coruwadvest4", "coruwadvest5", "coruwadvest6", "coruwadvest7", "coruwadvest8" })
	assertChain("legestor", { "legadvestore", "legadvestoret3", "legadvestoret4", "legadvestoret5", "legadvestoret6", "legadvestoret7", "legadvestoret8" })
	assertChain("armnanotc", { "armnanotct2", "armnanotct3", "armnanotct4", "armnanotct5", "armnanotct6", "armnanotct7", "armnanotct8" })
	assertChain("cornanotc", { "cornanotct2", "cornanotct3", "cornanotct4", "cornanotct5", "cornanotct6", "cornanotct7", "cornanotct8" })
	assertChain("legnanotc", { "legnanotct2", "legnanotct3", "legnanotct4", "legnanotct5", "legnanotct6", "legnanotct7", "legnanotct8" })
	assertChain("armnanotcplat", { "armnanotc2plat" })
	assertChain("cornanotcplat", { "cornanotc2plat" })
	assertChain("legnanotcplat", { "legnanotct2plat" })

	for _, proxyId in ipairs({ "armfakegeo", "corfakegeo", "legfakegeo", "armfakeuwgeo", "corfakeuwgeo", "legfakeuwgeo" }) do
		local p = assert(UnitDefs[proxyId], mode .. ": " .. proxyId .. " missing")
		assert(p.customparams.geothermal == nil, proxyId .. " must not claim geothermal vent")
		assert(not p.yardmap:find("[gG]"), proxyId .. " yardmap must not contain G")
		assert(p.customparams.evolution_timer == 2, proxyId .. " proxy timer should be 2s")
	end

	for _, p in ipairs({ "arm", "cor", "leg" }) do
		-- T3/T4 con turret build menus preserved (T3 builds T3 eco + T3/T4 con turret, not T4 eco)
		local n3, n4 = p .. "nanotct3", p .. "nanotct4"
		assert(hasOpt(n3, p .. "afust3") and hasOpt(n3, p .. "moho_t3") and hasOpt(n3, n3) and hasOpt(n3, n4), mode .. ": " .. n3 .. " missing T3 menu")
		assert(not hasOpt(n3, p .. "afust4") and not hasOpt(n3, p .. "moho_t4"), mode .. ": " .. n3 .. " must not build T4 eco")
		assert(hasOpt(n4, p .. "afust3") and hasOpt(n4, p .. "afust4") and hasOpt(n4, p .. "moho_t4") and hasOpt(n4, n4), mode .. ": " .. n4 .. " missing T4 menu")

		-- Simulate a later pack (e.g. player turrets/defenses) appending to nanotct4.buildoptions
		local lateOpt = "player_" .. p .. "_late_turret"
		UnitDefs[n4].buildoptions[#UnitDefs[n4].buildoptions + 1] = lateOpt

		for tier = 5, 8 do
			local proxyId = p .. "fakemoho_t" .. tier
			local px = assert(UnitDefs[proxyId], mode .. ": " .. proxyId .. " missing")
			assert(px.extractsmetal == 0 and px.makesmetal == 0, proxyId .. " must not extract metal")
			assert(px.customparams.metal_extractor == nil and px.customparams.standardextractor == nil, proxyId .. " metal customparams not cleared")

			local prevF, curF = UnitDefs[p .. "afust" .. (tier - 1)], UnitDefs[p .. "afust" .. tier]
			assert(curF.energymake > prevF.energymake and curF.health > prevF.health, p .. "afust" .. tier .. " did not scale")
			assert(curF.customparams.techlevel == tier, p .. "afust" .. tier .. " techlevel mismatch")
			assert(curF.customparams.i18n_de_humanname == curF.name, p .. "afust" .. tier .. " i18n not updated")

			local prevN, curN = UnitDefs[p .. "nanotct" .. (tier - 1)], UnitDefs[p .. "nanotct" .. tier]
			assert(curN.workertime > prevN.workertime and curN.builddistance > prevN.builddistance, p .. "nanotct" .. tier .. " did not scale")
			-- T5-T8 con turrets share T4's construction menu (including later-appended options)
			assert(curN.buildoptions == UnitDefs[n4].buildoptions, p .. "nanotct" .. tier .. " must share T4 buildoptions")
			assert(hasOpt(p .. "nanotct" .. tier, lateOpt), p .. "nanotct" .. tier .. " missing late T4 menu item")
		end
	end

	-- Verify T5..T8 units are evolution-only (not added to any builder's buildoptions)
	for builderId, def in pairs(UnitDefs) do
		for _, opt in ipairs(def.buildoptions or {}) do
			assert(not opt:match("t[5-8]$") and not opt:match("_t[5-8]$"), mode .. ": " .. builderId .. " must not build evolution-only " .. opt)
		end
	end
end

-- 1. Standalone (without economy-t3-t4-upper-tier-pack.lua)
seedStock()
applyEvo()
verifyFullT1ToT8("standalone")

-- 2. Combined with economy-t3-t4-upper-tier-pack.lua
seedStock()
applyUpper()
applyEvo()
verifyFullT1ToT8("combined")

print("evo eco runtime checks passed")
