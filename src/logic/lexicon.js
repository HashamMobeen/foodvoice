// Word lists used by the rule-based parser. English + Roman Urdu.
// Kept in one place so they are easy to extend after usability testing.

export const NUMBER_WORDS = {
  a: 1, an: 1, one: 1, single: 1, two: 2, couple: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12,
  // Roman Urdu
  ek: 1, aik: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5,
  chay: 6, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
}

// keyword -> cuisine tags (values follow OpenStreetMap "cuisine" tag style)
export const CUISINE_KEYWORDS = {
  biryani: ['biryani', 'pakistani'],
  pulao: ['pakistani'],
  karahi: ['pakistani'],
  nihari: ['pakistani'],
  haleem: ['pakistani'],
  desi: ['pakistani', 'regional'],
  pakistani: ['pakistani'],
  bbq: ['bbq', 'barbecue'],
  barbecue: ['bbq', 'barbecue'],
  tikka: ['bbq'],
  kabab: ['bbq', 'kebab'],
  kebab: ['bbq', 'kebab'],
  seekh: ['bbq'],
  burger: ['burger'],
  burgers: ['burger'],
  zinger: ['burger', 'chicken'],
  pizza: ['pizza'],
  chinese: ['chinese'],
  chowmein: ['chinese'],
  'chow mein': ['chinese'],
  shawarma: ['shawarma', 'arab'],
  broast: ['chicken'],
  'fried chicken': ['chicken'],
  wings: ['chicken'],
  fries: ['fast_food', 'burger'],
  'fast food': ['fast_food'],
  sandwich: ['sandwich'],
  pasta: ['italian'],
  italian: ['italian'],
  steak: ['steak_house'],
  sushi: ['japanese', 'sushi'],
  japanese: ['japanese'],
  thai: ['thai'],
  coffee: ['coffee_shop'],
  cafe: ['coffee_shop', 'cafe'],
  chai: ['tea'],
  tea: ['tea'],
  dessert: ['dessert', 'ice_cream'],
  desserts: ['dessert', 'ice_cream'],
  'ice cream': ['ice_cream'],
  paratha: ['breakfast', 'pakistani'],
  'halwa puri': ['breakfast', 'pakistani'],
  breakfast: ['breakfast'],
  'sea food': ['seafood'],
  seafood: ['seafood'],
  fish: ['seafood', 'fish'],
  afghani: ['afghan'],
  turkish: ['turkish'],
  korean: ['korean'],
}

export const PATTERNS = {
  stop: /\b(stop|ruk(o|ja)?|chup|enough|be quiet|shut up|bas karo)\b/,
  undo: /\b(undo|go back|take (that|it) back|wapas( karo)?|pehle wala)\b/,
  help: /\b(help|what can i (say|do)|madad|how does this work)\b/,
  reorder: /\b(my usual|the usual|usual order|same as (last time|before|usual)|reorder|order (it )?again|repeat (my )?(last |previous )?order|last order|wahi (wala|jo)|pichli baar|hamesha wala)\b/,
  recommend: /\b(recommend|suggest|what should i (eat|order|get)|surprise me|any ideas|kya khaun|kya khayen|kuch (acha|achha) (batao|suggest))\b/,
  more: /^(show |read |tell me )?(me )?(more|next|aur|aur dikhao|aur batao|next ones?)( please| options| results)?$|\bwant more\b|\bshow more\b/,
  checkout: /\b(check ?out|place (the |my )?order|that'?s all|bas itna|order kar do|order karo|proceed to pay|done ordering)\b/,
  confirm: /^(yes|yeah|yep|yup|sure|haan|han|ji|jee|ji haan|confirm|correct|right|ok|okay|theek hai|thik hai|do it|go ahead)\b/,
  deny: /^(no|nope|nah|nahi|nahin|cancel|don'?t)( thanks| please)?$/,
  correctionLead: /^(no|nahi|nahin|nope|actually|wait|sorry|i mean)\b/,
  correctionBody: /\b(make (that|it)|change (that|it)( to)?|instead|i meant|not \w+ but|(\d+|ek|aik|do|teen|char|chaar|panch|paanch) (kar|karo) (do|dein|den|dijiye))\b/,
  remove: /\b(remove|delete|drop|take out|hata(o|do)?|nikal(o|do)?)\b/,
  add: /\b(add|i want|i'?d like|get me|give me|order|bring|chahiye|de do|dedo|mangwa(o|do)|lao)\b/,
  searchCue: /\b(find|show|search|looking for|where|which|places?|restaurants?|spots?|options?|recommend|suggest|best|nearby|near|around|open|cheap|budget|under|below|kahan|dikhao|batao|koi)\b/,

  spicy: /\b(spicy|hot and spicy|teekh?a|tez|mirch(on)? wala|chatpata)\b/,
  notSpicy: /\b(not spicy|mild|no spice|kam mirch|less spicy)\b/,
  cheap: /\b(cheap|cheapest|budget|affordable|inexpensive|sasta|sast[ie]|kam paise|low price)\b/,
  pricey: /\b(expensive|fancy|premium|fine dining|mehnga)\b/,
  openNow: /\b(open now|open right now|currently open|still open|abhi khula|khula ho|khuli ho|open ho|open)\b/,
  nearMe: /\b(near me|nearby|nearest|closest|close by|around me|around here|nazdeek|qareeb|paas (mein|me)|walking distance)\b/,
  halal: /\b(halal)\b/,
  vegetarian: /\b(veg|vegetarian|vegan|no meat|sabzi|sabzi wala|meat ?free)\b/,
  goodRating: /\b(best|top rated|highly rated|good rating|well rated|acha|achha|zabardast|famous)\b/,
  maxPrice: /\b(?:under|below|less than|within|max(?:imum)?|up ?to|budget(?: of| is)?)\s*(?:rs\.?|pkr|rupees)?\s*(\d{2,6})\b|\b(\d{2,6})\s*(?:rs\.?|pkr|rupees)?\s*(?:se kam|tak|ke andar|or less|max)\b/,
  minRating: /\b(?:rated|rating|ratings?)\s*(?:above|over|at least|of)?\s*(\d(?:\.\d)?)\s*\+?|\b(\d(?:\.\d)?)\s*(?:\+|stars?|star and above)\b/,
  maxDistance: /\b(?:within|under|less than)\s*(\d+(?:\.\d+)?)\s*(km|kilometers?|kilometres?|m|meters?|metres?)\b/,
  exclude: /\b(?:no|without|bina|hold the|except)\s+([a-z]+(?:\s+[a-z]+)?)/g,
}

export const ROMAN_URDU_MARKERS = new Set([
  'mujhe', 'chahiye', 'kahan', 'kya', 'hai', 'hain', 'aur', 'nahi', 'nahin', 'sasta', 'teekha',
  'khula', 'nazdeek', 'qareeb', 'dikhao', 'batao', 'karo', 'kar', 'do', 'wala', 'wali', 'bhai',
  'yaar', 'acha', 'achha', 'haan', 'ji', 'bas', 'abhi', 'mein', 'se', 'kam', 'tak', 'bina', 'koi',
  'hata', 'wapas', 'mangwa', 'lao', 'dedo', 'de', 'ka', 'ki', 'ke', 'ek', 'aik', 'teen', 'char',
])

// Filler words stripped from item names
export const FILLER = /\b(please|plz|pls|i want|i'?d like|can i (get|have)|could i (get|have)|get me|give me|add|order|also|bhi|mujhe|chahiye|de do|dedo|lao|mangwa(o|do)?|to (my|the) cart|in (my|the) cart|for me|some|the|my)\b/g
