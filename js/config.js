// راديو محمود أبو المجد — إعدادات عامة
export const API_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://fi1.api.radio-browser.info',
  'https://all.api.radio-browser.info',
];

// الدول العربية أولًا (أسماء من Intl، الترتيب من هنا)
export const ARAB_COUNTRIES = [
  'EG', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'JO', 'LB', 'SY', 'IQ', 'PS',
  'YE', 'SD', 'LY', 'TN', 'DZ', 'MA', 'MR', 'SO', 'DJ', 'KM',
];

export const ARAB_SET = new Set(ARAB_COUNTRIES);

// شعار المحطة: بعض الروابط مكسورة أو بطيئة — نستبدلها بأيقونة افتراضية
export const FALLBACK_LOGO = './icons/station-fallback.svg';

export const PAGE_SIZE = 250;      // محطات تُجلب للدولة الواحدة
export const SEARCH_LIMIT = 80;    // نتائج البحث
export const RECENTS_MAX = 40;
export const STORE_KEY = 'mjd-radio:v1';

export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIB = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

// أسماء دول عربية احتياطية لو Intl.DisplayNames مش متاحة
export const COUNTRY_FALLBACK_AR = {
  EG: 'مصر', SA: 'السعودية', AE: 'الإمارات', KW: 'الكويت', QA: 'قطر',
  BH: 'البحرين', OM: 'عُمان', JO: 'الأردن', LB: 'لبنان', SY: 'سوريا',
  IQ: 'العراق', PS: 'فلسطين', YE: 'اليمن', SD: 'السودان', LY: 'ليبيا',
  TN: 'تونس', DZ: 'الجزائر', MA: 'المغرب', MR: 'موريتانيا', SO: 'الصومال',
  DJ: 'جيبوتي', KM: 'جزر القمر', TR: 'تركيا', US: 'الولايات المتحدة',
  GB: 'المملكة المتحدة', FR: 'فرنسا', DE: 'ألمانيا', IN: 'الهند',
  PK: 'باكستان', ID: 'إندونيسيا', MY: 'ماليزيا', RU: 'روسيا', BR: 'البرازيل',
  CA: 'كندا', IT: 'إيطاليا', ES: 'إسبانيا', NL: 'هولندا', SE: 'السويد',
  GR: 'اليونان', IR: 'إيران', AF: 'أفغانستان', CN: 'الصين', JP: 'اليابان',
  KR: 'كوريا الجنوبية', AU: 'أستراليا', MX: 'المكسيك', AR: 'الأرجنتين',
};

const displayNames = (() => {
  try {
    return new Intl.DisplayNames(['ar'], { type: 'region' });
  } catch (_) {
    return null;
  }
})();

export function countryName(code, fallbackEn) {
  if (!code) return fallbackEn || 'غير معروف';
  if (displayNames) {
    try {
      const n = displayNames.of(code.toUpperCase());
      if (n && n !== code.toUpperCase()) return n;
    } catch (_) { /* ignore */ }
  }
  return COUNTRY_FALLBACK_AR[code] || fallbackEn || code;
}

export const ARABIC_LABEL = {
  play: 'تشغيل', pause: 'إيقاف مؤقت', favorites: 'المفضلة', recents: 'آخر ما سمعت',
};
