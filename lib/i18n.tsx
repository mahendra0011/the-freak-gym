"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "en" | "hi";

export type Dict = {
  nav: {
    home: string;
    about: string;
    programs: string;
    trainers: string;
    pricing: string;
    gallery: string;
    contact: string;
  };
  joinNow: string;
  languageLabel: string;
  hero: {
    tagline: string;
    titleA: string;
    titleInner: string;
    titleFreak: string;
    desc: string;
    trial: string;
    plans: string;
    rating: string;
    reviews: string;
    certified: string;
    certifiedSub: string;
    open: string;
    openSub: string;
  };
  trial: {
    eyebrow: string;
    title: string;
    desc: string;
    name: string;
    phone: string;
    goal: string;
    notes: string;
    book: string;
    booking: string;
    successTitle: string;
    successDesc: string;
    whatsapp: string;
    done: string;
    namePh: string;
    phonePh: string;
    notesPh: string;
    error: string;
  };
  footer: {
    about: string;
    quickLinks: string;
    timings: string;
    connect: string;
    rights: string;
    made: string;
    privacy: string;
  };
};

const en: Dict = {
  nav: {
    home: "Home",
    about: "About",
    programs: "Programs",
    trainers: "Trainers",
    pricing: "Pricing",
    gallery: "Gallery",
    contact: "Contact",
  },
  joinNow: "Join Now",
  languageLabel: "हिंदी",
  hero: {
    tagline: "Jabalpur ka Sabse Bada FREAK",
    titleA: "UNLEASH YOUR",
    titleInner: "INNER",
    titleFreak: "FREAK",
    desc: "Sadar, Jabalpur's high-intensity strength & conditioning floor. Air-conditioned training space, modern machines, free weights, and certified coaches built for real results.",
    trial: "Start Free Trial",
    plans: "View Plans",
    rating: "Google Rating",
    reviews: "Verified Reviews",
    certified: "Certified Trainers",
    certifiedSub: "Form & Nutrition Guidance",
    open: "Open 6AM – 10PM",
    openSub: "Mon–Sat · Sun 9AM–12PM",
  },
  trial: {
    eyebrow: "THE FREAK GYM · SADAR, JABALPUR",
    title: "CLAIM YOUR FREE TRIAL",
    desc: "Experience the floor, meet our certified coaches, and get a custom workout roadmap.",
    name: "Full Name *",
    phone: "10-Digit Mobile / WhatsApp *",
    goal: "Primary Goal",
    notes: "Notes (Optional)",
    book: "Book My Free Trial",
    booking: "Booking...",
    successTitle: "TRIAL BOOKED!",
    successDesc:
      "We received your request. Our coach will call you shortly, or you can ping us directly on WhatsApp right now.",
    whatsapp: "Chat on WhatsApp",
    done: "Done",
    namePh: "e.g. Aarav Verma",
    phonePh: "9876543210",
    notesPh: "Preferred timing (Morning / Evening)...",
    error:
      "Something went wrong. You can book directly via WhatsApp below.",
  },
  footer: {
    about: "About",
    quickLinks: "Quick Links",
    timings: "Timings",
    connect: "Connect",
    rights: "All rights reserved.",
    made: "Made in Jabalpur · Sadar Main Road",
    privacy: "Privacy Policy",
  },
};

const hi: Dict = {
  nav: {
    home: "होम",
    about: "परिचय",
    programs: "प्रोग्राम",
    trainers: "ट्रेनर",
    pricing: "सदस्यता",
    gallery: "गैलरी",
    contact: "संपर्क",
  },
  joinNow: "अभी जुड़ें",
  languageLabel: "English",
  hero: {
    tagline: "जबलपुर का सबसे बड़ा FREAK",
    titleA: "अपने अंदर के",
    titleInner: "INNER",
    titleFreak: "FREAK",
    desc: "सदर, जबलपुर का हाई-इंटेंसिटी स्ट्रेंथ और कंडीशनिंग फ्लोर। एयर-कंडीशन्ड ट्रेनिंग स्पेस, आधुनिक मशीनें, फ्री वेट्स और असली नतीजों के लिए सर्टिफाइड कोच।",
    trial: "फ्री ट्रायल शुरू करें",
    plans: "प्लान देखें",
    rating: "गूगल रेटिंग",
    reviews: "वेरिफाइड रिव्यू",
    certified: "सर्टिफाइड ट्रेनर",
    certifiedSub: "फॉर्म और न्यूट्रिशन गाइडेंस",
    open: "सुबह 6 – रात 10 खुला",
    openSub: "सोम–शनि · रवि 9AM–12PM",
  },
  trial: {
    eyebrow: "द फ्रीक जिम · सदर, जबलपुर",
    title: "अपना फ्री ट्रायल बुक करें",
    desc: "फ्लोर देखें, हमारे सर्टिफाइड कोच से मिलें और पाएं कस्टम वर्कआउट प्लान।",
    name: "पूरा नाम *",
    phone: "10 अंकों का मोबाइल / व्हाट्सएप *",
    goal: "मुख्य लक्ष्य",
    notes: "नोट्स (वैकल्पिक)",
    book: "मेरा फ्री ट्रायल बुक करें",
    booking: "बुक हो रहा है...",
    successTitle: "ट्रायल बुक हो गया!",
    successDesc:
      "आपकी रिक्वेस्ट मिल गई। हमारा कोच जल्द कॉल करेगा, या आप अभी व्हाट्सएप पर बात कर सकते हैं।",
    whatsapp: "व्हाट्सएप पर चैट करें",
    done: "ठीक है",
    namePh: "जैसे: आरव वर्मा",
    phonePh: "9876543210",
    notesPh: "पसंदीदा समय (सुबह / शाम)...",
    error: "कुछ गलत हो गया। आप नीचे व्हाट्सएप से सीधे बुक कर सकते हैं।",
  },
  footer: {
    about: "परिचय",
    quickLinks: "क्विक लिंक्स",
    timings: "समय",
    connect: "जुड़ें",
    rights: "सर्वाधिकार सुरक्षित।",
    made: "जबलपुर में बना · सदर मेन रोड",
    privacy: "प्राइवेसी पॉलिसी",
  },
};

const dictionaries: Record<Lang, Dict> = { en, hi };

type Ctx = {
  lang: Lang;
  t: Dict;
  setLang: (l: Lang) => void;
  toggle: () => void;
};

const LanguageContext = createContext<Ctx | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = window.localStorage.getItem("freak-lang") as Lang | null;
    if (saved === "en" || saved === "hi") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLangState(saved);
      document.documentElement.lang = saved;
    }
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    window.localStorage.setItem("freak-lang", l);
    document.documentElement.lang = l;
  };

  const value: Ctx = {
    lang,
    t: dictionaries[lang],
    setLang,
    toggle: () => setLang(lang === "en" ? "hi" : "en"),
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLang must be used inside LanguageProvider");
  return ctx;
}
