import { PLAN_LIMITS } from "./planCatalog";

// Reviewed public answers only. No tenant context, personal records, network or browser storage.
// Source pages are returned with each answer; keep policy commitments unchanged when editing.
export type HelpLanguage = "en" | "hi" | "hinglish";
export type LanguageChoice = HelpLanguage | "auto";
type Copy = Record<HelpLanguage, string>;
export interface HelpLink { path: string; label: string }
export interface HelpReply {
  text: string;
  links: HelpLink[];
  language: HelpLanguage;
  topic: string;
  matched: boolean;
}
type Entry = { topic: string; matches: RegExp; copy: Copy | ((language: HelpLanguage) => string); paths: string[] };
const copy = (en: string, hi: string, hinglish: string): Copy => ({ en, hi, hinglish });

const labels: Record<string, Copy> = {
  "/": copy("Home", "मुख्य पृष्ठ", "Home"),
  "/product": copy("Product features", "सुविधाएँ", "Features"),
  "/pricing": copy("Plans and limits", "प्लान और सीमाएँ", "Plans aur limits"),
  "/solutions": copy("Restaurant solutions", "रेस्टोरेंट के लिए", "Restaurant solutions"),
  "/solutions/cafes": copy("Café workflow", "कैफ़े का काम", "Cafe workflow"),
  "/contact": copy("Book a 15-minute demo", "15 मिनट का डेमो माँगें", "15-minute demo maangein"),
  "/resources": copy("Restaurant guides", "रेस्टोरेंट गाइड", "Restaurant guides"),
  "/resources/kot-vs-kds": copy("KOT and KDS guide", "KOT और KDS गाइड", "KOT aur KDS guide"),
  "/resources/restaurant-food-cost-calculation": copy("Food-cost guide", "फूड कॉस्ट गाइड", "Food-cost guide"),
  "/resources/restaurant-pos-cost-guide": copy("POS cost guide", "POS खर्च गाइड", "POS kharcha guide"),
  "/resources/restaurant-order-payment-workflow": copy("Order and payment guide", "ऑर्डर और भुगतान गाइड", "Order aur payment guide"),
  "/resources/single-outlet-setup-checklist": copy("Single-outlet setup", "एक outlet का setup", "Single-outlet setup"),
  "/resources/restaurant-staff-access-checklist": copy("Staff access guide", "स्टाफ की पहुँच", "Staff access guide"),
  "/roi": copy("ROI calculator", "बचत का अनुमान", "ROI calculator"),
  "/about": copy("About Aatmyam Pos", "Aatmyam Pos के बारे में", "Aatmyam Pos ke baare mein"),
  "/terms": copy("Terms of Service", "सेवा की शर्तें", "Service ki shartein"),
  "/privacy": copy("Privacy Policy", "गोपनीयता नीति", "Privacy Policy"),
  "/refund-policy": copy("Refund and cancellation policy", "रिफंड और सदस्यता बंद करने की नीति", "Refund aur cancellation policy"),
  "/login": copy("Sign in", "साइन इन", "Sign in"),
};

export function requestedHelpLanguage(message: string): HelpLanguage | null {
  const text = message.toLowerCase();
  if (/\b(?:in|only|use|speak|reply in|answer in|respond in)\s+english\b|\benglish\s+(?:me|mein|please|only)\b|अंग्रेज़?ी\s*में/u.test(text)) return "en";
  if (/\bhinglish\b/u.test(text)) return "hinglish";
  if (/\b(?:in|only|use|speak|reply in|answer in|respond in)\s+hindi\b|\bhindi\s+(?:me|mein|please|only)\b|^hindi[?!. ]*$|हिंदी\s*में|केवल\s*हिंदी|सिर्फ\s*हिंदी/u.test(text)) return "hi";
  return null;
}

export function detectHelpLanguage(message: string, previous: HelpLanguage = "en"): HelpLanguage {
  const requested = requestedHelpLanguage(message);
  if (requested) return requested;
  const text = message.toLowerCase();
  if (/[\u0900-\u097f]/u.test(text)) return "hi";
  if (/\b(kya|kaise|kitne|kitna|hain|hai|batao|bataiye|mujhe|mera|meri|aap|ham|nahi|nhi|chahiye|milta|milenge|kare|karna|kharcha|daam|kimat|samjhao)\b/u.test(text)) return "hinglish";
  if (/[a-z]{2}/i.test(text)) return "en";
  return previous;
}

