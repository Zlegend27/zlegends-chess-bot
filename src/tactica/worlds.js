/* The Chess Run's worlds: four places of eight floors each, 32 floors in
   all, and then the run is won. From its fifth floor a world is harder and
   its background steps up after a short animation, and its eighth is the
   boss: a fight of several rounds (`rounds`), longer than any floor before
   it. Each world sets its own puzzle ratings (its first floor's and its
   seventh's), puzzles per floor before and after the step up, timer, how
   much shorter the timer gets every two floors (`tighter`, in seconds; it is
   back to full for the boss) and what a wrong move costs.

   Each world has its own scene (sets/). Names here are plain working
   names. */
export const FLOORS_PER_WORLD = 8;

/* PLACEHOLDER STORY. Each boss's lines are stand-ins written by Claude for
   the creator to replace: `peek` when the boss is first seen close, `intro`
   on the card before the boss floor, `won` on the card after beating him. */
export const BOSS_STORY = {
  bin: {
    omen: "Something in the bin is awake",
    peek: "Two eyes are watching you from under the snow.",
    intro: ["Something has been at the bottom of this bin longer than you have.", "The cold woke it up. It is hungry, and it has decided your board is dinner."],
    won: ["The pizza monster melts back into the rubbish.", "Above you the lid hangs open, and the snow is still falling. You climb out into the cold."],
  },
  ice: {
    omen: "Across the ice, the bear is coming",
    peek: "The bear has started across the ice.",
    intro: ["Since you came onto his lake, the bear has watched you.", "Now the ice between you is gone, and so is his patience."],
    won: ["The ice gives way, and the bear goes down into the black water.", "Far off, through the snow, the sky is glowing red."],
  },
  volcano: {
    omen: "The volcano is erupting",
    peek: "The fire dragon is circling closer.",
    intro: ["The dragon was here before the volcano was. Nothing that came this far has left.", "It drops out of the smoke over the board, and the air turns to fire."],
    won: ["The fire goes out of it, and the dragon falls into the lava.", "Beyond the smoke, something in the dark is watching."],
  },
  demon: {
    omen: "The storm breaks, and the red moon rises",
    peek: "The demon raises his weapons.",
    intro: ["Every weapon stuck in this ground belonged to someone who reached him.", "None of them won. He has been waiting for you since the bin."],
    won: ["His armor breaks apart, and the demon blows away as ash.", "The storm is gone. The pieces remember every game they ever played with you, and now they understand: the soul of chess was never in the pieces. It was in playing them together.", "You made it out. Together."],
  },
};

/* A line on each world's opening card: the journey, as the pieces see it. */
export const WORLD_STORY = {
  bin: "Thrown away in the dark. All the pieces have now is each other, and you.",
  ice: "Out of the bin and into the snow. The pieces have never seen the sky before.",
  volcano: "The snow turns to ash. Somewhere ahead, the ground is burning.",
  demon: "Past the fire the world goes dark. This is where lost pieces end up.",
};

export const WORLDS = [
  { id: "bin", name: "The Bin", boss: "The pizza monster", rating: [400, 880], phases: [2, 3], rounds: 4, baseSeconds: 30, tighter: 4, secondsPerMove: 10, wrongMoveDamage: 25 },
  { id: "ice", name: "The Icy Lake", boss: "The polar bear", rating: [1000, 1420], phases: [3, 3], rounds: 4, baseSeconds: 30, tighter: 4, secondsPerMove: 10, wrongMoveDamage: 25 },
  { id: "volcano", name: "The Volcano", boss: "The fire dragon", rating: [1550, 1950], phases: [3, 4], rounds: 5, baseSeconds: 25, tighter: 3, secondsPerMove: 8, wrongMoveDamage: 34 },
  { id: "demon", name: "The Demon's Realm", boss: "The demon", rating: [2050, 2300], phases: [4, 4], rounds: 5, baseSeconds: 25, tighter: 3, secondsPerMove: 8, wrongMoveDamage: 34 },
];

/** The floor that ends the run. */
export const LAST_FLOOR = WORLDS.length * FLOORS_PER_WORLD;

/** Which world a floor is in (0 to 3). Floors past the end count as the last. */
export const worldIndex = (floor) => Math.min(WORLDS.length - 1, Math.floor((Math.max(1, floor) - 1) / FLOORS_PER_WORLD));
export const worldOf = (floor) => WORLDS[worldIndex(floor)];
/** A floor's place within its world, 1 to 8. */
export const floorInWorld = (floor) => ((Math.max(1, floor) - 1) % FLOORS_PER_WORLD) + 1;
export const firstFloorOf = (index) => index * FLOORS_PER_WORLD + 1;

export const isWorldStart = (floor) => floorInWorld(floor) === 1;
/** The floor where a world steps up: its fifth. */
export const isIntensify = (floor) => floorInWorld(floor) === 5;
/** The harder second half of a world. */
export const isIntense = (floor) => floorInWorld(floor) >= 5;
/** A world's last floor: its boss. */
export const isBossFloor = (floor) => floorInWorld(floor) === FLOORS_PER_WORLD && !!worldOf(floor).boss;
/** The bin's last two floors: the lid is open and it's snowing. The second
 *  is where the pizza monster is fought. */
export const isSnowFloor = (floor) => worldIndex(floor) === 0 && floorInWorld(floor) >= FLOORS_PER_WORLD - 1;

/* Music under play: a file in public/tactica/music/ (credits in Settings >
   Credits and public/tactica/music/README.txt). A world plays a calmer
   track for floors 1-4 and a harder one after the omen (the same track
   where there's only one), and its boss his own:
     bin      Wasteland Overdrive, no choir / with choir; the pizza monster
              Dark Descent
     ice      Snowland; the polar bear Imminent Threat (its action part)
     volcano  Welcome to Com-Mecha / HellDrake (the short version: the
              dragon's theme warns he's coming); the fire dragon HellDrake
              (extended)
     demon    Blackmoor Colossus, no choir / with choir; the demon
              The Boss Approaches */
const FLOOR_MUSIC = {
  bin: { calm: "bin", intense: "bin-intense", boss: "boss-bin" },
  ice: { calm: "ice", intense: "ice", boss: "boss-ice" },
  volcano: { calm: "volcano", intense: "volcano-intense", boss: "boss-volcano" },
  demon: { calm: "demon", intense: "demon-intense", boss: "boss-demon" },
};
/** The track a floor plays under, or null for none. */
export function floorTrack(floor) {
  const m = FLOOR_MUSIC[worldOf(floor).id];
  if (!m) return null;
  return isBossFloor(floor) ? m.boss : isIntense(floor) ? m.intense : m.calm;
}
/* Where a boss's track starts on his entrance: on its first big hit, past
   a build-up (seconds). Its loops still run whole. */
export const TRACK_START = { "boss-volcano": 20.64, "boss-demon": 6.47 };
