/**
 * Offline English -> Amharic (Fidel / ፊደል) phonetic transliterator &
 * Ethiopian ID bilingual phrase helper.
 */

const PHRASE_MAP: Record<string, string> = {
  'addis ababa': 'አዲስ አበባ',
  'addis abeba': 'አዲስ አበባ',
  'bole sub-city': 'ቦሌ ክፍለ ከተማ',
  'bole subcity': 'ቦሌ ክፍለ ከተማ',
  'yeka sub-city': 'የካ ክፍለ ከተማ',
  'yeka subcity': 'የካ ክፍለ ከተማ',
  'arada sub-city': 'አራዳ ክፍለ ከተማ',
  'lideta sub-city': 'ልደታ ክፍለ ከተማ',
  'kirkos sub-city': 'ቂርቆስ ክፍለ ከተማ',
  'gulele sub-city': 'ጉለሌ ክፍለ ከተማ',
  'kolfe keranio': 'ኮልፌ ቀራኒዮ',
  'akaki kality': 'አቃቂ ቃሊቲ',
  'nifas silk': 'ንፋስ ስልክ',
  'nifas silk lafto': 'ንፋስ ስልክ ላፍቶ',
  'lemi kura': 'ለሚ ኩራ',
  'sub-city': 'ክፍለ ከተማ',
  'sub city': 'ክፍለ ከተማ',
  'subcity': 'ክፍለ ከተማ',
  'dire dawa': 'ድሬዳዋ',
  'bahir dar': 'ባህር ዳር',
  'house no': 'የቤት ቁጥር',
};

