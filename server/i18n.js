// Spoken/displayed reply templates in the 5 supported languages.
export const LANGS = ['en', 'hi', 'te', 'ta', 'kn'];

export const UNIT_LABELS = {
  bag: { en: 'bags', hi: 'बोरी', te: 'బస్తాలు', ta: 'மூட்டை', kn: 'ಚೀಲ' },
  kg: { en: 'kg', hi: 'किलो', te: 'కిలోలు', ta: 'கிலோ', kn: 'ಕೆಜಿ' },
  litre: { en: 'litres', hi: 'लीटर', te: 'లీటర్లు', ta: 'லிட்டர்', kn: 'ಲೀಟರ್' },
  packet: { en: 'packets', hi: 'पैकेट', te: 'ప్యాకెట్లు', ta: 'பாக்கெட்', kn: 'ಪ್ಯಾಕೆಟ್' },
  box: { en: 'boxes', hi: 'डिब्बे', te: 'డబ్బాలు', ta: 'பெட்டி', kn: 'ಡಬ್ಬ' },
  piece: { en: 'pieces', hi: 'पीस', te: 'ముక్కలు', ta: 'துண்டு', kn: 'ಪೀಸ್' },
};

const T = {
  confirm_add: {
    en: 'Add {qty} {unit} of {product}?',
    hi: '{qty} {unit} {product} जोड़ दूँ?',
    te: '{product} {qty} {unit} జోడించాలా?',
    ta: '{product} {qty} {unit} சேர்க்கவா?',
    kn: '{product} {qty} {unit} ಸೇರಿಸಲೇ?',
  },
  confirm_sell: {
    en: 'Record sale of {qty} {unit} {product}?',
    hi: '{qty} {unit} {product} की बिक्री लिख दूँ?',
    te: '{product} {qty} {unit} అమ్మకం రాయాలా?',
    ta: '{product} {qty} {unit} விற்பனை பதிவு செய்யவா?',
    kn: '{product} {qty} {unit} ಮಾರಾಟ ದಾಖಲಿಸಲೇ?',
  },
  confirm_set: {
    en: 'Set {product} stock to {qty} {unit}? It is {before} now.',
    hi: '{product} का स्टॉक {qty} {unit} कर दूँ? अभी {before} है।',
    te: '{product} స్టాక్ {qty} {unit} గా మార్చాలా? ఇప్పుడు {before} ఉంది.',
    ta: '{product} ஸ்டாக்கை {qty} {unit} ஆக மாற்றவா? இப்போது {before}.',
    kn: '{product} ಸ್ಟಾಕ್ {qty} {unit} ಮಾಡಲೇ? ಈಗ {before} ಇದೆ.',
  },
  confirm_new_product: {
    en: '"{product}" is a new item. Add it with {qty} {unit}?',
    hi: '"{product}" नया सामान है। {qty} {unit} के साथ जोड़ दूँ?',
    te: '"{product}" కొత్త సరుకు. {qty} {unit} తో జోడించాలా?',
    ta: '"{product}" புதிய பொருள். {qty} {unit} உடன் சேர்க்கவா?',
    kn: '"{product}" ಹೊಸ ವಸ್ತು. {qty} {unit} ಜೊತೆ ಸೇರಿಸಲೇ?',
  },
  confirm_restock: {
    en: 'Add {qty} {unit} {product} to the order list?',
    hi: '{product} {qty} {unit} ऑर्डर लिस्ट में डाल दूँ?',
    te: '{product} {qty} {unit} ఆర్డర్ లిస్ట్‌లో వేయాలా?',
    ta: '{product} {qty} {unit} ஆர்டர் பட்டியலில் சேர்க்கவா?',
    kn: '{product} {qty} {unit} ಆರ್ಡರ್ ಪಟ್ಟಿಗೆ ಸೇರಿಸಲೇ?',
  },
  confirm_credit_give: {
    en: 'Write ₹{amount} credit to {customer}\'s account?',
    hi: '{customer} के खाते में ₹{amount} उधार लिख दूँ?',
    te: '{customer} ఖాతాలో ₹{amount} అప్పు రాయాలా?',
    ta: '{customer} கணக்கில் ₹{amount} கடன் எழுதவா?',
    kn: '{customer} ಖಾತೆಗೆ ₹{amount} ಸಾಲ ಬರೆಯಲೇ?',
  },
  confirm_credit_pay: {
    en: 'Record ₹{amount} payment from {customer}?',
    hi: '{customer} से ₹{amount} जमा कर लूँ?',
    te: '{customer} నుంచి ₹{amount} జమ చేయాలా?',
    ta: '{customer} இடமிருந்து ₹{amount} வரவு வைக்கவா?',
    kn: '{customer} ಅವರಿಂದ ₹{amount} ಜಮಾ ಮಾಡಲೇ?',
  },
  new_customer: {
    en: ' ({customer} is a new customer)',
    hi: ' ({customer} नए ग्राहक हैं)',
    te: ' ({customer} కొత్త కస్టమర్)',
    ta: ' ({customer} புதிய வாடிக்கையாளர்)',
    kn: ' ({customer} ಹೊಸ ಗ್ರಾಹಕ)',
  },
  confirm_payable_give: {
    en: 'Record ₹{amount} payable to {supplier}?',
    hi: '{supplier} को ₹{amount} देना लिख दूँ?',
    te: '{supplier} కి ₹{amount} బాకీ రాయాలా?',
    ta: '{supplier} க்கு ₹{amount} கொடுக்க வேண்டியதாக எழுதவா?',
    kn: '{supplier} ಗೆ ₹{amount} ಕೊಡಬೇಕಾದ್ದನ್ನು ಬರೆಯಲೇ?',
  },
  confirm_payable_pay: {
    en: 'Record ₹{amount} paid to {supplier}?',
    hi: '{supplier} को ₹{amount} दिए लिख दूँ?',
    te: '{supplier} కి ₹{amount} చెల్లించినట్లు రాయాలా?',
    ta: '{supplier} க்கு ₹{amount} செலுத்தியதைப் பதிவு செய்யவா?',
    kn: '{supplier} ಗೆ ₹{amount} ಪಾವತಿ ದಾಖಲಿಸಲೇ?',
  },
  new_supplier: {
    en: ' ({supplier} is a new supplier)',
    hi: ' ({supplier} नए सप्लायर हैं)',
    te: ' ({supplier} కొత్త సప్లయర్)',
    ta: ' ({supplier} புதிய சப்ளையர்)',
    kn: ' ({supplier} ಹೊಸ ಪೂರೈಕೆದಾರರು)',
  },
  done_stock: {
    en: 'Done! {product} is now {after} {unit}.',
    hi: 'हो गया! {product} अब {after} {unit} है।',
    te: 'అయిపోయింది! {product} ఇప్పుడు {after} {unit} ఉంది.',
    ta: 'முடிந்தது! {product} இப்போது {after} {unit}.',
    kn: 'ಆಯಿತು! {product} ಈಗ {after} {unit} ಇದೆ.',
  },
  low_warn: {
    en: ' {product} is running low, please reorder.',
    hi: ' {product} कम है, ऑर्डर कर लीजिए।',
    te: ' {product} తక్కువగా ఉంది, ఆర్డర్ చేయండి.',
    ta: ' {product} குறைவாக உள்ளது, ஆர்டர் செய்யுங்கள்.',
    kn: ' {product} ಕಡಿಮೆ ಇದೆ, ಆರ್ಡರ್ ಮಾಡಿ.',
  },
  done_restock: {
    en: '{product} added to the order list.',
    hi: '{product} ऑर्डर लिस्ट में जुड़ गया।',
    te: '{product} ఆర్డర్ లిస్ట్‌లో చేరింది.',
    ta: '{product} ஆர்டர் பட்டியலில் சேர்ந்தது.',
    kn: '{product} ಆರ್ಡರ್ ಪಟ್ಟಿಗೆ ಸೇರಿತು.',
  },
  done_credit: {
    en: 'Saved. {customer} now owes ₹{balance}.',
    hi: 'लिख दिया। {customer} का कुल बाकी ₹{balance} है।',
    te: 'రాశాను. {customer} మొత్తం బాకీ ₹{balance}.',
    ta: 'எழுதிவிட்டேன். {customer} மொத்த பாக்கி ₹{balance}.',
    kn: 'ಬರೆದೆ. {customer} ಒಟ್ಟು ಬಾಕಿ ₹{balance}.',
  },
  done_payable: {
    en: 'Saved. You now owe {supplier} ₹{balance}.',
    hi: 'लिख दिया। {supplier} को अब ₹{balance} देना बाकी है।',
    te: 'రాశాను. {supplier} కి ఇప్పుడు మీరు ₹{balance} ఇవ్వాలి.',
    ta: 'பதிவானது. {supplier} க்கு இப்போது ₹{balance} கொடுக்க வேண்டும்.',
    kn: 'ಉಳಿಸಲಾಗಿದೆ. {supplier} ಗೆ ನೀವು ಈಗ ₹{balance} ಕೊಡಬೇಕು.',
  },
  stock_info: {
    en: '{product}: {qty} {unit} left.',
    hi: '{product} {qty} {unit} बचा है।',
    te: '{product} {qty} {unit} మిగిలి ఉంది.',
    ta: '{product} {qty} {unit} மீதி உள்ளது.',
    kn: '{product} {qty} {unit} ಉಳಿದಿದೆ.',
  },
  due_info: {
    en: '{customer} owes ₹{balance}.',
    hi: '{customer} का बाकी ₹{balance} है।',
    te: '{customer} బాకీ ₹{balance}.',
    ta: '{customer} பாக்கி ₹{balance}.',
    kn: '{customer} ಬಾಕಿ ₹{balance}.',
  },
  due_total: {
    en: 'Total credit ₹{total} with {count} customers. Highest: {top}.',
    hi: 'कुल उधार ₹{total}, {count} ग्राहकों पर। सबसे ज़्यादा: {top}।',
    te: 'మొత్తం అప్పు ₹{total}, {count} కస్టమర్లు. ఎక్కువ: {top}.',
    ta: 'மொத்த கடன் ₹{total}, {count} வாடிக்கையாளர்கள். அதிகம்: {top}.',
    kn: 'ಒಟ್ಟು ಸಾಲ ₹{total}, {count} ಗ್ರಾಹಕರು. ಹೆಚ್ಚು: {top}.',
  },
  no_dues: {
    en: 'No pending credit.', hi: 'किसी का उधार बाकी नहीं है।', te: 'ఎవరి బాకీ లేదు.', ta: 'யாருக்கும் பாக்கி இல்லை.', kn: 'ಯಾರದೂ ಬಾಕಿ ಇಲ್ಲ.',
  },
  payable_info: {
    en: 'You owe {supplier} ₹{balance}.',
    hi: '{supplier} को ₹{balance} देना बाकी है।',
    te: '{supplier} కి మీరు ₹{balance} ఇవ్వాలి.',
    ta: '{supplier} க்கு ₹{balance} கொடுக்க வேண்டும்.',
    kn: '{supplier} ಗೆ ₹{balance} ಕೊಡಬೇಕು.',
  },
  payable_total: {
    en: 'Total payable ₹{total} to {count} suppliers. Highest: {top}.',
    hi: 'कुल देनदारी ₹{total}, {count} सप्लायरों को। सबसे ज़्यादा: {top}।',
    te: 'మొత్తం చెల్లించాల్సింది ₹{total}, {count} సప్లయర్లు. ఎక్కువ: {top}.',
    ta: 'மொத்த கொடுக்க வேண்டியது ₹{total}, {count} சப்ளையர்கள். அதிகம்: {top}.',
    kn: 'ಒಟ್ಟು ಕೊಡಬೇಕಾದ್ದು ₹{total}, {count} ಪೂರೈಕೆದಾರರು. ಹೆಚ್ಚು: {top}.',
  },
  no_payables: {
    en: 'No pending supplier dues.', hi: 'किसी सप्लायर को देना बाकी नहीं है।', te: 'సప్లయర్లకు బాకీ లేదు.', ta: 'சப்ளையர்களுக்கு பாக்கி இல்லை.', kn: 'ಪೂರೈಕೆದಾರರಿಗೆ ಬಾಕಿ ಇಲ್ಲ.',
  },
  low_list: {
    en: 'Running low: {list}.', hi: 'कम स्टॉक: {list}।', te: 'తక్కువ స్టాక్: {list}.', ta: 'குறைந்த ஸ்டாக்: {list}.', kn: 'ಕಡಿಮೆ ಸ್ಟಾಕ್: {list}.',
  },
  low_none: {
    en: 'All items are well stocked.', hi: 'सब सामान ठीक मात्रा में है।', te: 'అన్ని సరుకులు సరిపడా ఉన్నాయి.', ta: 'எல்லா பொருட்களும் போதுமான அளவு உள்ளன.', kn: 'ಎಲ್ಲಾ ವಸ್ತುಗಳು ಸಾಕಷ್ಟಿವೆ.',
  },
  ask_product: { en: 'Which item?', hi: 'कौन सा सामान?', te: 'ఏ సరుకు?', ta: 'எந்த பொருள்?', kn: 'ಯಾವ ವಸ್ತು?' },
  ask_qty: { en: 'How much {product}?', hi: '{product} कितना?', te: '{product} ఎంత?', ta: '{product} எவ்வளவு?', kn: '{product} ಎಷ್ಟು?' },
  ask_intent: {
    en: '{qty} {product} — did they come in, or were they sold?',
    hi: '{qty} {product} — आए या बिके?',
    te: '{qty} {product} — వచ్చాయా, అమ్మారా?',
    ta: '{qty} {product} — வந்ததா, விற்றதா?',
    kn: '{qty} {product} — ಬಂತಾ, ಮಾರಿದಿರಾ?',
  },
  no_customer: {
    en: '{customer} is not in your khata yet.',
    hi: '{customer} अभी खाते में नहीं हैं।',
    te: '{customer} ఇంకా ఖాతాలో లేరు.',
    ta: '{customer} இன்னும் கணக்கில் இல்லை.',
    kn: '{customer} ಇನ್ನೂ ಖಾತೆಯಲ್ಲಿ ಇಲ್ಲ.',
  },
  ask_customer: { en: 'Which customer?', hi: 'किस ग्राहक का?', te: 'ఏ కస్టమర్?', ta: 'எந்த வாடிக்கையாளர்?', kn: 'ಯಾವ ಗ್ರಾಹಕ?' },
  no_supplier: {
    en: '{supplier} is not in your supplier list yet.',
    hi: '{supplier} अभी सप्लायर लिस्ट में नहीं हैं।',
    te: '{supplier} ఇంకా సప్లయర్ జాబితాలో లేరు.',
    ta: '{supplier} இன்னும் சப்ளையர் பட்டியலில் இல்லை.',
    kn: '{supplier} ಇನ್ನೂ ಪೂರೈಕೆದಾರರ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ.',
  },
  ask_supplier: { en: 'Which supplier?', hi: 'किस सप्लायर को?', te: 'ఏ సప్లయర్?', ta: 'எந்த சப்ளையர்?', kn: 'ಯಾವ ಪೂರೈಕೆದಾರರು?' },
  overpay_supplier: {
    en: 'You owe {supplier} only ₹{balance}.',
    hi: '{supplier} को सिर्फ़ ₹{balance} देना बाकी है।',
    te: '{supplier} కి ₹{balance} మాత్రమే ఇవ్వాలి.',
    ta: '{supplier} க்கு ₹{balance} மட்டுமே கொடுக்க வேண்டும்.',
    kn: '{supplier} ಗೆ ₹{balance} ಮಾತ್ರ ಕೊಡಬೇಕು.',
  },
  ask_amount: { en: 'How many rupees?', hi: 'कितने रुपये?', te: 'ఎన్ని రూపాయలు?', ta: 'எத்தனை ரூபாய்?', kn: 'ಎಷ್ಟು ರೂಪಾಯಿ?' },
  not_enough: {
    en: 'Only {qty} {unit} {product} left — can\'t sell {req}.',
    hi: 'सिर्फ़ {qty} {unit} {product} बचा है, {req} नहीं बेच सकते।',
    te: '{product} {qty} {unit} మాత్రమే ఉంది, {req} అమ్మలేరు.',
    ta: '{product} {qty} {unit} மட்டுமே உள்ளது, {req} விற்க முடியாது.',
    kn: '{product} {qty} {unit} ಮಾತ್ರ ಇದೆ, {req} ಮಾರಲು ಆಗದು.',
  },
  overpay: {
    en: '{customer} owes only ₹{balance}.',
    hi: '{customer} का बाकी सिर्फ़ ₹{balance} है।',
    te: '{customer} బాకీ ₹{balance} మాత్రమే.',
    ta: '{customer} பாக்கி ₹{balance} மட்டுமே.',
    kn: '{customer} ಬಾಕಿ ₹{balance} ಮಾತ್ರ.',
  },
  bad_qty: {
    en: 'The quantity must be more than zero.', hi: 'मात्रा शून्य से ज़्यादा होनी चाहिए।', te: 'సంఖ్య సున్నా కంటే ఎక్కువ ఉండాలి.', ta: 'அளவு பூஜ்ஜியத்தை விட அதிகமாக இருக்க வேண்டும்.', kn: 'ಪ್ರಮಾಣ ಸೊನ್ನೆಗಿಂತ ಹೆಚ್ಚಿರಬೇಕು.',
  },
  not_understood: {
    en: 'Sorry, I didn\'t catch that. Please repeat clearly, or edit the text below.',
    hi: 'माफ़ कीजिए, समझ नहीं आया। फिर से साफ़ बोलिए, या नीचे लिखा ठीक कीजिए।',
    te: 'క్షమించండి, అర్థం కాలేదు. మళ్ళీ స్పష్టంగా చెప్పండి, లేదా కింద ఉన్నది సరిచేయండి.',
    ta: 'மன்னிக்கவும், புரியவில்லை. மீண்டும் தெளிவாக சொல்லுங்கள், அல்லது கீழே திருத்துங்கள்.',
    kn: 'ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ, ಅಥವಾ ಕೆಳಗೆ ಸರಿಪಡಿಸಿ.',
  },
  ask_credit_intent: {
    en: '₹{amount} — did someone take credit, or pay you back?',
    hi: '₹{amount} — उधार दिया या पैसे जमा हुए?',
    te: '₹{amount} — అప్పు ఇచ్చారా, లేక డబ్బు వచ్చిందా?',
    ta: '₹{amount} — கடன் கொடுத்தீர்களா, பணம் வந்ததா?',
    kn: '₹{amount} — ಸಾಲ ಕೊಟ್ಟಿರಾ, ಹಣ ಬಂತಾ?',
  },
  ask_number_intent: {
    en: 'What is {qty} for — stock came in, sold, or credit?',
    hi: '{qty} किसके लिए है — माल आया, बिक्री हुई, या उधार?',
    te: '{qty} దేనికి — సరుకు వచ్చిందా, అమ్మారా, అప్పునా?',
    ta: '{qty} எதற்கு — சரக்கு வந்ததா, விற்றதா, கடனா?',
    kn: '{qty} ಯಾವುದಕ್ಕೆ — ಸರಕು ಬಂತಾ, ಮಾರಾಟವಾ, ಸಾಲವಾ?',
  },
  cancelled: {
    en: 'Okay, cancelled. Nothing changed.', hi: 'ठीक है, रद्द कर दिया। कुछ नहीं बदला।', te: 'సరే, రద్దు చేశాను. ఏమీ మారలేదు.', ta: 'சரி, ரத்து செய்தேன். எதுவும் மாறவில்லை.', kn: 'ಸರಿ, ರದ್ದುಮಾಡಿದೆ. ಏನೂ ಬದಲಾಗಿಲ್ಲ.',
  },
  undone: {
    en: 'Undone: {what}.', hi: 'पिछली एंट्री हटा दी: {what}।', te: 'చివరి ఎంట్రీ తీసేశాను: {what}.', ta: 'கடைசி பதிவை நீக்கினேன்: {what}.', kn: 'ಕೊನೆಯ ನಮೂದು ತೆಗೆದೆ: {what}.',
  },
  nothing_undo: {
    en: 'Nothing to undo.', hi: 'हटाने के लिए कोई एंट्री नहीं है।', te: 'తీసేయడానికి ఏమీ లేదు.', ta: 'நீக்க எதுவும் இல்லை.', kn: 'ತೆಗೆಯಲು ಏನೂ ಇಲ್ಲ.',
  },
  unit_note: {
    en: 'Note: {product} is counted in {unit}.', hi: 'ध्यान दें: {product} {unit} में गिना जाता है।', te: 'గమనిక: {product} {unit} లో లెక్కిస్తాము.', ta: 'குறிப்பு: {product} {unit} இல் கணக்கிடப்படுகிறது.', kn: 'ಗಮನಿಸಿ: {product} {unit} ನಲ್ಲಿ ಎಣಿಸಲಾಗುತ್ತದೆ.',
  },
  greeting: {
    en: 'Namaste! What would you like to do?', hi: 'नमस्ते! बोलिए, क्या करना है?', te: 'నమస్కారం! చెప్పండి, ఏం చేయాలి?', ta: 'வணக்கம்! சொல்லுங்கள், என்ன செய்ய வேண்டும்?', kn: 'ನಮಸ್ಕಾರ! ಹೇಳಿ, ಏನು ಮಾಡಬೇಕು?',
  },
  confirm_batch: {
    en: 'Save {count} entries: {items}?',
    hi: '{count} एंट्री सेव कर दूँ: {items}?',
    te: '{count} ఎంట్రీలు సేవ్ చేయాలా: {items}?',
    ta: '{count} பதிவுகளை சேமிக்கவா: {items}?',
    kn: '{count} ನಮೂದುಗಳನ್ನು ಉಳಿಸಲೇ: {items}?',
  },
  done_batch: {
    en: 'Saved {count} entries: {items}.',
    hi: '{count} एंट्री सेव हो गईं: {items}।',
    te: '{count} ఎంట్రీలు సేవ్ అయ్యాయి: {items}.',
    ta: '{count} பதிவுகள் சேமிக்கப்பட்டன: {items}.',
    kn: '{count} ನಮೂದುಗಳು ಉಳಿಸಲಾಯಿತು: {items}.',
  },
  undone_batch: {
    en: 'Undone {count} entries: {what}.',
    hi: 'पिछली {count} एंट्री हटा दीं: {what}।',
    te: 'చివరి {count} ఎంట్రీలు తీసేశాను: {what}.',
    ta: 'கடைசி {count} பதிவுகளை நீக்கினேன்: {what}.',
    kn: 'ಕೊನೆಯ {count} ನಮೂದುಗಳನ್ನು ತೆಗೆದೆ: {what}.',
  },
};

export function t(lang, key, vars = {}) {
  const entry = T[key];
  if (!entry) return key;
  const tpl = entry[lang] || entry.en;
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));
}

export const unitLabel = (unit, lang) => (UNIT_LABELS[unit] ? (UNIT_LABELS[unit][lang] || UNIT_LABELS[unit].en) : unit || '');
export const localName = (entity, lang) => (entity?.names?.[lang] || entity?.name || '');
