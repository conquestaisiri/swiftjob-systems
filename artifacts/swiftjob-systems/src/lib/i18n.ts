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
  | "footer.tagline"
  | "careers.titleA"
  | "careers.titleB"
  | "careers.sub"
  | "careers.searchPlaceholder"
  | "careers.filters"
  | "careers.savedOnly"
  | "careers.clearFilters"
  | "careers.loading"
  | "careers.empty"
  | "careers.emptySaved"
  | "careers.viewPosition"
  | "careers.ctaTitle"
  | "job.applyNow"
  | "job.allPositions"
  | "job.about"
  | "job.responsibilities"
  | "job.required"
  | "job.preferred"
  | "job.skills"
  | "job.tools"
  | "job.offers"
  | "job.process"
  | "job.related"
  | "job.hours"
  | "job.details"
  | "job.equal";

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
  "careers.titleA": "Browse our",
  "careers.titleB": "remote roles.",
  "careers.sub":
    "Positions below are active listings with clear requirements, working arrangements, compensation, and a simple way to apply. Training and support are explained during the hiring process.",
  "careers.searchPlaceholder": "Search positions",
  "careers.filters": "Filters",
  "careers.savedOnly": "Saved only",
  "careers.clearFilters": "Clear filters",
  "careers.loading": "Loading positions.",
  "careers.empty": "No open positions right now",
  "careers.emptySaved": "No saved jobs yet",
  "careers.viewPosition": "View position",
  "careers.ctaTitle": "Send us your CV.",
  "job.applyNow": "Apply now",
  "job.allPositions": "All positions",
  "job.about": "About the role",
  "job.responsibilities": "Responsibilities",
  "job.required": "Required qualifications",
  "job.preferred": "Preferred qualifications",
  "job.skills": "Key skills",
  "job.tools": "Software & tools",
  "job.offers": "What we offer",
  "job.process": "Hiring process",
  "job.related": "Related roles",
    "job.hours": "Working hours",
    "job.details": "Employment details",
    "job.equal": "Equal opportunity",
};

