-- Manual T5-T8 Economy Ladder: strict construction-turret progression (T3 -> T4 -> T5 -> T6 -> T7 -> T8).
-- Works after economy-t3-t4-upper-tier-pack.lua or standalone (creates fallback T3/T4 when needed).
-- Each T5-T8 con turret keeps the T4 build menu and unlocks its own eco tier plus the next con turret.
do
	local U, UN = UnitDefs or {}, UnitDefNames
	local F = { "arm", "cor", "leg" }
	local LANG = { "en", "de", "fr", "es", "it", "ru", "zh", "cs", "hr", "lt" }
	local VIS = { arm = "armrespawn", cor = "correspawn", leg = "legnanotcbase" }
	local BLD = {
		arm = { "armack", "armacv", "armaca", "armnanotct2" },
		cor = { "corack", "coracv", "coraca", "cornanotct2" },
		leg = { "legack", "legacv", "legaca", "legnanotct2" },
	}
	local BASE = {
		arm = { "armmmkr", "armuwadvms", "armuwadves" },
		cor = { "cormmkr", "coruwadvms", "coruwadves" },
		leg = { "legadveconv", "legamstor", "legadvestore" },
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

	local function cloneDef(srcId, id, n, tip, tr, cm, hm)
		local s = U[srcId]
		if not s then return nil end
		local u = cp(s)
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

	local t34 = {
		{ 3, "Legendary", "Epic", 12000, 0.0205, 14200, 650000, 400000, 12000, 0.010, 2, 55, 1200, 2700, 36000, 42000, 7500, 40000, 3400, 55000, 85000, 24000, 250000, 4000, 65000, 90000, 27000, 3300, 52000, 85000, 8500, 2100, 675, 8, "82 150 82" },
		{ 4, "Ultra", "Legendary", 32000, 0.0215, 30500, 1350000, 820000, 28000, 0.020, 4, 145, 2000, 8500, 120000, 115000, 17000, 160000, 14000, 235000, 320000, 65000, 1200000, 14000, 270000, 340000, 70000, 8600, 140000, 220000, 19000, 5200, 775, 10, "104 180 104" },
	}
	local t58 = {
		{ 5, "Mythic", 2.2, 1.85, 150000, 600000, 75000, 0.0225, 0.040, 8, 360, 4000, 480000, 3600000, 12000, 875 },
		{ 6, "Transcendent", 4.8, 3.4, 330000, 1300000, 175000, 0.0235, 0.080, 16, 900, 8000, 1440000, 10800000, 28000, 975 },
		{ 7, "Cosmic", 10.5, 6.3, 720000, 2800000, 400000, 0.0245, 0.160, 32, 2200, 16000, 4320000, 32400000, 65000, 1075 },
		{ 8, "Omega", 23.0, 11.6, 1600000, 6000000, 900000, 0.0255, 0.320, 64, 5500, 32000, 12960000, 97200000, 150000, 1175 },
	}

	for _, p in ipairs(F) do
		local conv, ms, es = BASE[p][1], BASE[p][2], BASE[p][3]
		local f3, f4 = p .. "afust3", p .. "afust4"
		local c3, c4 = conv .. "_t3", conv .. "_t4"
		local x3, x4 = p .. "moho_t3", p .. "moho_t4"
		local m3, m4 = ms .. "t3", ms .. "t4"
		local e3, e4 = es .. "t3", es .. "t4"
		local n3, n4 = p .. "nanotct3", p .. "nanotct4"
		local mk3, mk4 = false, false

		-- Fallback T3/T4 definitions when economy-t3-t4-upper-tier-pack.lua is not loaded.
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
			for _, b in ipairs(BLD[p]) do if mk3 then addOpt(b, n3) end end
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

		-- Snapshot T4 build menu (before adding T5) so T5..T8 keep the full T4 menu + their own tier.
		local t4BaseMenu = U[n4] and cp(U[n4].buildoptions or {}) or {}

		for _, t in ipairs(t58) do
			local tr, rk, cm, hm = t[1], t[2], t[3], t[4]
			local fId, cId, xId, mId, eId, nId = p .. "afust" .. tr, conv .. "_t" .. tr, p .. "moho_t" .. tr, ms .. "t" .. tr, es .. "t" .. tr, p .. "nanotct" .. tr

			local u = cloneDef(f4, fId, rk .. " Fusion Reactor", ("Produces %d Energy. Catastrophic if destroyed."):format(t[5]), tr, cm, hm)
			if u then u.energymake, u.energystorage = t[5], t[6] end

			u = cloneDef(c4, cId, rk .. " Energy Converter", ("Converts %d energy into %d metal per sec. Explodes catastrophically."):format(t[7], math.floor(t[7] * t[8] + 0.5)), tr, cm, hm)
			if u then u.customparams.energyconv_capacity, u.customparams.energyconv_efficiency = t[7], t[8] end

			local d = math.floor(t[9] * 1000 + 0.5)
			u = cloneDef(x4, xId, rk .. " Metal Extractor", ("%dx base extraction depth, +%d M/s flat bonus, %d E/s upkeep, %d metal storage."):format(d, t[10], t[11], t[12]), tr, cm, hm)
			if u then
				u.extractsmetal, u.makesmetal, u.energyupkeep, u.metalstorage = t[9], t[10], t[11], t[12]
				u.customparams.metal_extractor, u.customparams.standardextractor = d, true
			end

			u = cloneDef(m4, mId, rk .. " Metal Storage", ("%s Metal storage adds %d capacity."):format(rk, t[13]), tr, cm, hm)
			if u then u.metalstorage, u.energystorage, u.techlevel = t[13], 0, tr end

			u = cloneDef(e4, eId, rk .. " Energy Storage", ("%s Energy storage adds %d capacity."):format(rk, t[14]), tr, cm, hm)
			if u then u.metalstorage, u.energystorage, u.techlevel = 0, t[14], tr end

			u = cloneDef(n4, nId, rk .. " Construction Turret", rk .. " Construction Turret", tr, cm, hm)
			if u then
				u.workertime, u.builddistance = t[15], t[16]
				u.buildoptions = cp(t4BaseMenu)
				for _, o in ipairs({ fId, cId, xId, mId, eId, nId }) do addOpt(nId, o) end
			end
		end

		-- Wire strict builder ladder: T4 -> T5 -> T6 -> T7 -> T8 con turrets.
		for tr = 5, 8 do
			addOpt(p .. "nanotct" .. (tr - 1), p .. "nanotct" .. tr)
		end

		-- Forward any later packs' additions to T4's buildoptions (e.g. defs/player/*) to T5-T8.
		local bo4 = U[n4] and U[n4].buildoptions
		if bo4 then
			local prevMt = getmetatable(bo4)
			local prevNi = prevMt and prevMt.__newindex
			setmetatable(bo4, {
				__newindex = function(tbl, k, v)
					if type(prevNi) == "function" then prevNi(tbl, k, v) else rawset(tbl, k, v) end
					if type(v) == "string" and v ~= p .. "nanotct5" then
						for tr = 5, 8 do addOpt(p .. "nanotct" .. tr, v) end
					end
				end,
			})
		end
	end
end
