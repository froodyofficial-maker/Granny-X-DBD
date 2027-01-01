// Game tuning + content definitions (shared by host, clients and bots)

export const HALF = 56;                 // map spans -HALF..HALF on x and z
export const TICK = 1 / 60;
// bump when host and clients can no longer understand each other's network messages
export const NET_PROTOCOL = 19;
export const SNAP_RATE = 30;            // snapshots per second sent to clients (relay players get ~15)

export const SPEED = {
  walk: 2.3, run: 4.0, crouch: 1.15, crawl: 0.75,
  hitBoost: 1.5, hitBoostTime: 1.8,
  killer: 4.6, carry: 4.2, aimSlow: 0.55,
};

// Survivor items. Flashlight and Ghost Trap can be brought in; everything can turn up in a chest.
// The Taser only comes out of chests (20% of them): 3 shots, each one locks the killer up for 3s.
export const ITEMS = {
  flashlight: { name: 'Flashlight', desc: 'Hold RMB to shine it in the killer\'s eyes.' },
  // Season 2: the Teddy. Bought for one season (it's gone when the season ends). Hold it up (RMB): every killer who
  // sees you holding it is pacified (stunned) for 10s; it works once more, for 5s, then it's spent.
  teddy: { name: 'Teddy', price: 6000, uses: [10, 5], range: 24, cone: 0.62, hold: 1.4, cooldown: 3, desc: "Hold RMB to hold the Teddy up. Every killer who sees you holding it is pacified (stunned) for 10s. It works a second time, for 5s, then it's spent. Only for the season you buy it in." },
  // 1.5.1 (Ommm's idea): found in chests. Spray it in the killer's face: blinded for 25s (they can still move), and nothing
  // shows them survivors' outlines while it lasts
  pepper: { name: 'Pepper Spray', uses: 3, range: 3.6, cone: 0.5, time: 25, chance: 0.2, desc: "Click RMB to spray where you're looking (3.6m). The killer is blinded for 25s: they can still move, but they can barely see, and no aura or perk shows them a survivor's outline. 3 sprays. Only found in chests." },
  // 1.5.3 (Vice Nights): GTA VI on PlayStation. Thrown at the killer (RMB): the one it hits sits down at a desk in front of a
  // monitor and plays GTA VI for 5s (frozen). 3 throws a match. Bought once in Store > Add-ons, carried as the survivor's item.
  gtaps: { name: 'GTA VI (PlayStation)', price: 7500, uses: 3, freeze: 5, speed: 17, range: 20, cooldown: 1.2, desc: "Click RMB to throw it where you're looking. A killer it hits sits down and plays GTA VI for 5s: frozen at the desk until they put the controller down. 3 throws a match." },
  taser: { name: 'Taser', shots: 3, stun: 3, range: 9, chance: 0.2, desc: 'Click RMB to fire: a killer you hit is electrocuted and frozen for 3s. 3 shots. Only found in chests.' },
};
// 1.4.3: item add-ons, Dead by Daylight style (the idea, and the UV Torch, are by Ommm and WolfSpider). Bought once in
// Store > Add-ons, two slots in the survivor Loadout. Flashlight: range / speed (how fast it blinds) / battery / cone
// (beam width) / blind (how long the killer stays blinded and stunned), all multipliers; taser: shots / stun (added),
// range (multiplier). They only work on the item they are made for (a taser found in a chest gets the taser ones).
export const ADDONS = {
  uv: { name: 'UV Torch', item: 'flashlight', rarity: 'very rare', price: 6000, range: 1.3, speed: 1.6, battery: 0.45, credit: true, desc: 'An ultraviolet bulb: 30% more range and it blinds 60% faster, but the battery lasts less than half as long.' },
  battery: { name: 'Long-Life Battery', item: 'flashlight', rarity: 'common', price: 1500, battery: 1.5, desc: 'The battery lasts 50% longer.' },
  grip: { name: 'Rubber Grip', item: 'flashlight', rarity: 'common', price: 1500, speed: 1.15, desc: 'A steadier hand: blinds 15% faster.' },
  wide: { name: 'Wide Lens', item: 'flashlight', rarity: 'uncommon', price: 2500, cone: 1.6, range: 0.8, desc: 'A much wider beam that is easier to land in his eyes, but 20% shorter.' },
  focus: { name: 'Focused Lens', item: 'flashlight', rarity: 'uncommon', price: 2500, range: 1.25, cone: 0.75, desc: '25% more range, in a narrower beam.' },
  heavy: { name: 'Heavy-Duty Bulb', item: 'flashlight', rarity: 'rare', price: 4000, blind: 1.35, battery: 0.85, desc: 'The killer stays blinded and stunned 35% longer. The battery runs out 15% sooner.' },
  cell: { name: 'Extra Cell', item: 'taser', rarity: 'rare', price: 3500, shots: 1, desc: 'A taser you find in a chest holds one more shot.' },
  volt: { name: 'High Voltage', item: 'taser', rarity: 'very rare', price: 5000, stun: 1, range: 0.85, desc: 'Taser: 1s more on the stun, but 15% less reach.' },
  // 1.6.0 (community ideas): more for the taser
  cellswap: { name: 'Battery Replacement', item: 'taser', rarity: 'rare', price: 4000, batt: true, desc: 'The taser runs on a battery, one cell per shot [ | | ]. At a chest with a flashlight in it, hold R to take its batteries and refill the taser (3s: slower than swapping, but you keep the taser).' },
  probes: { name: 'Long Probes', item: 'taser', rarity: 'uncommon', price: 2500, range: 1.25, desc: 'Taser: 25% more reach.' },
  trigger: { name: 'Hair Trigger', item: 'taser', rarity: 'common', price: 1500, cd: 0.55, desc: 'Taser: the next shot is ready sooner (0.45s instead of 0.8s).' },
};
export const ADDON_SLOTS = 2;
export const cleanAddons = a => Array.isArray(a) ? [...new Set(a.filter(k => ADDONS[k]))].slice(0, ADDON_SLOTS) : [];
// the combined effect of a list of add-ons on one item
export function addonMods(list, item) {
  const m = { range: 1, speed: 1, battery: 1, cone: 1, blind: 1, shots: 0, stun: 0, cd: 1, batt: false };
  for (const k of cleanAddons(list)) {
    const A = ADDONS[k]; if (A.item !== item) continue;
    for (const f of ['range', 'speed', 'battery', 'cone', 'blind']) if (A[f] != null) m[f] *= A[f];
    if (A.shots) m.shots += A.shots; if (A.stun) m.stun += A.stun; if (A.cd) m.cd *= A.cd; if (A.batt) m.batt = true;
  }
  return m;
}
export const RULES = {
  genCharges: 66,          // seconds of solo repair per generator
  gensTotal: 7,
  healTime: 14,            // seconds to heal a teammate one health state
  pickupTime: 1.4,         // killer picks up a downed survivor
  cageTime: 1.1,           // killer hangs a survivor on a hook
  rescueTime: 1.2,
  gateTime: 18,
  kickTime: 1.8,
  breakTime: 2.4,
  bleedout: 200,
  cageStage: [60, 60],     // hook phases: 60s hanging, then 60s struggling against the Entity; hooked in the struggle phase = sacrificed
  selfUnhook: 0.04,        // chance per self-unhook attempt (3 attempts, first phase only)
  selfUnhookCost: 8,       // hook seconds lost per failed attempt
  struggleMiss: 9,         // hook seconds lost per missed struggle skill check
  wiggleNeed: 1,           // wiggle progress needed to escape the killer's grip
  wiggleRate: 0.006,       // progress per alternating keypress (~30s of struggling)
  collapse: 140,           // seconds after the gates are powered before the night claims everyone left
  hitCooldown: 2.7,
  missCooldown: 1.5,
  lungeTime: 0.42,
  lungeMul: 1.45,
  hitRange: 2.0,
  terror: 32,
  stunBarricade: 2.0,
  execTime: 6.2, // (1.7.0: was 4.2; the executions are short films now, mori.js)
  flashBattery: 12, flashRange: 9, flashTime: 1.0, flashStun: 1.6, blindTime: 2.4, blindImmune: 12, // survivor flashlights
  chestTime: 2.2, swapTime: 0.4, battTime: 3,                                          // searching a chest, swapping items with it
  teleTime: 1.2, teleCd: 18, lanternRadius: 9, snuffTime: 2.5,           // length of a killer's execution finisher
};

// ---------------- Game modes ----------------
export const MODES = {
  classic: { name: 'Classic', short: '1 vs 4', desc: 'One killer, four survivors. Repair generators, power the gates and escape.' },
  duo: { name: 'Two Killers', short: '2 vs 8', killers: 2, survivors: 8, desc: 'Two killers hunt eight survivors. Six generators power the gates, and the killers can work together: one chases while the other cuts them off.' },
  dark: { name: 'Lights Out', short: 'Horror', desc: 'The lights never come on. Thick fog, no auras for survivors, half-charged flashlights.' },
  rush: { name: 'Survivor Rush', short: '5 min', time: 300, desc: 'Five-minute matches. Generators and gates go twice as fast, and the killer gets a burst of speed after every hit. When the clock runs out, the gates power up and the night collapses fast.' },
  glass: { name: 'Glass Bones', short: 'One hit', desc: 'Every hit puts a survivor straight down. To make up for it, generators repair 40% faster. One mistake and you are on the floor.' },
  adrenaline: { name: 'Adrenaline', short: 'Fast', desc: 'Everyone moves 30% faster, generators and exit gates go 25% faster, and killer powers recharge 40% faster. Chases are frantic.' },
  // Season 1 event (until 1 Dec 2026): its own map, hiding spots, cars and pedestrians (city.js)
  city: { name: 'City Mode', short: 'Event', map: 'city', event: true, until: Date.UTC(2026, 11, 1), desc: "Midnight City. Hide in dumpsters, trash cans and portable toilets (the killer can search them), drive the Victim's Cars that stand all over town, and mind the pedestrians: killers get Embers for every one they catch, and anyone gets Embers for running them over. Pull a driving pedestrian out to take their car. Season 1 event: ends 1 December." },
  // Season 2 (1 Dec 2026 - 12 Jan 2027): its headline mode and Chaos Shuffle
  pages: { name: 'The Pages', short: 'Season 2', event: true, season: 'Season 2', from: Date.UTC(2026, 11, 1), until: Date.UTC(2027, 0, 12), desc: "No generators tonight: pages are nailed up round the map, and the survivors collect every one of them to power the gates. Pages take seconds, but the killer can't kick them back. Every page they take, he gets a little faster and the fog comes in a little closer, and for 6s after each one he is silent." },
  shuffle: { name: 'Chaos Shuffle', short: 'Season 2', event: true, season: 'Season 2', from: Date.UTC(2026, 11, 1), until: Date.UTC(2027, 0, 12), desc: 'A normal match, until it isn\'t: every minute or so the killer and one survivor swap bodies. You could be hunting one second and running the next. Your Embers stay yours.' },
  // 1.7.0: bought in the Store (CUSTOM_PRICE); bot matches only: you set the numbers, the bots' perks and add-ons, the chest items
  custom: { name: 'Custom Game', short: 'Yours', custom: true, botsOnly: true, desc: 'Your rules: any number of killers against any number of survivors (17 killers against 2 survivors, if you like), the bots\' perks and add-ons, and which items the chests may hold.' },
  bloodmoon: { name: 'Blood Moon', short: 'Tasers', desc: 'A red moon over the map. Every 45 seconds the killer sees every survivor for 4 seconds, but every survivor starts with a 2-shot Taser instead of their item.' },
};
export const CUSTOM_PRICE = 40000, CUSTOM_MAX = { k: 17, s: 16, total: 24 };
// event modes (City Mode, the Season 2 modes) are only on between their dates. window.__now (ms) fakes the clock for tests
export const nowMs = () => (typeof window !== 'undefined' && window.__now) || Date.now();
export const modeOpen = (id, now = nowMs()) => { const m = MODES[id]; return !!m && !(m.until && now >= m.until) && !(m.from && now < m.from); };
// killers an infected survivor can turn into
export const INFECT_POOL = ['butcher', 'wisp', 'harrower', 'lamplighter', 'slimer', 'bateman', 'chucky'];

