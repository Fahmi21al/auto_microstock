// ===== Calendarific Holiday API Service =====

const API_KEY = 'Nb4YIQsxnfirhZvtzZoELOzXSeCNpLAM';
const BASE_URL = 'https://calendarific.com/api/v2';
const DEFAULT_COUNTRY = 'ID'; // Indonesia

// ---- Country Options ----
export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

export const COUNTRIES: CountryOption[] = [
  { code: 'ID', name: 'Indonesia', flag: '🇮🇩' },
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: 'FR', name: 'France', flag: '🇫🇷' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽' },
  { code: 'TH', name: 'Thailand', flag: '🇹🇭' },
  { code: 'MY', name: 'Malaysia', flag: '🇲🇾' },
  { code: 'SG', name: 'Singapore', flag: '🇸🇬' },
  { code: 'PH', name: 'Philippines', flag: '🇵🇭' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: 'RU', name: 'Russia', flag: '🇷🇺' },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: 'EG', name: 'Egypt', flag: '🇪🇬' },
  { code: 'AE', name: 'UAE', flag: '🇦🇪' },
];

// Key markets for International mode
const INTERNATIONAL_COUNTRIES = ['US', 'GB', 'CN', 'JP', 'IN', 'ID', 'DE', 'BR', 'SA', 'KR'];

// ---- Types ----

export interface HolidayDate {
  iso: string;
  datetime: {
    year: number;
    month: number;
    day: number;
  };
}

export interface Holiday {
  name: string;
  description: string;
  date: HolidayDate;
  type: string[];
  primary_type?: string;
  locations?: string;
  states?: string;
  country?: string;       // ISO code
  countryName?: string;   // display name
  countryFlag?: string;   // flag emoji
}

export interface CalendarificResponse {
  meta: { code: number };
  response: {
    holidays: Holiday[];
  };
}

export interface ContentRecommendation {
  vectorIdeas: string[];
  imageIdeas: string[];
  keywords: string[];
}

// ---- Cache ----
const cache = new Map<string, Holiday[]>();

function cacheKey(country: string, year: number, month: number): string {
  return `${country}-${year}-${month}`;
}

// ---- Fetch Holidays ----

export async function fetchHolidays(
  year: number,
  month: number,
  country: string = DEFAULT_COUNTRY,
): Promise<Holiday[]> {
  const key = cacheKey(country, year, month);
  if (cache.has(key)) return cache.get(key)!;

  const url = `${BASE_URL}/holidays?api_key=${API_KEY}&country=${country}&year=${year}&month=${month}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Calendarific API error: ${res.status} ${res.statusText}`);
  }

  const data: CalendarificResponse = await res.json();

  if (data.meta.code !== 200) {
    throw new Error(`Calendarific API returned code ${data.meta.code}`);
  }

  // Tag each holiday with the country it came from
  const countryInfo = COUNTRIES.find(c => c.code === country);
  const holidays = data.response.holidays.map(h => ({
    ...h,
    country,
    countryName: countryInfo?.name || country,
    countryFlag: countryInfo?.flag || '🌍',
  }));
  cache.set(key, holidays);
  return holidays;
}

// ---- Fetch International Holidays (multiple countries) ----

export async function fetchMultiCountryHolidays(
  year: number,
  month: number,
): Promise<Holiday[]> {
  const intlKey = `INTL-${year}-${month}`;
  if (cache.has(intlKey)) return cache.get(intlKey)!;

  // Fetch from all international countries in parallel
  const results = await Promise.allSettled(
    INTERNATIONAL_COUNTRIES.map(c => fetchHolidays(year, month, c))
  );

  const allHolidays: Holiday[] = [];
  results.forEach(r => {
    if (r.status === 'fulfilled') allHolidays.push(...r.value);
  });

  // Deduplicate: same name + same day = keep only one (prefer the one with more info)
  const seen = new Map<string, Holiday>();
  allHolidays.forEach(h => {
    const dedupKey = `${h.name.toLowerCase().trim()}-${h.date.datetime.day}`;
    if (!seen.has(dedupKey)) {
      seen.set(dedupKey, h);
    }
  });

  const unique = Array.from(seen.values())
    .sort((a, b) => a.date.datetime.day - b.date.datetime.day);
  cache.set(intlKey, unique);
  return unique;
}