function plans(language: HelpLanguage) {
  const lines = Object.values(PLAN_LIMITS).map(plan => {
    const orders = plan.monthlyOrders < 0
      ? ({ en: "unlimited orders, subject to fair use", hi: "उचित उपयोग की शर्त पर असीमित ऑर्डर", hinglish: "fair use ke saath unlimited orders" })[language]
      : `${plan.monthlyOrders} ${{ en: "orders", hi: "ऑर्डर", hinglish: "orders" }[language]}`;
    if (language === "hi") return `${plan.label}: ₹${plan.price}/30 दिन। Owner के अतिरिक्त ${plan.staffCount} active staff; ${orders}।`;
    if (language === "hinglish") return `${plan.label}: ₹${plan.price}/30 din. Owner ke alawa ${plan.staffCount} active staff; ${orders}.`;
    return `${plan.label}: ₹${plan.price}/30 days. Owner + ${plan.staffCount} active staff; ${orders}.`;
  });
  return lines.join("\n") + "\n" + copy(
    "Prices are all-inclusive. Each restaurant account covers one outlet. Staff and order allowances apply to each 30-day cycle; Pro is not an unlimited-orders plan.",
    "ये सभी शुल्क सहित कीमतें हैं। हर restaurant account में केवल एक outlet है। Staff और order की सीमा हर 30-दिन की अवधि के लिए है; Pro में unlimited orders नहीं हैं।",
    "Prices mein sabhi charges shamil hain. Har restaurant account mein sirf ek outlet hai. Staff aur order limits har 30-day cycle ke liye hain; Pro mein unlimited orders nahi hain."
  )[language];
}

