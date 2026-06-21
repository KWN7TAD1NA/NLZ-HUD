fx_version 'cerulean'
game 'gta5'

description 'NLZ HUD v11 for QBX Core'
version '1.2.1'

ox_lib 'locale'

dependencies {
    'qbx_core',
    'ox_lib',
    'ox_inventory',
}

shared_scripts {
    '@ox_lib/init.lua',
    '@qbx_core/modules/lib.lua',
}

client_scripts {
    '@qbx_core/modules/playerdata.lua',
    'client/main.lua',
}

server_script 'server/main.lua'

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/styles.css',
    'html/app.js',
    'locales/*.json',
}

data_file 'DLC_ITYP_REQUEST' 'stream/circlemap.ytd'
data_file 'DLC_ITYP_REQUEST' 'stream/minimap.ytd'
data_file 'DLC_ITYP_REQUEST' 'stream/rectangle.ytd'

lua54 'yes'
use_experimental_fxv2_oal 'yes'