// ---- Holiday type color mapping ----

export function getHolidayTypeColor(types: string[]): string {
  if (types.some(t => t.toLowerCase().includes('national'))) return '#EF4444';
  if (types.some(t => t.toLowerCase().includes('public'))) return '#EF4444';
  if (types.some(t => t.toLowerCase().includes('religious'))) return '#8B5CF6';
  if (types.some(t => t.toLowerCase().includes('observance'))) return '#F59E0B';
  if (types.some(t => t.toLowerCase().includes('local'))) return '#10B981';
  return '#3B82F6';
}

export function getHolidayTypeBadge(types: string[]): { label: string; color: string } {
  if (types.some(t => t.toLowerCase().includes('national') || t.toLowerCase().includes('public'))) {
    return { label: 'National', color: '#EF4444' };
  }
  if (types.some(t => t.toLowerCase().includes('religious'))) {
    return { label: 'Religious', color: '#8B5CF6' };
  }
  if (types.some(t => t.toLowerCase().includes('observance'))) {
    return { label: 'Observance', color: '#F59E0B' };
  }
  if (types.some(t => t.toLowerCase().includes('local'))) {
    return { label: 'Local', color: '#10B981' };
  }
  return { label: 'Holiday', color: '#3B82F6' };
}

// ---- Content Recommendation Engine ----