const WORD_MAP: Record<string, string> = {
  male: 'ወንድ',
  female: 'ሴት',
  ethiopian: 'ኢትዮጵያዊ',
  ethiopia: 'ኢትዮጵያ',
  addis: 'አዲስ',
  ababa: 'አበባ',
  abeba: 'አበባ',
  bole: 'ቦሌ',
  yeka: 'የካ',
  arada: 'አራዳ',
  lideta: 'ልደታ',
  kirkos: 'ቂርቆስ',
  gulele: 'ጉለሌ',
  kolfe: 'ኮልፌ',
  keranio: 'ቀራኒዮ',
  akaki: 'አቃቂ',
  kality: 'ቃሊቲ',
  nifas: 'ንፋስ',
  silk: 'ስልክ',
  lafto: 'ላፍቶ',
  lemi: 'ለሚ',
  kura: 'ኩራ',
  woreda: 'ወረዳ',
  wereda: 'ወረዳ',
  kebele: 'ቀበሌ',
  zone: 'ዞን',
  region: 'ክልል',
  city: 'ከተማ',
  oromia: 'ኦሮሚያ',
  amhara: 'አማራ',
  tigray: 'ትግራይ',
  sidama: 'ሲዳማ',
  somali: 'ሶማሊ',
  afar: 'አፋር',
  harari: 'ሐረሪ',
  gambela: 'ጋምቤላ',
  benishangul: 'ቤኒሻንጉል',
  adama: 'አዳማ',
  hawassa: 'ሀዋሳ',
  awassa: 'ሀዋሳ',
  gondar: 'ጎንደር',
  mekelle: 'መቀሌ',
  mekele: 'መቀሌ',
  jimma: 'ጅማ',
  dessie: 'ደሴ',
  shashamane: 'ሻሸመኔ',
  bishoftu: 'ቢሾፍቱ',
  debre: 'ደብረ',
  birhan: 'ብርሃን',
  markos: 'ማርቆስ',
  zeyit: 'ዘይት',
  // Frequent Ethiopian names for crisp spelling
  abebe: 'አበበ',
  kebede: 'ከበደ',
  selam: 'ሰላም',
  tadesse: 'ታደሰ',
  tadese: 'ታደሰ',
  wolde: 'ወልዴ',
  dawit: 'ዳዊት',
  bekele: 'በቀለ',
  gebre: 'ገብሬ',
  michael: 'ሚካኤል',
  mikael: 'ሚካኤል',
  haile: 'ሃይሌ',
  birhanu: 'ብርሃኑ',
  berhanu: 'ብርሃኑ',
  samuel: 'ሳሙኤል',
  gezahegn: 'ገዛኸኝ',
  tafesse: 'ታፈሰ',
  tafese: 'ታፈሰ',
  meron: 'ሜሮን',
  tesfaye: 'ተስፋዬ',
  alemu: 'አለሙ',
  kidus: 'ቅዱስ',
  yohannes: 'ዮሐንስ',
  yohanes: 'ዮሐንስ',
  tigist: 'ትግስት',
  getachew: 'ጌታቸው',
  solomon: 'ሰለሞን',
  daniel: 'ዳንኤል',
  hanna: 'ሃና',
  hana: 'ሃና',
  kalkidan: 'ቃልኪዳን',
  rahel: 'ራሄል',
  bereket: 'በረከት',
  biniyam: 'ቢኒያም',
  binyam: 'ቢኒያም',
  ephrem: 'ኤፍሬም',
  efrem: 'ኤፍሬም',
  henok: 'ሄኖክ',
  nahom: 'ናሆም',
  eyob: 'ኢዮብ',
  kaleb: 'ካሌብ',
  mekdes: 'መቅደስ',
  betelhem: 'ቤተልሔም',
  mahlet: 'ማህሌት',
  tsion: 'ጽዮን',
  eyuel: 'እዩኤል',
  yared: 'ያሬድ',
  natnael: 'ናትናኤል',
  nathnael: 'ናትናኤል',
  yonas: 'ዮናስ',
  elias: 'ኤልያስ',
  eshetu: 'እሸቱ',
  girma: 'ግርማ',
  negash: 'ነጋሽ',
  teshome: 'ተሾመ',
  melaku: 'መላኩ',
  abraham: 'አብርሃም',
  abreham: 'አብርሃም',
  kassahun: 'ካሳሁን',
  kasahun: 'ካሳሁን',
  tewodros: 'ቴዎድሮስ',
  minilik: 'ምኒልክ',
  menelik: 'ምኒልክ',
  fiker: 'ፍቅር',
  fikir: 'ፍቅር',
  hiwot: 'ህይወት',
  mulugeta: 'ሙሉጌታ',
  mesfin: 'መስፍን',
  tsegaye: 'ፀጋዬ',
  asefa: 'አሰፋ',
  assefa: 'አሰፋ',
  worku: 'ወርቁ',
  demissie: 'ደምሴ',
  demise: 'ደምሴ',
  desta: 'ደስታ',
  kebedech: 'ከበደች',
  asterisk: '',
  aster: 'አስቴር',
  almaz: 'አልማዝ',
  chaltu: 'ጫልቱ',
  gemechu: 'ገመቹ',
  tolosa: 'ቶሎሳ',
  lema: 'ለማ',
  lemma: 'ለማ',
};

// Amharic Fidel base Unicode code points: [1st(e), 2nd(u), 3rd(i), 4th(a), 5th(ee/ie), 6th(bare), 7th(o), 8th(wa optional)]
const CONSONANT_BASES: Record<string, number> = {
  h: 0x1200, // ሀ
  l: 0x1208, // ለ
  hh: 0x1210, // ሐ
  m: 0x1218, // መ
  ss: 0x1220, // ሠ
  r: 0x1228, // ረ
  s: 0x1230, // ሰ
  sh: 0x1238, // ሸ
  q: 0x1240, // ቀ
  b: 0x1260, // በ
  v: 0x1268, // ቨ
  t: 0x1270, // ተ
  ch: 0x1278, // ቸ
  n: 0x1290, // ነ
  gn: 0x1298, // ኘ
  ny: 0x1298, // ኘ
  k: 0x12a8, // ከ
  x: 0x12b8, // ኸ
  kh: 0x12b8, // ኸ
  w: 0x12c8, // ወ
  z: 0x12d8, // ዘ
  zh: 0x12e0, // ዠ
  y: 0x12e8, // የ
  d: 0x12f0, // ደ
  j: 0x1300, // ጀ
  g: 0x1308, // ገ
  tt: 0x1320, // ጠ
  c: 0x1328, // ጨ
  p: 0x1350, // ፐ
  ph: 0x1348, // ፈ
  ts: 0x1338, // ጸ
  tz: 0x1338, // ጸ
  f: 0x1348, // ፈ
};

