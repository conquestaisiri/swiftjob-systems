/**
 * UI translations for the main chrome (nav, hero, footer). Languages with
 * a dictionary below translate fully for these keys; every other selected
 * language (120+ in lib/locale.ts) falls back to English until translated.
 * Keys are intentionally limited to high-visibility strings.
 */
export type TranslationKey =
  | "nav.jobs"
  | "nav.how"
  | "nav.employers"
  | "nav.signin"
  | "nav.myaccount"
  | "nav.browseJobs"
  | "hero.eyebrow"
  | "hero.titleA"
  | "hero.titleB"
  | "hero.sub"
  | "hero.searchPlaceholder"
  | "hero.searchButton"
  | "hero.howApplying"
  | "footer.explore"
  | "footer.forCandidates"
  | "footer.forEmployers"
  | "footer.tagline";

const en: Record<TranslationKey, string> = {
  "nav.jobs": "Jobs",
  "nav.how": "How it works",
  "nav.employers": "For employers",
  "nav.signin": "Sign in",
  "nav.myaccount": "My account",
  "nav.browseJobs": "Browse jobs",
  "hero.eyebrow": "Remote jobs, free to apply",
  "hero.titleA": "Find your next",
  "hero.titleB": "remote job.",
  "hero.sub":
    "Browse real remote roles in support, admin, tech and more. Free for candidates: we never ask candidates for money at any stage.",
  "hero.searchPlaceholder": "Job title or keyword...",
  "hero.searchButton": "Search",
  "hero.howApplying": "How applying works",
  "footer.explore": "Explore",
  "footer.forCandidates": "For candidates",
  "footer.forEmployers": "For employers",
  "footer.tagline":
    "Find your next remote job. Free for candidates - we never ask candidates for money.",
};

const es: Record<TranslationKey, string> = {
  "nav.jobs": "Empleos",
  "nav.how": "Cómo funciona",
  "nav.employers": "Para empleadores",
  "nav.signin": "Iniciar sesión",
  "nav.myaccount": "Mi cuenta",
  "nav.browseJobs": "Ver empleos",
  "hero.eyebrow": "Empleos remotos, gratis para postular",
  "hero.titleA": "Encuentra tu próximo",
  "hero.titleB": "empleo remoto.",
  "hero.sub":
    "Explora empleos remotos reales en soporte, administración, tecnología y más. Gratis para candidatos: nunca les pedimos dinero en ninguna etapa.",
  "hero.searchPlaceholder": "Puesto o palabra clave...",
  "hero.searchButton": "Buscar",
  "hero.howApplying": "Cómo es postular",
  "footer.explore": "Explorar",
  "footer.forCandidates": "Para candidatos",
  "footer.forEmployers": "Para empleadores",
  "footer.tagline":
    "Encuentra tu próximo empleo remoto. Gratis para candidatos: nunca pedimos dinero a los candidatos.",
};

const fr: Record<TranslationKey, string> = {
  "nav.jobs": "Emplois",
  "nav.how": "Comment ça marche",
  "nav.employers": "Pour les employeurs",
  "nav.signin": "Se connecter",
  "nav.myaccount": "Mon compte",
  "nav.browseJobs": "Voir les emplois",
  "hero.eyebrow": "Emplois à distance, candidature gratuite",
  "hero.titleA": "Trouvez votre prochain",
  "hero.titleB": "emploi à distance.",
  "hero.sub":
    "Parcourez de vrais postes à distance en support, administration, tech et plus. Gratuit pour les candidats : nous ne demandons jamais d'argent aux candidats.",
  "hero.searchPlaceholder": "Intitulé ou mot-clé...",
  "hero.searchButton": "Rechercher",
  "hero.howApplying": "Comment postuler",
  "footer.explore": "Explorer",
  "footer.forCandidates": "Pour les candidats",
  "footer.forEmployers": "Pour les employeurs",
  "footer.tagline":
    "Trouvez votre prochain emploi à distance. Gratuit pour les candidats : nous ne demandons jamais d'argent aux candidats.",
};