const KEYWORD_MAP: Record<string, { vectors: string[]; images: string[]; tags: string[] }> = {
  'new year': {
    vectors: ['Fireworks burst illustration', 'Clock striking midnight vector', '"Happy New Year" typography banner', 'Champagne glass & confetti icons'],
    images: ['Fireworks over city skyline', 'Countdown celebration crowd', 'Golden clock at midnight', 'New Year party decorations'],
    tags: ['new year', 'celebration', 'fireworks', 'midnight', 'countdown', 'party', 'festive', 'january', 'happy new year', 'new beginning'],
  },
  'independence': {
    vectors: ['National flag waving illustration', 'Patriotic ribbon banner', 'Freedom eagle emblem', 'Independence day typography'],
    images: ['Flag ceremony at sunrise', 'Cultural parade celebration', 'Traditional costume dancers', 'National monument with flags'],
    tags: ['independence day', 'national holiday', 'patriotic', 'freedom', 'flag', 'celebration', 'national pride', 'ceremony'],
  },
  'christmas': {
    vectors: ['Christmas tree ornament set', 'Santa Claus character design', 'Snowflake pattern collection', 'Gift box with ribbon illustration'],
    images: ['Decorated Christmas tree', 'Snow-covered village scene', 'Family opening presents', 'Christmas lights bokeh'],
    tags: ['christmas', 'holiday', 'xmas', 'santa', 'gift', 'winter', 'celebration', 'december', 'festive', 'merry christmas'],
  },
  'easter': {
    vectors: ['Decorated Easter egg set', 'Easter bunny character', 'Spring flower bouquet', 'Easter basket illustration'],
    images: ['Colorful Easter eggs in grass', 'Spring garden scene', 'Easter egg hunt children', 'Easter lily arrangement'],
    tags: ['easter', 'spring', 'eggs', 'bunny', 'celebration', 'resurrection', 'holiday', 'christian', 'april'],
  },
  'ramadan': {
    vectors: ['Crescent moon & star design', 'Mosque silhouette illustration', 'Islamic geometric patterns', 'Lantern (fanous) vector set'],
    images: ['Mosque at sunset golden hour', 'Traditional iftar table setting', 'Ramadan lanterns glowing', 'Prayer beads and Quran'],
    tags: ['ramadan', 'islamic', 'fasting', 'mosque', 'crescent', 'muslim', 'holy month', 'iftar', 'prayer', 'spiritual'],
  },
  'eid': {
    vectors: ['Eid Mubarak calligraphy', 'Ketupat woven pattern', 'Mosque dome illustration', 'Festive greeting card template'],
    images: ['Family gathering celebration', 'Traditional Eid feast', 'Mosque with festive lights', 'Children in traditional clothing'],
    tags: ['eid mubarak', 'eid al-fitr', 'eid al-adha', 'islamic holiday', 'celebration', 'muslim', 'festive', 'tradition', 'greeting'],
  },
  'valentine': {
    vectors: ['Heart shape collection', 'Love letter envelope design', 'Cupid arrow illustration', 'Rose bouquet vector'],
    images: ['Red roses arrangement', 'Heart-shaped bokeh lights', 'Couple silhouette sunset', 'Valentine gift box'],
    tags: ['valentine', 'love', 'heart', 'romance', 'february', 'couple', 'romantic', 'red', 'gift', 'rose'],
  },
  'mother': {
    vectors: ['Mother and child silhouette', 'Floral wreath frame', '"Best Mom" typography badge', 'Heart with flowers illustration'],
    images: ['Mother hugging child', 'Beautiful flower arrangement', 'Family portrait warm tones', 'Thank you card with flowers'],
    tags: ['mothers day', 'mother', 'mom', 'family', 'love', 'parent', 'celebration', 'flowers', 'gratitude', 'may'],
  },
  'father': {
    vectors: ['Necktie and mustache icons', 'Trophy "Best Dad" design', 'Father-son silhouette', 'Tool set illustration'],
    images: ['Father playing with child', 'Dad teaching skills', 'Family outdoor activity', 'Father portrait warm tones'],
    tags: ['fathers day', 'father', 'dad', 'family', 'love', 'parent', 'celebration', 'june', 'gratitude'],
  },
  'halloween': {
    vectors: ['Jack-o-lantern face set', 'Spooky ghost characters', 'Witch hat and broom', 'Halloween pattern collection'],
    images: ['Carved pumpkin with candle', 'Haunted house at night', 'Trick-or-treat scene', 'Halloween costume party'],
    tags: ['halloween', 'spooky', 'pumpkin', 'ghost', 'october', 'trick or treat', 'scary', 'costume', 'autumn'],
  },
  'thanksgiving': {
    vectors: ['Turkey character illustration', 'Autumn harvest cornucopia', 'Fall leaves pattern', 'Pumpkin pie illustration'],
    images: ['Thanksgiving dinner table', 'Autumn harvest scene', 'Family meal gathering', 'Fall foliage landscape'],
    tags: ['thanksgiving', 'harvest', 'gratitude', 'autumn', 'turkey', 'november', 'family', 'feast', 'fall'],
  },
  'labor': {
    vectors: ['Worker tools icon set', 'Gear and wrench emblem', 'Construction helmet badge', '"May Day" typography'],
    images: ['Workers at sunrise', 'Construction site panorama', 'Team collaboration scene', 'Industrial equipment'],
    tags: ['labor day', 'workers day', 'may day', 'employment', 'work', 'industry', 'worker', 'holiday'],
  },
  'lunar': {
    vectors: ['Chinese dragon illustration', 'Red lantern set', 'Lucky coin and envelope', 'Zodiac animal character'],
    images: ['Lion dance performance', 'Red lanterns at night', 'Traditional temple celebration', 'Fireworks over pagoda'],
    tags: ['lunar new year', 'chinese new year', 'spring festival', 'zodiac', 'lantern', 'dragon', 'red', 'traditional', 'celebration'],
  },
  'nyepi': {
    vectors: ['Ogoh-ogoh monster character', 'Balinese offering illustration', 'Hindu temple silhouette', 'Silence day emblem'],
    images: ['Ogoh-ogoh parade at night', 'Balinese temple ceremony', 'Canang sari offerings', 'Empty streets of Bali'],
    tags: ['nyepi', 'bali', 'silent day', 'hindu', 'balinese', 'ogoh-ogoh', 'ceremony', 'spiritual', 'indonesia'],
  },
  'waisak': {
    vectors: ['Lotus flower illustration', 'Buddha silhouette design', 'Borobudur temple vector', 'Vesak lantern collection'],
    images: ['Borobudur temple at dawn', 'Buddhist monks ceremony', 'Floating lanterns sky', 'Lotus pond temple'],
    tags: ['waisak', 'vesak', 'buddha', 'buddhism', 'borobudur', 'spiritual', 'meditation', 'temple', 'indonesia'],
  },
  'pancasila': {
    vectors: ['Garuda Pancasila emblem', 'Five principles icon set', 'Indonesian shield crest', 'Unity diversity banner'],
    images: ['National monument (Monas)', 'Pancasila ceremony flag', 'Diverse Indonesian people', 'Government ceremony'],
    tags: ['pancasila', 'indonesia', 'national', 'garuda', 'unity', 'diversity', 'ideology', 'june'],
  },
  'isra': {
    vectors: ['Mosque dome crescent design', 'Night journey illustration', 'Islamic calligraphy art', 'Star and moon ornament'],
    images: ['Mosque at night starry sky', 'Islamic architecture detail', 'Prayer gathering mosque', 'Night sky crescent moon'],
    tags: ['isra miraj', 'islamic holiday', 'night journey', 'prophet muhammad', 'mosque', 'prayer', 'spiritual', 'muslim'],
  },
  'kartini': {
    vectors: ['Kartini portrait silhouette', 'Kebaya traditional dress', 'Women empowerment symbol', 'Indonesian heroine badge'],
    images: ['Women in traditional kebaya', 'Education and empowerment', 'Indonesian cultural heritage', 'Flower arrangement tribute'],
    tags: ['kartini', 'women empowerment', 'indonesia', 'kebaya', 'education', 'heroine', 'april', 'national hero'],
  },
  'ascension': {
    vectors: ['Cloud and light rays design', 'Cross with radiant glow', 'Angel wings illustration', 'Heavenly sky vector'],
    images: ['Sunlight breaking through clouds', 'Church steeple golden hour', 'Peaceful sky landscape', 'Christian ceremony'],
    tags: ['ascension', 'christian', 'holy', 'heaven', 'church', 'spiritual', 'celebration', 'jesus'],
  },
};

