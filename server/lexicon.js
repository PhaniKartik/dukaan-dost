// Multilingual keyword lexicon for the rule-based command parser.
// Covers English, Hinglish/Hindi (Devanagari), Tenglish/Telugu, Tamil and Kannada.
// Matching is done on normalised tokens with `startsWith`, so list word STEMS
// (e.g. "bech" matches bech, becha, beche, bechi, bech diye).

export const INTENT_WORDS = {
  add: [
    // English
    'add', 'added', 'receiv', 'arriv', 'came', 'got', 'purchas', 'bought', 'incoming',
    // Hinglish
    'aaye', 'aaya', 'aayi', 'aai', 'aye', 'aya', 'ayi', 'aagaye', 'aagaya', 'mila', 'mile', 'kharid',
    // Tenglish / Tamil / Kannada romanised
    'vachay', 'vachin', 'vachchay', 'vachchin', 'konna', 'techa', 'vandh', 'vanthu', 'bandide', 'bantu', 'banthu',
    // Devanagari
    'आए', 'आये', 'आया', 'आई', 'आयी', 'मिले', 'मिला', 'खरीद', 'जोड़', 'जोड',
    // Telugu
    'వచ్చా', 'వచ్చి', 'వచ్చిం', 'కొన్నా', 'తెచ్చా', 'జోడించ', 'వచ్చాయ',
    // Tamil
    'வந்த', 'வந்துச்சு', 'வாங்கின',
    // Kannada
    'ಬಂತು', 'ಬಂದಿದೆ', 'ಬಂದವು', 'ತಂದೆ',
  ],
  addPhrases: ['aa gaye', 'aa gaya', 'aa gayi', 'aa gai', 'आ गए', 'आ गये', 'आ गया', 'आ गई', 'came in', 'stock in'],
  sell: [
    'sold', 'sell', 'sale', 'deduct', 'subtract', 'minus', 'bech', 'bik', 'amma', 'ammu', 'vitt', 'vith', 'maari', 'maaraata',
    'बेच', 'बिक', 'सेल',
    'అమ్మా', 'అమ్మే', 'అమ్ముడ', 'అమ్మి', 'సేల్',
    'விற்ற', 'வித்த', 'விற்பனை',
    'ಮಾರಿದ', 'ಮಾರಾಟ', 'ಮಾರಿ',
  ],
  check: [
    'kitn', 'bach', 'how', 'remain', 'left', 'check', 'enta', 'enni', 'migil', 'evvalavu', 'ethana', 'eshtu', 'ulid',
    'कितन', 'बचा', 'बचे', 'बची', 'चेक',
    'ఎంత', 'ఎన్ని', 'మిగిలి', 'చెక్',
    'எவ்வளவு', 'எத்தனை', 'மீதி',
    'ಎಷ್ಟು', 'ಉಳಿದ',
  ],
  order: [
    'order', 'reorder', 'restock', 'mangwa', 'mangva', 'manga', 'teppinch',
    'मंगवा', 'मँगवा', 'मंगा', 'ऑर्डर', 'आर्डर',
    'ఆర్డర్', 'తెప్పించ',
    'ஆர்டர்',
    'ಆರ್ಡರ್',
  ],
  low: [
    'khatam', 'khatm', 'low', 'kam', 'takkuva', 'aipoy', 'kammi', 'kadime', 'kurai',
    'खत्म', 'ख़त्म', 'कम',
    'తక్కువ', 'అయిపోయ',
    'குறைவ', 'தீர்ந்த',
    'ಕಡಿಮೆ', 'ಖಾಲಿ',
  ],
  set: ['set', 'update', 'total', 'actual', 'सेट', 'అప్‌డేట్', 'సెట్'],
  stock: ['stock', 'स्टॉक', 'स्टाक', 'స్టాక్', 'ஸ்டாக்', 'ಸ್ಟಾಕ್'],
  credit: [
    'udh', 'udhar', 'credit', 'khata$', 'khaata$', 'khate$', 'appu', 'uddera', 'kadan', 'saala',
    'उधार', 'उधारी', 'खाता', 'खाते',
    'అప్పు', 'ఉద్దెర', 'ఖాతా',
    'கடன்', 'கணக்கு',
    'ಸಾಲ', 'ಖಾತೆ',
  ],
  pay: [
    'jama', 'paid', 'pay', 'chuka', 'wapas', 'vapas', 'lauta', 'kattadu', 'kattindi', 'katti', 'chellinch', 'return', 'settle',
    'जमा', 'चुका', 'वापस', 'लौटा', 'पेमेंट',
    'కట్టా', 'కట్టి', 'చెల్లించ', 'జమ',
    'கட்டின', 'கட்டி', 'செலுத்தின',
    'ಕಟ್ಟಿದ', 'ಪಾವತಿ', 'ಜಮಾ',
  ],
  // "gave" verbs: with a known customer + amount and no credit word => payment
  gave: ['diye', 'diya', 'de gaya', 'de gayi', 'icch', 'ichch', 'दिए', 'दिये', 'दिया', 'दे गया', 'दे गई', 'ఇచ్చా', 'ఇచ్చి', 'கொடுத்த', 'ಕೊಟ್ಟ'],
  due: [
    'baaki', 'baki', 'bakaya', 'baakee', 'due', 'owe', 'owes', 'owed', 'balance', 'outstanding', 'paakki', 'baaki',
    'बाकी', 'बाक़ी', 'बकाया',
    'బాకీ',
    'பாக்கி',
    'ಬಾಕಿ',
  ],
  undo: [
    'undo', 'revert', 'rollback', 'pichla hatao', 'hatao', 'hata do', 'mitao',
    'वापस लो', 'पिछला हटाओ', 'हटाओ', 'हटा दो', 'मिटाओ',
    'వెనక్కి', 'తీసేయి', 'తీసెయ్యి',
    'நீக்கு', 'ரத்து செய்',
    'ತೆಗೆಯಿರಿ', 'ಹಿಂದಕ್ಕೆ',
  ],
};

