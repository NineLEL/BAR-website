-- Evo Eco: timer-based economy and construction-turret evolution (T1 -> T8).
-- Standalone (creates fallback T3/T4 + evolution-only T5-T8) or after
-- economy-t3-t4-upper-tier-pack.lua. T4+ construction turrets share the T4 menu.
do
	local U, UN = UnitDefs or {}, UnitDefNames
	local F = { "arm", "cor", "leg" }
	local LANG = { "en", "de", "fr", "es", "it", "ru", "zh", "cs", "hr", "lt" }
	local VIS = { arm = "armrespawn", cor = "correspawn", leg = "legnanotcbase" }

	local function cp(v)
		if type(v) ~= "table" then return v end
		local r = {}
		for k, c in pairs(v) do r[cp(k)] = cp(c) end
		return r
	end

	local function sc(v, m) return v and math.ceil(v * m) or nil end

	local function pub(id, d)
		U[id] = d
		if UN then UN[id] = d end
	end

	local function addOpt(bN, uN)
		local b = U[bN]
		if not (b and U[uN]) then return end
		b.buildoptions = b.buildoptions or {}
		for _, v in ipairs(b.buildoptions) do if v == uN then return end end
		b.buildoptions[#b.buildoptions + 1] = uN
	end

	local function i18n(u, n, tip)
		u.customparams = u.customparams or {}
		for _, l in ipairs(LANG) do
			u.customparams["i18n_" .. l .. "_humanname"] = n
			u.customparams["i18n_" .. l .. "_tooltip"] = tip
		end
	end

	local function clearEvo(u)
		local c = u.customparams
		if c then
			c.evolution_target, c.evolution_condition, c.evolution_timer, c.evolution_health_transfer = nil, nil, nil, nil
		end
	end

	local function link(a, b, t)
		local s = U[a]
		if not (s and U[b]) then return end
		s.customparams = s.customparams or {}
		local c = s.customparams
		c.evolution_target, c.evolution_condition, c.evolution_timer, c.evolution_health_transfer = b, "timer", t, "percentage"
	end

	-- unit_evolution.lua spawns target before destroying source, so mex/geo step via a 2s proxy.
	local function linkProxy(a, px, kind, b, t)
		local s = U[a]
		if not (s and U[b]) then return end
		if not U[px] then
			local p = cp(s)
			p.unitname, p.customparams = px, p.customparams or {}
			if kind == "m" then
				p.extractsmetal, p.makesmetal = 0, 0
				p.customparams.metal_extractor, p.customparams.standardextractor = nil, nil
				p.name, p.description = "Upgrading Metal Extractor", "Upgrading Metal Extractor"
			else
				p.customparams.geothermal = nil
				if type(p.yardmap) == "string" and p.yardmap:find("[gG]") then p.yardmap = p.yardmap:gsub("[gG]", "o") end
				p.name, p.description = "Upgrading Geothermal Powerplant", "Upgrading Geothermal Powerplant"
			end
			clearEvo(p)
			pub(px, p)
		end
		link(px, b, 2)
		link(a, px, t)
	end

	local function cloneDef(srcId, id, n, tip, tr, cm, hm)
		local s = U[srcId]
		if not s then return nil end
		local u = cp(s)
		clearEvo(u)
		u.unitname, u.name, u.description = id, n, n
		if cm then u.metalcost, u.energycost, u.buildtime = sc(s.metalcost, cm), sc(s.energycost, cm), sc(s.buildtime, cm) end
		if hm then
			local hp = sc(s.health, hm)
			u.health = hp
			if s.maxdamage then u.maxdamage = hp end
			if s.idleautoheal then u.idleautoheal = sc(s.idleautoheal, hm) end
		end
		u.customparams = u.customparams or {}
		u.customparams.techlevel = tr
		i18n(u, n, tip)
		pub(id, u)
		return u
	end

	local FM = {
		arm = { "armuwfus", "armmakr", "armmmkr", "armfmkr", "armuwmmm", "armuwms", "armuwadvms", "armuwes", "armuwadves", "armnanotc2plat", "armuwageo" },
		cor = { "coruwfus", "cormakr", "cormmkr", "corfmkr", "coruwmmm", "coruwms", "coruwadvms", "coruwes", "coruwadves", "cornanotc2plat", "coruwageo" },
		leg = { "leganavalfusion", "legeconv", "legadveconv", "legfeconv", "leganavaleconv", "leguwmstore", "legamstor", "leguwestore", "legadvestore", "legnanotct2plat", "leganavaladvgeo" },
	}
	local tOpts = {
		"armshltx", "corgant", "leggant", "armapt3", "corapt3", "legapt3",
		"armalab", "coralab", "legalab", "armvp", "corvp", "legvp",
		"armaap", "coraap", "legaap", "armgate", "corgate", "legdeflector",
		"armgatet3", "corgatet3", "leggatet3", "armfgate", "corfgate",
	}
	local fDef = {
		arm = { "armamb", "armpb", "armanni", "armflak", "armmercury", "armemp", "armamd", "armsilo", "armbrtha", "armvulc", "armdf" },
		cor = { "cortoast", "corvipe", "cordoom", "corflak", "corscreamer", "cortron", "corfmd", "corsilo", "corint", "corbuzz" },
		leg = { "legacluster", "legapopupdef", "legbastion", "legflak", "leglraa", "legperdition", "legabm", "legsilo", "leglrpc", "legstarfall" },
	}
	local t34 = {
		{ 3, "Legendary", "Epic", 12000, 0.0205, 14200, 650000, 400000, 12000, 0.010, 2, 55, 1200, 2700, 36000, 42000, 7500, 40000, 3400, 55000, 85000, 24000, 250000, 4000, 65000, 90000, 27000, 3300, 52000, 85000, 8500, 2100, 675, 8, "82 150 82" },
		{ 4, "Ultra", "Legendary", 32000, 0.0215, 30500, 1350000, 820000, 28000, 0.020, 4, 145, 2000, 8500, 120000, 115000, 17000, 160000, 14000, 235000, 320000, 65000, 1200000, 14000, 270000, 340000, 70000, 8600, 140000, 220000, 19000, 5200, 775, 10, "104 180 104" },
	}
	local t58 = {
		{ 5, "Mythic", 2.2, 1.85, 150000, 600000, 75000, 0.0225, 0.040, 8, 360, 4000, 480000, 3600000, 12000, 875, 660, 600, 540 },
		{ 6, "Transcendent", 4.8, 3.4, 330000, 1300000, 175000, 0.0235, 0.080, 16, 900, 8000, 1440000, 10800000, 28000, 975, 720, 660, 600 },
		{ 7, "Cosmic", 10.5, 6.3, 720000, 2800000, 400000, 0.0245, 0.160, 32, 2200, 16000, 4320000, 32400000, 65000, 1075, 780, 720, 660 },
		{ 8, "Omega", 23.0, 11.6, 1600000, 6000000, 900000, 0.0255, 0.320, 64, 5500, 32000, 12960000, 97200000, 150000, 1175, 840, 780, 720 },
	}

	for _, p in ipairs(F) do
		local m = FM[p]
		local conv, ms, es = m[3], m[7], m[9]
		-- Stock T1 -> T2 chains
		link(p .. "win", p .. "solar", 120)
		link(p .. "solar", p .. "advsol", 180)
		link(p .. "advsol", p .. "fus", 300)
		link(p .. "wint2", p .. "fus", 240)
		link(p .. "fus", p .. "afus", 360)
		link(p .. "tide", m[1], 300)
		link(m[2], conv, 240)
		link(m[4], m[5], 240)
		link(p .. "mstor", ms, 240)
		link(m[6], ms, 240)
		link(p .. "estor", es, 240)
		link(m[8], es, 240)
		link(p .. "nanotc", p .. "nanotct2", 240)
		link(p .. "nanotcplat", m[10], 240)
		linkProxy(p .. "mex", p .. "fakemex", "m", p .. "moho", 240)
		if p == "leg" then linkProxy("legmext15", "legfakemex", "m", "legmoho", 180) end
		linkProxy(p .. "geo", p .. "fakegeo", "g", p .. "ageo", 240)
		linkProxy(p .. "uwgeo", p .. "fakeuwgeo", "g", m[11], 240)

		local f3, f4 = p .. "afust3", p .. "afust4"
		local c3, c4 = conv .. "_t3", conv .. "_t4"
		local x3, x4 = p .. "moho_t3", p .. "moho_t4"
		local m3, m4 = ms .. "t3", ms .. "t4"
		local e3, e4 = es .. "t3", es .. "t4"
		local n3, n4 = p .. "nanotct3", p .. "nanotct4"
		local mk3, mk4 = false, false

		-- Fallback T3/T4 definitions when economy-t3-t4-upper-tier-pack.lua is disabled.
		if not U[f4] and U[f3] then
			local u = cloneDef(f3, f4, "Legendary Fusion Reactor", "Produces 68000 Energy. Catastrophic if destroyed.", 4)
			u.metalcost, u.energycost, u.buildtime, u.energymake, u.energystorage = 165000, 990000, 4000000, 68000, 270000
			u.health, u.idleautoheal, u.damagemodifier, u.footprintx, u.footprintz = p == "cor" and 29000 or 25000, sc(U[f3].idleautoheal, 6), 0.95, 12, 12
		end

		for _, s in ipairs(t34) do
			local tr, crk, rk = s[1], s[2], s[3]
			local id = conv .. "_t" .. tr
			if not U[id] then
				local u = cloneDef(conv, id, crk .. " Energy Converter", ("Converts %d energy into %d metal per sec. Explodes violently."):format(s[4], math.floor(s[4] * s[5] + 0.5)), tr)
				if u then
					u.metalcost, u.energycost, u.buildtime, u.health, u.activatewhenbuilt, u.onoffable = s[6], s[7], s[8], s[9], true, true
					u.customparams.energyconv_capacity, u.customparams.energyconv_efficiency = s[4], s[5]
				end
			end
			id = p .. "moho_t" .. tr
			if not U[id] then
				local d = math.floor(s[10] * 1000 + 0.5)
				local u = cloneDef(p .. "moho", id, rk .. " Metal Extractor", ("%dx base extraction depth, +%d M/s flat bonus, %d E/s upkeep, %d metal storage."):format(d, s[11], s[12], s[13]), tr)
				if u then
					u.extractsmetal, u.makesmetal, u.energyupkeep, u.metalstorage = s[10], s[11], s[12], s[13]
					u.metalcost, u.energycost, u.buildtime, u.health, u.activatewhenbuilt, u.onoffable = s[14], s[15], s[16], s[17], true, true
					u.customparams.metal_extractor, u.customparams.standardextractor = d, true
				end
			end
			id = ms .. "t" .. tr
			if not U[id] then
				local u = cloneDef(ms, id, rk .. " Metal Storage", ("%s Metal storage adds %d capacity."):format(rk, s[18]), tr)
				if u then u.metalstorage, u.energystorage, u.techlevel, u.metalcost, u.energycost, u.buildtime, u.health = s[18], 0, tr, s[19], s[20], s[21], s[22] end
			end
			id = es .. "t" .. tr
			if not U[id] then
				local u = cloneDef(es, id, rk .. " Energy Storage", ("%s Energy storage adds %d capacity."):format(rk, s[23]), tr)
				if u then u.metalstorage, u.energystorage, u.techlevel, u.metalcost, u.energycost, u.buildtime, u.health = 0, s[23], tr, s[24], s[25], s[26], s[27] end
			end
			id = p .. "nanotct" .. tr
			if not U[id] then
				local u = cloneDef(p .. "nanotct2", id, rk .. " Construction Turret", rk .. " Construction Turret", tr)
				if u then
					local v = U[VIS[p]]
					if v then u.objectname, u.script, u.corpse, u.featuredefs = v.objectname, v.script, v.corpse, cp(v.featuredefs) end
					u.disabled, u.metalcost, u.energycost, u.buildtime = false, s[28], s[29], s[30]
					u.health, u.maxdamage, u.workertime, u.builddistance = s[31], s[31], s[32], s[33]
					u.footprintx, u.footprintz, u.collisionvolumescales = s[34], s[34], s[35]
					if tr == 3 then mk3 = true else mk4 = true end
				end
			end
		end

		if mk3 or mk4 then
			for _, o in ipairs(tOpts) do
				if mk3 then addOpt(n3, o) end
				if mk4 then addOpt(n4, o) end
			end
			for _, o in ipairs(fDef[p]) do
				if mk3 then addOpt(n3, o) end
				if mk4 then addOpt(n4, o) end
			end
			for _, o in ipairs({ f3, c3, x3, m3, e3, n3, n4 }) do
				if mk3 then addOpt(n3, o) end
				if mk4 then addOpt(n4, o) end
			end
			if mk4 then
				for _, o in ipairs({ f4, c4, x4, m4, e4 }) do addOpt(n4, o) end
			end
		end

		if U[n4] then U[n4].buildoptions = U[n4].buildoptions or {} end

		-- Evolution-only T5..T8 definitions; T5-T8 con turrets share T4's buildoptions table.
		for _, t in ipairs(t58) do
			local tr, rk, cm, hm = t[1], t[2], t[3], t[4]
			local u = cloneDef(f4, p .. "afust" .. tr, rk .. " Fusion Reactor", ("Produces %d Energy. Catastrophic if destroyed."):format(t[5]), tr, cm, hm)
			if u then u.energymake, u.energystorage = t[5], t[6] end

			u = cloneDef(c4, conv .. "_t" .. tr, rk .. " Energy Converter", ("Converts %d energy into %d metal per sec. Explodes catastrophically."):format(t[7], math.floor(t[7] * t[8] + 0.5)), tr, cm, hm)
			if u then u.customparams.energyconv_capacity, u.customparams.energyconv_efficiency = t[7], t[8] end

			local d = math.floor(t[9] * 1000 + 0.5)
			u = cloneDef(x4, p .. "moho_t" .. tr, rk .. " Metal Extractor", ("%dx base extraction depth, +%d M/s flat bonus, %d E/s upkeep, %d metal storage."):format(d, t[10], t[11], t[12]), tr, cm, hm)
			if u then
				u.extractsmetal, u.makesmetal, u.energyupkeep, u.metalstorage = t[9], t[10], t[11], t[12]
				u.customparams.metal_extractor, u.customparams.standardextractor = d, true
			end

			u = cloneDef(m4, ms .. "t" .. tr, rk .. " Metal Storage", ("%s Metal storage adds %d capacity."):format(rk, t[13]), tr, cm, hm)
			if u then u.metalstorage, u.energystorage, u.techlevel = t[13], 0, tr end

			u = cloneDef(e4, es .. "t" .. tr, rk .. " Energy Storage", ("%s Energy storage adds %d capacity."):format(rk, t[14]), tr, cm, hm)
			if u then u.metalstorage, u.energystorage, u.techlevel = 0, t[14], tr end

			u = cloneDef(n4, p .. "nanotct" .. tr, rk .. " Construction Turret", ("%s Construction Turret (%d build power, %d range)."):format(rk, t[15], t[16]), tr, cm, hm)
			if u then u.workertime, u.builddistance, u.buildoptions = t[15], t[16], U[n4].buildoptions end
		end

		-- Wire T2 -> T3 -> T4 -> T5 -> T6 -> T7 -> T8
		link(p .. "afus", f3, 480)
		link(f3, f4, 600)
		link(conv, c3, 420)
		link(c3, c4, 540)
		linkProxy(p .. "moho", p .. "fakemoho_t3", "m", x3, 420)
		linkProxy(x3, p .. "fakemoho_t4", "m", x4, 540)
		link(ms, m3, 420)
		link(m3, m4, 540)
		link(es, e3, 420)
		link(e3, e4, 540)
		link(p .. "nanotct2", n3, 360)
		link(n3, n4, 480)

		for _, t in ipairs(t58) do
			local tr, pr = t[1], t[1] - 1
			link(p .. "afust" .. pr, p .. "afust" .. tr, t[17])
			link(conv .. "_t" .. pr, conv .. "_t" .. tr, t[18])
			linkProxy(p .. "moho_t" .. pr, p .. "fakemoho_t" .. tr, "m", p .. "moho_t" .. tr, t[18])
			link(ms .. "t" .. pr, ms .. "t" .. tr, t[18])
			link(es .. "t" .. pr, es .. "t" .. tr, t[18])
			link(p .. "nanotct" .. pr, p .. "nanotct" .. tr, t[19])
		end
	end
end
