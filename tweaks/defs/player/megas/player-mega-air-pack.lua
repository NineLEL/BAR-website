do
	local U, L = UnitDefs, string.lower
	local function C(t)
		if type(t) ~= "table" then
			return t
		end
		local r = {}
		for k, v in pairs(t) do
			r[C(k)] = C(v)
		end
		return r
	end
	local function teach(bld, dst)
		for b in bld:gmatch("%S+") do
			local u = U[b] or (UnitDefNames and UnitDefNames[b])
			if u then
				u.buildoptions = u.buildoptions or {}
				local h = false
				for _, x in ipairs(u.buildoptions) do
					if x == dst then
						h = true
						break
					end
				end
				if not h then
					u.buildoptions[#u.buildoptions + 1] = dst
				end
			end
		end
	end
	local function install(u, k, w, cat)
		k = k:lower()
		u.weapondefs, u.weapons = u.weapondefs or {}, u.weapons or {}
		local ow, st = u.weapons, w.is_suite and w.slots or { [1] = w }
		u.weapons = {}
		for i, v in pairs(st) do
			local sk = w.is_suite and (k .. "_" .. i) or k
			v.noselfdamage, v.turret = true, true
			u.weapondefs[sk] = C(v)
			local m = { def = sk, onlytargetcategory = v.onlytargetcategory or cat }
			if ow[i] then
				for pk, pv in pairs(ow[i]) do
					if
						pk ~= "def"
						and m[pk] == nil
						and pk ~= "onlytargetcategory"
						and pk ~= "maindir"
						and pk ~= "maxangledif"
					then
						m[pk] = C(pv)
					end
				end
			end
			u.weapons[i] = m
		end
		if #ow > #u.weapons then
			local dk = k .. "_d"
			u.weapondefs[dk] = {
				weapontype = "Cannon",
				range = 1,
				reloadtime = 9999,
				damage = { default = 0 },
				noselfdamage = true,
				turret = true,
				explosiongenerator = "custom:genericshellexplosion-tiny",
			}
			for s = #u.weapons + 1, #ow do
				local sl = ow[s]
				local d = { def = dk, onlytargetcategory = "NONE", badtargetcategory = "ALL" }
				if sl then
					d.maindir, d.maxangledif = sl.maindir, sl.maxangledif
				end
				u.weapons[s] = d
			end
		end
	end
	local function findSrc(c)
		for i = 1, #c do
			local s = U[c[i]] or U[L(c[i])] or (UnitDefNames and (UnitDefNames[c[i]] or UnitDefNames[L(c[i])]))
			if s then
				return s, c[i]
			end
		end
	end

	local LG = "armshltx corgant leggant everyexpe"
	local function getAir()
		local buildable = {}
		for id, def in pairs(U) do
			if not id:match("_scav$") then
				for _, option in ipairs(def.buildoptions or {}) do
					buildable[option] = true
				end
			end
		end
		local builders = { "everyexpe" }
		for _, pair in ipairs({ { "armapt3", "armshltx" }, { "corapt3", "corgant" }, { "legapt3", "leggant" } }) do
			local plant = pair[1]
			builders[#builders + 1] = U[plant] and buildable[plant] and plant or pair[2]
		end
		return table.concat(builders, " ")
	end

	local S_C, S_N, S_M, S_F, S_R =
		"cannhvy5",
		"xplonuk4",
		"xplomed1",
		"flakfire",
		"rockhvy1"
	local C_T, C_F, C_B, E_F, E_E, E_S =
		"cruisemissiletrail-tacnuke",
		"flaktrailaamg",
		"flamestreamxl",
		"custom:starfire-explosion",
		"custom:juno-explo",
		"custom:genericshellexplosion-huge"
	local TS, TV, TSV = "SURFACE", "VTOL", "SURFACE VTOL"

	local function W(n, t, r, rel, v, aoe, e, d, s, c, vt, ex)
		local o = {
			name = n,
			weapontype = t,
			range = r,
			reloadtime = rel,
			weaponvelocity = v,
			areaofeffect = aoe,
			energypershot = e,
			damage = { default = d },
			castshadow = false,
			smoketrail = false,
			smoketrailcastshadow = false,
			collidefriendly = false,
			craterboost = 0,
			cratermult = 0,
			craterareaofeffect = 0,
		}
		if s then
			o.damage.shields = s
		end
		if c then
			o.damage.commanders = c
		end
		if vt then
			o.damage.vtol = vt
		end
		if ex then
			for k, val in pairs(ex) do
				o[k] = val
			end
		end
		return o
	end

	local WP = {
		emp = W("Atmospheric EMP", "Cannon", 2600, 4.5, 1600, 750, 50e3, 140e3, 180e3, 20e3, nil, {
			paralyzer = true,
			paralyzetime = 12,
			accuracy = 200,
			size = 26,
			stages = 36,
			intensity = 2.4,
			rgbcolor = "0.55 0.15 1",
			cegtag = "juno_sphere_emit",
			explosiongenerator = E_E,
			soundstart = "junofir2",
			soundhitdry = "junohit2",
			onlytargetcategory = TSV,
		}),
		a_m = W("Siege Mortar", "Cannon", 2450, 5, 2000, 300, 4800, 9000, 11000, 3500, nil, {
			avoidfriendly = true,
			accuracy = 220,
			sprayangle = 500,
			size = 18,
			stages = 12,
			intensity = 2.4,
			rgbcolor = "1 0.72 0.25",
			cegtag = "arty-huge",
			explosiongenerator = E_S,
			soundstart = "bertha6",
			soundhitdry = "xplolrg3",
			craterboost = 0.8,
			cratermult = 0.6,
			impulsefactor = 14,
			impulseboost = 9,
			camerashake = 120,
			firestarter = 100,
			onlytargetcategory = TS,
		}),
		a_s = W("Deck Cannon", "Cannon", 1450, 1.2, 2600, 0, 600, 1800, 2400, 600, nil, {
			impactonly = true,
			avoidfriendly = false,
			canattackground = true,
			accuracy = 60,
			sprayangle = 180,
			burst = 3,
			burstrate = 0.12,
			size = 6.5,
			stages = 8,
			rgbcolor = "1 0.85 0.3",
			cegtag = "arty-small",
			explosiongenerator = "custom:genericshellexplosion-medium",
			soundstart = "cannhvy1",
			soundhitdry = "xplomed2",
			onlytargetcategory = TS,
		}),
		a_a = W("SAM Array", "MissileLauncher", 1750, 2, 3600, 0, 1000, 0, 400, nil, 1900, {
			impactonly = true,
			avoidfriendly = false,
			burst = 5,
			burstrate = 0.1,
			sprayangle = 450,
			startvelocity = 1400,
			weaponacceleration = 1800,
			flighttime = 4,
			tracks = true,
			turnrate = 95e3,
			dance = 4,
			wobble = 80,
			texture1 = "null",
			texture2 = "smoketrailaa",
			cegtag = "missiletrailaa-large",
			explosiongenerator = "custom:genericshellexplosion-medium-aa",
			soundstart = "packolau",
			soundhitdry = "packohit",
			onlytargetcategory = TV,
		}),
		strike = W("Phantom Strike Missiles", "MissileLauncher", 2000, 4, 2600, 0, 2200, 4000, 4800, 1600, nil, {
			impactonly = true,
			avoidfriendly = false,
			burst = 4,
			burstrate = 0.15,
			startvelocity = 1400,
			weaponacceleration = 1100,
			flighttime = 4,
			tracks = true,
			turnrate = 60e3,
			size = 14,
			stages = 12,
			rgbcolor = "0 1 0.6",
			cegtag = "cruisemissiletrail-starburst",
			explosiongenerator = "custom:plasmahit-huge",
			soundstart = "mismed1",
			soundhitdry = "xplolrg4",
			firestarter = 100,
			onlytargetcategory = TS,
		}),
		pshield = {
			name = "Phantom Plasma Shield",
			weapontype = "Shield",
			shield = {
				radius = 520, power = 55000, powerregen = 225, powerregenenergy = 125,
				startingpower = 55000, smart = true, exterior = true, intercepttype = 1, visible = false,
			},
		},
		pbr = W("Rift Barrage", "Cannon", 2300, 1.5, 4200, 180, 6800, 5600, 12e3, nil, nil, {
			canattackground = true,
			burst = 5,
			burstrate = 0.1,
			sprayangle = 520,
			size = 9,
			stages = 18,
			intensity = 2.0,
			rgbcolor = "0.3 0.92 1",
			cegtag = "tachyonshot",
			explosiongenerator = "custom:plasmahit-medium",
			soundstart = "railgun3",
			soundhitdry = "xplolrg3",
			onlytargetcategory = TS,
		}),
		vulc = W("Rotary Vulcan", "Cannon", 1800, 2.0, 3800, 0, 220, 1250, 2400, 350, 3600, {
			burst = 60,
			burstrate = 0.02,
			sprayangle = 900,
			accuracy = 320,
			size = 6.5,
			stages = 18,
			intensity = 1.6,
			rgbcolor = "1 0.72 0.18",
			cegtag = C_F,
			explosiongenerator = "custom:genericshellexplosion-small",
			soundstart = "flashemgxl",
			soundhitdry = "flashemgxlhit2",
			edgeeffectiveness = 0.85,
			onlytargetcategory = TSV,
		}),
		ionic = {
			name = "Ionic Pulse Beam",
			weapontype = "BeamLaser",
			range = 1850,
			reloadtime = 0.8,
			beamtime = 0.08,
			minintensity = 1,
			areaofeffect = 0,
			impactonly = true,
			collidefriendly = false,
			avoidfriendly = false,
			interceptedbyshieldtype = 3, -- BAR plasma shields (1) and normal beam interception (2)
			largebeamlaser = true,
			corethickness = 0.6,
			laserflaresize = 9,
			scrollspeed = 10,
			pulsespeed = 10,
			explosiongenerator = "custom:tachyonshot",
			beamttl = 3,
			rgbcolor = "0.3 0.92 1",
			rgbcolor2 = "0.8 0.98 1",
			thickness = 5,
			soundstart = "railgun3",
			soundtrigger = 1,
			damage = { default = 3600, shields = 7200 },
			energypershot = 220,
		},
		plasma_salvo = W("Plasma Salvo", "Cannon", 1550, 2.5, 2200, 0, 240, 1500, nil, nil, nil, {
			impactonly = true,
			avoidfriendly = false,
			accuracy = 0,
			burst = 4,
			burstrate = 0.2,
			cegtag = "starfire_arty",
			explosiongenerator = "custom:plasmahit-huge",
			soundstart = "cannhvy2",
			soundhitdry = "xplolrg4",
		}),
		guardian_sam = W("Guardian SAM", "MissileLauncher", 1800, 2, 2600, 0, 600, 0, nil, nil, 2400, {
			impactonly = true,
			avoidfriendly = false,
			burst = 4,
			burstrate = 0.18,
			canattackground = false,
			startvelocity = 1100,
			weaponacceleration = 1100,
			flighttime = 4,
			tracks = true,
			turnrate = 68e3,
			model = "cormissile3fast.s3o",
			texture1 = "null",
			texture2 = "smoketrailaa",
			cegtag = "missiletrailaa-large",
			explosiongenerator = "custom:genericshellexplosion-medium-aa",
			soundstart = "packolau",
			soundhitdry = "packohit",
		}),
		plasmacluster = W("Plasma Cluster Torpedoes", "MissileLauncher", 2300, 4, 1500, 0, 1200, 0, 4400, nil, 3600, {
			impactonly = true,
			avoidfriendly = false,
			burst = 4,
			burstrate = 0.3,
			startvelocity = 1200,
			weaponacceleration = 800,
			flighttime = 8,
			tracks = true,
			turnrate = 45e3,
			dance = 8,
			wobble = 200,
			size = 16,
			stages = 12,
			rgbcolor = "1 0.4 0.8",
			cegtag = "cruisemissiletrail-starburst",
			explosiongenerator = "custom:plasmahit-huge",
			soundstart = "mismed1",
			soundhitdry = "xplolrg4",
			firestarter = 120,
			onlytargetcategory = TV,
		}),
		javelin = W("Phantom Point Defense", "MissileLauncher", 1300, 2, 3200, 0, 500, 0, nil, nil, 500, {
			impactonly = true,
			avoidfriendly = false,
			burst = 4,
			burstrate = 0.08,
			canattackground = false,
			startvelocity = 1600,
			weaponacceleration = 1600,
			flighttime = 5,
			tracks = true,
			turnrate = 70e3,
			dance = 2,
			wobble = 60,
			size = 8,
			stages = 10,
			rgbcolor = "0.2 0.9 1",
			cegtag = "missiletrailaa-large",
			explosiongenerator = "custom:genericshellexplosion-medium-aa",
			soundstart = "packolau",
			soundhitdry = "packohit",
			onlytargetcategory = TV,
		}),
	}

	local function installPhantom(u)
		-- Both Dragon scripts use slot 1 for surface fire and slot 2 for independent AA.
		install(u, "phantom", { is_suite = true, slots = { WP.strike, WP.javelin } })
		for i = 3, #u.weapons do
			local inert = u.weapondefs[u.weapons[i].def]
			inert.projectiles, inert.commandfire, inert.canattackground = 0, true, false
			inert.customparams = { bogus = true }
		end
		local shield = #u.weapons + 1
		u.weapondefs.phantom_shield = C(WP.pshield)
		u.weapons[shield] = { def = "phantom_shield" }
		u.customparams.maxrange = nil
	end

	-- COB mount indices: beam, plasma, SAM, total. The Krow fallback has no AA turret.
	local sentinelMounts = { legfortt4 = { 3, 1, 6, 6 }, corcrwt4 = { 3, 1, 2, 6 }, corcrw = { 1, 2, 3, 3 } }
	local function installSentinel(u, src)
		local mount = sentinelMounts[src]
		local beam, plasma, sam, count = mount[1], mount[2], mount[3], mount[4]
		local active = {
			[beam] = { def = "ionic", onlytargetcategory = TS },
			[plasma] = { def = "plasma_salvo", onlytargetcategory = TS },
			[sam] = { def = "guardian_sam", onlytargetcategory = TV, fastautoretargeting = true, fastquerypointupdate = true },
		}
		u.weapondefs = u.weapondefs or {}
		if count > 3 then
			-- Keep the slots contiguous without adding a weapon that can acquire a target or launch a projectile.
			u.weapondefs.ionic_d = {
				weapontype = "Cannon",
				range = 1,
				projectiles = 0,
				commandfire = true,
				canattackground = false,
				damage = { default = 0 },
				customparams = { bogus = true },
			}
		end
		local stock = u.weapons or {}
		u.weapons = {}
		for i = 1, count do
			local slot = active[i]
			if slot then
				local weapon = C(WP[slot.def])
				weapon.noselfdamage, weapon.turret = true, true
				u.weapondefs[slot.def] = weapon
				-- Keep the stock ground arcs, but not target priorities or dependencies between mounts.
				if i ~= sam and stock[i] then
					slot.maindir, slot.maxangledif = stock[i].maindir, stock[i].maxangledif
				end
			end
			u.weapons[i] = slot or { def = "ionic_d", onlytargetcategory = "NONE" }
		end
		-- The Epic Dragon hull otherwise forces the live unit's engagement range to 450.
		u.customparams.maxrange = nil
	end

	local SP = {
		{
			"player_singularity",
			{ "corcrwt4", "corcrw" },
			"plasma",
			WP.plasmacluster,
			"Void Nexus",
			"Plasma cluster dreadnought",
			{ 75e3, 145e4, 165e3, 58, 2, 450, 0, 45, 0, true },
		},
		{
			"player_aethersiege",
			{ "armfepocht4", "armepocht4", "legfortt4" },
			"aether",
			{ is_suite = true, slots = { [1] = WP.a_a, [2] = WP.a_m, [3] = WP.a_s } },
			"Celestial Juggernaut",
			"Aerial flagship",
			{ 100e3, 195e4, 225e3, 44, 3, 650, 0, 65, 0, true },
		},
		{
			"player_phantomleviathan",
			{ "corcrwh", "corcrwt4" },
			"phantom",
			installPhantom,
			"Phantom Leviathan",
			"Cloaked surface strike leader with plasma shielding and point defense",
			{ 92e3, 185e4, 245e3, 62, 2, 750, 0, 75, 0, true },
		},
		{
			"player_archangel",
			{ "legfortt4", "corcrwt4", "corcrw" },
			"ionic",
			installSentinel,
			"Sentinel Colossus",
			"Escort dreadnought with shield-breaking beam, plasma salvo and tracking SAMs",
			{ 70e3, 135e4, 245e3, 70, 3, 450, 0, 110, 0, true },
		},
	}

	local AB = getAir()

	for i = 1, #SP do
		local p = SP[i]
		local s, src = findSrc(p[2])
		if s and not U[p[1]] then
			local u = C(s)
			local st = p[7]
			local air = st[10]
			u.unitname, u.name, u.description = p[1], p[5], p[6]
			u.metalcost, u.energycost, u.buildtime = st[1], st[2], st[2]
			u.health, u.maxdamage = st[3], st[3]
			u.speed, u.maxthisunit, u.energyupkeep = st[4], st[5], st[6]
			u.energymake, u.autoheal = st[7] or 0, st[8] or 120
			u.sightdistance, u.radardistance =
				math.max(u.sightdistance or 0, 1100), math.max(u.radardistance or 0, 2600)
			u.activatewhenbuilt, u.builder, u.cantbetransported = true, false, true
			u.cancloak, u.cloakable, u.initcloaked = false, false, false
			u.radardistancejam = (st[9] and st[9] > 0) and st[9] or 0
			if p[1] == "player_phantomleviathan" then
				u.cancloak, u.cloakable, u.initcloaked, u.stealth = true, true, true, true
				u.cloakcost, u.cloakcostmoving, u.mincloakdistance, u.decloakdistance = 18, 42, 220, 140
				u.decloakonfire = true
			end
			if air then
				u.canfly, u.hoverattack, u.airhoverfactor, u.cruisealt, u.turnrate, u.collide =
					true, true, 0.15, 310, 480, true
				u.maxacc, u.maxdec = 0.08, 0.08
			else
				u.canfly, u.canhover, u.floater = false, false, false
				u.maxwaterdepth, u.upright = 48, true
			end
			u.customparams = u.customparams or {}
			u.customparams.techlevel, u.customparams.unitgroup = 4, "weapon"
			u.customparams.i18n_en_humanname, u.customparams.i18n_en_tooltip = p[5], p[6]
			if p[1] == "player_singularity" then
				local EG = "custom:genericbuildingexplosion-gigantic"
				u.explodeas, u.selfdestructas = "sing_d", "sing_s"
				u.weapondefs = u.weapondefs or {}
				u.weapondefs.sing_d = {
					weapontype = "Cannon",
					areaofeffect = 850,
					edgeeffectiveness = 0.8,
					damage = { default = 30000, commanders = 7500 },
					explosiongenerator = EG,
				}
				u.weapondefs.sing_s = {
					weapontype = "Cannon",
					areaofeffect = 1400,
					edgeeffectiveness = 0.9,
					damage = { default = 75000, commanders = 18000 },
					explosiongenerator = EG,
				}
			end
			if type(p[4]) == "function" then
				p[4](u, src)
			else
				install(u, p[3], p[4], st[11])
			end
			U[p[1]] = u
			if UnitDefNames then
				UnitDefNames[p[1]] = u
			end
			teach(air and AB or LG, p[1])
		end
	end
end