export const UNIT_WORDS = {
  bag: ['bag', 'bags', 'bori', 'bora', 'boriya', 'basta', 'bastha', 'moottai', 'cheela', 'बोरी', 'बोरा', 'बोरियां', 'बैग', 'బస్తా', 'బ్యాగ్', 'மூட்டை', 'ಚೀಲ'],
  kg: ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'किलो', 'కిలో', 'కేజీ', 'கிலோ', 'ಕೆಜಿ', 'ಕಿಲೋ'],
  litre: ['litre', 'liter', 'litres', 'liters', 'ltr', 'लीटर', 'లీటర్', 'லிட்டர்', 'ಲೀಟರ್'],
  packet: ['packet', 'packets', 'pack', 'packs', 'pkt', 'paket', 'पैकेट', 'पाकेट', 'ప్యాకెట్', 'పాకెట్', 'பாக்கெட்', 'ಪ್ಯಾಕೆಟ್'],
  box: ['box', 'boxes', 'dabba', 'dabbe', 'carton', 'डिब्बा', 'डिब्बे', 'बॉक्स', 'డబ్బా', 'బాక్స్', 'பெட்டி', 'ಡಬ್ಬ', 'ಬಾಕ್ಸ್'],
  piece: ['piece', 'pieces', 'pcs', 'pc', 'nag', 'पीस', 'नग', 'ముక్క', 'పీస్', 'துண்டு', 'ಪೀಸ್'],
};