const entries: Entry[] = [
  { topic: "privacy", matches: /privacy|cookies?|analytics|गोपनीय|कुकी|निजता/iu, paths: ["/privacy"], copy: copy(
    "Choose Reject optional cookies to keep Google Analytics off. You can change this using Cookie settings. Rejecting optional cookies does not stop you using the website or POS. Restaurant bills, customer details, staff PINs and signed-in screens are not included in website analytics.",
    "Google Analytics बंद रखने के लिए Reject optional cookies चुनें। Cookie settings से इसे बदल सकते हैं। मना करने पर भी वेबसाइट और POS इस्तेमाल कर सकते हैं। वेबसाइट की गिनती में रेस्तराँ के बिल, ग्राहक जानकारी, स्टाफ PIN और साइन-इन स्क्रीन शामिल नहीं हैं।",
    "Google Analytics band rakhne ke liye Reject optional cookies chunein. Cookie settings se choice badal sakte hain. Website aur POS phir bhi use kar sakte hain. Bills, customer details, staff PIN aur signed-in screens website analytics mein nahi jaate."
  ) },
  { topic: "refund", matches: /refund|money back|रिफंड|धनवापसी|पैसे.*वापस/iu, paths: ["/refund-policy", "/contact"], copy: copy(
    "You may request a refund within 3 calendar days of your initial paid activation, explaining the billing incompatibility or app problem. Approval is subject to the policy; refunds are not automatic. Approved refunds return to the original payment source within 5 to 7 business days. Fully used periods and misuse are excluded. Read the full policy and contact us about your request.",
    "पहली paid activation के 3 calendar days के भीतर billing में असंगति या app की समस्या बताकर रिफंड माँग सकते हैं। मंज़ूरी नीति की शर्तों पर है; रिफंड अपने-आप नहीं मिलता। मंज़ूर रिफंड मूल भुगतान माध्यम पर 5 से 7 कार्यदिवस में भेजा जाता है। पूरी इस्तेमाल हुई अवधि और दुरुपयोग शामिल नहीं हैं। पूरी नीति पढ़कर हमसे संपर्क करें।",
    "Pehli paid activation ke 3 calendar days ke andar billing incompatibility ya app problem batakar refund maang sakte hain. Approval policy ki sharton par hai; refund automatic nahi hai. Approved refund original payment source par 5 se 7 business days mein jaata hai. Fully used periods aur misuse excluded hain. Poori policy padhein aur contact karein."
  ) },
  { topic: "renewal", matches: /cancel.*(?:subscription|plan|renew)|renew|auto.?charge|सदस्यता.*बंद|रिन्यू|नवीनीकरण/iu, paths: ["/refund-policy"], copy: copy(
    "Aatmyam Pos does not automatically charge for another paid period. To stop renewing, do not buy another 30-day period. Check the current expiry and limits in Billing. Download your records before stopping renewal.",
    "Aatmyam Pos अगली paid अवधि के पैसे अपने-आप नहीं काटता। नवीनीकरण रोकने के लिए अगली 30-दिन की अवधि न खरीदें। Billing में मौजूदा expiry और सीमाएँ देखें। नवीनीकरण रोकने से पहले अपने records डाउनलोड करें।",
    "Aatmyam Pos agle paid period ke paise apne-aap nahi kaatta. Renewal rokne ke liye agla 30-day period na kharidein. Billing mein current expiry aur limits dekhein. Renewal rokne se pehle records download karein."
  ) },
  { topic: "trial", matches: /trial|ट्रायल|परीक्षण/iu, paths: ["/pricing", "/contact"], copy: copy(
    "Eligible restaurants can start a one-time 14-day trial: Owner + 10 active staff, 250 orders, full inventory and up to 5 successful AI reports per day when that service is set up. Trial eligibility must be checked for your restaurant; it is not a fresh trial with each renewal.",
    "पात्र रेस्तराँ को एक बार 14-दिन का trial मिल सकता है: Owner के अतिरिक्त 10 active staff, 250 orders, पूरा inventory और सेवा तैयार होने पर रोज़ अधिकतम 5 सफल AI reports। आपके रेस्तराँ की पात्रता जाँची जाती है; हर renewal पर नया trial नहीं मिलता।",
    "Eligible restaurant ko ek baar 14-day trial mil sakta hai: Owner ke alawa 10 active staff, 250 orders, full inventory aur service set up hone par roz maximum 5 successful AI reports. Restaurant ki eligibility check hoti hai; har renewal par naya trial nahi milta."
  ) },
  { topic: "delivery", matches: /swiggy|zomato|aggregator|delivery apps?|स्विगी|ज़?ोमैटो/iu, paths: ["/resources/kot-vs-kds", "/contact"], copy: copy(
    "Swiggy and Zomato orders do not arrive automatically in Aatmyam Pos. Do not assume a delivery-app connection is available. Ask us to show how your team would enter and pass delivery orders to the kitchen during a walkthrough.",
    "Swiggy और Zomato के orders Aatmyam Pos में अपने-आप नहीं आते। Delivery apps से जुड़ाव उपलब्ध मानकर न चलें। डेमो में देखें कि आपकी टीम delivery order कैसे दर्ज करके kitchen तक पहुँचाएगी।",
    "Swiggy aur Zomato ke orders Aatmyam Pos mein apne-aap nahi aate. Delivery-app connection available maan kar na chalein. Demo mein dekhein ki team delivery order kaise enter karke kitchen tak pahunchayegi."
  ) },
  { topic: "printing", matches: /print|hardware|bluetooth|usb|\blan\b|device|प्रिंट|हार्डवेयर|डिवाइस/iu, paths: ["/product", "/resources/restaurant-pos-cost-guide", "/contact"], copy: copy(
    "Aatmyam Pos runs in a web browser. Receipt and KOT printing uses the browser print dialog. Automatic USB, Bluetooth, LAN or cash-drawer connections are not promised. Check your exact device, browser, printer, paper width and connection in a demo before buying hardware.",
    "Aatmyam Pos वेब ब्राउज़र में चलता है। Receipt और KOT print करने के लिए browser का print dialog खुलता है। USB, Bluetooth, LAN या cash drawer के सीधे automatic जुड़ाव का वादा नहीं है। Hardware खरीदने से पहले अपने device, browser, printer, paper width और connection की डेमो में जाँच करें।",
    "Aatmyam Pos web browser mein chalta hai. Receipt aur KOT ke liye browser ka print dialog khulta hai. Direct automatic USB, Bluetooth, LAN ya cash-drawer connection ka waada nahi hai. Hardware kharidne se pehle exact device, browser, printer, paper width aur connection demo mein check karein."
  ) },
  { topic: "foodcost", matches: /food.?cost|recipe.*(?:cost|percentage)|(?:cost|percentage).*recipe|फूड.*कॉस्ट|रेसिपी.*(?:खर्च|लागत)|खाने.*लागत/iu, paths: ["/resources/restaurant-food-cost-calculation"], copy: copy(
    "Recipe food cost is the cost of ingredients for one serving. Food-cost % = serving cost ÷ selling price × 100, using consistent quantities and the same GST basis. The guide's illustrative café example is ₹28.60 ÷ ₹120 × 100 ≈ 23.8%. These are invented example prices, not a customer result or a profit guarantee.",
    "Recipe food cost एक serving में लगे ingredients का खर्च है। Food-cost % = serving का खर्च ÷ बिक्री मूल्य × 100। Units और GST का आधार एक जैसा रखें। गाइड का काल्पनिक café उदाहरण: ₹28.60 ÷ ₹120 × 100 ≈ 23.8%। ये उदाहरण की कीमतें हैं, किसी ग्राहक का परिणाम या मुनाफे का वादा नहीं।",
    "Recipe food cost ek serving mein lage ingredients ka kharcha hai. Food-cost % = serving cost ÷ selling price × 100. Units aur GST ka basis same rakhein. Guide ka illustrative cafe example: ₹28.60 ÷ ₹120 × 100 ≈ 23.8%. Yeh example prices hain, customer result ya profit guarantee nahi."
  ) },
  { topic: "pricing", matches: /\b(?:prices?|pricing|plans?|cost|subscription|allowances?|limits?|unlimited|pro|elite|enterprise|free|paid)\b|₹\s*(?:0|999|1999)\b|कीमत|प्लान|शुल्क|कितने.*(?:कर्मचारी|ऑर्डर)|staff.*(?:limit|count)|order.*limit|how many.*(?:staff|orders)|kitne.*(?:staff|orders?)|\b(?:daam|kimat|kharcha)\b/iu, paths: ["/pricing"], copy: plans },
  { topic: "kitchen", matches: /\b(?:kot|kds|kitchen)\b|किचन|रसोई/iu, paths: ["/resources/kot-vs-kds", "/product"], copy: copy(
    "A KOT tells the kitchen what to prepare, including quantities and notes. KDS is the kitchen screen: staff follow New Orders, Preparing and Ready to Serve. Check how your own team passes tickets between stations during a demo; automatic station routing and course holding/firing are not promised.",
    "KOT में kitchen के लिए items, quantity और chef notes होते हैं। KDS kitchen की स्क्रीन है, जहाँ New Orders, Preparing और Ready to Serve में काम आगे बढ़ता है। अलग stations के बीच ticket कैसे जाएगा, यह अपनी टीम के साथ डेमो में जाँचें; automatic station routing और course holding/firing का वादा नहीं है।",
    "KOT mein kitchen ke items, quantity aur chef notes hote hain. KDS kitchen ki screen hai: New Orders, Preparing aur Ready to Serve. Alag stations ke beech ticket kaise jaayega, apni team ke saath demo mein check karein; automatic station routing aur course holding/firing ka waada nahi hai."
  ) },
  { topic: "inventory", matches: /inventory|ingredients?|recipes?|\bstock\b|इन्वेंटरी|स्टॉक|रेसिपी|सामग्री/iu, paths: ["/product", "/resources/restaurant-food-cost-calculation"], copy: copy(
    "Link each dish to measured ingredient quantities. Orders use those recipe quantities to track ingredient use; purchases, wastage and physical counts also matter. Keep units and purchase costs accurate and compare expected use with actual stock. The software does not guarantee that leakage disappears.",
    "हर dish में ingredients की मापी हुई मात्रा जोड़ें। Orders में उसी recipe के अनुसार सामग्री का उपयोग दर्ज होता है; purchases, wastage और असली stock count भी मायने रखते हैं। Units और खरीद की कीमत सही रखें और अपेक्षित उपयोग को असली stock से मिलाएँ। Leakage पूरी तरह खत्म होने की गारंटी नहीं है।",
    "Har dish mein ingredients ki measured quantity jodein. Orders mein us recipe se ingredient use track hota hai; purchases, wastage aur physical stock count bhi zaroori hain. Units aur purchase cost sahi rakhein aur expected use ko actual stock se milaayein. Leakage khatam hone ki guarantee nahi hai."
  ) },
  { topic: "offline", matches: /offline|without internet|internet.*(?:disconnect|down|off|band)|ऑफलाइन|इंटरनेट|नेट.*बंद/iu, paths: ["/pricing", "/resources/single-outlet-setup-checklist"], copy: copy(
    "Internet is required to sign in or restore a session. On a device already set up and signed in, some order-taking tasks can continue during a short outage. Reconnect and check that recent orders and payments were saved. Practise this with your device before relying on it during service.",
    "Sign in और session वापस खोलने के लिए इंटरनेट चाहिए। पहले से तैयार और signed-in device पर थोड़ी देर internet बंद होने पर कुछ order-taking काम चल सकते हैं। दोबारा जुड़कर हाल के orders और payments save होने की जाँच करें। सेवा के दौरान भरोसा करने से पहले अपने device पर अभ्यास करें।",
    "Sign in aur session restore karne ke liye internet chahiye. Pehle se set up aur signed-in device par short outage mein kuch order-taking kaam chal sakte hain. Reconnect karke recent orders aur payments save hue hain ya nahi check karein. Service se pehle apne device par practice karein."
  ) },
  { topic: "payments", matches: /\b(?:upi|cash|gst|payment|payments)\b|भुगतान|नकद|जीएसटी|पेमेंट/iu, paths: ["/pricing", "/resources/restaurant-order-payment-workflow"], copy: copy(
    "For a guest's bill, record Cash or UPI at settlement. A UPI QR alone does not confirm payment: check your restaurant's bank or payment app before marking paid. Taxes and discounts depend on the restaurant's setup. Paying for an Aatmyam Pos plan is separate from collecting a guest's bill.",
    "मेहमान का bill settle करते समय Cash या UPI दर्ज करें। केवल UPI QR scan होने से payment पक्का नहीं होता; paid करने से पहले अपने बैंक या payment app में जाँचें। Tax और discount रेस्तराँ की settings पर निर्भर हैं। Aatmyam Pos का plan खरीदना मेहमान का bill लेने से अलग है।",
    "Guest ka bill settle karte waqt Cash ya UPI record karein. Sirf UPI QR scan se payment confirm nahi hota; paid karne se pehle bank ya payment app check karein. Tax aur discount restaurant setup par depend hain. Aatmyam Pos plan ka payment guest bill se alag hai."
  ) },
  { topic: "orders", matches: /billing|checkout|settle|discount|add.on|order.*(?:entry|workflow)|take.*order|बिल|छूट|ऑर्डर.*(?:ले|जोड़|बना)/iu, paths: ["/product", "/resources/restaurant-order-payment-workflow"], copy: copy(
    "Staff enter items, quantities, chef notes and the table or guest, then send the order to the kitchen. Add items to the selected running order when the same guest continues ordering. Review the combined bill, allowed discounts and payment at settlement. Use a walkthrough to check this flow with your own menu.",
    "Staff items, quantity, chef notes और table या guest चुनकर order kitchen को भेजते हैं। वही guest और सामान माँगे तो चुने हुए running order में जोड़ें। Settlement पर पूरा bill, अनुमत discount और payment जाँचें। अपने menu के साथ डेमो में यह तरीका देखें।",
    "Staff items, quantity, chef notes aur table ya guest chun kar order kitchen ko bhejte hain. Wahi guest aur items maange to selected running order mein jodein. Settlement par combined bill, allowed discount aur payment check karein. Apne menu ke saath demo mein flow dekhein."
  ) },
  { topic: "login", matches: /log.?in|sign.?in|store code|password|\bpin\b|लॉगिन|पिन|पासवर्ड|स्टोर.*कोड/iu, paths: ["/login", "/contact"], copy: copy(
    "Use Sign In to connect the device using your Store Code or restaurant name, then use your own staff PIN. Internet is needed to sign in. This public guide cannot look up, reveal or reset a private PIN, password, customer record or restaurant bill. Ask your Owner or contact support for account help.",
    "Sign In पर Store Code या restaurant name से device जोड़ें, फिर अपना staff PIN इस्तेमाल करें। Sign in के लिए internet चाहिए। यह public guide निजी PIN, password, ग्राहक record या restaurant bill खोज, बता या reset नहीं कर सकता। Account मदद के लिए अपने Owner या support से संपर्क करें।",
    "Sign In par Store Code ya restaurant name se device jodein, phir apna staff PIN use karein. Sign in ke liye internet chahiye. Yeh public guide private PIN, password, customer record ya restaurant bill lookup, reveal ya reset nahi kar sakta. Account help ke liye Owner ya support se contact karein."
  ) },
  { topic: "staff", matches: /staff|waiter|roles?|permissions?|स्टाफ|वेटर|कर्मचारी|अनुमति/iu, paths: ["/resources/restaurant-staff-access-checklist", "/pricing"], copy: copy(
    "Give each staff member their own PIN and a role appropriate to their work. Keep Owner access separate and test what each role can see and change. The Owner is additional to the staff allowance; check Pricing for your plan's active-staff limit.",
    "हर staff member को उसका अपना PIN और काम के अनुसार role दें। Owner की पहुँच अलग रखें और हर role क्या देख या बदल सकता है, जाँचें। Owner staff limit के अतिरिक्त है; अपने plan की active-staff सीमा Pricing पर देखें।",
    "Har staff member ko apna PIN aur kaam ke hisaab se role dein. Owner access alag rakhein aur har role kya dekh ya badal sakta hai test karein. Owner staff allowance ke alawa hai; active-staff limit Pricing par dekhein."
  ) },
  { topic: "roi", matches: /\broi\b|savings?|profit|बचत|मुनाफ|लाभ/iu, paths: ["/roi"], copy: copy(
    "The ROI calculator uses your sales and operating assumptions to explore possible savings. It does not predict or guarantee savings or profit from Aatmyam Pos. Replace sample values with your own figures and check outcomes during a real trial.",
    "ROI calculator आपकी sales और काम के अनुमान से संभावित बचत दिखाता है। यह Aatmyam Pos से बचत या मुनाफे की भविष्यवाणी या गारंटी नहीं है। उदाहरण के numbers की जगह अपने आँकड़े भरें और trial में असली परिणाम जाँचें।",
    "ROI calculator aapki sales aur operating assumptions se possible savings dikhata hai. Aatmyam Pos se savings ya profit ki prediction ya guarantee nahi hai. Sample numbers ki jagah apne figures daalein aur trial mein actual result check karein."
  ) },
  { topic: "cafe", matches: /caf[eé]|coffee|bakery|कैफ|कैफ़|कॉफी/iu, paths: ["/solutions/cafes"], copy: copy(
    "For an independent café, review counter billing, kitchen status, recipe-linked ingredients and staff access. Each account covers one outlet. Check your own drinks, food, devices and order allowance in a walkthrough.",
    "Independent café के लिए counter billing, kitchen status, recipe के अनुसार ingredients और staff access देखें। हर account एक outlet के लिए है। अपने drinks, food, devices और order allowance की डेमो में जाँच करें।",
    "Independent cafe ke liye counter billing, kitchen status, recipe-linked ingredients aur staff access dekhein. Har account ek outlet ke liye hai. Apne drinks, food, devices aur order allowance demo mein check karein."
  ) },
  { topic: "solutions", matches: /solutions?|qsr|cloud kitchen|outlets?|multi.outlet|single.outlet|कितने.*outlet|आउटलेट/iu, paths: ["/solutions", "/pricing"], copy: copy(
    "Aatmyam Pos supports workflows for independent restaurants, cafés, counters and delivery kitchens in early access. One restaurant account covers one outlet, including the Elite plan. Discuss your team's order, kitchen and stock routine in a demo.",
    "Aatmyam Pos early access में independent restaurants, cafés, counters और delivery kitchens के काम के लिए है। Elite सहित हर restaurant account केवल एक outlet का है। अपनी टीम का order, kitchen और stock का काम डेमो में दिखाएँ।",
    "Aatmyam Pos early access mein independent restaurants, cafes, counters aur delivery kitchens ke liye hai. Elite samet har restaurant account sirf ek outlet ka hai. Team ka order, kitchen aur stock routine demo mein discuss karein."
  ) },
  { topic: "terms", matches: /terms|conditions|export|delet|शर्त|डाउनलोड|मिटा|डिलीट/iu, paths: ["/terms", "/privacy", "/contact"], copy: copy(
    "Use the service for lawful restaurant operations and keep Owner sign-in and staff PINs private. The Owner can download restaurant records in Settings → Advanced → Your Data. Clear this device removes device storage; it does not delete the restaurant account. Contact us for account deletion. Read the complete Terms and Privacy Policy for conditions.",
    "सेवा को वैध restaurant काम के लिए इस्तेमाल करें और Owner login तथा staff PIN निजी रखें। Owner Settings → Advanced → Your Data से records डाउनलोड कर सकता है। Clear this device केवल device की जानकारी हटाता है, restaurant account नहीं। Account हटाने के लिए संपर्क करें। पूरी शर्तें Terms और Privacy Policy में पढ़ें।",
    "Service lawful restaurant operations ke liye use karein; Owner login aur staff PIN private rakhein. Owner Settings → Advanced → Your Data se records download kar sakta hai. Clear this device sirf device storage hataata hai, restaurant account nahi. Account deletion ke liye contact karein. Poori shartein Terms aur Privacy Policy mein padhein."
  ) },
  { topic: "resources", matches: /resources?|guides?|articles?|गाइड|लेख|संसाधन/iu, paths: ["/resources"], copy: copy(
    "Our resources cover recipe food costing, KOT versus KDS, order and payment workflow, staff access, single-outlet setup and POS costs. Use the guides to prepare questions and check the product with your own restaurant.",
    "हमारी guides में recipe food cost, KOT और KDS, order और payment का तरीका, staff access, single-outlet setup और POS खर्च शामिल हैं। इन्हें पढ़कर अपने restaurant के सवाल और product की जाँच तैयार करें।",
    "Resources mein recipe food cost, KOT aur KDS, order-payment workflow, staff access, single-outlet setup aur POS costs ki guides hain. Inse apne restaurant ke sawaal aur product checks taiyaar karein."
  ) },
  { topic: "about", matches: /about|who.*aatmyam|company|कंपनी|बारे.*में/iu, paths: ["/about", "/contact"], copy: copy(
    "Aatmyam Pos is early-access software for independent restaurants and cafés in India. It brings orders, kitchen progress, bills, ingredients and staff access together for one outlet per restaurant account. Contact us to discuss current setup and availability.",
    "Aatmyam Pos भारत के independent restaurants और cafés के लिए early-access software है। इसमें orders, kitchen progress, bills, ingredients और staff access एक जगह हैं। हर restaurant account में एक outlet है। मौजूदा setup और उपलब्धता जानने के लिए संपर्क करें।",
    "Aatmyam Pos India ke independent restaurants aur cafes ke liye early-access software hai. Orders, kitchen progress, bills, ingredients aur staff access ek jagah milte hain. Har restaurant account mein ek outlet hai. Current setup aur availability ke liye contact karein."
  ) },
  { topic: "demo", matches: /demo|walkthrough|contact|customer support|^support[?!. ]*$|डेमो|संपर्क|सहायता/iu, paths: ["/contact"], copy: copy(
    "Open Book a 15-minute demo, enter your restaurant details and preferred date/time, then submit the request. A request is received only when the form confirms it with a request ID. The team will contact you to confirm the time; this chat does not book, cancel or submit a demo request.",
    "15 मिनट का डेमो माँगें वाले link पर restaurant details और पसंद की date/time भरकर form भेजें। Request ID के साथ form की पुष्टि मिलने पर ही request प्राप्त मानी जाती है। टीम समय तय करने के लिए संपर्क करेगी; यह chat डेमो बुक, cancel या submit नहीं करती।",
    "15-minute demo link par restaurant details aur preferred date/time bhar kar form submit karein. Request ID ke saath form confirmation aane par hi request received maanein. Team time confirm karne ke liye contact karegi; yeh chat demo book, cancel ya submit nahi karti."
  ) },
  { topic: "overview", matches: /features?|what.*aatmyam|aatmyam.*(?:do|offer)|सुविध|फीचर|क्या.*(?:pos|पीओएस)|क्या.?क्या/iu, paths: ["/product", "/pricing"], copy: copy(
    "Aatmyam Pos brings order entry and billing, KOT/KDS kitchen progress, recipe-linked stock, purchases, staff PINs and roles, customer loyalty and sales reports together. It is in early access for one outlet per restaurant account. Availability and allowances depend on the plan; check your menu and devices in a demo.",
    "Aatmyam Pos में order entry और billing, KOT/KDS पर kitchen का काम, recipe के अनुसार stock, purchases, staff PIN और roles, customer loyalty और sales reports हैं। यह early access में है और हर restaurant account एक outlet के लिए है। उपलब्ध सुविधाएँ और सीमाएँ plan पर निर्भर हैं; अपने menu और devices के साथ डेमो देखें।",
    "Aatmyam Pos mein order entry aur billing, KOT/KDS kitchen progress, recipe-linked stock, purchases, staff PIN aur roles, customer loyalty aur sales reports milte hain. Yeh early access mein hai; har restaurant account ek outlet ka hai. Features aur allowances plan par depend hain; apne menu aur devices ke saath demo dekhein."
  ) },
];

