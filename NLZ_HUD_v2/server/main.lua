-- NLZ HUD v11 – Server (Fixed)
-- Compatible with qbx_core server API

-- ── Layout persistence ───────────────────────────────────────

lib.callback.register('nlz_hud:server:saveLayout', function(source, layout)
    local player = exports.qbx_core:GetPlayer(source)
    if not player then return false end
    player.Functions.SetMetaData('hudLayout', layout)
    return true
end)

lib.callback.register('nlz_hud:server:resetLayout', function(source)
    local player = exports.qbx_core:GetPlayer(source)
    if not player then return false end
    player.Functions.SetMetaData('hudLayout', nil)
    return true
end)

lib.callback.register('nlz_hud:server:getLayout', function(source)
    local player = exports.qbx_core:GetPlayer(source)
    if not player then return {} end
    return player.Functions.GetMetaData('hudLayout') or {}
end)

-- ── Money sync helpers ──────────────────────────────────────
-- These commands push current money to client HUD on demand.

lib.addCommand('hud_cash', {
    help    = '[NLZ HUD] Sync cash to HUD',
    restricted = false,
}, function(source)
    local player = exports.qbx_core:GetPlayer(source)
    if not player then return end
    TriggerClientEvent('ox_inventory:accountMoney', source, 'cash', player.Functions.GetMoney('cash'))
end)

lib.addCommand('hud_bank', {
    help    = '[NLZ HUD] Sync bank to HUD',
    restricted = false,
}, function(source)
    local player = exports.qbx_core:GetPlayer(source)
    if not player then return end
    TriggerClientEvent('ox_inventory:accountMoney', source, 'bank', player.Functions.GetMoney('bank'))
end)