const de: Record<TranslationKey, string> = {
  "nav.jobs": "Jobs",
  "nav.how": "So funktioniert's",
  "nav.employers": "Für Arbeitgeber",
  "nav.signin": "Anmelden",
  "nav.myaccount": "Mein Konto",
  "nav.browseJobs": "Jobs ansehen",
  "hero.eyebrow": "Remote-Jobs, kostenlos bewerben",
  "hero.titleA": "Finde deinen nächsten",
  "hero.titleB": "Remote-Job.",
  "hero.sub":
    "Stöbere in echten Remote-Stellen für Support, Admin, Tech und mehr. Kostenlos für Kandidaten: Wir verlangen in keiner Phase Geld von Kandidaten.",
  "hero.searchPlaceholder": "Jobtitel oder Stichwort...",
  "hero.searchButton": "Suchen",
  "hero.howApplying": "So läuft die Bewerbung",
  "footer.explore": "Entdecken",
  "footer.forCandidates": "Für Kandidaten",
  "footer.forEmployers": "Für Arbeitgeber",
  "footer.tagline":
    "Finde deinen nächsten Remote-Job. Kostenlos für Kandidaten - wir verlangen nie Geld von Kandidaten.",
};

const pt: Record<TranslationKey, string> = {
  "nav.jobs": "Vagas",
  "nav.how": "Como funciona",
  "nav.employers": "Para empregadores",
  "nav.signin": "Entrar",
  "nav.myaccount": "Minha conta",
  "nav.browseJobs": "Ver vagas",
  "hero.eyebrow": "Vagas remotas, candidatura gratuita",
  "hero.titleA": "Encontre seu próximo",
  "hero.titleB": "emprego remoto.",
  "hero.sub":
    "Explore vagas remotas reais em suporte, administração, tecnologia e mais. Grátis para candidatos: nunca pedimos dinheiro aos candidatos em nenhuma etapa.",
  "hero.searchPlaceholder": "Cargo ou palavra-chave...",
  "hero.searchButton": "Buscar",
  "hero.howApplying": "Como funciona a candidatura",
  "footer.explore": "Explorar",
  "footer.forCandidates": "Para candidatos",
  "footer.forEmployers": "Para empregadores",
  "footer.tagline":
    "Encontre seu próximo emprego remoto. Grátis para candidatos - nunca pedimos dinheiro aos candidatos.",
};

const it: Record<TranslationKey, string> = {
  "nav.jobs": "Lavori",
  "nav.how": "Come funziona",
  "nav.employers": "Per le aziende",
  "nav.signin": "Accedi",
  "nav.myaccount": "Il mio account",
  "nav.browseJobs": "Vedi i lavori",
  "hero.eyebrow": "Lavori da remoto, candidatura gratuita",
  "hero.titleA": "Trova il tuo prossimo",
  "hero.titleB": "lavoro da remoto.",
  "hero.sub":
    "Sfoglia ruoli remoti reali in supporto, amministrazione, tech e altro. Gratuito per i candidati: non chiediamo mai denaro ai candidati in nessuna fase.",
  "hero.searchPlaceholder": "Titolo o parola chiave...",
  "hero.searchButton": "Cerca",
  "hero.howApplying": "Come candidarsi",
  "footer.explore": "Esplora",
  "footer.forCandidates": "Per i candidati",
  "footer.forEmployers": "Per le aziende",
  "footer.tagline":
    "Trova il tuo prossimo lavoro da remoto. Gratuito per i candidati - non chiediamo mai denaro ai candidati.",
};

