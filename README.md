# GODFORGE

## Build

Needs Node.js 18 or newer.

    npm ci
    npm run build

This writes `dist/index.html`. Open it in a desktop browser (it loads three.js from
cdn.jsdelivr.net, so you need to be online).

## Layout

    src/main.js     game loop, camera, input, saving
    src/core/       renderer and outlines, toon materials, textures, audio
    src/world/      workshop, sky, first-person hands
    src/craft/      deformable blade, hilt parts, weapon assembly and stats
    src/stations/   ingots, furnace, anvil, quench, assembly, altar, rack, walking
    src/arena/      combat, enemies, attack animations
    src/fx/         particles and effects
    src/data/       metals, parts, essences, tiers and blueprints
    src/ui/         HUD and styles
    build.mjs       bundles everything into one HTML file