export const POSSESS_MAX = 66; // Chucky can stay in a survivor's body for 1.1 minutes
// Power levels: a killer's dash / pounce / hook reach starts low and is bought up with Embers.
// base and max in metres, step metres per level, cost Embers per level
export const POWER_LV = {
  granny: { power: 'Bat Rush', base: 25, max: 50, step: 1, cost: 10000 },
  butcher: { power: 'Rampage', base: 20, max: 40, step: 2, cost: 2500 },
  chucky: { power: 'Pounce', base: 7, max: 14, step: 1, cost: 3000 },
  foreman: { power: 'Chain Hook', base: 14, max: 24, step: 1, cost: 2500 },
};
export const powerReach = (char, lv) => { const L = POWER_LV[char]; if (!L) return 0; const v = typeof lv === 'number' && isFinite(lv) ? lv : L.base; return Math.max(L.base, Math.min(L.max, Math.round(v / L.step) * L.step)); };
export const KILLERS = {
  butcher: {
    id: 'butcher', name: 'The Butcher', speed: 4.6, terror: 32, weapon: 'Cleaver',
    lore: '',
    exec: { name: "Butcher's Block", desc: 'Hauls the survivor up by the collar and brings the cleaver down. Twice.' },
    ability: { name: 'Rampage', cooldown: 11, charges: 2, desc: 'Charge forward at great speed for 2.6s. Running into a survivor puts them straight down. Smashes through dropped barricades. Slamming into a wall stuns you. Holds 2 charges.' },
    feature: { name: 'Gore Trail', desc: 'Injured survivors leave a trail of fresh blood that only you can see.' },
    color: 0x7a1c14,
  },
  wisp: {
    id: 'wisp', name: 'The Wisp', speed: 4.6, terror: 28, weapon: 'Claws',
    lore: '',
    exec: { name: 'Drowning Embrace', desc: 'Lifts the survivor by the throat and drinks their breath until only mist remains.' },
    ability: { name: 'Fade', cooldown: 12, desc: 'Fade from sight for up to 7s: nearly invisible, no terror radius, +15% speed. You cannot attack while faded. Press again to reappear (1s).' },
    feature: { name: 'Ambush & Frost', desc: 'For 2.5s after reappearing, your lunge reaches 60% farther. Survivors near you while faded feel frost creep over their vision and hear whispers.' },
    color: 0x6fb7c9,
  },
  harrower: {
    id: 'harrower', name: 'The Harrower', speed: 4.45, terror: 30, weapon: 'Bone Spear',
    lore: '',
    exec: { name: 'Trophy Hunt', desc: 'Pins the survivor to the earth with a bone spear, then hoists them up as a trophy.' },
    ability: { name: 'Bone Spear', cooldown: 1.2, ammo: 3, reload: 9, desc: 'Hold to aim (slowed), release to hurl a bone spear. A hit injures the survivor like a strike. Carries 3 spears; one regrows every 9s.' },
    feature: { name: 'Trophy Mark', desc: 'Survivors struck by a spear are Marked: their aura is revealed to you for 12 seconds.' },
    color: 0xc9b98a,
  },
  lamplighter: {
    id: 'lamplighter', name: 'The Lamplighter', speed: 4.5, terror: 30, weapon: 'Hook Pole',
    lore: '',
    exec: { name: 'Last Light', desc: 'Raises his lantern to the survivor\'s face until the green flame swallows them whole.' },
    ability: { name: 'Cursed Lanterns', cooldown: 2.5, max: 4, desc: 'Place a cursed lantern (up to 4). Survivors within 9m of a lantern are revealed to you. Survivors can snuff lanterns out.' },
    feature: { name: 'Shadow Step', desc: 'Press R to step through the dark to the lantern you are looking toward (1.2s, 18s cooldown).' },
    color: 0x7cff9a,
  },
  slimer: {
    id: 'slimer', name: 'The Slimer', speed: 4.6, terror: 20, weapon: 'Ectoplasm', crossover: 'Ghostbusters (fan-made)',
    lore: '',
    exec: { name: 'Slimed', desc: 'Swallows the survivor whole, then spits out what is left.' },
    ability2: { name: 'Ghost Phase', key: 'R', cooldown: 16, duration: 2.5, desc: 'Turn see-through and float straight through walls for 2.5s.' },
    ability: { name: 'Slime Spit', cooldown: 7, max: 4, desc: 'Spit a glob of ectoplasm at the survivor in front of you (up to 14m): a hit slimes them on the spot and leaves a puddle (up to 4). Survivors who are slimed are slowed by 30% and revealed to you for 3s.' },
    feature: { name: 'Ectoplasmic', desc: 'He floats: no footsteps and only a 20m terror radius. Press R for Ghost Phase: float through walls for 2.5s (16s cooldown).' },
    color: 0x7aff4a,
  },
  foreman: {
    id: 'foreman', name: 'The Foreman', speed: 4.5, terror: 34, weapon: 'Meat Hook', crossover: 'OFFAL',
    lore: '',
    exec: { name: 'Reassignment', desc: 'Hooks the survivor under the jaw, hoists them off their feet and drags them backward into the dark.' },
    ability: { name: 'Chain Hook', cooldown: 9, range: 18, desc: 'Hold to aim, release to fling your hook on its chain. Catch a survivor and they are injured and reeled back to you. Catch a wall and you are yanked across to it.' },
    ability2: { name: 'Lights Out', key: 'R', cooldown: 45, duration: 9, desc: 'Kill every light on the map for 9s: the fog closes in, you go silent, runners are revealed and one strike of your hook puts a survivor down.' },
    feature: { name: 'Hunts by Sound', desc: 'Survivors running within 22m of you give away their position with a noise ping, lights or no lights.' },
    color: 0xd8ccbc,
  },
  chucky: {
    id: 'chucky', name: 'Chucky', speed: 4.6, terror: 20, weapon: 'Kitchen Knife', crossover: "Child's Play (fan-made)", tpv: true,
    lore: '',
    exec: { name: 'Friends Till the End', desc: 'Leaps onto the survivor\'s chest and stabs, and stabs, and stabs.' },
    ability: { name: 'Pounce', cooldown: 5, min: 3, max: 10, coil: 0.8, desc: 'Hold to coil (at full speed), release to leap up to 10m: the longer you coil, the farther you fly. He sails over fences, pallets and other low obstacles. Landing on a survivor strikes them. Leaping into a wall stuns you.' },
    ability2: { name: "Chucky's Laugh", key: 'R', cooldown: 35, radius: 28, reveal: 5, desc: 'Laugh. Every survivor within 28m hears it and is revealed to you for 5s.' },
    feature: { name: 'Tiny Terror & Possession', desc: 'Doll-sized and hard to spot: a 20m terror radius and silent footsteps. Space to jump over windows, pallets and rocks. Possession (G, once every 10 minutes): take over a downed survivor in secret. They wander as an invisible ghost, your doll is left as a harmless decoy, and you can let go once you have downed and hooked someone. Soul Split (V, once, with one generator left): jump into a spare doll lying on the map; your old body keeps hunting as a bot that can down survivors but not hook them. Played in third person.' },
    color: 0xd83a22,
  },
  granny: {
    id: 'granny', name: 'Granny', speed: 4.7, terror: 32, weapon: 'Baseball Bat', crossover: 'Granny (fan-made)',
    lore: '',
    exec: { name: 'Bedtime Trap', desc: 'Forces the survivor to their knees, sets a bear trap in front of them, and shoves their face into it.' },
    shotgun: { name: 'Shotgun', cooldown: 2.2, raise: 0.3, range: 45, minDmg: 6, maxDmg: 36, near: 2.5, far: 22.5 },
    ability: { name: 'Bat Rush', cooldown: 8, minCharge: 0.25, maxCharge: 1.0, minDist: 3, maxDist: 8, speed: 13, turn: 1.9, palletBonus: 2, slamRadius: 2.6, slamGen: 0.1, wallStun: 0.9, desc: 'Hold to wind up the bat (slowed), release to charge: the longer you hold, the further she goes (3m, 8m at one second, and on), up to her power level (25m to start, 50m fully levelled). Steer the charge with the mouse. She crashes straight through windows and smashes dropped pallets (each one carries her 2m further), and strikes the first survivor in her way; a Heard survivor goes straight down. Fully wound up, the charge ends in a Ground Slam: everyone around her is struck and a nearby generator is damaged. Charging into a wall stuns her.' },
    ability2: { name: 'I Hear You', key: 'R', cooldown: 25, reveal: 6, heard: 15, desc: 'Stop and listen. Every survivor who is running, repairing, healing or unhooking anywhere on the map is revealed for 6s and Heard for 15s: her next hit on a Heard survivor puts them straight down.' },
    teleport: { name: 'Creep', key: 'G', cooldown: 25, time: 1.2, haste: 3, desc: 'Hold G: every window, pallet, generator and hook on the map is marked. Release to vanish and reappear at the one in your sights, with a short burst of speed.' },
    swap: { name: 'Body Swap', key: 'V', cooldown: 6, desc: 'Switch bodies with Spider Mom, any time: Granny appears where Spider Mom was, and Spider Mom where Granny stood. Hold V to look through Spider Mom\'s eyes first, release to swap.' },
    feature: { name: 'Sharp Ears & Spider Mom', desc: 'She hears everything: survivors who run within 22m of her are revealed, and a failed skill check is heard anywhere. Spider Mom crawls between the generators; anyone she finds repairing is shown to Granny and webbed (slowed for 3s).' },
    color: 0xd8d0c0,
  },
  // Granny x DBD 1.1: Grandpa takes his own shift, and Slendrina comes up from the cellar
  grandpa: {
    id: 'grandpa', name: 'Grandpa', speed: 4.55, terror: 30, weapon: 'Shotgun', crossover: 'Granny (fan-made)',
    lore: '',
    exec: { name: 'Last Round', desc: 'Pins the survivor to the floor with his boot and takes his time reloading.' },
    // survivors carry a second health bar against him (100): the farther the shot, the more it takes
    shotgun: { name: 'Shotgun', cooldown: 2.6, raise: 0.45, range: 45, minDmg: 26, maxDmg: 55, near: 2, far: 14, reveal: 4, stagger: 0.8, slow: 0.65, regen: 8, regenRate: 3 }, // (1.4.3: toned down)
    ability: { name: 'Shotgun', cooldown: 2.6, desc: 'Hold RMB to raise the shotgun (slowed), release to fire. Survivors carry a second health bar against him: two long shots put anyone down, three from mid range, four point-blank. The bar refills slowly after 8s without being shot. Every hit staggers them (slowed for a moment) and reveals them for 4s.' },
    ability2: { name: 'Bear Trap', key: 'R', cooldown: 6, max: 3, snare: 3, reveal: 4, seen: 6, desc: 'Set a bear trap where you stand (up to 3: setting a 4th removes the oldest). A survivor who steps in is injured, caught for 3s and revealed for 4s. Survivors spot a trap from 6m away.' },
    feature: { name: 'Old Soldier', desc: 'He takes his time, and he never misses twice: his shots hit hardest from far away, and his traps guard the generators he cannot watch.' },
    color: 0x8a7a5a,
  },
  slendrina: {
    id: 'slendrina', name: 'Slendrina', speed: 4.6, terror: 24, weapon: 'Claws', crossover: 'Granny (fan-made)', tpv: true, float: true,
    lore: '',
    exec: { name: 'Look at Me', desc: 'Lifts the survivor off the ground and makes them look into her eyes until there is nothing left.' },
    ability: { name: 'Haunt', cooldown: 10, range: 16, time: 0.5, desc: 'Hold RMB to choose a spot up to 16m away, through walls if you like; release to vanish and reappear there half a second later.' },
    ability2: { name: 'Cursed Gaze', key: 'R', cooldown: 30, duration: 8, range: 26, need: 1.2, slow: 0.8, desc: 'For 8s, every survivor who looks at her is Cursed: their vision darkens, they slow down by 20% and they are revealed. Look at her for more than a second and the curse is complete: her next hit puts them straight down.' },
    feature: { name: 'Ghost', desc: 'She floats: silent, with a 24m terror radius. Played over the shoulder.' },
    color: 0x9aa6a0,
  },
  angeline: {
    id: 'angeline', name: 'Angeline', speed: 4.6, terror: 30, weapon: 'Claws', crossover: 'Granny (fan-made)', tpv: true,
    lore: '',
    exec: { name: 'Hush Now', desc: 'Holds the survivor close, sings to them, and does not let go.' },
    ability: { name: 'Yellow Eyes', cooldown: 12, max: 4, range: 16, cone: 0.21, need: 0.5, reveal: 8, spotted: 15, slow: 0.6, desc: 'Hold RMB to shine the yellow light of her eyes ahead of her (up to 4s, 16m, blocked by walls; she moves slower). A survivor caught in it for half a second is Spotted: revealed for 8s, and her next hit puts them straight down for 15s.' },
    ability2: { name: 'Lullaby', key: 'R', cooldown: 30, radius: 30, time: 5, slow: 0.75, desc: 'She hums. Every survivor within 30m turns drowsy for 5s: they cannot run, they slow down, and their vision blurs.' },
    feature: { name: 'Slendrina\'s Mother', desc: 'She watches over the house: survivors she has Spotted show up to her on the whole map while it lasts.' },
    color: 0xd8c040,
  },
  // Granny x DBD 1.4.3: Nosferatu, out of the forest where Slendrina was buried
  nosferatu: {
    id: 'nosferatu', name: 'Nosferatu', speed: 4.6, terror: 28, weapon: 'Claws', crossover: 'Slendrina: The Forest (fan-made)', tpv: true,
    lore: '',
    exec: { name: 'The Last Feed', desc: 'Pulls the survivor up by the collar, tips their head aside, and drinks.' },
    ability: { name: 'Night Leap', cooldown: 8, min: 3, max: 11, coil: 0.9, desc: 'Hold RMB to crouch (you still move), release to leap at your prey: the longer you crouch, the farther you fly (3m, up to 11m). He sails over pallets, fences and other low things. Landing on a survivor strikes them. Leaping into a wall stuns you.' },
    ability2: { name: 'Nightfall', key: 'R', cooldown: 40, duration: 8, haste: 0.08, desc: 'For 8s the night swallows the map: the fog closes in on the survivors, they lose sight of each other, he goes silent (no terror radius) and moves 8% faster.' },
    feature: { name: 'Blood Scent', scent: 26, feed: 3, feedHaste: 0.1, desc: 'He smells blood: injured survivors within 26m of him are revealed. Every hit feeds him: +10% speed for 3s.' },
    color: 0x8a9aa8,
  },
  // Season 2 (from 1 Dec 2026): Slendrina's Father
  father: {
    id: 'father', name: "Slendrina's Father", speed: 4.5, terror: 26, weapon: 'Long Fingers', crossover: 'Slendrina (fan-made)', tpv: true, from: Date.UTC(2026, 11, 1),
    lore: '',
    exec: { name: 'Into the Trees', desc: 'Lifts the survivor off their feet with his tendrils and holds them up to where his face should be.' },
    ability: { name: 'Tendril Lash', cooldown: 7, wind: 0.45, range: 8, width: 0.8, slow: 0.7, desc: 'Hold RMB: black tendrils grow out of his back (he slows down). Release after half a second to lash them 8m ahead: the first survivor in the way is hit. Walls stop them.' },
    ability2: { name: 'Faceless Step', key: 'R', cooldown: 28, range: 36, cone: 0.42, delay: 1.0, behind: 3.2, desc: "Look at a survivor up to 36m away and press R: he fades out, and a second later he is standing right behind them." },
    feature: { name: 'Static', radius: 16, need: 2.5, reveal: 4, desc: 'Survivors who look at him from within 16m get static on their screens. Look for 2.5s and you are revealed for 4s.' },
    color: 0x2a2a34,
  },
  bateman: {
    id: 'bateman', name: 'Patrick Bateman', speed: 4.7, terror: 28, weapon: 'Axe', crossover: 'American Psycho (fan-made)',
    lore: '',
    exec: { name: 'Hip to Be Square', desc: 'Puts on his raincoat, lectures the survivor about Huey Lewis, then swings the axe.' },
    ability: { name: 'Chainsaw Toss', cooldown: 2.5, aim: 0.35, range: 24, back: 8, desc: 'Hold to aim (slowed), release to hurl your chainsaw. A hit puts a survivor straight down. Walk over it to pick it up, or it flies back to your hand after 8s.' },
    ability2: { name: 'Business Card', key: 'R', cooldown: 18, range: 16, desc: 'Show your card. Survivors within 16m in front of you are intimidated: revealed and slowed by 20% for 5s.' },
    feature: { name: 'Morning Routine', desc: 'After every hit, a 4s burst of +12% speed. Survivors he has intimidated leave him a trail: they stay revealed while they run.' },
    color: 0xc01a1a,
  },
};

