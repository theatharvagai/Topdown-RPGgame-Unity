// Story, dialogue, shops and quest text.

export const NPC_NAMES = {
  elder: 'Elder Rowan', bram: 'Bram the Smith', tilda: 'Tilda', oswin: 'Oswin', mira: 'Mira', pip: 'Pip', hale: 'Guard Hale',
};

export const INTRO = [
  { n: '', t: 'Long ago, the Ember Crown sealed the Hollow King beneath the Ashen Ruins.' },
  { n: '', t: 'Last night, the crown shattered into three shards, and the seal began to fail.' },
  { n: '', t: 'In the village of Emberwick, a young smith\'s apprentice wakes to smoke on the wind...' },
];

export function shardCount(f) { return (f.shard1 ? 1 : 0) + (f.shard2 ? 1 : 0) + (f.shard3 ? 1 : 0); }

export function objective(f) {
  if (f.ending) return 'Peace returns to Emberwick. Explore freely!';
  if (!f.hasSword) return 'Visit Bram the smith, south-west of the plaza.';
  if (!f.shard1) return 'Find the first shard in Whisperwood Forest (go north).';
  if (!f.shard2) return 'Explore the Hollow Caves in the forest\'s north-west.';
  if (!f.gateOpen) return 'Ask Guard Hale to open the east gate.';
  if (!f.shard3) return 'Defeat the Hollow King in the Ashen Ruins.';
  return 'Bring all three shards back to Bram.';
}

// Each talk returns { lines, then } where then(game) runs after the last line.
export function talk(id, game) {
  const f = game.flags, p = game.player, n = NPC_NAMES[id];
  const L = (...ts) => ts.map((t) => ({ n, t }));
  switch (id) {
    case 'bram': {
      if (!f.hasSword) {
        return {
          lines: L(
            'There you are, apprentice! Did you feel the ground shake last night?',
            'The Ember Crown is broken. Without it, the Hollow King will wake.',
            'Only a forge-fire like mine can remake it, but we need all three shards.',
            'Take this sword. It\'s old, but I forged it myself. Now go, the forest is north!',
          ),
          then: (g) => { f.hasSword = true; g.toast('Got the Rusty Sword!'); g.toast(g.touch ? 'Tap ATK to swing.' : 'Press J or Space to swing.'); g.sfx('chest'); g.objectiveChanged(); },
        };
      }
      if (shardCount(f) === 3 && !f.ending) {
        return {
          lines: L(
            'Three shards... You actually did it, kid!',
            'Stand back. This forge has waited a hundred years for this.',
          ).concat([{ n: '', t: 'The forge roars. Ember light fills the village...' }], L(
            'The Ember Crown is whole again! The Hollow King\'s curse is broken.',
            'Emberwick will sing about you for a hundred years, apprentice. Master smith, I mean.',
          )),
          then: (g) => g.ending(),
        };
      }
      const c = shardCount(f);
      const line = f.ending ? 'The crown hangs in the forge now. Need a sharper blade?' : `Shards found: ${c} of 3. Want a better blade for the road?`;
      return { lines: L(line), then: (g) => g.openShop('smith') };
    }
    case 'elder': {
      if (f.ending) return { lines: L('The seal holds once more. Thank you, child.') };
      if (!f.metElder) {
        return {
          lines: L(
            'Ah, Bram\'s apprentice. I felt the crown break. The shards scattered three ways.',
            'One fell into Whisperwood Forest. One sank beneath it, into the Hollow Caves.',
            'The last fell into the Ashen Ruins, where the Hollow King sleeps.',
            'Find two shards first. Then Guard Hale will open the east gate for you.',
          ),
          then: () => { f.metElder = true; },
        };
      }
      return { lines: L(game.objectiveText()) };
    }
    case 'tilda':
      return { lines: L(f.ending ? 'The hero of Emberwick! Shopping again?' : 'Welcome to Tilda\'s! Potions, ethers and armor. Gold talks!'), then: (g) => g.openShop('general') };
    case 'oswin':
      return { lines: L('Rest at the Sleepy Ember? 10 gold for a full heal, and I\'ll keep your diary safe.'), then: (g) => g.openInn() };
    case 'mira': {
      if (f.locketBack) return { lines: L('My grandmother\'s locket is safe thanks to you!') };
      if (f.locket) {
        return {
          lines: L('My locket! You found it!', 'Please take this Heart Crystal. My grandmother said it holds a warm spark.'),
          then: (g) => { f.locketBack = true; p.maxHp += 5; p.hp = p.maxHp; p.gold += 50; g.toast('Max HP +5'); g.toast('+50 gold'); g.sfx('level'); },
        };
      }
      if (!f.miraAsked) {
        return {
          lines: L('Oh! Have you seen a silver locket? I dropped it by the pond in Whisperwood...', 'It\'s west of the big clearing. Please, if you go that way...'),
          then: (g) => { f.miraAsked = true; g.toast('Side quest: Mira\'s locket'); },
        };
      }
      return { lines: L('The pond is west of the big clearing in Whisperwood. Please be careful!') };
    }
    case 'pip': {
      const lines = f.ending
        ? ['You\'re my hero! When I grow up I\'m gonna be a smith too!']
        : ['Bet I could beat a slime with a stick!', 'Mom says the ruins are haunted. So cool!', 'Hit a bush with your sword. Sometimes there\'s money inside!', 'Try dashing! You can slip right past enemies.'];
      return { lines: L(lines[Math.floor(Math.random() * lines.length)]) };
    }
    case 'hale': {
      if (f.gateOpen) return { lines: L('Stay sharp out there. The ruins burn hot.') };
      if (shardCount(f) >= 2) {
        return {
          lines: L('Two shards! The Elder said you could do it.', 'The gate is open. May the ember guide you.'),
          then: (g) => { f.gateOpen = true; g.refreshMap(); g.sfx('door'); g.toast('The east gate is open!'); g.objectiveChanged(); },
        };
      }
      return { lines: L('The east gate stays shut. Elder\'s orders.', 'Come back when you\'ve found two shards.') };
    }
  }
  return { lines: L('...') };
}