export const PUBLIC_HELP_TOPICS = entries.map(entry => ({ topic: entry.topic, paths: entry.paths }));
export const HELP_WELCOME = copy(
  "Welcome! Ask about Aatmyam Pos features, plans, kitchen tickets, stock or policies. I use our public website information. You can ask in English, हिंदी or Hinglish.",
  "नमस्ते! Aatmyam Pos की सुविधाओं, प्लान, kitchen tickets, stock या नीतियों के बारे में पूछें। मैं हमारी public website की जानकारी से जवाब देता हूँ। हिंदी, English या Hinglish में बात कर सकते हैं।",
  "Namaste! Aatmyam Pos ke features, plans, kitchen tickets, stock ya policies ke baare mein poochhein. Main public website ki jaankari se jawab deta hoon. Hindi, English ya Hinglish mein baat kar sakte hain."
);

export function getWebsiteHelpReply(input: {
  message: string; language?: LanguageChoice; previousLanguage?: HelpLanguage; previousTopic?: string;
}): HelpReply {
  const message = typeof input.message === "string" ? input.message.trim().slice(0, 1000) : "";
  const language = requestedHelpLanguage(message) || (input.language && input.language !== "auto" ? input.language : detectHelpLanguage(message, input.previousLanguage));
  let hits = entries.filter(entry => entry.matches.test(message));
  // A generic term such as “cost”, “staff” or “billing period” must not hide the specific question.
  const topics = new Set(hits.map(entry => entry.topic));
  if (topics.has("foodcost") && !/plan|pricing|subscription|प्लान/iu.test(message)) hits = hits.filter(entry => !["pricing", "inventory"].includes(entry.topic));
  if (topics.has("pricing")) hits = hits.filter(entry => entry.topic !== "staff" && (entry.topic !== "orders" || /checkout|discount|workflow|settle|छूट/iu.test(message)));
  if (topics.has("delivery") && !/\bk[od][ts]\b|किचन.*कैसे/iu.test(message)) hits = hits.filter(entry => entry.topic !== "kitchen");
  if (hits.length > 1) hits = hits.filter(entry => entry.topic !== "overview");
  if (!hits.length && /^(?:and|aur|और|उसमें|इसमें|how many|kitne|कितने|tell me more|more details)[\s?!.]*$/iu.test(message)) {
    const previous = entries.find(entry => entry.topic === input.previousTopic);
    if (previous) hits = [previous];
  }
  if (!hits.length && /^(?:hi|hello|hey|namaste|नमस्ते|नमस्कार)[\s!?.]*$/iu.test(message)) {
    return { text: HELP_WELCOME[language], links: [], language, topic: "welcome", matched: true };
  }
  hits = hits.slice(0, 3);
  const paths = [...new Set(hits.flatMap(entry => entry.paths))];
  return {
    language, topic: hits[0]?.topic || "unknown", matched: hits.length > 0,
    text: hits.length ? hits.map(entry => typeof entry.copy === "function" ? entry.copy(language) : entry.copy[language]).join("\n\n") : copy(
      "I do not have a verified answer to that in our public website information. Please check the product pages or contact us for help. I cannot access private restaurant records or carry out account changes.",
      "हमारी public website की जानकारी में इसका सत्यापित जवाब मेरे पास नहीं है। Product pages देखें या मदद के लिए संपर्क करें। मैं निजी restaurant records नहीं खोल सकता और account में बदलाव नहीं कर सकता।",
      "Public website ki jaankari mein iska verified jawab mere paas nahi hai. Product pages dekhein ya help ke liye contact karein. Main private restaurant records nahi khol sakta aur account changes nahi kar sakta."
    )[language],
    links: (paths.length ? paths : ["/product", "/contact"]).map(path => ({ path, label: labels[path]?.[language] || path })),
  };
}

export function websiteReplyAsText(reply: HelpReply): string {
  return reply.text + (reply.links.length ? "\n\n" + reply.links.map(link => `${link.label}: ${link.path}`).join("\n") : "");
}

/** Legacy chat endpoint compatibility; inspect only recent user questions, never account context. */
export function replyToPublicQuestion(message: string, history: unknown = []): HelpReply {
  let previousLanguage: HelpLanguage = "en";
  let previousTopic = "";
  let language: LanguageChoice = "auto";
  if (Array.isArray(history)) for (const item of history.slice(-20)) {
    if (!item || item.sender !== "user" || typeof item.text !== "string") continue;
    language = requestedHelpLanguage(item.text) || language;
    const answer = getWebsiteHelpReply({ message: item.text, language, previousLanguage, previousTopic });
    previousLanguage = answer.language;
    previousTopic = answer.topic;
  }
  return getWebsiteHelpReply({ message, language, previousLanguage, previousTopic });
}

