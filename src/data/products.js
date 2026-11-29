// Catalogues: supermarket aisles, souk trades and the station cafe. Prices in Tunisian dinars with
// millimes (1 DT = 1000 millimes), names in English / Arabic.
//
// Row: [id, English, Arabic, price DT, pack colour, effect | null, pack shape, brand, brand colour]
//   pack shape: carton bottle can tube jar bag box tray loaf pack
// Brand names identify products as they are sold in Tunisia; no logos are reproduced and no partnership
// with any brand is implied. Prices are typical shelf prices, rounded.
// A few items do something in the game: engine oil repairs the car, an energy drink refills the nitro.
const R = (id, en, ar, price, color, pack, brand = null, accent = null, fx = null) => [id, en, ar, price, color, fx, pack, brand, accent];

export const AISLES = {
  grocery: { en: 'Grocery', ar: 'مواد غذائية', color: '#d9a441', items: [
    R('couscous', 'Couscous, medium grain 1 kg', 'كسكسي متوسّط 1 كغ', 1.650, '#e8c46a', 'bag'),
    R('mhamsa', 'Mhamsa (hand-rolled couscous) 1 kg', 'محمصة 1 كغ', 3.900, '#d9b26a', 'bag'),
    R('spaghetti', 'Spaghetti no. 3, 500 g', 'معكرونة سباقيتي 500 غ', 0.900, '#e6b04a', 'bag'),
    R('lsan', 'Lsan asfour pasta (orzo) 500 g', 'لسان العصفور 500 غ', 0.950, '#f0c860', 'bag'),
    R('semolina', 'Durum semolina 1 kg', 'سميد 1 كغ', 1.250, '#f0d78a', 'bag'),
    R('flour', 'Flour 1 kg', 'فارينة 1 كغ', 0.900, '#f4efe2', 'bag'),
    R('sugar', 'Sugar 1 kg', 'سكّر 1 كغ', 1.400, '#ffffff', 'bag'),
    R('sunoil', 'Sunflower oil 1 L', 'زيت نباتي 1 ل', 5.800, '#f2d24a', 'bottle'),
    R('tea', 'Green tea 200 g', 'تاي أخضر 200 غ', 3.900, '#2c7a55', 'box'),
    R('coffee', 'Ground coffee 250 g', 'قهوة مرحية 250 غ', 7.500, '#5a3a22', 'pack'),
    R('chickpeas', 'Chickpeas 1 kg', 'حمّص 1 كغ', 4.200, '#d9b26a', 'bag'),
    R('lentils', 'Lentils 1 kg', 'عدس 1 كغ', 4.600, '#8a5a2a', 'bag'),
  ] },
  local: { en: 'Tunisian specialities', ar: 'منتوجات تونسية', color: '#c8001a', items: [
    R('harissa', 'Cap Bon harissa, tube 135 g', 'هريسة الوطن القبلي 135 غ', 1.950, '#c8001a', 'tube', 'Cap Bon', '#f2c200'),
    R('sicam_tomato', 'Sicam double tomato concentrate 400 g', 'طماطم مركّزة سيكام 400 غ', 2.450, '#c8001a', 'can', 'Sicam', '#1f8a3a'),
    R('sicam_harissa', 'Sicam harissa, can 135 g', 'هريسة سيكام 135 غ', 1.300, '#b5121b', 'can', 'Sicam', '#1f8a3a'),
    R('oliveoil', 'Extra-virgin olive oil 1 L', 'زيت زيتون بكر 1 ل', 16.500, '#8a9a2a', 'bottle'),
    R('tuna', 'Tuna in olive oil 160 g', 'تنّ بزيت الزيتون 160 غ', 5.900, '#1f5fae', 'can'),
    R('dates', 'Deglet Nour dates 1 kg', 'دقلة النور 1 كغ', 12.000, '#8a5a2b', 'box'),
    R('bsissa', 'Bsissa 500 g', 'بسيسة 500 غ', 6.500, '#a47a4a', 'bag'),
    R('tabil', 'Tabil spice mix 100 g', 'تابل 100 غ', 2.200, '#7a5a2a', 'jar'),
    R('capbon_capers', 'Cap Bon capers 200 g', 'كبّار الوطن القبلي 200 غ', 3.800, '#4f7a3a', 'jar', 'Cap Bon', '#f2c200'),
    R('zgougou', 'Zgougou (Aleppo pine seeds) 250 g', 'زقوقو 250 غ', 14.000, '#4a3a2a', 'bag'),
  ] },
  drinks: { en: 'Drinks', ar: 'مشروبات', color: '#1f5fae', items: [
    R('safia', 'Safia natural mineral water 1.5 L', 'ماء صافية 1.5 ل', 0.900, '#9ad3ec', 'bottle', 'Safia', '#1a8fd1'),
    R('safia6', 'Safia water, pack of 6 x 1.5 L', 'ماء صافية 6 × 1.5 ل', 5.200, '#9ad3ec', 'pack', 'Safia', '#1a8fd1'),
    R('boga_cidre', 'Boga Cidre 1 L (SFBT)', 'بوقا سيدر 1 ل', 1.650, '#3aa04a', 'bottle', 'Boga', '#e2001a'),
    R('boga_lemon', 'Boga lemon, can 33 cl (SFBT)', 'بوقا ليمون 33 صل', 0.900, '#f2c200', 'can', 'Boga', '#e2001a'),
    R('juice', 'Orange juice 1 L', 'عصير برتقال 1 ل', 3.200, '#f39200', 'carton'),
    R('lben', 'Lben (fermented milk) 1 L', 'لبن 1 ل', 1.300, '#f4f4f2', 'carton'),
    R('energy', 'Energy drink (refills nitro)', 'مشروب طاقة (يملأ النيترو)', 2.900, '#2b2d31', 'can', null, null, 'nitro'),
  ] },
  fresh: { en: 'Dairy & fresh', ar: 'الألبان والمنتجات الطازجة', color: '#2c7a55', items: [
    R('delice_milk', 'Délice half-skimmed milk 1 L', 'حليب ديليس نصف دسم 1 ل', 1.420, '#ffffff', 'carton', 'Délice', '#0a4fa3'),
    R('vitalait_milk', 'Vitalait full-cream milk 1 L', 'حليب فيتالي كامل الدسم 1 ل', 1.420, '#ffffff', 'carton', 'Vitalait', '#1f8a3a'),
    R('delice_danup', 'Délice Danup strawberry drink 320 g', 'دانوب ديليس فراولة 320 غ', 0.950, '#f6c3d6', 'bottle', 'Délice', '#e2367a'),
    R('vitalait_yaourt', 'Vitalait yoghurts x4', 'ياغرط فيتالي ×4', 2.100, '#f4f4f2', 'tray', 'Vitalait', '#1f8a3a'),
    R('rayeb', 'Rayeb 1 L', 'رايب 1 ل', 1.350, '#f7f4ec', 'carton'),
    R('jben', 'Fresh cheese (jben) 250 g', 'جبن طري 250 غ', 3.200, '#f6efd8', 'tray'),
    R('butter', 'Butter 200 g', 'زبدة 200 غ', 4.900, '#f6e3a0', 'pack'),
    R('eggs', 'Eggs x10', 'عظم ×10', 4.300, '#efe3cc', 'tray'),
    R('mazraa_salami', 'El Mazraa turkey salami 200 g', 'سلامي ديك رومي المزرعة 200 غ', 4.500, '#e7a3a0', 'pack', 'El Mazraa', '#d4202a'),
    R('mazraa_chicken', 'El Mazraa chicken breast 500 g', 'صدر دجاج المزرعة 500 غ', 9.800, '#f0c7b0', 'tray', 'El Mazraa', '#d4202a'),
  ] },
  bakery: { en: 'Bakery & Tunisian sweets', ar: 'المخبزة والحلويات التونسية', color: '#b8862e', items: [
    R('baguette', 'Baguette', 'خبزة باقات', 0.200, '#d9a95a', 'loaf'),
    R('tabouna', 'Tabouna bread', 'خبز طابونة', 0.600, '#c98a3a', 'loaf'),
    R('mlawi', 'Mlawi flatbread', 'ملاوي', 0.800, '#e6c27a', 'loaf'),
    R('chapati', 'Chapati (tuna, egg, harissa)', 'شباتي بالتنّ والعظم والهريسة', 3.500, '#e0b060', 'loaf'),
    R('bambalouni', 'Bambalouni', 'بمبالوني', 0.700, '#e8b04a', 'loaf'),
    R('makroudh', 'Kairouan makroudh 500 g', 'مقروض القيروان 500 غ', 8.000, '#b8862e', 'box'),
    R('baklawa', 'Baklawa 500 g', 'بقلاوة 500 غ', 22.000, '#d9aa3f', 'box'),
    R('ghraiba', 'Ghraiba 500 g', 'غريبة 500 غ', 9.000, '#efe0b8', 'box'),
    R('kaak_warka', 'Kaak warka 500 g', 'كعك ورقة 500 غ', 18.000, '#f4ead2', 'box'),
    R('zlabia', 'Zlabia and mkharek 500 g', 'زلابية ومخارق 500 غ', 6.000, '#e8a23a', 'box'),
  ] },
  snacks: { en: 'Snacks', ar: 'مقرمشات وحلويات', color: '#e8792a', items: [
    R('garci', 'Garci biscuits 200 g', 'بسكويت قارسي 200 غ', 1.500, '#e8c46a', 'pack', 'Garci', '#7a2f2f'),
    R('wafer', 'Chocolate wafer bar', 'قوفريت بالشكلاطة', 0.600, '#5a3a22', 'pack'),
    R('crisps', 'Potato crisps 100 g', 'شيبس 100 غ', 1.200, '#f2c200', 'bag'),
    R('glibettes', 'Glibettes (sunflower seeds) 200 g', 'قلوب 200 غ', 2.000, '#3a3a3a', 'bag'),
    R('almonds', 'Roasted almonds 200 g', 'لوز محمّص 200 غ', 7.500, '#c98a5a', 'bag'),
    R('pistachio', 'Pistachios 200 g', 'فستق 200 غ', 9.000, '#9ab05a', 'bag'),
    R('halwa', 'Halwa chamia 400 g', 'حلوى شامية 400 غ', 5.500, '#d9c08a', 'tray'),
  ] },
  household: { en: 'Household', ar: 'مواد التنظيف والمنزل', color: '#6a2c91', items: [
    R('detergent', 'Washing powder 2 kg', 'مسحوق غسيل 2 كغ', 11.900, '#1f5fae', 'box'),
    R('soap', 'Olive-oil soap', 'صابون زيت الزيتون', 1.800, '#c9c27a', 'pack'),
    R('dish', 'Dish soap 750 ml', 'سائل جلي 750 مل', 2.900, '#2c7a55', 'bottle'),
    R('javel', 'Bleach 1 L', 'جافال 1 ل', 1.100, '#f4f4f2', 'bottle'),
    R('tissues', 'Tissues x10', 'محارم ×10', 2.200, '#f4f4f2', 'pack'),
    R('bulbs', 'LED bulbs x2', 'مصابيح ×2', 7.900, '#ffe27a', 'box'),
  ] },
  car: { en: 'Car care', ar: 'العناية بالسيارة', color: '#2b2d31', items: [
    R('oil', 'Engine oil 4 L (repairs 10%)', 'زيت محرّك 4 ل (إصلاح 10%)', 55.000, '#e0a020', 'bottle', null, null, 'repair'),
    R('coolant', 'Coolant 1 L', 'سائل تبريد 1 ل', 8.900, '#2c9a55', 'bottle'),
    R('washer', 'Screen-wash 2 L', 'سائل البلّور 2 ل', 4.900, '#4a9ae0', 'bottle'),
    R('triangle', 'Warning triangle', 'مثلّث التنبيه', 15.000, '#c8001a', 'box'),
    R('firstaid', 'First-aid kit', 'حقيبة إسعافات أوّلية', 25.000, '#f4f4f2', 'box'),
  ] },
};
export const SOUK_TRADES = {
  textiles: { en: 'Textiles & blankets', ar: 'المنسوجات والأغطية', items: [R('blanket', 'Striped wool blanket', 'غطاء صوف مخطّط', 45, '#e85d1a', 'pack'), R('fouta', 'Cotton fouta', 'فوطة قطنية', 18, '#1f5fae', 'pack'), R('scarf', 'Silk scarf', 'وشاح حريري', 30, '#c2306a', 'pack'), R('jebba', 'Linen jebba', 'جبّة كتّان', 120, '#efe9d6', 'pack')] },
  slippers: { en: 'Leather slippers', ar: 'البلغة والجلد', items: [R('balgha', 'Yellow balgha slippers', 'بلغة صفراء', 35, '#e8b33a', 'pack'), R('sandals', 'Leather sandals', 'صندل جلد', 40, '#8a5a2b', 'pack'), R('bag', 'Leather bag', 'حقيبة جلد', 75, '#5a3a22', 'pack')] },
  pottery: { en: 'Pottery', ar: 'الفخار', items: [R('jar', 'Painted Nabeul jar', 'جرّة نابل مرسومة', 28, '#1d63b0', 'jar'), R('plate', 'Ceramic plate', 'صحن خزف', 15, '#2c7a55', 'tray'), R('tajine', 'Clay tajine', 'طاجين طين', 22, '#b0613a', 'jar')] },
  spices: { en: 'Spices & perfumes', ar: 'العطارة والعطور', items: [R('cumin', 'Cumin 250 g', 'كمّون 250 غ', 6, '#8a5a2a', 'bag'), R('caraway', 'Caraway 250 g', 'كروية 250 غ', 6, '#5a4a2a', 'bag'), R('saffron', 'Saffron 1 g', 'زعفران 1 غ', 20, '#d9531a', 'jar'),
    R('jasmine', 'Jasmine perfume', 'عطر الياسمين', 25, '#f4f4f2', 'bottle'), R('rosewater', 'Rose water', 'ماء الورد', 8, '#e2548a', 'bottle')] },
  crafts: { en: 'Crafts & souvenirs', ar: 'الصناعات التقليدية', items: [R('chechia', 'Red chechia', 'شاشية حمراء', 30, '#b3121f', 'pack'), R('lantern', 'Brass lantern', 'فانوس نحاسي', 55, '#d9aa3f', 'jar'),
    R('birdcage', 'Sidi Bou Said birdcage', 'قفص سيدي بوسعيد', 40, '#1d63b0', 'box'), R('kilim', 'Small kilim', 'كليم صغير', 90, '#a0322a', 'pack'), R('teaset', 'Mint-tea set', 'طقم تاي', 35, '#c9a050', 'box')] },
  sweets: { en: 'Traditional sweets', ar: 'الحلويات التقليدية', items: [R('s_makroudh', 'Makroudh, by the kilo', 'مقروض بالكيلو', 14, '#b8862e', 'tray'), R('s_baklawa', 'Baklawa, by the kilo', 'بقلاوة بالكيلو', 40, '#d9aa3f', 'tray'),
    R('s_yoyo', 'Yoyo doughnuts x6', 'يويو ×6', 4, '#e8a23a', 'tray'), R('s_samsa', 'Samsa with almonds x6', 'صمصة باللوز ×6', 9, '#efd08a', 'tray')] },
  bread: { en: 'Bakery', ar: 'المخبزة', items: [R('b_tabouna', 'Tabouna bread', 'خبز طابونة', 0.6, '#c98a3a', 'loaf'), R('b_mlawi', 'Mlawi with harissa and egg', 'ملاوي بالهريسة والعظم', 2, '#e6c27a', 'loaf'),
    R('b_chapati', 'Chapati sandwich', 'شباتي', 3.5, '#e0b060', 'loaf'), R('b_bambalouni', 'Bambalouni with sugar', 'بمبالوني بالسكّر', 0.7, '#e8b04a', 'loaf')] },
};
export const SNACKS = { en: 'Station cafe', ar: 'مقهى المحطة', items: [R('express', 'Espresso', 'قهوة إكسبراس', 1.2, '#3a2a1a', 'can'), R('capucin', 'Kapusan (milky espresso)', 'كابوسان', 1.4, '#8a6a4a', 'can'),
  R('casse', 'Tuna sandwich (kaskrout)', 'كسكروت تنّ', 4, '#d9a95a', 'loaf'), R('fricasse', 'Fricasse (fried filled bun)', 'فريكاسي', 1.5, '#e0b060', 'loaf'), R('c_chapati', 'Chapati', 'شباتي', 3.5, '#e0b060', 'loaf'),
  R('c_mlawi', 'Mlawi', 'ملاوي', 1.5, '#e6c27a', 'loaf'), R('c_safia', 'Safia water 0.5 L', 'ماء صافية 0.5 ل', 0.6, '#9ad3ec', 'bottle', 'Safia', '#1a8fd1'), R('c_boga', 'Boga, can 33 cl', 'بوقا 33 صل', 1.2, '#3aa04a', 'can', 'Boga', '#e2001a')] };
// which aisles a store has, in order of its shelf rows (hypermarkets have all of them)
export const STORE_AISLES = ['grocery', 'drinks', 'local', 'snacks', 'bakery', 'household', 'car'];
export const fmtDT = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(3));