export const SURVIVORS = {
  mara:  { id: 'mara',  name: 'Mara Voss',   skin: 0xe2b896, hair: 0x2b1a12, shirt: 0x8a2f2a, pants: 0x2c3442, hairStyle: 'long' },
  eli:   { id: 'eli',   name: 'Eli Okafor',  skin: 0x7a4e32, hair: 0x111111, shirt: 0x3c5e3a, pants: 0x3a3226, hairStyle: 'short' },
  june:  { id: 'june',  name: 'June Harlow', skin: 0xf1cfb4, hair: 0xc99b4a, shirt: 0x3a5f8a, pants: 0x222831, hairStyle: 'bun' },
  tomas: { id: 'tomas', name: 'Tomás Reyes', skin: 0xc08a5e, hair: 0x2a1d14, shirt: 0x6b5a3a, pants: 0x1f2a24, hairStyle: 'cap' },
  // Ghostbusters fan-made crossover
  raghuvir: { id: 'raghuvir', name: 'Raghuvir', skin: 0xb08058, hair: 0x0e0a08, shirt: 0xb8a878, pants: 0xb0a070, hairStyle: 'short', big: true, gb: true },
  abeer: { id: 'abeer', name: 'Abeer', skin: 0xa87650, hair: 0x120c08, shirt: 0xb8a878, pants: 0xb0a070, hairStyle: 'short', gb: true },
  // Marvel fan-made crossover (model: "Spiderman_topy" by sabra, sketchfab.com/sabrayf, CC BY 4.0)
  spiderman: { id: 'spiderman', name: 'Spider-Man', skin: 0x8a1418, hair: 0x8a1418, shirt: 0x9a1a1e, pants: 0x1a2040, hairStyle: 'short', fan: true,
    // limited: 500,000 Embers, in the Store until the end of 7 Nov 2026 (UTC), then gone for good
    limited: { price: 500000, until: Date.UTC(2026, 10, 8, 0, 0) }, hookEscapes: 5, hookChance: 0.3,
    swing: { name: 'Web Swing', range: 18, cooldown: 15, perch: 5, desc: 'Aim at a wall, tree or object within 18m and press F to swing to it (15s cooldown). Look up as you fire to land on top of it and stay up there for 5s, out of the killer\'s reach.' },
    web: { name: 'Web Shooters', shots: 4, range: 20, slow: 0.45, time: 4, carryTime: 2.5, cd: 0.6, desc: 'Press R to fire a web where you aim (4 shots, 20m). A webbed killer is slowed by 55% for 4s; a killer carrying someone is forced to drop them.' } },
};

export const SURV_PERKS = {
  steady:   { name: 'Steady Hands', icon: '✋', desc: 'Calibration checks have a 40% larger success zone. Perfect checks grant +2% extra progress.' },
  medic:    { name: 'Field Medic',  icon: '✚', desc: 'Heal others 30% faster. You can heal yourself (hold E with no target) at 50% speed.' },
  hushed:   { name: 'Hushed',       icon: '☾', desc: 'Your footsteps and pained breathing are silent. Crouch speed +25%.' },
  sixth:    { name: 'Sixth Sense',  icon: '◉', desc: 'Every 25 seconds the killer\'s aura is revealed to you for 4 seconds.' },
  shared:   { name: 'Shared Labor', icon: '⚙', desc: '+15% repair speed for each other survivor working on the same generator.' },
  lockpick: { name: 'Quick Release', icon: '⚿', desc: 'Unhook survivors twice as fast. Open exit gates 30% faster.' },
  lastwind: { name: 'Last Wind',    icon: '➶', desc: 'When unhooked or picked up from the ground, gain +40% speed for 5 seconds.' },
  acrobat:  { name: 'Acrobat',      icon: '⤴', desc: 'Vault windows and barricades 30% faster.' },
  resolve:  { name: 'Resolve',      icon: '♥', desc: 'Struggle free from the killer 40% faster. Bleed out 50% slower and crawl 30% faster.' },
  fleet:    { name: 'Fleet Foot',   icon: '»', desc: 'While injured, run 7% faster. Your post-hit speed burst lasts 50% longer.' },
  // character-exclusive perks: only that survivor can equip them
  triage:      { name: 'Triage',      only: 'mara',     desc: 'Help a dying survivor back up twice as fast.' },
  overclock:   { name: 'Overclock',   only: 'eli',      desc: 'When a generator you are repairing is finished, the nearest unfinished generator jumps ahead by 10%.' },
  exposure:    { name: 'Exposure',    only: 'june',     desc: 'Blinding the killer with your flashlight reveals the killer\'s aura to every survivor for 6 seconds.' },
  pathfinder:  { name: 'Pathfinder',  only: 'tomas',    desc: 'You always see the exit gates\' auras, and open them 40% faster.' },
  exorcist:    { name: 'Exorcist',    only: 'abeer',    desc: 'You cannot be possessed. A survivor body Chucky has possessed shows up to you in purple within 20m.' },
};