export function generateContentRecommendation(holiday: Holiday): ContentRecommendation {
  const nameLower = holiday.name.toLowerCase();
  const descLower = (holiday.description || '').toLowerCase();
  const combined = `${nameLower} ${descLower}`;

  // Try to match known patterns
  for (const [key, data] of Object.entries(KEYWORD_MAP)) {
    if (combined.includes(key)) {
      // Add holiday-specific tags
      const extraTags = nameLower.split(/[\s\-\/]+/).filter(w => w.length > 3);
      return {
        vectorIdeas: data.vectors,
        imageIdeas: data.images,
        keywords: [...new Set([...data.tags, ...extraTags])],
      };
    }
  }

  // Fallback: generic recommendations based on holiday type
  const typeStr = holiday.type.join(' ').toLowerCase();
  const nameWords = nameLower.split(/[\s\-\/,()]+/).filter(w => w.length > 2);

  const vectors = [
    `"${holiday.name}" themed typography banner`,
    `Celebration decoration illustration`,
    `Event-themed icon and badge set`,
    `Greeting card template design`,
  ];
  const images = [
    `${holiday.name} celebration scene`,
    `Cultural event gathering`,
    `Festive decoration arrangement`,
    `People celebrating ${holiday.name}`,
  ];
  const keywords = [
    ...nameWords,
    'holiday', 'celebration', 'event',
    ...(typeStr.includes('religious') ? ['spiritual', 'religion', 'faith'] : []),
    ...(typeStr.includes('national') ? ['national', 'patriotic', 'country'] : []),
  ];

  return {
    vectorIdeas: vectors,
    imageIdeas: images,
    keywords: [...new Set(keywords)],
  };
}
