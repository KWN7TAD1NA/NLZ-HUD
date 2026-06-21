-- NLZ HUD v11 — Fixed & Extended for QBX Core
-- New elements from qbx_hud: Oxygen bar, Armed pill, Parachute pill, Stress color logic
-- Compatible: qbx_core, ox_lib, ox_inventory, pma-voice, melons_fuel, qbx_medical, qbx_ambulancejob

local playerState = LocalPlayer.state
local cache       = cache
local isHudVisible        = true
local isVehicleHudVisible = false
local currentVehicle      = nil
local seatbeltOn          = false
local cruiseOn            = false

-- Hide default radar (minimap will be repositioned below)
DisplayRadar(false)

-- ── Minimap (ported from 0r-hud2) ─────────────────────────────
local minimapStyle        = 'rectangle' -- 'rectangle' = square minimap, 'circle' = round minimap
local minimapOnlyInVehicle = true        -- true = minimap only shows while driving/riding, hidden on foot
local minimapFixed    = false
local screenRes       = { x = 0, y = 0 }

local function getScreenRes()
    local w, h = GetActiveScreenResolution()
    screenRes.x, screenRes.y = w, h
    return w, h
end

local function checkRadarDisplay()
    if IsPauseMenuActive() then
        DisplayRadar(false)
        return
    end
    if minimapOnlyInVehicle then
        -- Instant native check instead of `cache.vehicle` (statebag-synced, can lag
        -- a tick behind the player's real state) so the minimap doesn't flicker.
        local veh = GetVehiclePedIsIn(PlayerPedId(), false)
        DisplayRadar(veh ~= 0 and DoesEntityExist(veh))
    else
        DisplayRadar(true)
    end
end

local function fixMinimap()
    CreateThread(function()
        DisplayRadar(false)
        local resX, resY = getScreenRes()
        local defAspect   = 1920 / 1080
        local aspect      = resX / resY
        local offset      = 0
        if aspect > defAspect then
            offset = ((defAspect - aspect) / 3.6)
        end

        local mm, mmb, mmask

        if minimapStyle == 'rectangle' then
            -- Square minimap positions (matches 0r-hud rectangle style)
            mm    = { x = -0.007  + offset, y = -0.075, width = 0.1685, height = 0.19 }
            mmb   = { x = -0.0085 + offset, y = -0.045, width = 0.27,   height = 0.3  }
            mmask = { x = 0.0,              y = 0.0,    width = 0.128, height = 0.2  }

            RequestStreamedTextureDict('rectangle', false)
            local timer = 0
            while not HasStreamedTextureDictLoaded('rectangle') do
                Wait(150)
                timer = timer + 150
                if timer > 5000 then break end
            end
            if HasStreamedTextureDictLoaded('rectangle') then
                AddReplaceTexture('platform:/textures/graphics', 'radarmasksm', 'rectangle', 'radarmasksm')
                AddReplaceTexture('platform:/textures/graphics', 'radarmask1g', 'rectangle', 'radarmasksm')
            end
        else
            -- Circle minimap positions (legacy/round style)
            mm    = { x = 0.0085 + offset, y = -0.075, width = 0.14,  height = 0.18 }
            mmb   = { x = 0.007  + offset, y = -0.075, width = 0.14,  height = 0.18 }
            mmask = { x = 0.0,             y = 0.0,    width = 0.128, height = 0.2  }

            RequestStreamedTextureDict('circlemap', false)
            local timer = 0
            while not HasStreamedTextureDictLoaded('circlemap') do
                Wait(150)
                timer = timer + 150
                if timer > 5000 then break end
            end
            if HasStreamedTextureDictLoaded('circlemap') then
                AddReplaceTexture('platform:/textures/graphics', 'radarmasksm', 'circlemap', 'radarmasksm')
            end
        end

        SetMinimapComponentPosition('minimap',      'L', 'B', mm.x,    mm.y,    mm.width,    mm.height)
        SetMinimapComponentPosition('minimap_blur',  'L', 'B', mmb.x,   mmb.y,   mmb.width,   mmb.height)
        SetMinimapComponentPosition('minimap_mask',  'L', 'B', mmask.x, mmask.y, mmask.width, mmask.height)
        SetMinimapClipType(minimapStyle == 'rectangle' and 0 or 1)

        SetBlipAlpha(GetNorthRadarBlip(), 0)
        SetBigmapActive(true, false)
        Wait(100)
        SetBigmapActive(false, false)
        Wait(100)

        -- Show/hide radar based on vehicle-only setting (not unconditionally)
        checkRadarDisplay()
        minimapFixed = true
    end)
end

-- Monitor resolution changes, pause menu and vehicle state (radar only shows in a vehicle)
CreateThread(function()
    local wasPause = false
    local wasInVeh = false
    getScreenRes()
    Wait(2000)
    fixMinimap()
    while true do
        Wait(500)
        local pause = IsPauseMenuActive()
        -- Same instant native check as checkRadarDisplay(), for the same reason.
        local vehHandle = GetVehiclePedIsIn(PlayerPedId(), false)
        local inVeh = vehHandle ~= 0 and DoesEntityExist(vehHandle)
        if pause ~= wasPause or inVeh ~= wasInVeh then
            wasPause = pause
            wasInVeh = inVeh
            checkRadarDisplay()
        end
        local w, h = GetActiveScreenResolution()
        if w ~= screenRes.x and not pause then
            screenRes.x, screenRes.y = w, h
            Wait(500)
            fixMinimap()
        end
    end
end)

-- Also fix minimap when player logs in (handled by onLoaded + the existing onResourceStart below)

-- ── Player stats ──────────────────────────────────────────────
local hunger   = 100
local thirst   = 100
local stress   = 0
local oxygen   = 100
local stamina  = 100

-- ── Money ─────────────────────────────────────────────────────
local cash = 0
local bank = 0

-- ── Vehicle ───────────────────────────────────────────────────
local speed        = 0
local fuel         = 100
local nos          = 0
local nitroActive  = false

-- ── Voice (pma-voice) ─────────────────────────────────────────
local voiceMode   = 1  -- 0-based: 0=whisper, 1=normal, 2=shout
local isTalking   = false
local voiceVolume = 0

-- ── Job ───────────────────────────────────────────────────────
local jobLabel = 'Civilian'
local jobRank  = ''

-- ── Status flags (from qbx_hud) ───────────────────────────────
local armed    = false
local parachute = -1   -- -1 = not available, 0 = available, 1 = deployed, 2 = open

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────

local function updateJobFromPlayerData()
    if QBX and QBX.PlayerData then
        local job = QBX.PlayerData.job
        if job then
            jobLabel = job.label or job.name or 'Civilian'
            jobRank  = (job.grade and job.grade.name) or ''
        end
        local money = QBX.PlayerData.money
        if money then
            cash = money.cash or 0
            bank = money.bank or 0
        end
    end
end

-- Weapons that should NOT trigger "armed" mode (matches qbx_hud config)
local unarmedWeapons = {
    [`weapon_unarmed`] = true,
    [`weapon_petrolcan`] = true,
    [`weapon_hazardcan`] = true,
    [`weapon_fireextinguisher`] = true,
}

local function sendPlayerHud(inVehicle)
    if not isHudVisible then return end

    local ped       = PlayerPedId()
    local health    = GetEntityHealth(ped)
    local maxHealth = GetEntityMaxHealth(ped)
    local armor     = GetPedArmour(ped)

    -- Health: GTA 100=dead, 200=full → normalise to 0-100%
    local healthPct = math.max(0, math.floor(((health - 100) / math.max(1, maxHealth - 100)) * 100))

    -- Oxygen: drain when entity is in water (matches 0r-hud behavior)
    if IsEntityInWater(ped) then
        oxygen = math.max(0, math.floor(GetPlayerUnderwaterTimeRemaining(PlayerId()) * 10))
    else
        oxygen = 100
    end

    -- Stamina: drains as you sprint, refills at rest — same direction as oxygen (100% = full, 0% = exhausted)
    -- NOTE: GetPlayerSprintStaminaRemaining is a misleadingly-named native: it returns ~0 when
    -- fully rested and climbs toward 100 as you exhaust yourself, and it already returns a 0-100
    -- range (not 0-1). The previous "* 100" here was a bug that produced huge negative values.
    stamina = math.max(0, math.min(100, math.floor(100 - GetPlayerSprintStaminaRemaining(PlayerId()))))

    -- Armed: weapon check (mirrors qbx_hud logic)
    local weapon = GetSelectedPedWeapon(ped)
    armed = weapon ~= `WEAPON_UNARMED` and not unarmedWeapons[weapon]

    -- Parachute state: -1 = none, 0 = packed, 1 = deployed, 2 = fully open
    parachute = GetPedParachuteState(ped)

    -- Location
    local coords     = GetEntityCoords(ped)
    local streetHash = GetStreetNameAtCoord(coords.x, coords.y, coords.z)
    local streetName = GetStreetNameFromHashKey(streetHash)
    local zoneName   = GetLabelText(GetNameOfZone(coords.x, coords.y, coords.z))

    SendNUIMessage({
        action = 'update',
        data   = {
            visible      = true,
            health       = healthPct,
            armor        = math.floor(armor),
            hunger       = math.floor(hunger),
            thirst       = math.floor(thirst),
            stress       = math.floor(stress),
            stamina      = stamina,
            oxygen       = math.floor(oxygen),
            armed        = armed,
            parachute    = parachute,
            cash         = cash,
            bank         = bank,
            clockTime    = string.format('%02d:%02d', GetClockHours(), GetClockMinutes()),
            clockDate    = string.format('%s · %s %02d',
                ({'Sun','Mon','Tue','Wed','Thu','Fri','Sat'})[GetClockDayOfWeek() + 1],
                ({'Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'})[GetClockMonth() + 1],
                GetClockDayOfMonth()
            ),
            headingDeg   = math.floor(360.0 - ((GetGameplayCamRot(0).z + 360.0) % 360.0)),
            street       = streetName or 'Unknown',
            zone         = zoneName   or 'San Andreas',
            showCompass  = true,
            inVehicle    = inVehicle,
            talking      = isTalking,
            micLevel     = voiceVolume,
            jobLabel     = jobLabel,
            jobRank      = jobRank,
        }
    })
end

local function sendVehicleHud()
    if not currentVehicle or not isVehicleHudVisible then return end

    local veh = currentVehicle

    speed = math.floor(GetEntitySpeed(veh) * 3.6)

    -- melons_fuel stores fuel in entity state bag; fallback to native
    local vehState = Entity(veh).state
    if vehState and vehState.fuel then
        fuel = math.floor(vehState.fuel)
    else
        fuel = math.floor(GetVehicleFuelLevel(veh))
    end

    local gear = GetVehicleCurrentGear(veh)
    local gearDisplay = gear == 0 and 'N' or gear == -1 and 'R' or tostring(gear)

    local vehicleClass = GetVehicleClass(veh)
    local classNames   = {
        [0]='COMPACT',[1]='SEDAN',[2]='SUV',[3]='COUPE',[4]='MUSCLE',
        [5]='SPORTS',[6]='CLASSIC',[7]='SUPER',[8]='MOTORCYCLE',[9]='OFFROAD',
        [10]='INDUSTRIAL',[11]='UTILITY',[12]='VAN',[13]='CYCLE',[14]='BOAT',
        [15]='HELICOPTER',[16]='PLANE',[17]='SERVICE',[18]='EMERGENCY',
        [19]='MILITARY',[20]='TRUCK',
    }
    local className = classNames[vehicleClass] or '—'
    local maxSpeed  = GetVehicleEstimatedMaxSpeed(veh) * 3.6

    SendNUIMessage({
        action = 'update',
        data   = {
            inVehicle    = true,
            speed        = speed,
            speedUnit    = 'KM/H',
            speedMax     = maxSpeed,
            gear         = gearDisplay,
            vehicleClass = className,
            fuel         = fuel,
            nos          = nos,
            engineOn     = GetIsVehicleEngineRunning(veh),
            seatbeltOn   = seatbeltOn,
            cruiseOn     = cruiseOn,
        }
    })
end

local function sendVoiceHud()
    SendNUIMessage({
        talking   = isTalking,
        micLevel  = voiceVolume,
        voiceMode = voiceMode,
    })
end

-- ─────────────────────────────────────────────────────────────
-- Player loaded
-- ─────────────────────────────────────────────────────────────

local function onLoaded()
    Wait(1000)
    updateJobFromPlayerData()

    local layout = lib.callback.await('nlz_hud:server:getLayout', false)
    if layout and next(layout) then
        SendNUIMessage({ action = 'layout', data = layout })
    end

    SendNUIMessage({ action = 'update', data = { visible = true } })
    local veh = GetVehiclePedIsIn(PlayerPedId(), false)
    sendPlayerHud(veh ~= 0 and DoesEntityExist(veh))
    fixMinimap()
end

RegisterNetEvent('QBCore:Client:OnPlayerLoaded', function()
    CreateThread(onLoaded)
end)

AddEventHandler('onResourceStart', function(resourceName)
    if GetCurrentResourceName() ~= resourceName then return end
    if not QBX.IsLoggedIn then return end
    CreateThread(onLoaded)
end)

-- ─────────────────────────────────────────────────────────────
-- qbx_core player data update
-- ─────────────────────────────────────────────────────────────

RegisterNetEvent('QBCore:Player:SetPlayerData', function(data)
    if not data then return end
    QBX.PlayerData = data
    updateJobFromPlayerData()
end)

-- ─────────────────────────────────────────────────────────────
-- State bags — hunger / thirst / stress
-- ─────────────────────────────────────────────────────────────

AddStateBagChangeHandler('hunger', ('player:%s'):format(cache.serverId), function(_, _, value)
    hunger = value or 100
end)

AddStateBagChangeHandler('thirst', ('player:%s'):format(cache.serverId), function(_, _, value)
    thirst = value or 100
end)

AddStateBagChangeHandler('stress', ('player:%s'):format(cache.serverId), function(_, _, value)
    stress = value or 0
end)

-- ─────────────────────────────────────────────────────────────
-- Money — ox_inventory account event
-- ─────────────────────────────────────────────────────────────

RegisterNetEvent('ox_inventory:accountMoney', function(type, amount)
    if type == 'cash' then
        cash = amount or 0
    elseif type == 'bank' then
        bank = amount or 0
    end
end)

-- ─────────────────────────────────────────────────────────────
-- pma-voice integration
-- ─────────────────────────────────────────────────────────────

RegisterNetEvent('pma-voice:setTalkingMode', function(mode)
    voiceMode = (mode or 2) - 1  -- convert 1-3 → 0-2
    sendVoiceHud()
end)

CreateThread(function()
    while true do
        Wait(100)
        local talking = NetworkIsPlayerTalking(PlayerId())
        if talking ~= isTalking then
            isTalking   = talking
            voiceVolume = isTalking and 100 or 0
            sendVoiceHud()
        end
    end
end)

AddStateBagChangeHandler('voiceMode', ('player:%s'):format(cache.serverId), function(_, _, value)
    if value then
        voiceMode = value - 1
        sendVoiceHud()
    end
end)

-- ─────────────────────────────────────────────────────────────
-- Nitrous (vehicle entity state bags)
-- ─────────────────────────────────────────────────────────────

qbx.entityStateHandler('nitroFlames', function(veh, _, value)
    if not currentVehicle then return end
    if GetVehicleNumberPlateText(veh) == GetVehicleNumberPlateText(currentVehicle) then
        nitroActive = value
    end
end)

qbx.entityStateHandler('nitro', function(veh, _, value)
    if not currentVehicle then return end
    if GetVehicleNumberPlateText(veh) == GetVehicleNumberPlateText(currentVehicle) then
        nos = value or 0
    end
end)

-- ─────────────────────────────────────────────────────────────
-- ox_inventory open/close (hide HUD)
-- ─────────────────────────────────────────────────────────────

RegisterNetEvent('ox_inventory:openedInventory', function()
    isHudVisible = false
    SendNUIMessage({ action = 'update', data = { visible = false } })
end)

RegisterNetEvent('ox_inventory:closedInventory', function()
    isHudVisible = true
    SendNUIMessage({ action = 'update', data = { visible = true } })
end)

-- ─────────────────────────────────────────────────────────────
-- qbx_medical — death state
-- ─────────────────────────────────────────────────────────────

AddStateBagChangeHandler('isDead', ('player:%s'):format(cache.serverId), function(_, _, value)
    SendNUIMessage({ action = 'update', data = { visible = not value } })
end)

-- ─────────────────────────────────────────────────────────────
-- Main update thread (100ms)
-- ─────────────────────────────────────────────────────────────

CreateThread(function()
    while true do
        Wait(100)
        local isPauseMenuActive = IsPauseMenuActive()
        
        if isHudVisible and not isPauseMenuActive then
            -- Instant local check instead of `cache.vehicle`. `cache.vehicle` is kept
            -- in sync via a statebag and can lag a tick or two behind the player's
            -- real state (especially right on enter/exit), which is what caused the
            -- speedometer to flicker / never settle when getting in a vehicle, and
            -- to briefly show again on foot after getting out. Computing it once
            -- here and sharing it with sendPlayerHud() keeps both messages in sync
            -- within the same tick.
            local veh = GetVehiclePedIsIn(PlayerPedId(), false)
            local inVehicle = veh ~= 0 and DoesEntityExist(veh)

            sendPlayerHud(inVehicle)

            if inVehicle then
                if not isVehicleHudVisible then
                    isVehicleHudVisible = true
                    currentVehicle      = veh
                end
                sendVehicleHud()
            else
                if isVehicleHudVisible then
                    isVehicleHudVisible = false
                    currentVehicle      = nil
                    SendNUIMessage({ action = 'update', data = { inVehicle = false } })
                end
            end
        end
    end
end)

-- Separate thread for pause menu detection
CreateThread(function()
    local wasPauseMenuActive = false
    while true do
        Wait(100)
        local isPauseMenuActive = IsPauseMenuActive()
        
        if isPauseMenuActive ~= wasPauseMenuActive then
            wasPauseMenuActive = isPauseMenuActive
            if isPauseMenuActive then
                SendNUIMessage({ action = 'update', data = { visible = false } })
            elseif isHudVisible then
                SendNUIMessage({ action = 'update', data = { visible = true } })
            end
        end
    end
end)

-- ─────────────────────────────────────────────────────────────
-- Commands & Keybinds
-- ─────────────────────────────────────────────────────────────

RegisterCommand('togglehud', function()
    isHudVisible = not isHudVisible
    SendNUIMessage({ action = 'update', data = { visible = isHudVisible } })
end)

RegisterCommand('hidehud', function()
    isHudVisible = false
    SendNUIMessage({ action = 'update', data = { visible = false } })
end)

lib.addKeybind({
    name          = 'nlz_hud_editor',
    description   = 'Toggle NLZ HUD Editor',
    defaultKey    = 'F10',
    defaultMapper = 'keyboard',
    onPressed     = function()
        SendNUIMessage({ action = 'editor', enabled = true })
        SetNuiFocus(true, true)
    end
})

lib.addKeybind({
    name          = 'nlz_hud_seatbelt',
    description   = 'Toggle Seatbelt',
    defaultKey    = 'K',
    defaultMapper = 'keyboard',
    onPressed     = function()
        if not cache.vehicle then return end
        seatbeltOn = not seatbeltOn
        sendVehicleHud()
        lib.notify({
            title       = 'Seatbelt',
            description = seatbeltOn and 'Seatbelt fastened' or 'Seatbelt removed',
            type        = seatbeltOn and 'success' or 'inform',
        })
    end
})

lib.addKeybind({
    name          = 'nlz_hud_cruise',
    description   = 'Toggle Cruise Control',
    defaultKey    = 'Y',
    defaultMapper = 'keyboard',
    onPressed     = function()
        if not cache.vehicle then return end
        cruiseOn = not cruiseOn
        sendVehicleHud()
        lib.notify({
            title       = 'Cruise Control',
            description = cruiseOn and 'Cruise control enabled' or 'Cruise control disabled',
            type        = cruiseOn and 'success' or 'inform',
        })
    end
})

-- ─────────────────────────────────────────────────────────────
-- NUI Callbacks
-- ─────────────────────────────────────────────────────────────

RegisterNUICallback('saveLayout', function(layout, cb)
    lib.callback('nlz_hud:server:saveLayout', false, function(success)
        cb(success)
    end, layout)
end)

RegisterNUICallback('resetLayout', function(_, cb)
    lib.callback('nlz_hud:server:resetLayout', false, function(success)
        cb(success)
    end)
end)

RegisterNUICallback('closeEditor', function(_, cb)
    SetNuiFocus(false, false)
    cb(true)
end)

RegisterNUICallback('openEditor', function(_, cb)
    cb(true)
end)