const nl: Record<TranslationKey, string> = {
  "nav.jobs": "Vacatures",
  "nav.how": "Zo werkt het",
  "nav.employers": "Voor werkgevers",
  "nav.signin": "Inloggen",
  "nav.myaccount": "Mijn account",
  "nav.browseJobs": "Bekijk vacatures",
  "hero.eyebrow": "Remote vacatures, gratis solliciteren",
  "hero.titleA": "Vind je volgende",
  "hero.titleB": "remote baan.",
  "hero.sub":
    "Bekijk echte remote functies in support, admin, tech en meer. Gratis voor kandidaten: we vragen kandidaten in geen enkele fase om geld.",
  "hero.searchPlaceholder": "Functietitel of trefwoord...",
  "hero.searchButton": "Zoeken",
  "hero.howApplying": "Zo solliciteer je",
  "footer.explore": "Ontdekken",
  "footer.forCandidates": "Voor kandidaten",
  "footer.forEmployers": "Voor werkgevers",
  "footer.tagline":
    "Vind je volgende remote baan. Gratis voor kandidaten - we vragen kandidaten nooit om geld.",
};

const sv: Record<TranslationKey, string> = {
  "nav.jobs": "Jobb",
  "nav.how": "Så fungerar det",
  "nav.employers": "För arbetsgivare",
  "nav.signin": "Logga in",
  "nav.myaccount": "Mitt konto",
  "nav.browseJobs": "Se jobb",
  "hero.eyebrow": "Distansjobb, gratis att ansöka",
  "hero.titleA": "Hitta ditt nästa",
  "hero.titleB": "distansjobb.",
  "hero.sub":
    "Bläddra bland riktiga distansroller inom support, admin, tech och mer. Gratis för kandidater: vi ber aldrig kandidater om pengar i något steg.",
  "hero.searchPlaceholder": "Jobbtitel eller nyckelord...",
  "hero.searchButton": "Sök",
  "hero.howApplying": "Så ansöker du",
  "footer.explore": "Utforska",
  "footer.forCandidates": "För kandidater",
  "footer.forEmployers": "För arbetsgivare",
  "footer.tagline":
    "Hitta ditt nästa distansjobb. Gratis för kandidater - vi ber aldrig kandidater om pengar.",
};

const pl: Record<TranslationKey, string> = {
  "nav.jobs": "Oferty pracy",
  "nav.how": "Jak to działa",
  "nav.employers": "Dla pracodawców",
  "nav.signin": "Zaloguj się",
  "nav.myaccount": "Moje konto",
  "nav.browseJobs": "Przeglądaj oferty",
  "hero.eyebrow": "Praca zdalna, aplikacja za darmo",
  "hero.titleA": "Znajdź swoją następną",
  "hero.titleB": "pracę zdalną.",
  "hero.sub":
    "Przeglądaj prawdziwe oferty pracy zdalnej w obsłudze klienta, administracji, IT i innych obszarach. Za darmo dla kandydatów: nigdy nie prosimy kandydatów o pieniądze na żadnym etapie.",
  "hero.searchPlaceholder": "Stanowisko lub słowo kluczowe...",
  "hero.searchButton": "Szukaj",
  "hero.howApplying": "Jak aplikować",
  "footer.explore": "Odkryj",
  "footer.forCandidates": "Dla kandydatów",
  "footer.forEmployers": "Dla pracodawców",
  "footer.tagline":
    "Znajdź swoją następną pracę zdalną. Za darmo dla kandydatów - nigdy nie prosimy kandydatów o pieniądze.",
};