export const NUMBER_WORDS = {
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  // Hinglish (note: "do" deliberately omitted - it also means "give")
  ek: 1, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chah: 6, saat: 7, aath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, pandrah: 15, bees: 20, pachchis: 25, tees: 30, chalis: 40, pachas: 50, sau: 100,
  aadha: 0.5, dedh: 1.5, dhai: 2.5,
  // Devanagari
  'एक': 1, 'तीन': 3, 'चार': 4, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'पंद्रह': 15, 'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'सौ': 100,
  'आधा': 0.5, 'डेढ़': 1.5, 'डेढ': 1.5, 'ढाई': 2.5,
  // Telugu
  okati: 1, rendu: 2, moodu: 3, mudu: 3, naalugu: 4, aidu: 5, padi: 10, iravai: 20, vanda: 100,
  'ఒకటి': 1, 'ఒక': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8,
  'తొమ్మిది': 9, 'పది': 10, 'ఇరవై': 20, 'ముప్పై': 30, 'యాభై': 50, 'వంద': 100,
  // Tamil
  'ஒன்று': 1, 'இரண்டு': 2, 'மூன்று': 3, 'நான்கு': 4, 'ஐந்து': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8,
  'ஒன்பது': 9, 'பத்து': 10, 'இருபது': 20, 'ஐம்பது': 50, 'நூறு': 100,
  // Kannada
  'ಒಂದು': 1, 'ಎರಡು': 2, 'ಮೂರು': 3, 'ನಾಲ್ಕು': 4, 'ಐದು': 5, 'ಆರು': 6, 'ಏಳು': 7, 'ಎಂಟು': 8,
  'ಒಂಬತ್ತು': 9, 'ಹತ್ತು': 10, 'ಇಪ್ಪತ್ತು': 20, 'ಐವತ್ತು': 50, 'ನೂರು': 100,
};

export const MULTIPLIERS = {
  hundred: 100, sau: 100, 'सौ': 100, vanda: 100, 'వంద': 100, 'நூறு': 100, 'ನೂರು': 100,
  thousand: 1000, hazaar: 1000, hazar: 1000, 'हज़ार': 1000, 'हजार': 1000, veyyi: 1000, 'వెయ్యి': 1000, 'ஆயிரம்': 1000, 'ಸಾವಿರ': 1000,
};

export const CURRENCY_WORDS = ['rs', 'rupee', 'rupaye', 'rupay', 'rupiya', 'rupees', '₹', 'रुपये', 'रुपए', 'रुपया', 'రూపాయ', 'ரூபாய்', 'ರೂಪಾಯಿ'];