export const SHOPS = {
  general: {
    title: "Tilda's Goods",
    items: [
      { id: 'potion', name: 'Potion', price: 20, desc: 'Restores 25 HP.', can: (p) => p.potions < 9, buy: (p) => p.potions++ },
      { id: 'ether', name: 'Ether', price: 25, desc: 'Restores 12 MP.', can: (p) => p.ethers < 9, buy: (p) => p.ethers++ },
      { id: 'leather', name: 'Leather Armor', price: 80, desc: 'DEF +1.', can: (p) => p.armorLvl < 1, sold: (p) => p.armorLvl >= 1, buy: (p) => (p.armorLvl = 1) },
      { id: 'chain', name: 'Chain Mail', price: 240, desc: 'DEF +3.', can: (p) => p.armorLvl === 1, sold: (p) => p.armorLvl >= 2, buy: (p) => (p.armorLvl = 2), lock: (p) => p.armorLvl < 1 && 'Needs Leather first' },
    ],
  },
  smith: {
    title: "Bram's Forge",
    items: [
      { id: 'iron', name: 'Iron Sword', price: 120, desc: 'ATK +2 over the rusty one.', can: (p) => p.swordLvl < 1, sold: (p) => p.swordLvl >= 1, buy: (p) => (p.swordLvl = 1) },
      { id: 'ember', name: 'Ember Blade', price: 350, desc: 'ATK +5. Glows like a forge.', can: (p, f) => p.swordLvl === 1 && f.shard1, sold: (p) => p.swordLvl >= 2, buy: (p) => (p.swordLvl = 2), lock: (p, f) => (!f.shard1 ? 'Needs a shard' : p.swordLvl < 1 ? 'Needs Iron first' : false) },
    ],
  },
};

export const SHARD_TEXT = {
  1: ['Ember Shard of Courage!', 'New power: Ember Bolt. Press MAGIC to cast (3 MP).'],
  2: ['Ember Shard of Wisdom!', 'Your max HP and MP rose.'],
  3: ['Ember Shard of Will!', 'Bring all three shards to Bram in Emberwick.'],
};

export const BOSS_NAMES = { moss: 'Mossback, the Elder Slime', warden: 'The Bone Warden', king: 'The Hollow King' };
