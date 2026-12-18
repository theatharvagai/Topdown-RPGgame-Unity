# ReForge: Shards of the Ember Crown

A top-down pixel-art action RPG that runs in any browser, on phone or desktop. No installs, no build step.

> The Ember Crown, which sealed the Hollow King beneath the Ashen Ruins, has shattered into three shards.
> You are the smith's apprentice from Emberwick. Find the shards, beat the guardians, and reforge the crown.

---

## Features

- **4 hand-built areas**: Emberwick Village, Whisperwood Forest, the dark Hollow Caves (torch lighting), and the lava-filled Ashen Ruins
- **Real-time combat**: sword swings, a dash with dodge frames, and the Ember Bolt spell
- **8 enemy types**: slimes, blue slimes, bats, wolves, skeletons, red skeletons, imps, ash hounds
- **3 bosses**, each with its own attack patterns and a second phase
- **RPG systems**: XP and levels, gold, shops (potions, ethers, armor, sword upgrades), an inn, chests, keys, Heart Crystals
- **Story and quests**: 7 villagers with dialogue, a main quest across all areas, and a side quest
- **Saves automatically** when you change area, at the inn, or from the menu (browser storage)
- **Chiptune music and sound effects**, generated live with the Web Audio API
- **Mobile-first controls**: virtual joystick and buttons on touch screens, keyboard on desktop
- **All art is drawn in code**: sprites, tiles and effects, so there are no image files to manage

## Controls

| Action | Phone | Keyboard |
|---|---|---|
| Move | Drag on the left side | WASD / arrow keys |
| Attack / talk / open | ATK | J, Z or Space |
| Dash | DASH | K, X or Shift |
| Magic (after shard 1) | MAG | L or C |
| Potion | POT | H or Q |
| Menu | II | Esc or P |

Tip: on phones, play in landscape.

## Run it locally

Any static file server works:

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

(Opening `index.html` straight from disk won't work, because browsers block ES modules on `file://`.)

## Deploy to Vercel

1. Go to vercel.com → **Add New → Project** → import this GitHub repo.
2. Framework preset: **Other**. Leave the build command empty and the output directory as the repo root.
3. Deploy. You'll get a link like `https://<project>.vercel.app`.

## Code structure

```
index.html        page, touch controls
css/style.css     layout of the touch controls
js/main.js        boot, screen scaling, game loop
js/game.js        maps, camera, collisions, story flow, menus, saving, drawing
js/entities.js    player, enemies, bosses, NPCs, projectiles, pickups
js/world.js       map generators (seeded, so the world is the same every time)
js/gfx.js         pixel-art sprites and tiles, drawn in code
js/ui.js          dialogue boxes, menus, HUD
js/data.js        dialogue, shops, quest text
js/audio.js       sound effects and chiptune music
js/input.js       keyboard + touch input
js/rng.js         seeded random numbers and noise
```

## Ideas for the future

- More areas (a snowy mountain, a coastal town) and building interiors
- An inventory with equippable gear and accessories
- More spells and a skill tree
- Several save slots and achievements

## Project history

This project started in my 2nd year of B.Tech as a Unity game. The original files and assets were lost, so it is being rebuilt. The rebuild moved from Unity to HTML5 Canvas and JavaScript, so it runs instantly in the browser and on phones.