const es: Partial<Record<TranslationKey, string>> = {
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

const fr: Partial<Record<TranslationKey, string>> = {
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

const de: Partial<Record<TranslationKey, string>> = {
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

const pt: Partial<Record<TranslationKey, string>> = {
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

const it: Partial<Record<TranslationKey, string>> = {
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

const nl: Partial<Record<TranslationKey, string>> = {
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

const sv: Partial<Record<TranslationKey, string>> = {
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

const pl: Partial<Record<TranslationKey, string>> = {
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

const ar: Partial<Record<TranslationKey, string>> = {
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

const hi: Partial<Record<TranslationKey, string>> = {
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

const zh: Partial<Record<TranslationKey, string>> = {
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

/**
 * Careers + job-detail translations. Kept apart from the chrome dictionaries
 * above so the high-visibility strings can grow without reshaping every dict.
 */
const EXTRA: Record<string, Partial<Record<TranslationKey, string>>> = {
  es: {
    "careers.titleA": "Explora nuestros",
    "careers.titleB": "empleos remotos.",
    "careers.sub":
      "Las vacantes a continuación son ofertas activas con requisitos claros, modalidad de trabajo, compensación y una forma sencilla de postular. La formación y el apoyo se explican durante el proceso de selección.",
    "careers.searchPlaceholder": "Buscar puestos",
    "careers.filters": "Filtros",
    "careers.savedOnly": "Solo guardados",
    "careers.clearFilters": "Borrar filtros",
    "careers.loading": "Cargando puestos.",
    "careers.empty": "No hay puestos abiertos ahora",
    "careers.emptySaved": "Aún no hay empleos guardados",
    "careers.viewPosition": "Ver puesto",
    "careers.ctaTitle": "Envíanos tu CV.",
    "job.applyNow": "Postular ahora",
    "job.allPositions": "Todos los puestos",
    "job.about": "Sobre el puesto",
    "job.responsibilities": "Responsabilidades",
    "job.required": "Requisitos obligatorios",
    "job.preferred": "Requisitos deseables",
    "job.skills": "Competencias clave",
    "job.tools": "Software y herramientas",
    "job.offers": "Qué ofrecemos",
    "job.process": "Proceso de selección",
    "job.related": "Puestos relacionados",
    "job.hours": "Horario laboral",
    "job.details": "Detalles del empleo",
    "job.equal": "Igualdad de oportunidades",
  },
  fr: {
    "careers.titleA": "Parcourez nos",
    "careers.titleB": "postes à distance.",
    "careers.sub":
      "Les postes ci-dessous sont des offres actives avec des exigences claires, des modalités de travail, une rémunération et une candidature simple. La formation et l'accompagnement sont expliqués pendant le processus de recrutement.",
    "careers.searchPlaceholder": "Rechercher un poste",
    "careers.filters": "Filtres",
    "careers.savedOnly": "Enregistrés",
    "careers.clearFilters": "Effacer les filtres",
    "careers.loading": "Chargement des postes.",
    "careers.empty": "Aucun poste ouvert pour le moment",
    "careers.emptySaved": "Aucun poste enregistré",
    "careers.viewPosition": "Voir le poste",
    "careers.ctaTitle": "Envoyez-nous votre CV.",
    "job.applyNow": "Postuler",
    "job.allPositions": "Tous les postes",
    "job.about": "À propos du poste",
    "job.responsibilities": "Responsabilités",
    "job.required": "Compétences requises",
    "job.preferred": "Compétences appréciées",
    "job.skills": "Compétences clés",
    "job.tools": "Logiciels et outils",
    "job.offers": "Ce que nous offrons",
    "job.process": "Processus de recrutement",
    "job.related": "Postes similaires",
    "job.hours": "Horaires de travail",
    "job.details": "Détails de l'emploi",
    "job.equal": "Égalité des chances",
  },
  de: {
    "careers.titleA": "Entdecken Sie unsere",
    "careers.titleB": "Remote-Stellen.",
    "careers.sub":
      "Die folgenden Stellen sind aktive Angebote mit klaren Anforderungen, Arbeitsmodell, Vergütung und einer einfachen Bewerbung. Schulung und Unterstützung werden im Auswahlverfahren erläutert.",
    "careers.searchPlaceholder": "Stellen suchen",
    "careers.filters": "Filter",
    "careers.savedOnly": "Nur gemerkt",
    "careers.clearFilters": "Filter löschen",
    "careers.loading": "Stellen werden geladen.",
    "careers.empty": "Derzeit keine offenen Stellen",
    "careers.emptySaved": "Noch keine gemerkten Stellen",
    "careers.viewPosition": "Stelle ansehen",
    "careers.ctaTitle": "Senden Sie uns Ihren Lebenslauf.",
    "job.applyNow": "Jetzt bewerben",
    "job.allPositions": "Alle Stellen",
    "job.about": "Über die Stelle",
    "job.responsibilities": "Aufgaben",
    "job.required": "Erforderliche Qualifikationen",
    "job.preferred": "Wünschenswerte Qualifikationen",
    "job.skills": "Kernkompetenzen",
    "job.tools": "Software & Tools",
    "job.offers": "Was wir bieten",
    "job.process": "Bewerbungsprozess",
    "job.related": "Ähnliche Stellen",
    "job.hours": "Arbeitszeiten",
    "job.details": "Beschäftigungsdetails",
    "job.equal": "Chancengleichheit",
  },
  pt: {
    "careers.titleA": "Explore nossas",
    "careers.titleB": "vagas remotas.",
    "careers.sub":
      "As vagas abaixo são anúncios ativos com requisitos claros, regime de trabalho, remuneração e uma forma simples de se candidatar. O treinamento e o suporte são explicados durante o processo seletivo.",
    "careers.searchPlaceholder": "Buscar vagas",
    "careers.filters": "Filtros",
    "careers.savedOnly": "Somente salvas",
    "careers.clearFilters": "Limpar filtros",
    "careers.loading": "Carregando vagas.",
    "careers.empty": "Nenhuma vaga aberta no momento",
    "careers.emptySaved": "Nenhuma vaga salva ainda",
    "careers.viewPosition": "Ver vaga",
    "careers.ctaTitle": "Envie seu currículo.",
    "job.applyNow": "Candidatar-se",
    "job.allPositions": "Todas as vagas",
    "job.about": "Sobre a vaga",
    "job.responsibilities": "Responsabilidades",
    "job.required": "Qualificações obrigatórias",
    "job.preferred": "Qualificações desejáveis",
    "job.skills": "Competências principais",
    "job.tools": "Softwares e ferramentas",
    "job.offers": "O que oferecemos",
    "job.process": "Processo seletivo",
    "job.related": "Vagas relacionadas",
    "job.hours": "Horário de trabalho",
    "job.details": "Detalhes do emprego",
    "job.equal": "Igualdade de oportunidades",
  },
  it: {
    "careers.titleA": "Esplora le nostre",
    "careers.titleB": "posizioni remote.",
    "careers.sub":
      "Le posizioni qui sotto sono annunci attivi con requisiti chiari, modalità di lavoro, retribuzione e una candidatura semplice. Formazione e supporto sono spiegati durante il processo di selezione.",
    "careers.searchPlaceholder": "Cerca posizioni",
    "careers.filters": "Filtri",
    "careers.savedOnly": "Solo salvate",
    "careers.clearFilters": "Cancella filtri",
    "careers.loading": "Caricamento posizioni.",
    "careers.empty": "Nessuna posizione aperta al momento",
    "careers.emptySaved": "Nessun annuncio salvato",
    "careers.viewPosition": "Vedi posizione",
    "careers.ctaTitle": "Inviaci il tuo CV.",
    "job.applyNow": "Candidati ora",
    "job.allPositions": "Tutte le posizioni",
    "job.about": "La posizione",
    "job.responsibilities": "Responsabilità",
    "job.required": "Requisiti obbligatori",
    "job.preferred": "Requisiti preferenziali",
    "job.skills": "Competenze chiave",
    "job.tools": "Software e strumenti",
    "job.offers": "Cosa offriamo",
    "job.process": "Processo di selezione",
    "job.related": "Posizioni correlate",
    "job.hours": "Orario di lavoro",
    "job.details": "Dettagli dell'impiego",
    "job.equal": "Pari opportunità",
  },
  nl: {
    "careers.titleA": "Bekijk onze",
    "careers.titleB": "remote vacatures.",
    "careers.sub":
      "De vacatures hieronder zijn actieve aanbiedingen met duidelijke eisen, werkvorm, beloning en een eenvoudige manier om te solliciteren. Training en ondersteuning worden tijdens het sollicitatieproces uitgelegd.",
    "careers.searchPlaceholder": "Zoek vacatures",
    "careers.filters": "Filters",
    "careers.savedOnly": "Alleen bewaard",
    "careers.clearFilters": "Filters wissen",
    "careers.loading": "Vacatures laden.",
    "careers.empty": "Momenteel geen open vacatures",
    "careers.emptySaved": "Nog geen bewaarde vacatures",
    "careers.viewPosition": "Bekijk vacature",
    "careers.ctaTitle": "Stuur ons je cv.",
    "job.applyNow": "Nu solliciteren",
    "job.allPositions": "Alle vacatures",
    "job.about": "Over de functie",
    "job.responsibilities": "Verantwoordelijkheden",
    "job.required": "Vereiste kwalificaties",
    "job.preferred": "Gewenste kwalificaties",
    "job.skills": "Kernvaardigheden",
    "job.tools": "Software en tools",
    "job.offers": "Wat wij bieden",
    "job.process": "Sollicitatieproces",
    "job.related": "Gerelateerde vacatures",
    "job.hours": "Werktijden",
    "job.details": "Arbeidsdetails",
    "job.equal": "Gelijke kansen",
  },
  sv: {
    "careers.titleA": "Utforska våra",
    "careers.titleB": "distansjobb.",
    "careers.sub":
      "Tjänsterna nedan är aktiva annonser med tydliga krav, arbetsform, ersättning och ett enkelt sätt att ansöka. Utbildning och stöd förklaras under rekryteringsprocessen.",
    "careers.searchPlaceholder": "Sök tjänster",
    "careers.filters": "Filter",
    "careers.savedOnly": "Endast sparade",
    "careers.clearFilters": "Rensa filter",
    "careers.loading": "Laddar tjänster.",
    "careers.empty": "Inga öppna tjänster just nu",
    "careers.emptySaved": "Inga sparade jobb än",
    "careers.viewPosition": "Visa tjänst",
    "careers.ctaTitle": "Skicka oss ditt CV.",
    "job.applyNow": "Ansök nu",
    "job.allPositions": "Alla tjänster",
    "job.about": "Om rollen",
    "job.responsibilities": "Ansvar",
    "job.required": "Nödvändiga kvalifikationer",
    "job.preferred": "Meriterande kvalifikationer",
    "job.skills": "Nyckelkunskaper",
    "job.tools": "Program och verktyg",
    "job.offers": "Vad vi erbjuder",
    "job.process": "Rekryteringsprocess",
    "job.related": "Liknande tjänster",
    "job.hours": "Arbetstider",
    "job.details": "Anställningsdetaljer",
    "job.equal": "Lika möjligheter",
  },
  pl: {
    "careers.titleA": "Przeglądaj nasze",
    "careers.titleB": "prace zdalne.",
    "careers.sub":
      "Poniższe oferty to aktywne ogłoszenia z jasnymi wymaganiami, trybem pracy, wynagrodzeniem i prostym sposobem aplikowania. Szkolenie i wsparcie wyjaśniamy podczas procesu rekrutacji.",
    "careers.searchPlaceholder": "Szukaj stanowisk",
    "careers.filters": "Filtry",
    "careers.savedOnly": "Tylko zapisane",
    "careers.clearFilters": "Wyczyść filtry",
    "careers.loading": "Ładowanie stanowisk.",
    "careers.empty": "Brak otwartych stanowisk",
    "careers.emptySaved": "Brak zapisanych ofert",
    "careers.viewPosition": "Zobacz stanowisko",
    "careers.ctaTitle": "Wyślij nam swoje CV.",
    "job.applyNow": "Aplikuj teraz",
    "job.allPositions": "Wszystkie stanowiska",
    "job.about": "O stanowisku",
    "job.responsibilities": "Obowiązki",
    "job.required": "Wymagane kwalifikacje",
    "job.preferred": "Mile widziane kwalifikacje",
    "job.skills": "Kluczowe umiejętności",
    "job.tools": "Programy i narzędzia",
    "job.offers": "Co oferujemy",
    "job.process": "Proces rekrutacji",
    "job.related": "Podobne stanowiska",
    "job.hours": "Godziny pracy",
    "job.details": "Szczegóły zatrudnienia",
    "job.equal": "Równe szanse",
  },
  ar: {
    "careers.titleA": "تصفّح",
    "careers.titleB": "وظائفنا عن بُعد.",
    "careers.sub":
      "الوظائف أدناه إعلانات نشطة بمتطلبات واضحة ونظام عمل وأجر وطريقة بسيطة للتقديم. نوضّح التدريب والدعم أثناء عملية التوظيف.",
    "careers.searchPlaceholder": "ابحث عن وظيفة",
    "careers.filters": "عوامل التصفية",
    "careers.savedOnly": "المحفوظة فقط",
    "careers.clearFilters": "مسح عوامل التصفية",
    "careers.loading": "جارٍ تحميل الوظائف.",
    "careers.empty": "لا توجد وظائف مفتوحة الآن",
    "careers.emptySaved": "لا توجد وظائف محفوظة بعد",
    "careers.viewPosition": "عرض الوظيفة",
    "careers.ctaTitle": "أرسل لنا سيرتك الذاتية.",
    "job.applyNow": "قدّم الآن",
    "job.allPositions": "كل الوظائف",
    "job.about": "عن الوظيفة",
    "job.responsibilities": "المسؤوليات",
    "job.required": "المؤهلات المطلوبة",
    "job.preferred": "المؤهلات المفضّلة",
    "job.skills": "المهارات الأساسية",
    "job.tools": "البرامج والأدوات",
    "job.offers": "ما نقدّمه",
    "job.process": "عملية التوظيف",
    "job.related": "وظائف ذات صلة",
    "job.hours": "ساعات العمل",
    "job.details": "تفاصيل التوظيف",
    "job.equal": "تكافؤ الفرص",
  },
  hi: {
    "careers.titleA": "हमारी",
    "careers.titleB": "रिमोट नौकरियाँ देखें।",
    "careers.sub":
      "नीचे दी गई नौकरियाँ सक्रिय विज्ञापन हैं जिनमें स्पष्ट आवश्यकताएँ, कार्य व्यवस्था, वेतन और आवेदन का आसान तरीका है। प्रशिक्षण और सहायता की जानकारी भर्ती प्रक्रिया के दौरान दी जाती है।",
    "careers.searchPlaceholder": "पद खोजें",
    "careers.filters": "फ़िल्टर",
    "careers.savedOnly": "केवल सहेजे गए",
    "careers.clearFilters": "फ़िल्टर हटाएँ",
    "careers.loading": "पद लोड हो रहे हैं।",
    "careers.empty": "अभी कोई खुला पद नहीं",
    "careers.emptySaved": "अभी कोई सहेजी गई नौकरी नहीं",
    "careers.viewPosition": "पद देखें",
    "careers.ctaTitle": "हमें अपना सीवी भेजें।",
    "job.applyNow": "अभी आवेदन करें",
    "job.allPositions": "सभी पद",
    "job.about": "भूमिका के बारे में",
    "job.responsibilities": "ज़िम्मेदारियाँ",
    "job.required": "आवश्यक योग्यताएँ",
    "job.preferred": "पसंदीदा योग्यताएँ",
    "job.skills": "मुख्य कौशल",
    "job.tools": "सॉफ़्टवेयर और टूल",
    "job.offers": "हम क्या देते हैं",
    "job.process": "भर्ती प्रक्रिया",
    "job.related": "संबंधित भूमिकाएँ",
    "job.hours": "कार्य समय",
    "job.details": "रोज़गार विवरण",
    "job.equal": "समान अवसर",
  },
  zh: {
    "careers.titleA": "浏览我们的",
    "careers.titleB": "远程职位。",
    "careers.sub":
      "以下职位均为在招岗位，包含明确的要求、工作方式、薪酬和简便的申请方式。培训与支持将在招聘流程中说明。",
    "careers.searchPlaceholder": "搜索职位",
    "careers.filters": "筛选",
    "careers.savedOnly": "仅已保存",
    "careers.clearFilters": "清除筛选",
    "careers.loading": "正在加载职位。",
    "careers.empty": "目前没有开放职位",
    "careers.emptySaved": "尚未保存职位",
    "careers.viewPosition": "查看职位",
    "careers.ctaTitle": "把简历发给我们。",
    "job.applyNow": "立即申请",
    "job.allPositions": "全部职位",
    "job.about": "职位简介",
    "job.responsibilities": "工作职责",
    "job.required": "必备资格",
    "job.preferred": "优先资格",
    "job.skills": "核心技能",
    "job.tools": "软件与工具",
    "job.offers": "我们提供",
    "job.process": "招聘流程",
    "job.related": "相关职位",
    "job.hours": "工作时间",
    "job.details": "雇佣详情",
    "job.equal": "平等机会",
  },
};

const DICTS: Record<string, Partial<Record<TranslationKey, string>>> = {
  en,
  es: { ...es, ...EXTRA.es },
  fr: { ...fr, ...EXTRA.fr },
  de: { ...de, ...EXTRA.de },
  pt: { ...pt, ...EXTRA.pt },
  it: { ...it, ...EXTRA.it },
  nl: { ...nl, ...EXTRA.nl },
  sv: { ...sv, ...EXTRA.sv },
  pl: { ...pl, ...EXTRA.pl },
  ar: { ...ar, ...EXTRA.ar },
  hi: { ...hi, ...EXTRA.hi },
  zh: { ...zh, ...EXTRA.zh },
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
