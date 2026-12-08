// Feature 7: Urdu script and Roman Urdu support for the OFFLINE rules parser.
// (The AI providers understand Urdu directly; this keeps the fallback useful.)
// Urdu-script words are mapped to the Roman Urdu / English words the rules already know.

export const URDU_WORDS = {
  // food
  بریانی: 'biryani', برگر: 'burger', زنگر: 'zinger', پیزا: 'pizza', چائے: 'chai', چائ: 'chai', کڑاہی: 'karahi', کڑھائی: 'karahi',
  نہاری: 'nihari', حلیم: 'haleem', شوارما: 'shawarma', شاورما: 'shawarma', تکہ: 'tikka', تکے: 'tikka', کباب: 'kabab', پلاؤ: 'pulao',
  نان: 'naan', روٹی: 'roti', پراٹھا: 'paratha', پراٹھے: 'paratha', چکن: 'chicken', مرغی: 'chicken', مٹن: 'mutton', بیف: 'beef',
  فرائز: 'fries', چپس: 'chips', پیپسی: 'pepsi', کوک: 'coke', پانی: 'water', لسی: 'lassi', سموسہ: 'samosa', سموسے: 'samosa',
  چاٹ: 'chaat', سینڈوچ: 'sandwich', کافی: 'coffee', مچھلی: 'fish', دال: 'daal', سبزی: 'sabzi', بروسٹ: 'broast', چاول: 'chawal',
  آئسکریم: 'ice cream', ڈیزرٹ: 'dessert', کھانا: 'khana', کھانے: 'khana', چائنیز: 'chinese', پیاز: 'pyaz', مرچ: 'mirch', انڈا: 'anda',
  // numbers
  ایک: 'ek', دو: 'do', تین: 'teen', چار: 'char', پانچ: 'panch', چھ: 'chay', سات: 'saat', آٹھ: 'aath', نو: 'nau', دس: 'das',
  سو: 'sau', ہزار: 'hazar',
  // filters and commands
  سستا: 'sasta', سستی: 'sasta', سستے: 'sasta', تیز: 'tez', تیکھا: 'teekha', تیکھی: 'teekha', تیکھے: 'teekha', مصالحے: 'masala',
  قریب: 'qareeb', نزدیک: 'nazdeek', پاس: 'paas', کھلا: 'khula', کھلی: 'khula', کھلے: 'khula', ابھی: 'abhi', اور: 'aur',
  نہیں: 'nahi', نہ: 'nahi', ہاں: 'haan', جی: 'ji', بس: 'bas', رکو: 'ruko', رک: 'ruk', واپس: 'wapas', ہٹا: 'hata', ہٹاؤ: 'hatao',
  ہٹادو: 'hata do', نکالو: 'nikalo', کر: 'kar', کرو: 'karo', چاہیے: 'chahiye', چاہئے: 'chahiye', دکھاؤ: 'dikhao',
  بتاؤ: 'batao', کم: 'kam', سے: 'se', تک: 'tak', روپے: 'rupees', روپیہ: 'rupees', اچھا: 'acha', اچھی: 'acha', بہترین: 'best',
  آرڈر: 'order', مزید: 'more', مدد: 'madad', جگہ: 'jagah', کوئی: 'koi', بغیر: 'bina', والا: 'wala', والی: 'wali', ڈالو: 'add karo',
  شامل: 'add', بنا: 'bina', میں: 'mein', مجھے: 'mujhe', کیا: 'kya', ہے: 'hai', ٹھیک: 'theek', غلط: 'galat', ختم: 'bas itna',
}

const URDU_DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9', '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' }

const hasUrdu = (t) => /[؀-ۿ]/.test(t)

/** Replace Urdu-script words with the Roman Urdu / English words the rules understand. */
export function transliterateUrdu(text) {
  let t = String(text || '').replace(/[۰-۹٠-٩]/g, (d) => URDU_DIGITS[d])
  if (!hasUrdu(t)) return t
  t = t.replace(/[۔،؟!؛]/g, ' ')
  return t
    .split(/\s+/)
    .map((w) => URDU_WORDS[w] ?? w)
    .join(' ')
}

// Roman Urdu / English number phrases -> digits: "paanch sau" -> 500, "dedh hazar" -> 1500
const UNITS = { ek: 1, aik: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, panch: 5, paanch: 5, five: 5, chay: 6, chhe: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10 }
const FRACTION = { dedh: 1.5, dhai: 2.5, sava: 1.25, sawa: 1.25 }

export function numberPhrasesToDigits(text) {
  const unit = Object.keys({ ...UNITS, ...FRACTION }).join('|')
  return String(text || '')
    .replace(new RegExp(`\\b(${unit}) (sau|so|hundred)\\b`, 'gi'), (_, n) => String(Math.round((UNITS[n.toLowerCase()] ?? FRACTION[n.toLowerCase()]) * 100)))
    .replace(new RegExp(`\\b(${unit}) (hazar|hazaar|hazaar|thousand|k)\\b`, 'gi'), (_, n) => String(Math.round((UNITS[n.toLowerCase()] ?? FRACTION[n.toLowerCase()]) * 1000)))
    .replace(/\b(\d+) (sau|hundred)\b/gi, (_, n) => String(Number(n) * 100))
    .replace(/\b(\d+) (hazar|hazaar|thousand)\b/gi, (_, n) => String(Number(n) * 1000))
}

// Roman Urdu food words -> English menu words, for modifiers/exclusions ("bina pyaz" -> "no onion")
export const ROMAN_FOOD = { pyaz: 'onion', piyaz: 'onion', mirch: 'chilli', anda: 'egg', aloo: 'potato', murgh: 'chicken', murghi: 'chicken', gosht: 'meat', chawal: 'rice', pani: 'water', doodh: 'milk', cheeni: 'sugar', namak: 'salt', tamatar: 'tomato', lehsan: 'garlic', dahi: 'yogurt', makhan: 'butter' }
export const toEnglishFood = (w) => ROMAN_FOOD[w] || w