export const KILLER_PERKS = {
  scent:      { name: 'Scent of Fear', icon: '☠', desc: 'Injured survivors within 24m have their auras revealed to you.' },
  static:     { name: 'Static Sense',  icon: 'ϟ', desc: 'Survivors repairing a generator are revealed to you.' },
  overload:   { name: 'Overload',      icon: '✸', desc: 'Kicking a generator instantly removes 8% progress, and it regresses 50% faster.' },
  relentless: { name: 'Relentless',    icon: '⟳', desc: 'Recovery after a successful strike is 35% shorter.' },
  dread:      { name: 'Dread',         icon: '♒', desc: 'Terror radius +8m. Survivors inside your terror radius repair 10% slower.' },
  brute:      { name: 'Brute',         icon: '⚒', desc: 'Break barricades and kick generators 35% faster.' },
  // 1.6.0 (the owner's idea): Grandpa only
  sawedoff:   { name: 'Sawed-Off',     icon: '⚔', only: 'grandpa', desc: 'When every generator is done, Grandpa saws his shotgun short (2s). Lighter, he moves 6% faster, and he fires two quick shots before reloading. Range drops to 12m, and the closer he is, the more it hurts.' },
  rust:       { name: 'Rusted Hooks',  icon: '⛓', desc: 'Hook timers run 20% faster and unhooking a survivor takes twice as long.' },
  sentry:     { name: 'Sentry',        icon: '◎', desc: 'When a generator is completed, the survivors who finished it are revealed for 6 seconds.' },
  fury:       { name: 'Endgame Fury',  icon: '♨', desc: 'Once the exit gates are powered, gain +8% movement speed.' },
  irongrip:   { name: 'Iron Grip',     icon: '✠', desc: 'Survivors you carry struggle free 30% slower.' },
  stalker:    { name: 'Stalker',       icon: '◐', desc: 'Terror radius -14m. Your lunge reaches 20% farther.' },
  stunless:   { name: 'Stunless',      icon: '➤', desc: 'Your dash and pounce powers (Bat Rush, Rampage, Pounce) are never stopped or stunned by walls or objects: you slide off them and keep going. Traps still stop you.' },
  extreme:    { name: 'Extreme Mode',  icon: '∞', only: 'granny', desc: 'Granny only. Once the exit gates are powered, Bat Rush has no limit: hold as long as you like and she keeps going.' },
};

// perk prices in Embers (perks not listed are free); exclusive perks cost 2,500
export const PERK_PRICES = {
  medic: 1500, hushed: 1500, sixth: 2000, lockpick: 1500, acrobat: 1500, resolve: 2000, fleet: 2000,
  triage: 2500, overclock: 2500, exposure: 2500, pathfinder: 2500, containment: 2500, exorcist: 2500,
  static: 1500, dread: 1500, brute: 1500, rust: 2000, sentry: 2000, fury: 1500, irongrip: 2000, stalker: 2500, stunless: 6000, extreme: 500000,
};
export const PERK_SLOTS = 4;
// ---------------- Sidekicks (1.4: killers only) ----------------
// The Child of Slendrina crawls after its killer. A survivor who comes into its sight close by makes it shriek:
// they are revealed to every killer for a few seconds. Bought once in the Store, equipped in the killer Loadout.
export const SIDEKICKS = {
  child: { id: 'child', name: 'The Child of Slendrina', role: 'killer', price: 20000, range: 11, reveal: 4, cooldown: 14, speed: 5.2,
    desc: "Slendrina's baby crawls after you on all fours. When a survivor comes within 11m of it and it can see them, it shrieks: they are revealed to you for 4s (14s before it shrieks at the same survivor again)." },
  // 1.6.0 (community idea): a survivor sidekick
  crow: { id: 'crow', name: 'Tamed Crow', role: 'survivor', price: 15000, range: 45, reveal: 5, every: [50, 80], flight: 3.4,
    desc: 'A tame crow rides on your shoulder. Every minute or so, when a killer is within 45m, it flies up high, caws, and shows you where the killer is for 5s (an outline through walls).' },
};
// ---------------- Character levels and stats (1.4) ----------------
// Every character has its own level, earned with match XP (or trained with Embers). Each level past 1 gives a stat
// point; points go into the stats below (10 each at most), and can be taken back out for free.
export const CHAR_LEVEL = { max: 41, xp: lvl => 350 + lvl * 50, train: lvl => 400 + lvl * 100 };
export const STATS = {
  survivor: [
    { id: 'spd', name: 'Agility', short: 'speed', per: 0.008, max: 10, unit: '% movement speed' },
    { id: 'rep', name: 'Mechanic', short: 'repair', per: 0.025, max: 10, unit: '% repair and exit gate speed' },
    { id: 'heal', name: 'Medic', short: 'healing', per: 0.03, max: 10, unit: '% healing speed' },
    { id: 'grit', name: 'Grit', short: 'struggle', per: 0.05, max: 10, unit: '% struggle and unhook speed' },
  ],
  killer: [
    { id: 'spd', name: 'Stalker', short: 'speed', per: 0.006, max: 10, unit: '% movement speed' },
    { id: 'cd', name: 'Focus', short: 'recharge', per: 0.025, max: 10, unit: '% faster power recharge' },
    { id: 'brut', name: 'Brutality', short: 'actions', per: 0.04, max: 10, unit: '% breaking, kicking, picking up and hooking speed' },
    { id: 'reach', name: 'Reach', short: 'lunge', per: 0.015, max: 10, unit: '% lunge distance' },
  ],
};
// a character's stats as sent into a match: whole numbers, each 0..max, and no more points than the top level gives
export function cleanStats(role, st) {
  const out = {}; let left = CHAR_LEVEL.max - 1;
  for (const d of STATS[role] || []) { const v = Math.max(0, Math.min(d.max, Math.floor(+((st || {})[d.id]) || 0), left)); if (v) out[d.id] = v; left -= v; }
  return out;
}
// the bonus a stat gives (0 = none), e.g. statK(p, 'spd') = 0.048 for 6 points of Agility
export const statK = (p, id) => { const v = p && p.stats && p.stats[id]; if (!v) return 0; const d = (STATS[p.role] || []).find(x => x.id === id); return d ? v * d.per : 0; };
export const DEFAULT_SURV_PERKS = ['steady', 'shared', 'lastwind'];
export const DEFAULT_KILLER_PERKS = ['scent', 'overload', 'relentless'];

export const BOT_NAMES = ['Ash', 'Rook', 'Wren', 'Sable', 'Kit', 'Moss', 'Vale', 'Quill', 'Hollis', 'Briar', 'Fen', 'Lark'];

export const DIFFICULTY = {
  easy:   { react: 0.9, skill: 0.75, great: 0.05, aim: 0.3, killerSpeed: 0.84, sight: 18, reach: 2.1 },
  normal: { react: 0.55, skill: 0.9, great: 0.15, aim: 0.42, killerSpeed: 0.87, sight: 22, reach: 2.2 },
  hard:   { react: 0.25, skill: 0.96, great: 0.3, aim: 0.92, killerSpeed: 1.0, sight: 38, reach: 2.9 },
};

// ---------------- Lore (shown on the Loadout screen and in the Store) ----------------
export const LORE = {};