export const STOPWORDS = new Set([
  'hai', 'he', 'hain', 'ho', 'gaye', 'gaya', 'gayi', 'gai', 'ka', 'ki', 'ke', 'ko', 'ne', 'se', 'me', 'mein', 'aaj', 'abhi',
  'aur', 'the', 'a', 'an', 'of', 'today', 'is', 'are', 'have', 'has', 'i', 'we', 'to', 'please', 'bhai', 'ji', 'kar', 'karo',
  'karna', 'karne', 'hain', 'liya', 'liye', 'le', 'de', 'diye', 'diya', 'do', 'and', 'for', 'from', 'my', 'in', 'on', 'new',
  'naya', 'nayi', 'sir', 'madam', 'garu', 'kya', 'what', 'much', 'many', 'it', 'was', 'were', 'just', 'now', 'only',
  'है', 'हैं', 'हो', 'गए', 'गये', 'गया', 'गई', 'का', 'की', 'के', 'को', 'ने', 'से', 'में', 'आज', 'अभी', 'और', 'जी', 'भाई',
  'लिया', 'लिए', 'दिया', 'दिए', 'कर', 'करो', 'करना', 'करने', 'दो', 'दे', 'ले', 'क्या', 'नया', 'नई', 'था', 'थे', 'आ',
  'ఈరోజు', 'ఇవాళ', 'ఉంది', 'ఉన్నాయి', 'కి', 'కు', 'గా', 'గారు', 'నేను', 'మా', 'చేయి', 'చేయండి', 'కొత్త',
  'இன்று', 'உள்ளது', 'நான்', 'ಇವತ್ತು', 'ಇದೆ', 'ನಾನು',
  // verbs and fillers that surround a customer name in khata sentences
  'took', 'take', 'taken', 'give', 'gave', 'given', 'lent', 'borrow', 'borrowed', 'back', 'at', 'with', 'by', 'him', 'her', 'them',
  'need', 'want', 'must', 'ought', 'another', 'more', 'extra', 'additional', 'dena', 'dene', 'chukana', 'देना', 'देने', 'unko', 'unhe', 'inhe', 'unse', 'उनको', 'उन्हें',
  'had', 'said', 'told', 'she', 'he', 'me', 'you', 'will', 'would', 'should', 'could', 'didn', 'didnt', 'did', 'um', 'umm', 'uh', 'uhh', 'hmm', 'oh',
  'kiye', 'kiya', 'kijiye', 'likho', 'likh', 'likhna', 'likhiye', 'likhdo', 'daalo', 'daal', 'dalo', 'jodo', 'note', 'write', 'put', 'entry',
  'teeskunnadu', 'teeskundi', 'teesukunnadu', 'teesukundi', 'tisukunnadu', 'tisukundi', 'teeskunnaru', 'ichanu', 'ichchanu', 'ichadu', 'ichindi', 'raayi', 'rayi', 'raasko',
  'किए', 'किये', 'किया', 'कीजिए', 'लिखो', 'लिखिए', 'लिख', 'डालो', 'जोडो', 'एंट्री',
  'తీసుకున్నాడు', 'తీసుకుంది', 'తీసుకున్నారు', 'తీసుకున్నది', 'రాయి', 'రాయండి',
  'வாங்கினார்', 'வாங்கினாள்', 'வாங்கினான்', 'எழுது',
  'ತೆಗೆದುಕೊಂಡರು', 'ತೆಗೆದುಕೊಂಡ', 'ತೆಗೆದುಕೊಂಡಳು', 'ಬರೆ',
]);

// Respectful address words around a name ("Gupta uncle", "Sita amma"). They are
// dropped before parsing, so they never become part of a name or trigger a
// keyword ("amma" would otherwise look like Telugu "sold").
export const HONORIFICS = new Set([
  'ji', 'jee', 'bhai', 'bhaiya', 'bhaiyya', 'bhaisaab', 'didi', 'uncle', 'aunty', 'auntie', 'sahab', 'saheb', 'saab', 'seth', 'sethji',
  'bhabhi', 'chacha', 'chachi', 'kaka', 'kaki', 'mama', 'mami', 'mausi', 'dada', 'dadi', 'nana', 'nani', 'mr', 'mrs', 'ms', 'miss', 'shri', 'shrimati',
  'garu', 'gaaru', 'anna', 'akka', 'amma', 'ayya', 'babu', 'thatha', 'tatha', 'avva', 'appa', 'annaa', 'akkaa', 'sir', 'madam', 'avaru',
  'जी', 'भाई', 'भैया', 'दीदी', 'अंकल', 'आंटी', 'साहब', 'सेठ', 'भाभी', 'चाचा', 'चाची', 'काका', 'मामा', 'मौसी', 'श्री', 'श्रीमती',
  'గారు', 'అన్న', 'అక్క', 'అమ్మ', 'అయ్య', 'బాబు', 'తాత', 'మామ',
  'அண்ணா', 'அண்ணன்', 'அக்கா', 'அம்மா', 'ஐயா', 'சார்',
  'ಅಣ್ಣ', 'ಅಕ್ಕ', 'ಅಮ್ಮ', 'ಅವರು', 'ಸಾರ್', 'ಅಪ್ಪ',
]);