// Vowel-only syllables (አ family 0x12A0)
const GLOTTAL_VOWELS: Record<string, string> = {
  e: 'እ',
  ae: 'አ',
  a: 'አ',
  u: 'ኡ',
  i: 'ኢ',
  ee: 'ኢ',
  ie: 'ኤ',
  ey: 'ኤ',
  o: 'ኦ',
};

const MULTI_CONSONANTS = ['sh', 'ch', 'gn', 'ny', 'zh', 'ts', 'tz', 'ph', 'kh', 'hh', 'tt', 'ss'];

function transliterateWordPhonetic(rawWord: string): string {
  const lower = rawWord.toLowerCase();
  if (WORD_MAP[lower] !== undefined) {
    return WORD_MAP[lower];
  }

  let out = '';
  let i = 0;

  while (i < lower.length) {
    const ch = lower[i];
    if (ch < 'a' || ch > 'z') {
      out += rawWord[i];
      i++;
      continue;
    }

    // Try standalone vowel at current position
    const two = lower.slice(i, i + 2);
    if (two === 'ee' || two === 'ie' || two === 'ey' || two === 'ae') {
      out += GLOTTAL_VOWELS[two];
      i += 2;
      continue;
    }
    if (ch === 'a' || ch === 'e' || ch === 'i' || ch === 'o' || ch === 'u') {
      out += GLOTTAL_VOWELS[ch];
      i++;
      continue;
    }

    // Match consonant (2-char digram first, then 1-char)
    let consKey = '';
    if (MULTI_CONSONANTS.includes(two)) {
      consKey = two;
      i += 2;
    } else if (CONSONANT_BASES[ch] !== undefined) {
      consKey = ch;
      i += 1;
      // Collapse simple doubled Latin consonants (like 'ss', 'll', 'bb', 'dd', 'nn', 'mm')
      if (lower[i] === ch && ch !== 'h') {
        i += 1;
      }
    } else {
      out += rawWord[i];
      i++;
      continue;
    }

    const base = CONSONANT_BASES[consKey];

    // Check labialized 'wa'/'ua' (8th order where supported)
    if (
      (lower.slice(i, i + 2) === 'ua' || lower.slice(i, i + 2) === 'wa') &&
      base + 7 <= 0x1357
    ) {
      out += String.fromCharCode(base + 7);
      i += 2;
      continue;
    }

    // Determine vowel order (0..6)
    const nextTwo = lower.slice(i, i + 2);
    const nextOne = lower[i] || '';

    let order = 5; // 6th order (bare consonant) by default
    if (nextTwo === 'ee' || nextTwo === 'ie' || nextTwo === 'ey') {
      order = 4; // 5th order (ē)
      i += 2;
    } else if (nextTwo === 'ea') {
      order = 3;
      i += 2;
    } else if (nextOne === 'e') {
      order = 0; // 1st order (ä/e)
      i += 1;
    } else if (nextOne === 'u') {
      order = 1; // 2nd order (u)
      i += 1;
    } else if (nextOne === 'i') {
      order = 2; // 3rd order (i)
      i += 1;
    } else if (nextOne === 'a') {
      order = 3; // 4th order (a)
      i += 1;
    } else if (nextOne === 'o') {
      order = 6; // 7th order (o)
      i += 1;
    }

    out += String.fromCharCode(base + order);
  }

  return out;
}

/**
 * Translates common Ethiopian ID English words/phrases and phonetically
 * transliterates names & free English text into Amharic (ፊደል).
 */
export function translateEnglishToAmharic(input: string): string {
  if (!input.trim()) return '';

  // Process line-by-line preserving newlines
  return input
    .split('\n')
    .map((line) => {
      let working = line;

      // Apply multi-word phrase replacements first (longest first)
      const phraseEntries = Object.entries(PHRASE_MAP).sort(
        (a, b) => b[0].length - a[0].length
      );
      for (const [eng, amh] of phraseEntries) {
        const escaped = eng.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        working = working.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), amh);
      }

      // Replace remaining ASCII alphabetic words word-by-word
      return working.replace(/[A-Za-z]+/g, (word) => transliterateWordPhonetic(word));
    })
    .join('\n');
}
