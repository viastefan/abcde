/** Woraus sich ein Avatar zusammensetzt. Die Apps bekommen dieselben Listen über `scripts/avatar-listen.ts`. */
/** Reihenfolge so, wie man sie sehen will: Beliebtes zuerst, zusammen, was zusammengehört. */

export const PARTS: Record<string, string[]> = {
  hair: ["crop", "sidePart", "quiff", "undercut", "fade", "buzz", "curtains", "swoop", "mop", "shag", "highTop", "receding", "balding", "bald", "bob", "bobPart", "fringe", "long", "wavy", "halfUp", "ponytail", "braid", "twinBraids", "lowBun", "topKnot", "spaceBuns", "curls", "curly", "curlyBob", "afro", "puffs", "coiledKnots", "locs", "cornrows", "boxBraids", "headband", "headscarf", "headwrap", "turban", "cap", "capLong", "beanie", "beanieLong", "beret", "bucketHat", "bucketHatBob", "sunHat"],
  head: ["round", "slim", "long", "full", "square"],
  eyes: ["round", "happy", "tapered", "lashes", "upturned", "downturned", "wink", "aside", "upward", "asleep"],
  brows: ["none", "soft", "lifted", "raised", "flat", "bold", "worried"],
  nose: ["straight", "soft", "button", "round", "curved", "long", "wide", "broad"],
  mouth: ["smile", "beam", "grin", "laugh", "open", "cheer", "content", "smirk", "smilingLips", "smilingFullLips", "lips", "fullLips", "flat", "aside", "oh", "pout", "frown"],
  details: ["none", "freckles", "dimples", "blush", "mole", "fineLines", "wrinkles", "birthmark", "vitiligo"],
  beard: ["none", "mustache", "walrus", "goatee", "circle", "mustacheGoatee", "chinCurtain", "full", "long"],
  glasses: ["none", "panto", "square", "browline", "catEye", "pantoShades", "shades"],
  earrings: ["none", "stud", "hoop", "drop", "beads", "bar"],
  hearing: ["none", "behindEar", "implant"],
  clothes: ["workVest", "apron", "scrubs", "dungarees", "polo", "crew", "vee", "scoop", "ringer", "tank", "hoodie", "varsity", "shirt", "roundCollar", "tie", "bowTie", "blazer", "cardigan", "knitVest", "turtleneck", "scarf", "kurta", "wrap", "wideStripe", "pinstripe", "dots", "grid", "block", "zigzag"],
  bust: ["medium", "slim", "broad"],
};
export const COLORS: Record<string, string[]> = {
  skin: ["fccca6", "f2ba8f", "dea569", "cd884b", "b5774a", "a0643e", "8f5740", "7d4a38"],
  hairColor: ["241d22", "3c231b", "553422", "65402a", "9c7443", "d9ad5c", "f0d79a", "9b3025", "642025", "605a68", "85818f", "aab3c7", "e8e8ee", "7e5bd2", "2f67cd", "f88cb0"],
  headwear: ["2b3560", "2f67cd", "156245", "7e5bd2", "f6aa25", "f97d62", "5d7a98", "241d22", "ffffff"],
  clothesColor: ["5d7a98", "2f67cd", "a4c3fb", "1fa393", "219e6e", "7e5bd2", "f88cb0", "e53a44", "f97d62", "f6aa25", "ffffff", "2b3560"],
  accent: ["ffffff", "2b3560", "b4ead6", "d6c8ff", "ffc4c9", "ffe0a3"],
  glassesColor: ["1c171d", "2f67cd", "7e5bd2", "a4c3fb", "d42f40", "f6aa25"],
  background: ["e1e9fe", "cef0e9", "d2f0df", "ece6fb", "f9e7d0", "fde4dc", "feeec5", "e9ebee", "5d7a98", "2c4a6e"],
};
export type Make = Record<string, string>;
export const START: Make = Object.fromEntries([...Object.entries(PARTS).map(([k, v]) => [k, v[0]]), ...Object.entries(COLORS).map(([k, v]) => [k, v[0]])]);
START.skin = "f2ba8f";
START.hairColor = "553422";

/** Kacheln nebeneinander auf einem Übersichtsblatt. */
export const SHEET_COLUMNS = 4;
