local pack = arg[1] or "tweaks/defs/player/megas/player-mega-air-pack.lua"
local function copy(v)
  if type(v) ~= "table" then return v end
  local out = {}
  for k, child in pairs(v) do out[k] = copy(child) end
  return out
end

UnitDefs, UnitDefNames = {}, {}
local bases = {
  "corcrwt4", "corcrw", "armfepocht4", "armepocht4", "legfortt4", "corcrwh",
  "armapt3", "corapt3", "legapt3", "armshltx", "corgant", "leggant", "everyexpe",
}
for _, name in ipairs(bases) do
  local def = { name = name, health = 100000, speed = 50, weapons = {}, weapondefs = {}, buildoptions = {} }
  UnitDefs[name], UnitDefNames[name] = def, def
end
for _, name in ipairs({ "corcrwt4", "legfortt4", "corcrwh", "armfepocht4" }) do
  for i = 1, 6 do UnitDefs[name].weapons[i] = { def = "stock" } end
end
UnitDefs.corcrwt4.customparams = { maxrange = "450" }
UnitDefs.legfortt4.customparams = { maxrange = "450" }
UnitDefs.everyexpe.buildoptions = { "armapt3", "corapt3", "legapt3" }

local originals = copy(UnitDefs)
assert(loadfile(pack))()

local units = {
  "player_singularity", "player_aethersiege", "player_phantomleviathan", "player_archangel",
}
for _, name in ipairs(units) do
  local u = assert(UnitDefs[name], name .. " not registered")
  assert(u.unitname == name and u.canfly and u.customparams.techlevel == 4)
  for _, slot in pairs(u.weapons) do
    assert(slot.def and u.weapondefs[slot.def], name .. " has an unresolved weapon slot")
  end
end

for _, check in ipairs({
  { "player_singularity", "plasma" },
  { "player_aethersiege", "aether_1" },
  { "player_aethersiege", "aether_3" },
  { "player_phantomleviathan", "phantom_1" },
  { "player_phantomleviathan", "phantom_2" },
  { "player_archangel", "ionic" },
  { "player_archangel", "plasma_salvo" },
  { "player_archangel", "guardian_sam" },
}) do
  local w = assert(UnitDefs[check[1]].weapondefs[check[2]], check[1] .. "." .. check[2] .. " missing")
  assert(w.impactonly == true and w.areaofeffect == 0, check[1] .. "." .. check[2] .. " must be zero-splash")
  assert(w.collidefriendly == false and w.avoidfriendly == false, check[1] .. "." .. check[2] .. " must pass through allies")
end

assert(UnitDefs.player_singularity.weapondefs.plasma.damage.default == 0)
assert(UnitDefs.player_singularity.weapondefs.plasma.damage.vtol == 3600)
assert(UnitDefs.player_aethersiege.weapondefs.aether_1.damage.default == 0)
assert(UnitDefs.player_aethersiege.weapondefs.aether_2.collidefriendly == false)
assert(UnitDefs.player_aethersiege.weapondefs.aether_2.avoidfriendly == true)

for name, def in pairs(originals) do
  assert(def.health == UnitDefs[name].health, name .. " base health was modified")
end
print("mega air runtime checks passed")