// ---------------- Store: skins (bought with embers) ----------------
// ---------- codes (back in 1.4.4, from 1.3.2): secret Discord codes and gift codes ----------
// secret codes: only their salted SHA-256 (codes.js); each one unlocks Granny's legendary Freddy Fazbear outfit
// 1.6.0: 10 one-off codes from the developer, each worth 100,000 Embers once per device (only their salted SHA-256 is here)
export const EMBER_CODES = ["038a8676805ed8ac986ba2b4c5592464e19151c63dc06b6810117c41072ec2cb", "a193d9e8d87f5ab55873f3a2f6d3f4f4901a9e3d566e96a9c649fec3d7a923a6", "b9ef66c4bd6c22c726847d443a4cc3fba84ce4f596a0385102dd8985e551a654", "6f1a1991e5c3c60e10cc46b2cb44100fd920c402ba3aa3701949ece579385d88", "cabb0f441362431f000d3bb899e03b3c8fbd4d8f9ce2b103a5d5d58a2574d7dd", "70820ff02c1ea8f25adedda3d7c145de5495660f4fcb654494cfaa5f46ae6cbe", "aecd7ec364a733a12061c950709bef4473e3f49c75ef3bee8676f2e31c2f18a3", "adcb044260cc459ecd2b91a3b687bb4e3dce1ff3542f0f205428dd417b43004f", "2a7ebd1ed110b104ac01e0aa5ac1783a9cf86e279655b06ec47c431b820839dd", "1aac2b4b9e52874e33b2fd2594180562fffa3bfd479cefd774e08fef4cb957ff"];
export const EMBER_CODE_AMOUNT = 100000;
export const SECRET_CODES = ["a6fb993d580ca12455d500af871be912e902f2ed21e22e270ca4c5833b09439d", "acf3b8fe9a31f8d8625419ab93a1681e3811330d23e013bcf2965c2ec657aaae", "52517749c1e9d61e4b1c580b718f8e9082446bd4d0bce3755cbc6918d6c755dc", "bd5977e481fdafa95fc238758c7ac53c030a5d241a3cb27b1d42d2aa01d5adcd", "11eea88346def0fb7e43a7b450776842f99f3307859d9b6282a31961bae1dc25", "56f719f05edae38085c1073e6b2c3de395ae0107b3644f984d83a9d5f8a2190f", "7bff9130dc1416c1a7d925add43aa660daf01a1dc2f1a0d839ef6d796523cc0a", "aa0ec1e4854f2e5df076d40da49aa8e735aa7c8ad61e99201a792271145282b4", "617dde538cb62f8050b88286870607fc05f40b6be75e3998f9f1f0095a1a8849", "445358acb7fba3b30c076874c6e309a63be51647781d474abc3316376d947ee7", "b422536f057a520729203aa31128e6a78d3cd62c8258f2267cc31c0686c141db", "b2c65ffeb832829c42dacf582ed7c15e8526fb2af9ff310a150f1ce59915b959", "55e0d1e5baffd221b327e1fcf76a521e218a15a0610b9317fd852bde2c11fa0d", "63751f075d256b2cdfa8ea6fb5821c2a507ae24bf76d090534f96bee0982457b", "cc64168a446158502162fa0a8c55bcaf894fb6ec6c016e524cad7124c0ac1e77", "c2f9d481168e1cb94d0be79272d09e2ecd61c757ce9cf0663069fc3b544ad9b2", "c15944ed8fa51cf8cd24a189201f2184adb09ba7990158154c01a30d2c9a8694", "29d3b7c0c43c6755454905d38e29dff01127ceb0fb915f30f7626716628a1732", "aef3b7e2d9e60fefa62ab70e3056a01615646157b07f6763b43daaa3956a4789", "c7fb3974ca0d19346cd5a9466bf4999333729c785f21e8b7eade5f1a11b855b1"]; // 1.7.0: 10 more Freddy codes
// gift codes carry a character and an outfit by position in these lists: 1.3.x's order first (codes made in 1.3.2 / 1.3.3
// still work), new outfits only ever appended
export const GIFT_CHARS = ['mara', 'eli', 'june', 'tomas', 'granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father'];
export const GIFT_SKINS = {
  mara: ['default', 'nightshift', 'crimson', 'medic'], eli: ['default', 'overalls', 'hazard', 'midnight'], june: ['default', 'autumn', 'ghost', 'reporter'], tomas: ['default', 'camo', 'firewatch', 'searchlight'],
  granny: ['default', 'bloodbath', 'ghost', 'freddy'], grandpa: ['default', 'bloodbath', 'sigma'], slendrina: ['default', 'pale'], angeline: ['default', 'pale'], nosferatu: ['default', 'plague', 'blood'], father: ['default', 'static'],
};
export const SKINS = {
  mara: [
    { id: 'default', name: 'Field Jacket', price: 0 },
    { id: 'nightshift', name: 'Night Shift', price: 1500, shirt: 0x2a2e38, pants: 0x15171c, hair: 0x0e0b0a, desc: 'All black, made for not being seen.', fx: [['cap', { color: 0x1a1e26 }], 'headlamp', ['scarf', { color: 0x4a1a1a }]] },
    { id: 'crimson', name: 'Crimson', price: 2500, shirt: 0x6a0d10, pants: 0x222222, desc: 'Blood-red jacket. Not all of the red is dye.', fx: [['hood', { color: 0x6a0a0c }], ['cloak', { color: 0x6a0a0c, flare: 1.8 }], 'blood'] },
    { id: 'medic', name: 'Trauma Medic', price: 4000, shirt: 0xd8d4c8, pants: 0x2a3a4a, desc: 'Hospital whites. They won\'t stay white.', fx: [['gasmask', { color: 0x2a2e2a }], ['armor', { color: 0x3a4a3a, patch: 0xd02020 }], ['backpack', { color: 0xd8d4c8, cross: true }]] },
  ],
  eli: [
    { id: 'default', name: 'Denim Jacket', price: 0 },
    { id: 'overalls', name: 'Grease Monkey', price: 1500, shirt: 0x2f4a6a, pants: 0x2f4a6a, desc: 'Work blues and a belt full of tools.', fx: [['beanie', { color: 0x8a2a1a }], ['goggles', { color: 0x3a8a9a }], 'toolbelt'] },
    { id: 'hazard', name: 'Hazard Crew', price: 2500, pat: 2, shirt: 0x3a3a3a, pants: 0x2a2a2a, desc: 'Dark work clothes with reflective tape.', fx: [['hardhat', { color: 0xe0b020, lamp: true }], ['respirator', { filter: 0xd06020 }], ['hivis', { color: 0xf0a020 }]] },
    { id: 'midnight', name: 'Midnight Run', price: 4000, shirt: 0x14141c, pants: 0x14141c, desc: 'Black from head to toe. Hard to spot, easy to lose.', fx: [['hood', { color: 0x14141c }], ['hockey', { color: 0xe8e4d8, chevron: 0xc01a1a }], ['eyes', { color: 0x6affff }]] },
  ],
  june: [
    { id: 'default', name: 'Green Tee', price: 0 },
    { id: 'autumn', name: 'Autumn Coat', price: 1500, shirt: 0x8a4a20, pants: 0x2a2018, desc: 'Rust and brown, the colours of the woods in October.', fx: [['coat', { color: 0x6a3a1a }], ['beanie', { color: 0xa06030 }], 'camera'] },
    { id: 'ghost', name: 'Ghost Story', price: 2500, shirt: 0xdedad2, pants: 0x3a3a40, hair: 0xe8e0c8, desc: 'She went into the lake to get the photo. Something came back out.', fx: [['ghost', { color: 0xa8d8ff, op: 0.55 }], ['veil', { color: 0xdfe8ff, op: 0.4, len: 7, wide: 2.4 }], ['eyes', { color: 0x9ae0ff }]] },
    { id: 'reporter', name: 'Field Reporter', price: 4000, shirt: 0x4a5a3a, pants: 0x1c1c18, desc: 'Olive and black. She came for the story.', fx: [['armor', { color: 0x3a4a6a, patch: 0xe8e8e8 }], 'headlamp', 'camera', ['backpack', { color: 0x3a3a2a, radio: true }]] },
  ],
  tomas: [
    { id: 'default', name: 'Wool Jacket', price: 0 },
    { id: 'camo', name: 'Woodland Camo', price: 1500, pat: 1, shirt: 0x3a4a2a, pants: 0x2a3020, desc: 'Woodland camouflage, top to bottom.', fx: [['boonie', { color: 0x4a5236 }], ['moss', { color: 0x4a5a2a, glow: 0x000000 }], ['backpack', { color: 0x3a4228 }]] },
    { id: 'firewatch', name: 'Firewatch', price: 2500, shirt: 0xb04020, pants: 0x2a2018, desc: 'Fire-crew red. First in, last out.', fx: [['hardhat', { color: 0xb02010 }], ['goggles', { color: 0xd08020, down: true }], 'axe', ['scarf', { color: 0xd8c8a0 }]] },
    { id: 'searchlight', name: 'Search & Rescue', price: 4000, pat: 2, shirt: 0xd86a10, pants: 0x1a1a22, desc: 'Rescue orange with reflective tape.', fx: [['hardhat', { color: 0xf0f0f0, lamp: true }], ['hivis', { color: 0xe8e020 }], ['backpack', { color: 0xc04010, radio: true }]] },
  ],
  raghuvir: [
    { id: 'default', name: 'Ghostbuster', price: 0, desc: 'Khaki flight suit, proton pack, name tag. Who you gonna call?', fx: [['face', { kind: 'r', skin: 0xb08058 }], 'fringehair', 'specs', ['protonpack', {}], ['nametag', {}], ['wand', {}]] },
    { id: 'street', name: 'Beige Puffer', price: 1500, shirt: 0xb8a48a, pants: 0x1a1a1e, desc: 'Off duty: beige puffer jacket with a black hood and sleeves.', fx: [['face', { kind: 'r', skin: 0xb08058 }], 'fringehair', 'specs', ['puffer', { color: 0xb8a48a }]] },
    { id: 'realism', name: 'Realism', price: 6000, glb: 'ray', desc: 'A fully realistic Ghostbuster: worn khaki flight suit, straps, name patch and a heavy proton pack. (Model: "Ghostbusters - Dr. Ray Stantz" by spinningblade, CC BY 4.0.)' },
    { id: 'slimed', name: 'Slimed', price: 3500, desc: 'He got slimed. It glows.', fx: [['face', { kind: 'r', skin: 0xb08058 }], 'fringehair', 'specs', ['protonpack', {}], ['wand', {}], ['tint', { color: 0x8aff6a, k: 0.35, e: 0x2a8a1a, ei: 0.5 }]] },
  ],
  spiderman: [
    { id: 'default', name: 'Classic Suit', price: 0, glb: 'spiderman', desc: 'Red and blue, raised webbing, silver lenses. Your friendly neighbourhood Spider-Man. (Model: "Spiderman_topy" by sabra, CC BY 4.0.)' },
  ],
  abeer: [
    { id: 'default', name: 'Ghostbuster', price: 0, desc: 'Khaki flight suit, proton pack, name tag. Ready to bust.', fx: [['face', { kind: 'a', skin: 0xa87650 }], 'mophair', ['protonpack', {}], ['nametag', {}], ['wand', {}]] },
    { id: 'street', name: 'Navy Jacket', price: 1500, shirt: 0x161c30, pants: 0x1a1c22, desc: 'Off duty: navy hooded jacket with a red stripe.', fx: [['face', { kind: 'a', skin: 0xa87650 }], 'mophair', ['stripe', { color: 0xc01e1e }]] },
    { id: 'slimed', name: 'Slimed', price: 3500, desc: 'Covered in ectoplasm, faintly glowing.', fx: [['face', { kind: 'a', skin: 0xa87650 }], 'mophair', ['protonpack', {}], ['wand', {}], ['tint', { color: 0x8aff6a, k: 0.35, e: 0x2a8a1a, ei: 0.5 }]] },
  ],
  butcher: [
    { id: 'default', name: 'Slaughterhouse', price: 0 },
    { id: 'freshcut', name: 'Fresh Cut', price: 2000, apron: 0xd8d0c8, desc: 'Clean whites, a hairnet and a polished cleaver. For about a minute.', fx: [['coat', { color: 0xe8e4dc }], 'hairnet', ['cleaver', { blood: true }], 'blood'] },
    { id: 'hogmask', name: 'Hog Mask', price: 3500, apron: 0x6a4a3a, desc: 'A real pig\'s head, stitched shut, and a belt of meat hooks.', fx: ['pighead', 'hooks', ['chains', { color: 0x5a5a58 }]] },
    { id: 'pale', name: 'Pale Rider', price: 6000, skin: 0x9aa0a4, mask: 0x3a3a3a, apron: 0x1a1a1a, desc: 'Skull, horns, a tattered black cloak and a scythe. Cold blue eyes.', fx: [['skull', { color: 0xd8d0c0 }], ['horns', { color: 0x141210 }], ['cloak', { color: 0x0a0a0c, tatter: true, flare: 2.4 }], ['eyes', { color: 0x6ac8ff }], ['scythe', { glow: 0x2a6aff }]], scale: 1.06 },
  ],
  wisp: [
    { id: 'default', name: 'Drowned Bride', price: 0 },
    { id: 'mourning', name: 'Mourning Veil', price: 2000, dress: 0x16161a, eye: 0xff4030, desc: 'A black veil to the floor and a crown of burning candles.', fx: [['veil', { color: 0x08080a, op: 0.85, len: 10, wide: 3.4 }], ['candles', { color: 0xffa040 }], ['claws', { both: true }]] },
    { id: 'lakemoss', name: 'Lake Moss', price: 3500, dress: 0x4a6a4a, eye: 0xb0ff60, desc: 'Weed and algae from the lake bed, glowing faintly green.', fx: [['tint', { color: 0x4a7a4a, k: 0.45, e: 0x0a3a14, ei: 0.6 }], ['moss', { color: 0x3a6a2a, glow: 0x1a5a14 }], ['eyes', { color: 0xb0ff60 }]] },
    { id: 'bloodmoon', name: 'Blood Moon', price: 6000, dress: 0x6a0a0a, eye: 0xffd040, desc: 'A crimson moon rises behind her. Long black claws.', fx: [['halo', { color: 0xff2a10 }], ['claws', { both: true, color: 0x0a0202 }], 'blood', ['eyes', { color: 0xffd040 }]] },
  ],
  harrower: [
    { id: 'default', name: 'Bone Hunter', price: 0 },
    { id: 'charred', name: 'Charred', price: 2000, bone: 0x2a2420, eye: 0xff8a20, desc: 'Burnt to the bone. Embers still glow through the cracks.', fx: [['embers', { color: 0xff5a10 }], ['eyes', { color: 0xff8a20 }]] },
    { id: 'winter', name: 'Winter Pelt', price: 3500, fur: 0xd8d4cc, bone: 0xeeeae0, eye: 0x60c0ff, desc: 'Frozen solid, crowned with antlers of clear ice, shoulders spiked with frost.', fx: ['frost', ['antlers', { ice: true, size: 1.6 }], ['spikes', { color: 0xbfe8ff }], ['eyes', { color: 0x60c0ff }]] },
    { id: 'gilded', name: 'Gilded Trophy', price: 6000, bone: 0xc8a050, fur: 0x1a1210, eye: 0xffe080, desc: 'Gold bones, a gold crown, gold chains and a gold spear.', fx: [['metal', { match: 0xc8a050 }], ['crown', { color: 0xd8b040, gem: 0xff2020 }], ['chains', { color: 0xd8b040, cross: true }], ['spear', { color: 0xd8b040 }]] },
  ],
  lamplighter: [
    { id: 'default', name: 'Lamplighter', price: 0 },
    { id: 'ember', name: 'Ember Lamp', price: 2000, lamp: 0xff8a3a, desc: 'His coat smoulders. A second lantern burns in his other hand.', fx: [['embers', { color: 0xff7a20 }], ['lamp', { color: 0xff8a3a }]] },
    { id: 'bloodlamp', name: 'Blood Lamp', price: 3500, lamp: 0xff2a2a, coat: 0x2a0a0a, desc: 'A skull for a face, a blood-red cloak and lamps that bleed light.', fx: [['skull', { color: 0xe0d0c0 }], ['cloak', { color: 0x5a0808, flare: 2.0 }], ['lamp', { color: 0xff2020 }], ['eyes', { color: 0xff2a2a }]] },
    { id: 'spectral', name: 'Spectral', price: 6000, lamp: 0x8ad0ff, coat: 0x1a2030, desc: 'Half here, half somewhere else: a translucent, glowing shade.', fx: [['ghost', { color: 0x8ad0ff, op: 0.45 }], ['halo', { color: 0x6ac8ff }], ['eyes', { color: 0x9ae0ff }]] },
  ],
  slimer: [
    { id: 'default', name: 'Kitchen Raider', price: 0 },
    { id: 'ectoblue', name: 'Ecto Blue', price: 2500, desc: 'A rarer, colder spirit: icy blue ectoplasm.', fx: [['tint', { color: 0x4aa8ff, k: 0.7, e: 0x0a3a8a, ei: 0.8 }]], tintGlb: { color: 0x9ad0ff, k: 1, emissive: 0x1a5aff, ei: 0.55 } },
    { id: 'golden', name: 'Golden Glutton', price: 5000, desc: 'He ate the hotel safe. Solid gold, still hungry.', fx: [['tint', { color: 0xe8c040, k: 0.75, e: 0x5a3a00, ei: 0.5 }], ['crown', { color: 0xd8b040, gem: 0x40ff40 }]], tintGlb: { color: 0xffe080, k: 1, emissive: 0x8a5a00, ei: 0.6 } },
  ],
  chucky: [
    { id: 'default', name: 'Good Guy', price: 0, desc: 'Denim overalls, striped shirt, red hair and a kitchen knife. Hi, I\'m Chucky. Wanna play?' },
    { id: 'charred', name: 'Burnt Out', price: 2500, tint: 0x141210, tintK: 0.88, glow: 0x6a1400, glowK: 0.12, desc: 'Pulled from the toy factory fire. Charred black and still smouldering.' },
    { id: 'voodoo', name: 'Voodoo', price: 4500, tint: 0x7aff8a, tintK: 0.3, glow: 0x0a6a1a, glowK: 0.7, desc: 'Ade due Damballa. A sickly green glow from the inside.' },
    { id: 'slappy', name: 'Slappy', price: 6000, slappy: true, desc: 'The ventriloquist\'s dummy who talks back. His own body, his own stiff, puppet-like moves, and an iron-banded wooden mallet instead of the knife. (Model: "slappy_animations" by Howard the Lipscomb, CC BY 4.0.)' },
  ],
  granny: [
    { id: 'default', name: 'House Dress', price: 0, desc: 'Her grey nightgown, her bloody bat, and the stare. You know the one.' },
    { id: 'bloodbath', name: 'Spring Cleaning', price: 3000, tint: 0x8a1010, tintK: 0.35, desc: 'She has been busy. Most of the red is not hers.' },
    { id: 'ghost', name: 'Pale Visitor', price: 4500, tint: 0xd8e4f0, tintK: 0.5, glow: 0x6a8aa8, glowK: 0.35, desc: 'Drained of colour, glowing faintly, like something that stayed in the house long after it should have left.' },
    // 1.4.4: outfits with their own models (loaded only when worn)
    { id: 'freddy', name: 'Freddy Fazbear', price: 9000, secret: true, glb: 'freddy', desc: 'Legendary. The pizzeria\'s star performer, still running after closing time, with her bat in his paw. Unlocked with a secret code. (Model: "FNaF 1 Freddy Fazbear Rigged" by ShadowSupreme, Sketchfab.)' },
    { id: 'longnight', name: 'The Long Night', price: -1, pass: true, tint: 0x3a2a5a, tintK: 0.45, glow: 0x7a40c0, glowK: 0.3, desc: 'Season Pass reward (tier 30). Dressed for a night that never ends.' },
  ],
  grandpa: [
    { id: 'default', name: 'Night Watch', price: 0, grandpa: true, desc: 'Braces, a dirty vest, his old shotgun and a bad mood.' },
    { id: 'bloodbath', name: 'Hunting Season', price: 0, grandpa: true, tint: 0x8a1010, tintK: 0.3, desc: 'Back from a long night in the woods. Not all of it is deer.' },
    { id: 'sigma', name: 'Sigma Grandpa', price: 5000, grandpa: true, thug: true, glb: 'grandpa_thug', desc: 'Shades on, no fear, no mercy. He never once smiled in a photo.' },
  ],
  slendrina: [
    { id: 'default', name: 'The Cellar', price: 0, desc: 'Her torn white dress, her long black hair, and those eyes.' },
    { id: 'pale', name: 'Pale Lady', price: 0, tint: 0xd8e4f0, tintK: 0.45, glow: 0x6a8aa8, glowK: 0.3, desc: 'Even paler, glowing faintly in the dark.' },
    { id: 'snow', name: "Daddy's Girl", price: -1, pass: true, tint: 0xe8f0ff, tintK: 0.45, glow: 0x9ac0ff, glowK: 0.4, desc: 'Season 2 Pass reward (tier 15). Snow in her hair, and her father\'s cold.' },
  ],
  angeline: [
    { id: 'default', name: 'Mother', price: 0, desc: 'Her black dress, her long hair, and the yellow light in her eyes.' },
    { id: 'pale', name: 'Ghost Mother', price: 0, tint: 0xd8e4f0, tintK: 0.4, glow: 0x8a9a6a, glowK: 0.25, desc: 'Faded, glowing faintly, like the photo on the cellar wall.' },
    { id: 'gilded', name: 'Gilded Mother', price: -1, pass: true, tint: 0xd8b050, tintK: 0.35, glow: 0xffc030, glowK: 0.3, desc: 'Season Pass reward (tier 15). The yellow light got into everything.' },
  ],
  father: [
    { id: 'default', name: 'The Tall Man', price: 0, desc: 'Black suit, white shirt, black tie. No face.' },
    { id: 'static', name: 'Static', price: 3500, tint: 0xb8bcc8, tintK: 0.4, glow: 0x6a7080, glowK: 0.25, desc: 'Grey as an old television left on all night.' },
    { id: 'frost', name: 'Winter Suit', price: -1, pass: true, tint: 0x9ab8e0, tintK: 0.4, glow: 0x5a8ac0, glowK: 0.35, desc: 'Season 2 Pass reward (tier 30). He came in from the snow.' },
  ],
  nosferatu: [
    { id: 'default', name: 'The Count', price: 0, desc: 'Black coat to the ankles, bald head, long fingers, and teeth.' },
    { id: 'plague', name: 'Plague Ship', price: 2500, tint: 0x9aa890, tintK: 0.35, glow: 0x3a5a2a, glowK: 0.2, desc: 'Sickly and grey-green, straight off the ship that brought the rats.' },
    { id: 'blood', name: 'Blood Moon', price: 4000, tint: 0xb04040, tintK: 0.3, glow: 0x801010, glowK: 0.3, desc: 'He has been feeding. It shows.' },
  ],
  bateman: [
    { id: 'default', name: 'Pierce & Pierce', price: 0, desc: 'Charcoal pinstripe double-breasted suit, crisp white shirt, red silk tie and a cigar. Valentino Couture.' },
    { id: 'raincoat', name: 'Hip to Be Square', price: 2500, rain: true, desc: 'A clear plastic raincoat over the suit, for the mess. Newspaper on the floor optional.' },
    { id: 'morning', name: 'Morning Routine', price: 3000, suit: 0xf2efe8, shirt: 0xf2efe8, tie: 0xf2efe8, mask: 0xd8ead0, desc: 'White robe, herb-mint facial mask and a Walkman. Ice pack under the eyes.' },
    { id: 'bloodbath', name: 'Bloodbath', price: 5000, suit: 0xe8e2d8, shirt: 0x8a0a08, tie: 0x5a0606, saw: true, desc: 'Shirt soaked through, chainsaw in hand. He has to return some videotapes.' },
  ],
  foreman: [
    { id: 'default', name: 'Night Shift', price: 0 },
    { id: 'overtime', name: 'Overtime', price: 2000, flesh: 0x9a8a88, apron: 0x2a1a14, blood: 0x6a0a06, desc: 'Hard hat and a hi-vis vest over the apron. Safety first.', fx: [['hardhat', { color: 0xe0b020, lamp: true }], ['hivis', { color: 0xf09020 }]] },
    { id: 'quota', name: 'Quota Met', price: 3500, bone: 0xc8a050, eye: 0xff3a20, desc: 'Employee of the month: a gold mask, a gold hook and gold chains.', fx: [['metal', { names: ['Foreman_8', 'Foreman_14'], color: 0xd8b040 }], ['chains', { color: 0xd8b040, cross: true }], ['crown', { color: 0xd8b040 }]] },
    { id: 'batman', name: 'The Dark Knight', price: 6500, limited: true, batman: true, desc: 'Limited edition. The cowl, the cape, the armoured suit, and the Foreman\'s hook turned into a grappling hook. Fan-made; not affiliated with DC.' },
    { id: 'reassigned', name: 'Reassigned', price: 6000, flesh: 0x7a8a8a, bone: 0x2a2a2a, eye: 0x7affd0, apron: 0x101418, desc: 'Moved to the cold store, and never came back out. A gas-masked teal ghost in chains.', fx: [['ghost', { color: 0x7affd0, op: 0.55 }], ['gasmask', { color: 0x1a1c1e, eye: 0x7affd0, filter: 0x2a2a2a }], ['chains', { color: 0x4a4a4a }]] },
  ],
};
// ---------------- Store: chapters (DLC) ----------------
// Bought with Embers. A chapter unlocks playing as its killer; its map is free for everyone.
export const CHAPTERS = [];
export const CHAPTER_OF = {}; // everything in Granny x DBD is free

