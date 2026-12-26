/** Picks up allergens stated in chat ("no peanuts", "soy allergy", "bina dairy") so code can enforce them. */
const WORDS: Record<string, string[]> = {
  peanut: ["peanut"], groundnut: ["peanut"], moongphali: ["peanut"],
  "tree nut": ["tree_nut"], cashew: ["tree_nut"], almond: ["tree_nut"], nut: ["peanut", "tree_nut"],
  dairy: ["dairy"], milk: ["dairy"], lactose: ["dairy"], doodh: ["dairy"],
  gluten: ["gluten"], wheat: ["gluten"], soy: ["soy"], soya: ["soy"],
  egg: ["egg"], anda: ["egg"], shellfish: ["shellfish"], prawn: ["shellfish"], shrimp: ["shellfish"],
};
const W = `(?:${Object.keys(WORDS).join("|")})s?`;
const LIST = `${W}(?:\\s*(?:,|and|or|aur|&|/)\\s*(?:no\\s+)?${W})*`;
const PATTERNS = [
  `\\b(?:no|without|avoid|bina|allergic to|allergy to|can'?t (?:eat|have))\\s+(?:any\\s+)?(${LIST})\\b`,
  `\\b(${LIST})[\\s-]*(?:free|allergy|allergies|intolerant|intolerance|nahi|mat)\\b`,
];

// Hindi voice input arrives in Devanagari, where \b does not work.
const HINDI: Record<string, string[]> = {
  "मूंगफली": ["peanut"], "मूँगफली": ["peanut"], "पीनट": ["peanut"], "काजू": ["tree_nut"], "बादाम": ["tree_nut"],
  "नट": ["peanut", "tree_nut"], "दूध": ["dairy"], "डेयरी": ["dairy"], "डेरी": ["dairy"], "ग्लूटेन": ["gluten"],
  "गेहूं": ["gluten"], "गेहूँ": ["gluten"], "सोया": ["soy"], "अंडा": ["egg"], "अंडे": ["egg"], "झींगा": ["shellfish"],
};

function hindiAllergens(text: string): string[] {
  return Object.entries(HINDI).flatMap(([word, allergens]) => {
    const stated = new RegExp(`बिना\\s*${word}|${word}(?:स|्स)?\\s*(?:(?:से|की|का)\\s*)?(?:नहीं|मत|ना |एलर्जी|फ्री)`);
    return stated.test(`${text} `) ? allergens : [];
  });
}

export function statedAllergens(texts: string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    hindiAllergens(text).forEach((a) => found.add(a));
    for (const pattern of PATTERNS) {
      for (const match of text.toLowerCase().matchAll(new RegExp(pattern, "g"))) {
        for (const [word, allergens] of Object.entries(WORDS)) {
          if (new RegExp(`\\b${word}s?\\b`).test(match[1])) allergens.forEach((a) => found.add(a));
        }
      }
    }
  }
  return [...found].sort();
}