const ar: Record<TranslationKey, string> = {
  "nav.jobs": "الوظائف",
  "nav.how": "كيف يعمل",
  "nav.employers": "لأصحاب العمل",
  "nav.signin": "تسجيل الدخول",
  "nav.myaccount": "حسابي",
  "nav.browseJobs": "تصفح الوظائف",
  "hero.eyebrow": "وظائف عن بُعد، التقديم مجاني",
  "hero.titleA": "اعثر على وظيفتك",
  "hero.titleB": "التالية عن بُعد.",
  "hero.sub":
    "تصفح وظائف حقيقية عن بُعد في الدعم والإدارة والتقنية والمزيد. مجاني للمرشحين: لا نطلب المال من المرشحين في أي مرحلة.",
  "hero.searchPlaceholder": "المسمى الوظيفي أو كلمة مفتاحية...",
  "hero.searchButton": "بحث",
  "hero.howApplying": "كيف يتم التقديم",
  "footer.explore": "استكشف",
  "footer.forCandidates": "للمرشحين",
  "footer.forEmployers": "لأصحاب العمل",
  "footer.tagline":
    "اعثر على وظيفتك التالية عن بُعد. مجاني للمرشحين - لا نطلب المال من المرشحين أبدًا.",
};

const hi: Record<TranslationKey, string> = {
  "nav.jobs": "नौकरियाँ",
  "nav.how": "यह कैसे काम करता है",
  "nav.employers": "नियोक्ताओं के लिए",
  "nav.signin": "साइन इन करें",
  "nav.myaccount": "मेरा खाता",
  "nav.browseJobs": "नौकरियाँ देखें",
  "hero.eyebrow": "रिमोट नौकरियाँ, आवेदन मुफ़्त",
  "hero.titleA": "अपनी अगली",
  "hero.titleB": "रिमोट नौकरी खोजें।",
  "hero.sub":
    "सपोर्ट, एडमिन, टेक और अन्य क्षेत्रों में असली रिमोट भूमिकाएँ ब्राउज़ करें। उम्मीदवारों के लिए मुफ़्त: हम किसी भी चरण में उम्मीदवारों से पैसे नहीं मांगते।",
  "hero.searchPlaceholder": "पद या कीवर्ड...",
  "hero.searchButton": "खोजें",
  "hero.howApplying": "आवेदन कैसे करें",
  "footer.explore": "जानें",
  "footer.forCandidates": "उम्मीदवारों के लिए",
  "footer.forEmployers": "नियोक्ताओं के लिए",
  "footer.tagline":
    "अपनी अगली रिमोट नौकरी खोजें। उम्मीदवारों के लिए मुफ़्त - हम उम्मीदवारों से कभी पैसे नहीं मांगते।",
};

const zh: Record<TranslationKey, string> = {
  "nav.jobs": "职位",
  "nav.how": "工作方式",
  "nav.employers": "雇主专区",
  "nav.signin": "登录",
  "nav.myaccount": "我的账户",
  "nav.browseJobs": "浏览职位",
  "hero.eyebrow": "远程职位，免费申请",
  "hero.titleA": "找到你的下一份",
  "hero.titleB": "远程工作。",
  "hero.sub":
    "浏览支持、行政、技术等领域的真实远程职位。对求职者免费：我们在任何阶段都不会向求职者收费。",
  "hero.searchPlaceholder": "职位名称或关键词...",
  "hero.searchButton": "搜索",
  "hero.howApplying": "如何申请",
  "footer.explore": "探索",
  "footer.forCandidates": "求职者专区",
  "footer.forEmployers": "雇主专区",
  "footer.tagline":
    "找到你的下一份远程工作。对求职者免费——我们从不向求职者收费。",
};

const DICTS: Record<string, Record<TranslationKey, string>> = {
  en,
  es,
  fr,
  de,
  pt,
  it,
  nl,
  sv,
  pl,
  ar,
  hi,
  zh,
};

/** Base language code from a stored locale/language value ("es-ES" -> "es"). */
export function baseLanguage(value: string | null | undefined): string {
  const base = value?.trim().toLowerCase().split(/[-_]/)[0];
  return base && DICTS[base] ? base : "en";
}

/** Translate a chrome key for a language/locale value; English fallback. */
export function translate(
  langOrLocale: string | null | undefined,
  key: TranslationKey,
): string {
  const base = baseLanguage(langOrLocale);
  return DICTS[base]?.[key] ?? en[key];
}

export const TRANSLATED_LANGUAGES: readonly string[] = Object.keys(DICTS);