export const skinOf = (char, id) => (SKINS[char] || []).find(s => s.id === id) || {};

// ---------------- Inbox: version notes & gifts ----------------
// email updates: the Buttondown newsletter's username (empty: the option stays hidden)
export const NEWSLETTER = '';
// Granny x DBD: five killers (Granny, Grandpa, Slendrina, Angeline, Nosferatu) and the four original survivors
// (Slendrina's Father joins with Season 2, on 1 Dec 2026)
export const PLAY_K = ['granny', 'grandpa', 'slendrina', 'angeline', 'nosferatu', 'father'].filter(k => !KILLERS[k].from || nowMs() >= KILLERS[k].from), PLAY_S = ['mara', 'eli', 'june', 'tomas'];
export const playable = c => PLAY_K.includes(c) || PLAY_S.includes(c);
export const DISCORD = 'https://discord.gg/WXvAJ2sgVP';
export const VERSION = '2.0.0';
// 1.5.3: collectables. Each one may turn up somewhere on the map at the start of a match (its chance), lying in a random
// spot; whoever walks over it first keeps it (it counts on their profile, can be shown in 3D, and goes on the leaderboard).
// glb: a model in public/models; else made in code (collect.js)
export const COLLECTABLES = [
  { id: 'monster', name: 'GTA VI Monster Can', chance: 0.10, until: Date.UTC(2026, 11, 1), rarity: 'legendary', glb: 'monster_can', h: 0.5, desc: 'A Monster Energy can in the GTA VI design. Only one match in ten has one, hidden somewhere on the map.' },
  { id: 'gtacase', name: 'GTA VI Game Case', chance: 0.18, until: Date.UTC(2026, 11, 1), rarity: 'veryrare', glb: 'phone_case', h: 0.42, desc: 'A PlayStation copy of GTA VI. Someone left it lying around.' },
  { id: 'goldted', name: 'Golden Teddy', chance: 0.30, rarity: 'rare', glb: 'teddy', h: 0.42, tint: 0xd9a63a, desc: "Granny's teddy, dipped in gold." },
  { id: 'page', name: "Slendrina's Page", chance: 0.45, rarity: 'uncommon', h: 0.4, desc: 'A torn page with a scribbled warning: SHE IS WATCHING.' },
  { id: 'key', name: 'Rusty Padlock Key', chance: 0.60, rarity: 'common', h: 0.32, desc: "A key to one of Granny's padlocks. Nobody remembers which one." },
  { id: 'bulb', name: 'Basement Bulb', chance: 0.70, rarity: 'common', h: 0.34, desc: 'The swinging bulb from the loading screen. Still warm.' },
];
export const RARITY = { common: '#b8b0a4', uncommon: '#6fcf6a', rare: '#5aa7ff', veryrare: '#b469ff', legendary: '#ffb42e' };
// Inbox entries with `email: true` are big updates: they are emailed to newsletter subscribers
// automatically (tools/email-updates.mjs). Small tweaks leave it out and are never mailed.
export const INBOX = [
  {
    id: 'gdbd200', version: '2.0.0', date: '1 Jan 2027', title: "Granny's House, rebuilt", tag: 'Update',
    body: [
      "Granny's House is new inside and out: real wood, brick and wallpaper, warm lamps and cold moonlight.",
      'The garden has grown over. Long grass that bends as you run through it, a stone path to the door, an old wall, a forest behind it, a well, and a few graves.',
      'New menus: the camera stands inside her house.',
      'New sounds all over: the wind in the trees, creaking boards, a clock in the hall, your own breath when she is close, and heavier hits.',
      "Only Granny's House is open for now. The other maps are being rebuilt the same way.",
    ],
  },
  {
    id: 'gdbd191', version: '1.9.1', date: '31 Dec 2026', title: 'New menus', tag: 'Update',
    body: [
      'A title screen, new menus and new transitions everywhere: the camera cuts and pushes in, panels slide, and the menu follows your mouse.',
      'Setting up a match is all pictures now: flick through the maps and killers and press Start match.',
      'Settings are in tabs: Game, Graphics, Controls, Camera and Audio.',
      'You can use the menus with the arrow keys or a gamepad.',
    ],
  },
{
    id: 'gdbd190', version: '1.9.0', date: '23 Dec 2026', title: 'The polish update', tag: 'Update',
    body: [
      'This one is all about how the game looks and sounds.',
      'Mara, Eli, June and Tom\u00e1s are real human models now, with motion-captured walking, running and limping. So are the people who used to live on Mistletoe Lane.',
      'Every sound effect is new, made from real recordings: hits, screams, pallets, hooks, generators, and footsteps on wood, snow, stone and grass. Walls and distance muffle them. New chase music too.',
      'All six executions are new films. Bodies and hands no longer pass through each other, and wounds, blood pools and splatter are far more realistic. Watch them again from your Profile.',
      'Real cars on Mistletoe Lane, better roads, rocks, bushes and trees, and cleaner outlines.',
      'Outfits are clothes now, not boxes stuck on top. You keep everything you bought.',
      'Phones draw less than before, so it should run smoother. On PC the game opens fullscreen: F11 or Settings to change it.',
    ],
  },
{
    id: 'gdbd180', version: '1.8.0', date: '10 Dec 2026', title: 'The Tournament and a snowy Christmas', tag: 'Event',
    body: [
      "The Tournament, our first one, runs from 10 December until 12 December, 11:59 PM (UTC). The challenge: the shortest bot match you can win. Pick any killer and any mode (not Custom Game), kill every survivor as fast as you can, and your best time goes on the global leaderboard inside the game.",
      'The prize: the fastest player wins a Discord profile effect of their choice, worth under $8. You can only receive it as a member of the official Discord server, so join it from the Discord button (top right) and post your claim code from the Tournament panel in the tournament channel.',
      'Rules: a full team of bot survivors (4, or 8 in Two Killers), every one of them sacrificed, executed or killed, and no escapes. The time is the match clock, from the first second of play to the last kill. Any bot difficulty: it shows next to your time.',
      'The Christmas theme is here and free for everyone: snowy menus with Christmas lights and a tree by the campfire, Christmas loading screens for every character, snow on every map and its own menu music. We have switched everyone to it; themes you bought (like the GTA VI theme) are still yours: equip them again any time in Settings or Store > Add-ons.',
      'Snow on the maps: snow on the ground and on the pines, snow falling (not indoors). Switch it off in Settings if you prefer the old ground.',
      'Themes are now one list in Settings and the Store: pick the one you want, one at a time.',
      'New map: Mistletoe Lane. A little street that was celebrating Christmas when she came: lights on every roof, a tree in the square, a snowman on every lawn, and houses you can walk into. Don\'t look too closely at who is still sat at the dinner table.',
      'A match timer now sits in the top right corner of the screen, so you always know your Tournament time. Turn it off in Settings > Show match timer.',
    ],
  },
  {
    id: 'gdbd170', version: '1.7.0', date: 'Nov 2026', title: 'Executions, gore and Custom Games', tag: 'Update',
    body: [
      'Executions are short films now. Every killer has their own, with camera cuts like a Dead by Daylight mori: Bedtime Trap (Granny), Last Round (Grandpa), Look at Me (Slendrina), Hush Now (Angeline), The Last Feed (Nosferatu) and Into the Trees (Slendrina\'s Father). Before, five of the six borrowed an old script and the survivor floated in the air.',
      'Gore overhaul: blood soaks into clothes and skin round open gashes and runs down from them, instead of red blobs stuck on the body. Hits throw blood and bits of flesh; the hook goes through the shoulder and drips into a pool; blood lands on the floor you are on (upstairs too).',
      'Profile > Executions: every execution you give or face is collected, and you can watch it again. Your Profile also shows all your stats.',
      'Click a player in a lobby or on the leaderboard to see their profile card: level, title, stats and the executions they have collected.',
      'Custom Game (Store > Add-ons, 40,000 Embers): any number of killers against any number of survivors (17 killers against 2 survivors, if you like, up to 24 players), the bot killers\' and bot teammates\' perks and add-ons, and items banned from the chests. Bot matches.',
      'Season pass: a Collect all button, and claiming a reward no longer scrolls the list back to tier 1.',
      'Skill checks sometimes run counter-clockwise, like in Dead by Daylight.',
      'Loadout: killer cards are marked 1ST (first person) or 3RD (third person).',
      'Invite online friends straight from the lobby.',
      'Smoother: no more freezes when Grandpa shoots, Angeline uses Yellow Eyes, a GTA VI case is thrown or a trap is set. New effects used to be prepared on the spot (and her beam light made the whole scene re-prepare); now everything is ready before the match starts, or is prepared in the background. Freddy Fazbear has his own model again.',
      'Fixes: the open chest lid is no longer see-through from below; Sawed-Off now shortens the gun in first person too; you can take over a bot after escaping as well; bots at an open exit gate no longer run across the map for a rescue; the scrambled text next to the menu character is gone.',
    ],
  },
  {
    id: 'gdbd160', version: '1.6.0', date: 'Nov 2026', title: 'The graphics update', tag: 'Update',
    body: [
      'No more grain: the noisy ambient-occlusion pass, film grain and heavy sharpening are gone, and the resolution no longer drops to 60-70% when the frame rate dips. Smoother on good PCs, and Low now has anti-aliasing.',
      'New lighting: the moon hangs low over the maps (long shadows, moonlit walls), the street lamps throw beams through the mist, and a new colour grade.',
      'Settings > Advanced graphics: set resolution, anti-aliasing, shadows, lamp lights, reflections, glow, moon rays, lamp beams, fog and grass one by one. High is calmer now (softer glow, no moon rays unless you turn them on). Pause > Performance test (or F9) measures what each effect costs on your device.',
      'Much faster: every prop on the map (generators, lamps, hooks, gates, pallets) and every survivor is now drawn in a handful of pieces instead of dozens, so a frame needs about a third of the work it did, with the same look. The Windows app also asks for the graphics card instead of the built-in chip, High caps its resolution on 150%-scaled screens, and shadows cost half as much. Turn on the FPS counter to see which GPU is drawing.',
      "Granny swings her bat properly (wind-up over the shoulder, a full swing through the middle of the screen), Grandpa rifle-butts with his shotgun, and when he aims, the gun comes up to the middle of the screen.",
      "Granny's House music now plays on every map (it was far too quiet before), and the GTA VI menu music starts straight away.",
      'The Windows app and the APK now have the photo-scanned ground, wood, brick and bark textures (only the browser version had them before). Medium or High quality.',
      "Blood looks like blood: Granny's bat is no longer white, Grandpa's club lost its paint blob, and weapons get a dark wet smear with drips after a hit instead of a red blob.",
      'Angeline looks better: relief on her dress, skin and stains, fabric sheen, and less washed-out white.',
      'The GTA VI theme is yours to keep: buy it in the Store (or get it with the GTA VI Pass) and switch it on any time, even after the event. Every character now has its own GTA-style loading screen, and yours comes first.',
      'New look for the menus and the Store, and new level emblems: iron, bronze, silver, gold, crimson and iridescent. Max level gets golden wings.',
      'GTA VI menu music: with the GTA VI theme on, the menu plays Justice - Flower In A Hurricane (from GTA VI), fading in from 0:50. Turn it off in Settings.',
      'New sidekick for survivors: the Tamed Crow (15,000 Embers, Store > Sidekicks). It rides on your shoulder and every minute or so flies up, caws, and shows you where the killer is for 5s.',
      "New Grandpa perk: Sawed-Off. Once every generator is done he saws his shotgun short: 6% faster, two quick shots before each reload, 12m range, and the closer you are the more it hurts.",
      'New taser add-ons: Battery Replacement (the taser runs on cells [ | | ], and you can take a chest flashlight\'s batteries with R), Long Probes and Hair Trigger.',
      'Loadout: give any character its own perks with the pin over the perk slots (otherwise they share one set). Hold + or - to move stat points quickly.',
      'Bot matches: the killer bots and the survivor bots each get their own difficulty.',
      'New models: a lantern-style lamp, a proper generator, a pepper spray can, a bigger chest lid, and the Rusty Padlock key has a U-shaped bow. Grandpa pumps his shotgun with his left hand.',
      'Fixes: the item text no longer shows the last match\'s item (e.g. [TASE] on a flashlight); the item glow under chests is gone; Safe Graphics mode in the Windows app no longer sticks forever.',
    ],
  },
  {
    id: 'gdbd153', version: '1.5.3', date: 'Nov 2026', title: 'GTA VI on PlayStation, collectables, leaderboard', tag: 'Update', from: Date.UTC(2026, 10, 20),
    body: [
      'New item: GTA VI (PlayStation), in Store > Add-ons (7,500 Embers). Throw it at the killer (RMB): they sit down at a desk and play GTA VI for 5 seconds. 3 throws a match.',
      'The GTA VI Pass (50,000 Embers, in the Vice Nights card and the Store): everything GTA VI at once: the GTA VI (PlayStation) item, the VI badge with the Vice Legend title, the GTA VI Monster Can and the GTA VI Game Case.',
      'Everything GTA VI is only around until 30 November: on 1 December the theme, the item, the pass and the GTA VI collectables are gone. Badges and collectables you already have stay on your profile.',
      'Collectables: six of them can turn up in a match, from a common Basement Bulb (70% of matches) to the GTA VI Monster Can (10%). Walk over one to keep it. Show them off on your profile and look at them in 3D.',
      'Leaderboard (the trophy button at the top right): collectables, kills, escapes and level of everyone who has played a match. You can leave it in Settings.',
      'Fixed: online players whose game took long to load were turned into bots (so they couldn\'t take over a bot after dying). Fixed: a Pepper Spray (or any other item) from a chest still showed a flashlight; the item card and the phone button now show the real item.',
      "Granny's House has its own background music now.",
      'The VI badge is now the GTA VI logo. Redeem Code moved into the Store (gold tab). The neon menu no longer covers the characters.',
    ],
  },
  {
    id: 'gdbd152', version: '1.5.2', date: 'Nov 2026', title: 'Vice Nights: the VI badge', tag: 'Event', from: Date.UTC(2026, 10, 20),
    body: [
      'Limited event, until 30 November: Vice Nights, to celebrate the release of GTA VI. The menus go neon (turn it off in Settings if you like).',
      'The VI badge: escape 25 times as a survivor and kill 60 survivors as a killer before the event ends (Normal, Hard or online matches). It shows next to your name, on your profile and in online lobbies, with the Vice Legend title. Once the event is over it can never be earned again.',
      'Fixed: climbing out of a hiding spot in City Mode left the slats on your screen.',
    ],
  },
  {
    id: 'gdbd151', version: '1.5.1', date: 'Nov 2026', title: 'Community update', tag: 'Update',
    body: [
      "City Mode: the Victim's Cars drive again. A car that got wedged against something (often a pedestrian's car passing through it) could never move again; now it can always drive or back out. You can also get in from the bumpers, and pedestrians drive clear of the parked cars.",
      'New item in chests: Pepper Spray (3 sprays). Spray the killer in the face: they are blinded for 25 seconds, and nothing shows them a survivor\'s outline until it wears off. Idea by Ommm.',
      'Outlines are now one clean line round the whole character instead of a glow on every body part. Idea by Ommm.',
      'Sounds vary a little every time they play. Idea by Ommm.',
      'Backup file: your progress is also kept in a file outside the game (Windows: Documents\\Granny x DBD, loaded by itself after a reinstall; Android: Download/Granny x DBD, Profile > Load backup file). Idea by Ommm.',
      'When nobody is left free to unhook them, hooked survivors are sacrificed right away instead of after minutes of waiting. Generators keep pumping faster the more they are repaired, and a kicked generator throws sparks while it loses progress. Ideas by WolfSpider.',
      'Background music in the menus (Settings > Music volume).',
      'Embers: up to 4,000 for a very good match (less for a weaker one).',
      'Gift codes: every code you buy stays in your list (older ones used to drop off it).',
    ],
  },
  {
    id: 'gdbd-s2', version: '1.5.0', date: '1 Dec 2026', title: "Season 2: The Faceless Father", tag: 'New Season', from: Date.UTC(2026, 11, 1),
    body: [
      "Season 2 has begun. Slendrina's Father is here: hold RMB to grow his tendrils and lash them 8m ahead, press R while looking at a survivor to step out of nowhere right behind them, and if you stare at him for too long, he knows where you are.",
      'The Teddy: buy it in Store > Add-ons and pick it as your item in the survivor Loadout. Hold it up (RMB) and every killer who sees it is pacified for 10s; it works once more for 5s. It is yours until the season ends.',
      'The Pages: the season\'s main mode. No generators: pages are nailed up round the map; take every one to power the gates. He gets faster with every page, and goes silent for a moment.',
      'Chaos Shuffle: every minute or so the killer and one survivor swap bodies.',
      "New Season Pass: Daddy's Girl (Slendrina) at tier 15, Winter Suit (Slendrina's Father) at tier 30. City Mode has ended.",
    ],
  },
  {
    id: 'gdbd150', version: '1.5.0', date: 'Nov 2026', title: 'City Mode', tag: 'Season 1 Event',
    body: [
      "City Mode, the big event of Season 1 (on until 1 December): Midnight City, a whole city at night. Hide in dumpsters, trash cans, portable toilets and piles of boxes (the killer can search them). Drive the Victim's Cars parked all over town: ram the killer to stun them, but a strike on your car pulls you out. Pedestrians walk the streets: killers earn Embers for every one they catch, and anyone earns Embers for running them over. Pull a driving pedestrian out to take the car. Find it at the top of the main menu.",
      'New outfit with its own model: Sigma Grandpa.',
      'Redeem Code now has its own button on the main menu (Discord codes, gift codes and backup codes).',
      "Season 2 starts by itself on 1 December: Slendrina's Father (a new killer: Tendril Lash, Faceless Step, and static if you look at him), the Teddy (a new item, this season only: hold it up and every killer who sees it is pacified for 10s, then once more for 5s), The Pages (no generators: collect the pages) and Chaos Shuffle (the killer and a survivor keep swapping bodies).",
      'Loading screens no longer stutter while the match is being built, and only the map you are playing is waited for.',
      'Fixed: starting a match could fail after the outfit update.',
    ],
  },
  {
    id: 'gdbd143', version: '1.4.3', date: 'Nov 2026', title: 'Nosferatu', tag: 'Update',
    body: [
      'New killer: Nosferatu, out of the forest. Night Leap (crouch, then leap at your prey from up to 11m) and Nightfall (the dark swallows the map and he goes silent). Blood Scent: he smells injured survivors nearby, and every hit feeds him a burst of speed.',
      'Two Nosferatu outfits in the Store: Plague Ship and Blood Moon.',
      "NEW MAP: Slendrina: The Forest. The forest from the game itself: its tall black trees, the barn-house, the old house, the stable, the plastic shelter and the old car.",
      'Item add-ons, like Dead by Daylight (Store > Add-ons, two slots in the survivor Loadout): UV Torch, Long-Life Battery, Rubber Grip, Wide and Focused Lens, Heavy-Duty Bulb, and two for the taser. Idea by Ommm and WolfSpider.',
      'Grandpa toned down: his shotgun hits lighter (two long shots, three from mid range), cycles slower, and the shotgun bar refills when he stops landing shots. Bear traps hold you 3s.',
      'Phones: the buttons have their drawings back, and a tap on USE holds it for you.',
      'Smarter bots.',
      'Windows: fixed the .exe not starting for some players, and a new startup splash while it loads.',
      'Loading screens no longer show the menu through them; fewer freezes going into a match; the game recovers when the graphics driver resets (textures going black or missing).',
      'Online: the host no longer throws errors while a match starts.',
      'Phones: emotes work, skill checks take a tap ANYWHERE on the screen (with a clear prompt), USE keeps going when you let go mid-repair, and you can move and resize the buttons (Settings > Edit touch controls).',
      "Angeline's arms no longer sink into her dress.",
      'Killer bots no longer get stuck in a gap behind Granny\'s House.',
      'Online play needs everyone on 1.4.3 (Nosferatu is new).',
    ],
  },
  {
    id: 'gdbd142', version: '1.4.2', date: 'Nov 2026', title: 'Skill checks, Two Killers, Angeline', tag: 'Fix',
    body: [
      'New skill check: a cleaner ring with the success zone outlined and the great zone filled in, a red needle and the key in the middle.',
      'Two Killers (2 vs 8): pick both killers (or your partner) in the bot match menu.',
      "Angeline's head is no longer squashed flat when she turns it.",
      'Windows: starting a new version now closes an older copy that was still open, instead of bringing the old one back.',
      'Backup code: also in Settings (Backup & restore).',
    ],
  },
  {
    id: 'gdbd141', version: '1.4.1', date: 'Nov 2026', title: 'Profiles and safer saves', tag: 'Fix',
    body: [
      'Click your name (top right) to open your Profile: name, avatar, title and name colour, your stats and character levels.',
      'Your progress is now also saved on your device outside the game page (the Windows app keeps a file, the Android app its own copy), so it survives updates.',
      'Backup code: Profile > Copy backup code. Paste it on another device (or after reinstalling) with Restore from a code to bring everything back.',
      'Fixed: The Child of Slendrina was missing in the Store and Loadout pictures.',
    ],
  },
  {
    id: 'gdbd14', version: '1.4.0', date: 'Nov 2026', title: 'Levels, seasons and the Child', tag: 'Update',
    gift: { embers: 5000, label: 'Update gift: 5,000 Embers' },
    body: [
      'Character levels: every character levels up on their own. Each level gives a stat point to spend on speed, repairs, healing and more (survivors) or speed, power recharge, brutality and reach (killers). Train a level with Embers if you are in a hurry.',
      'Sidekick: The Child of Slendrina (killers only). It crawls after you and shrieks when it sees a survivor nearby, revealing them. Get it in the Store, equip it in the killer Loadout.',
      'New mode: Two Killers (2 vs 8). Two killers, eight survivors, six generators.',
      'Seasons and ranks are back: a rank for survivor and killer, a new season every six weeks, and a Season Pass with a free track and a premium track you unlock with Embers (outfits for Granny and Angeline).',
      'Fixed: four perks no longer overlap on the HUD.',
    ],
  },
  {
    id: 'gdbd13', version: '1.3.0', date: 'Nov 2026', title: 'Angeline arrives', tag: 'Update',
    gift: { embers: 1500, label: 'Update gift: 1,500 Embers' },
    body: [
      "New killer: Angeline, Slendrina's mother. Yellow Eyes (a beam that Spots you: one hit downs) and Lullaby (nobody near her can run).",
      "Granny's House: the floors no longer have pieces floating in the air.",
      'Better graphics and a new loading screen.',
      "Grandpa's bear traps now use the real Granny bear trap, and snap shut on you.",
      'Online: public lobbies anyone can join from the lobby list, or private ones with a code.',
      'Join the official Discord server: the Discord button at the top of the menu (discord.gg/WXvAJ2sgVP).',
    ],
  },
  {
    id: 'gdbd12', version: '1.2.0', date: 'Nov 2026', title: "Into Granny's Old House", tag: 'Update',
    gift: { embers: 1000, label: 'Update gift: 1,000 Embers' },
    body: [
      "Granny's Old House is open: walk in through the front door. Hall, kitchen, living room, and a generator inside.",
      "Grandpa's shotgun hits harder: two shots put anyone down from mid range on, three point-blank, and every hit staggers.",
      'Slendrina is taller.',
      "Smarter bots: survivors dodge Grandpa's aim, look away from Slendrina and remember the traps they've seen; killers pick their targets better and Grandpa keeps his distance.",
    ],
  },
  {
    id: 'gdbd11', version: '1.1.0', date: 'Nov 2026', title: 'Grandpa, Slendrina and a new map', tag: 'Update',
    gift: { embers: 1500, label: 'Update gift: 1,500 Embers' },
    body: [
      'Grandpa is his own killer now: a stronger shotgun (two shots put anyone down, every hit staggers) and bear traps.',
      'New killer: Slendrina. Haunt (vanish and reappear up to 16m away, through walls) and Cursed Gaze (look at her and pay for it).',
      "New map: Granny's Old House. Her first house, out in the woods.",
      'Smarter bots: they no longer stand around stuck at generators, chests, hooks or pallets.',
      'Windows app: one file that just runs, and it recovers by itself if the graphics driver crashes.',
    ],
  },
  {
    id: 'gdbd1', version: '1.0.0', date: 'Nov 2026', title: 'Welcome to Granny x DBD', tag: 'Launch',
    gift: { embers: 1000, label: 'Welcome gift: 1,000 Embers' },
    body: [
      "What Granny in a Dead by Daylight style game could look like: four survivors, seven generators and Granny's House.",
      'Play as Granny (Bat Rush, I Hear You, Creep, Body Swap), or as Grandpa with his shotgun (free outfit).',
      'Survivors: Mara, Eli, June and Tomás. Bot matches and online lobbies with friends.',
      'Fan-made. Granny and Grandpa are characters by DVloper; not affiliated with or endorsed by them.',
    ],
  },
];