// Case markers. The word(s) right before one of these are usually the person:
// "Kamala NE 300 udhaar liya", "Raju KO 250 udhaar", "Kiran KA kitna baaki".
export const POSTPOSITIONS = new Set(['ne', 'ko', 'ka', 'ki', 'ke', 'se', 'ने', 'को', 'का', 'की', 'के', 'से']);
// English prepositions: the name follows ("credit of 500 TO Anil").
export const PREPOSITIONS = new Set(['to', 'from', 'by', 'for']);
// Case endings glued onto a name in Telugu, Tamil and Kannada ("రాజుకి", "ರಾಜುಗೆ").
// Longest first.
export const NAME_SUFFIXES = ['గారికి', 'வுக்கு', 'ுக்கு', 'க்கு', 'ಅವರಿಗೆ', 'ಿಗೆ', 'ಗೆ', 'కి', 'కు', 'కీ'];

// Words that can sit where a name goes but are never a customer's name.
export const NOT_NAMES = new Set([
  'total', 'sab', 'sabka', 'sabki', 'sabke', 'sabhi', 'kul', 'poora', 'pura', 'all', 'everyone', 'everybody', 'shop', 'dukaan', 'dukan',
  'kitna', 'kitne', 'kitni', 'kaun', 'kis', 'kisne', 'kisko', 'kiska', 'kiski', 'who', 'whom', 'which', 'how',
  'maine', 'main', 'mai', 'humne', 'hum', 'usne', 'unhone', 'aapne', 'aap', 'tum', 'usko', 'unko', 'isko', 'mujhe', 'mera', 'meri', 'mere',
  'hamara', 'hamari', 'ye', 'yeh', 'woh', 'vo', 'wo', 'iska', 'uska', 'unka', 'he', 'she', 'they', 'someone', 'customer', 'grahak',
  'stock', 'maal', 'saamaan', 'saman', 'samaan', 'cheez', 'paise', 'paisa', 'paisay', 'money', 'cash', 'hisaab', 'hisab', 'khata', 'khaata',
  'udhaar', 'udhar', 'udhaari', 'baaki', 'baki', 'payment', 'order', 'sale', 'credit', 'amount', 'rupaye', 'rupees',
  'owes', 'owed', 'ohms', 'ohm', 'owns', 'own', 'olds',
  'need', 'want', 'must', 'ought', 'another', 'more', 'extra', 'additional', 'plus', 'unko', 'unhe', 'inhe', 'unse', 'supplier', 'vendor',
  'naam', 'name', 'called', 'नाम', 'పేరు', 'பெயர்', 'ಹೆಸರು',
  'haan', 'han', 'nahi', 'nahin', 'yes', 'no', 'ok', 'okay', 'cancel', 'chhodo', 'rehne', 'ruko', 'wait', 'sorry', 'hello', 'namaste',
  'कुल', 'सब', 'सबका', 'सभी', 'कितना', 'कितने', 'कितनी', 'कौन', 'किसने', 'किसको', 'किसका', 'मैंने', 'मैने', 'हमने', 'उसने', 'उन्होंने',
  'आपने', 'उसको', 'उनको', 'इसको', 'मुझे', 'मेरा', 'मेरी', 'यह', 'वह', 'वो', 'ये', 'ग्राहक', 'स्टॉक', 'माल', 'सामान', 'पैसे', 'हिसाब',
  'उधार', 'बाकी', 'हां', 'हाँ', 'नहीं', 'नही',
  'మొత్తం', 'అందరి', 'అందరూ', 'ఎవరు', 'ఎవరికి', 'నేను', 'అతను', 'ఆమె', 'కస్టమర్', 'డబ్బు', 'అప్పు', 'బాకీ', 'అవును', 'వద్దు',
  'மொத்தம்', 'எல்லாரும்', 'யார்', 'அவர்', 'பணம்', 'கடன்', 'பாக்கி', 'ஆமாம்', 'இல்லை',
  'ಒಟ್ಟು', 'ಎಲ್ಲರ', 'ಯಾರು', 'ಅವರ', 'ಹಣ', 'ಸಾಲ', 'ಬಾಕಿ', 'ಹೌದು', 'ಇಲ್ಲ',
]);
