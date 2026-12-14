import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  MapPin,
  Briefcase,
  Users,
  Clock,
  DollarSign,
  Calendar,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  CheckCircle,
  AlertCircle,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";
import { fetchJobs, fetchJobBySlug } from "@/lib/jobsApi";
import type { Job } from "@/data/jobs";
import { parseDateOnly } from "@/lib/utils";
import { applicationQuestionsForJob } from "@/lib/applicationQuestions";
import { trackClientEvent } from "@/lib/tracking";
import { jobPostingJsonLd } from "@/lib/structuredData";
import { SavedJobsButton } from "@/components/SavedJobsButton";
import { translate, type TranslationKey } from "@/lib/i18n";
import { getStoredLanguage, LOCALE_CHANGE_EVENT } from "@/lib/locale";

const TIMEZONES = [
  "UTC-12:00",
  "UTC-11:00",
  "UTC-10:00 (Hawaii)",
  "UTC-08:00 (Pacific Time)",
  "UTC-07:00 (Mountain Time)",
  "UTC-06:00 (Central Time)",
  "UTC-05:00 (Eastern Time)",
  "UTC-04:00 (Atlantic Time)",
  "UTC-03:00 (Buenos Aires)",
  "UTC-02:00",
  "UTC+00:00 (London / GMT)",
  "UTC+01:00 (Central Europe)",
  "UTC+02:00 (Eastern Europe)",
  "UTC+03:00 (Moscow / Riyadh)",
  "UTC+04:00 (Dubai)",
  "UTC+05:00 (Karachi)",
  "UTC+05:30 (India)",
  "UTC+06:00 (Dhaka)",
  "UTC+07:00 (Bangkok)",
  "UTC+08:00 (Singapore / HKT)",
  "UTC+09:00 (Tokyo)",
  "UTC+10:00 (Sydney)",
  "UTC+11:00",
  "UTC+12:00 (Auckland)",
];

const COUNTRIES = [
  "Afghanistan",
  "Albania",
  "Algeria",
  "Argentina",
  "Armenia",
  "Australia",
  "Austria",
  "Azerbaijan",
  "Bangladesh",
  "Belarus",
  "Belgium",
  "Bolivia",
  "Bosnia and Herzegovina",
  "Brazil",
  "Bulgaria",
  "Cambodia",
  "Cameroon",
  "Canada",
  "Chile",
  "China",
  "Colombia",
  "Costa Rica",
  "Croatia",
  "Czech Republic",
  "Denmark",
  "Dominican Republic",
  "Ecuador",
  "Egypt",
  "El Salvador",
  "Ethiopia",
  "Finland",
  "France",
  "Georgia",
  "Germany",
  "Ghana",
  "Greece",
  "Guatemala",
  "Honduras",
  "Hong Kong",
  "Hungary",
  "India",
  "Indonesia",
  "Ireland",
  "Israel",
  "Italy",
  "Jamaica",
  "Japan",
  "Jordan",
  "Kazakhstan",
  "Kenya",
  "Latvia",
  "Lebanon",
  "Lithuania",
  "Malaysia",
  "Mexico",
  "Morocco",
  "Mozambique",
  "Myanmar",
  "Nepal",
  "Netherlands",
  "New Zealand",
  "Nicaragua",
  "Nigeria",
  "Norway",
  "Pakistan",
  "Panama",
  "Paraguay",
  "Peru",
  "Philippines",
  "Poland",
  "Portugal",
  "Romania",
  "Russia",
  "Saudi Arabia",
  "Senegal",
  "Serbia",
  "Singapore",
  "Slovakia",
  "South Africa",
  "South Korea",
  "Spain",
  "Sri Lanka",
  "Sweden",
  "Switzerland",
  "Taiwan",
  "Tanzania",
  "Thailand",
  "Tunisia",
  "Turkey",
  "Uganda",
  "Ukraine",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
  "Uruguay",
  "Uzbekistan",
  "Venezuela",
  "Vietnam",
  "Zimbabwe",
];

interface FormData {
  fullName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  timezone: string;
  linkedinUrl: string;
  portfolioUrl: string;
  yearsExperience: string;
  education: string;
  englishProficiency: string;
  noticePeriod: string;
  expectedSalary: string;
  earliestStartDate: string;
  skills: string;
  relevantExperience: string;
  coverLetter: string;
}

const INITIAL_FORM: FormData = {
  fullName: "",
  email: "",
  phone: "",
  country: "",
  city: "",
  timezone: "",
  linkedinUrl: "",
  portfolioUrl: "",
  yearsExperience: "",
  education: "",
  englishProficiency: "",
  noticePeriod: "",
  expectedSalary: "",
  earliestStartDate: "",
  skills: "",
  relevantExperience: "",
  coverLetter: "",
};

export function JobPage() {
  const [lang, setLang] = useState<string>(() => getStoredLanguage());
  useEffect(() => {
    const sync = () => setLang(getStoredLanguage());
    window.addEventListener(LOCALE_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LOCALE_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const tx = (key: TranslationKey) => translate(lang, key);
  const [location, setLocation] = useLocation();
  const slug = location.replace("/careers/", "").replace(/\/$/, "");
  const [job, setJob] = useState<Job | null>(null);
  const [relatedJobs, setRelatedJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    // Deep links to /careers/<slug>#apply: the form only renders after the
    // async job load, so scroll once it exists.
    if (job && window.location.hash === "#apply") {
      document.getElementById("apply")?.scrollIntoView();
    }
  }, [job]);
  const [loadError, setLoadError] = useState("");

  const [form, setForm] = useState<FormData>(INITIAL_FORM);
  const [roleAnswers, setRoleAnswers] = useState<Record<string, string>>({});
  const [roleAnswerErrors, setRoleAnswerErrors] = useState<Record<string, string>>({});
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [savedResume, setSavedResume] = useState<{
    applicationId: string;
    filename: string;
  } | null>(null);
  const [useSavedResume, setUseSavedResume] = useState(false);
  const [otherCountry, setOtherCountry] = useState("");
  const [otherTimezone, setOtherTimezone] = useState("");
  const [candidateAccountEmail, setCandidateAccountEmail] = useState("");
  const [profilePrefilled, setProfilePrefilled] = useState(false);
  const [errors, setErrors] = useState<Partial<FormData & { resume: string }>>(
    {},
  );
  const [submitState, setSubmitState] = useState<
    "idle" | "submitting" | "error"
  >("idle");
  const [serverError, setServerError] = useState("");
  const [duplicateApplication, setDuplicateApplication] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const submissionKeyRef = useRef<string | null>(null);
  const jobViewTrackedSlugRef = useRef<string | null>(null);
  const applyStartedRef = useRef(false);
  const roleQuestions = job
    ? applicationQuestionsForJob(job.slug, job.title, job.applicationQuestions)
    : [];

  useEffect(() => {
    setRoleAnswers({});
    setRoleAnswerErrors({});
    submissionKeyRef.current = null;
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    setJob(null);
    fetchJobBySlug(slug)
      .then((j) => {
        if (!cancelled) setJob(j);
      })
      .catch(() => {
        if (!cancelled)
          setLoadError(
            "We could not load this position right now. Please try again shortly.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Related roles: up to three other jobs in the same department.
  // The section is hidden when fewer than one related job is available.
  useEffect(() => {
    if (!job) {
      setRelatedJobs([]);
      return;
    }
    let cancelled = false;
    fetchJobs()
      .then((allJobs) => {
        if (cancelled) return;
        setRelatedJobs(
          allJobs
            .filter(
              (candidate) =>
                candidate.slug !== job.slug &&
                candidate.department === job.department,
            )
            .slice(0, 3),
        );
      })
      .catch(() => {
        if (!cancelled) setRelatedJobs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [job]);

  useEffect(() => {
    const token = localStorage.getItem("candidate_token");
    if (!token) {
      setSavedResume(null);
      setUseSavedResume(false);
      setCandidateAccountEmail("");
      setProfilePrefilled(false);
      return;
    }

    let cancelled = false;
    fetch("/api/candidate/profile", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (response.status === 401) {
          localStorage.removeItem("candidate_token");
          window.dispatchEvent(new Event("candidate-session-change"));
          return null;
        }
        if (!response.ok) return null;
        return response.json();
      })
      .then((data) => {
        if (!data || cancelled) return;
        const profile = data.profile ?? {};
        const defaults = data.applicationDefaults ?? {};
        setCandidateAccountEmail(data.email ?? "");
        setSavedResume(data.savedResume ?? null);
        setProfilePrefilled(
          [
            ...Object.values(profile),
            ...Object.values(defaults),
            data.savedResume?.filename,
          ].some((value) => typeof value === "string" && value.trim().length > 0),
        );
        setForm((current) => ({
          ...current,
          fullName: current.fullName || profile.fullName || defaults.fullName || "",
          email: data.email || current.email,
          phone: current.phone || profile.phone || defaults.phone || "",
          country: current.country || profile.country || defaults.country || "",
          city: current.city || profile.city || defaults.city || "",
          timezone: current.timezone || profile.timezone || defaults.timezone || "",
          linkedinUrl: current.linkedinUrl || profile.linkedinUrl || defaults.linkedinUrl || "",
          portfolioUrl: current.portfolioUrl || profile.portfolioUrl || defaults.portfolioUrl || "",
          yearsExperience: current.yearsExperience || defaults.yearsExperience || "",
          education: current.education || profile.education || defaults.education || "",
          englishProficiency: current.englishProficiency || defaults.englishProficiency || "",
          noticePeriod: current.noticePeriod || defaults.noticePeriod || "",
          expectedSalary: current.expectedSalary || defaults.expectedSalary || "",
          earliestStartDate: current.earliestStartDate || defaults.earliestStartDate || "",
          skills: current.skills || profile.skills || defaults.skills || "",
          relevantExperience: current.relevantExperience || profile.experienceSummary || defaults.relevantExperience || "",
        }));
      })
      .catch(() => {
        // Account prefill is optional; the public application remains usable
        // if the candidate API is temporarily unavailable.
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    applyStartedRef.current = false;
  }, [slug]);

  // JobPosting JSON-LD plus one job_view per loaded slug. The fetch
  // effect above resets job to null on slug change, so this cleanup
  // removes the script on unmount and on slug change.
  useEffect(() => {
    if (!job) return;
    if (jobViewTrackedSlugRef.current !== job.slug) {
      jobViewTrackedSlugRef.current = job.slug;
      trackClientEvent("job_view", { jobSlug: job.slug });
    }
    const data = jobPostingJsonLd(job);
    if (!data) return;
    document.getElementById("jobposting-jsonld")?.remove();
    const script = document.createElement("script");
    script.id = "jobposting-jsonld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [job]);

  // BreadcrumbList JSON-LD (Home > Careers > job title), injected
  // alongside the JobPosting script above. The fetch effect resets
  // job to null on slug change, so this cleanup removes the script
  // on unmount and on slug change. URLs are canonical (no ?ref=).
  useEffect(() => {
    if (!job) return;
    const siteBase = "https://swiftjob.online";
    const data = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: `${siteBase}/`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Careers",
          item: `${siteBase}/careers`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: job.title,
          item: `${siteBase}/careers/${encodeURIComponent(job.slug)}`,
        },
      ],
    };
    document.getElementById("job-breadcrumb-jsonld")?.remove();
    const script = document.createElement("script");
    script.id = "job-breadcrumb-jsonld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [job]);

  // Dead slug (fetch settled, no job): this is a soft-404, so force
  // `noindex, follow` instead of SiteLayout's path-based `index, follow`
  // for /careers/<slug>. This parent effect runs after SiteLayout's
  // (child) location effect and re-asserts on slug/location changes
  // while the dead branch is shown. No restore on cleanup when the meta
  // pre-existed: the next SiteLayout mount/location effect resets it;
  // only an element created here is restored to `index, follow`.
  useEffect(() => {
    if (loading || job) return;
    const existing = document.querySelector('meta[name="robots"]');
    const created = !existing;
    const robots = existing ?? document.createElement("meta");
    if (created) {
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", "noindex, follow");
    return () => {
      if (created) {
        robots.setAttribute("content", "index, follow");
      }
    };
  }, [loading, job, slug, location]);

  if (loading) {
    return (
      <SiteLayout title="Loading — SwiftJob">
        <div className="not-found-shell">
          <div
            className="container"
            style={{ textAlign: "center", padding: "120px 0" }}
          >
            <Loader2
              size={40}
              className="spin"
              style={{ margin: "0 auto 20px" }}
            />
            <p style={{ color: "var(--slate-ink)" }}>Loading position…</p>
          </div>
        </div>
      </SiteLayout>
    );
  }

  if (!job) {
    return (
      <SiteLayout title="Position Not Found — SwiftJob">
        <div className="not-found-shell">
          <div
            className="container"
            style={{ textAlign: "center", padding: "120px 0" }}
          >
            <h1 style={{ fontSize: "3rem", marginBottom: "16px" }}>
              Position not found
            </h1>
            <p style={{ color: "var(--slate-ink)", marginBottom: "32px" }}>
              {loadError ||
                "This role may have been filled or the link may be incorrect."}
            </p>
            <Link href="/careers" className="button button-blue">
              <ArrowLeft size={16} /> View all positions
            </Link>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const referralCode = new URLSearchParams(window.location.search).get("ref")?.toUpperCase() || "";
  const referralReward = typeof job.referralRewardCents === "number"
    ? `$${Math.round(job.referralRewardCents / 100)}`
    : null;

  const set =
    (field: keyof FormData) =>
    (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      setForm((f) => ({ ...f, [field]: e.target.value }));
      if (errors[field])
        setErrors((prev) => {
          const n = { ...prev };
          delete n[field];
          return n;
        });
    };

  const validate = (): boolean => {
    const newErrors: Partial<FormData & { resume: string }> = {};
    const newRoleAnswerErrors: Record<string, string> = {};
    const required: (keyof FormData)[] = [
      "fullName",
      "email",
      "phone",
      "country",
      "city",
      "timezone",
      "yearsExperience",
      "education",
      "englishProficiency",
      "noticePeriod",
      "expectedSalary",
      "earliestStartDate",
      "skills",
    ];
    for (const field of required) {
      if (!form[field].trim()) newErrors[field] = "This field is required.";
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      newErrors.email = "Please enter a valid email address.";
    }
    // Mirror the server bounds here so applicants get field-level errors
    // instead of a generic banner after a round trip.
    const isHttpUrl = (value: string) => {
      try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
      } catch {
        return false;
      }
    };
    if (form.linkedinUrl && !isHttpUrl(form.linkedinUrl)) {
      newErrors.linkedinUrl = "Please enter a valid URL starting with http:// or https://.";
    }
    if (form.portfolioUrl && !isHttpUrl(form.portfolioUrl)) {
      newErrors.portfolioUrl = "Please enter a valid URL starting with http:// or https://.";
    }
    if (form.phone && form.phone.length > 40) {
      newErrors.phone = "Phone number is too long.";
    }
    if (form.skills && form.skills.length > 2000) {
      newErrors.skills = "Skills summary is too long (max 2000 characters).";
    }
    if (form.earliestStartDate) {
      const today = new Date().toISOString().slice(0, 10);
      if (form.earliestStartDate < today) {
        newErrors.earliestStartDate = "Start date cannot be in the past.";
      }
    }
    if (form.country === "Other" && !otherCountry.trim()) {
      newErrors.country = "Please enter your country.";
    }
    if (form.timezone === "Other" && !otherTimezone.trim()) {
      newErrors.timezone = "Please enter your time zone.";
    }
    if (otherCountry.trim().length > 100) {
      newErrors.country = "Country must be 100 characters or fewer.";
    }
    if (otherTimezone.trim().length > 100) {
      newErrors.timezone = "Time zone must be 100 characters or fewer.";
    }
    if (!resumeFile && !useSavedResume) {
      newErrors.resume = "Upload a CV or select the CV saved in your candidate account.";
    }
    for (const question of roleQuestions) {
      if (question.required && !roleAnswers[question.id]?.trim()) {
        newRoleAnswerErrors[question.id] = "Please answer this role-specific question.";
      }
    }
    setErrors(newErrors);
    setRoleAnswerErrors(newRoleAnswerErrors);
    return Object.keys(newErrors).length === 0 && Object.keys(newRoleAnswerErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      // Wait for React to commit the error spans before querying them.
      window.requestAnimationFrame(() => {
        const firstError = document.querySelector(".field-error");
        firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
        document
          .querySelector<HTMLElement>(".has-error")
          ?.focus({ preventScroll: true });
      });
      return;
    }

    setSubmitState("submitting");
    setServerError("");
    setDuplicateApplication(false);

    const data = new FormData();
    data.append("position", job.title);
    data.append("jobSlug", job.slug);
    (Object.entries(form) as [string, string][]).forEach(([k, v]) => {
      // coverLetter/relevantExperience are not rendered anywhere (role
      // questions replaced them); never submit invisible empty fields.
      if (k === "coverLetter" || k === "relevantExperience") return;
      data.append(k, v);
    });
    if (form.country === "Other" && otherCountry.trim()) {
      data.set("country", otherCountry.trim());
    }
    if (form.timezone === "Other" && otherTimezone.trim()) {
      data.set("timezone", otherTimezone.trim());
    }
    data.append(
      "roleAnswers",
      JSON.stringify(
        roleQuestions.map((question) => ({
          id: question.id,
          answer: roleAnswers[question.id] ?? "",
        })),
      ),
    );
    const campaignSlug =
      new URLSearchParams(window.location.search).get("campaign") ?? "";
    if (campaignSlug) data.append("campaignSlug", campaignSlug);
    if (/^SJREF-[A-Z0-9]{8}$/.test(referralCode)) data.append("referralCode", referralCode);
    if (useSavedResume && savedResume) {
      data.append("savedResumeApplicationId", savedResume.applicationId);
    } else if (resumeFile) {
      data.append("resume", resumeFile);
    }

    try {
      const submissionKey = submissionKeyRef.current ?? crypto.randomUUID();
      submissionKeyRef.current = submissionKey;
      const headers: Record<string, string> = {
        "Idempotency-Key": submissionKey,
      };
      if (useSavedResume) {
        const candidateToken = localStorage.getItem("candidate_token");
        if (candidateToken) headers.Authorization = `Bearer ${candidateToken}`;
      }
      const res = await fetch("/api/applications", {
        method: "POST",
        headers,
        body: data,
      });
      const json = await res.json();
      if (!res.ok) {
        if (/already in use/i.test(json.error ?? "")) {
          // This key belongs to a different submission; mint a fresh one
          // so a corrected retry is not rejected for the same reason.
          submissionKeyRef.current = crypto.randomUUID();
        }
        setDuplicateApplication(json.duplicate === true);
        setServerError(
          json.error ?? "An unexpected error occurred. Please try again.",
        );
        setSubmitState("error");
        return;
      }
      const params = new URLSearchParams({
        id: json.applicationId ?? "",
        position: job.title,
        job: job.slug,
        email: form.email.trim(),
        name: form.fullName.trim(),
      });
      if (json.referenceCode) params.set("ref", json.referenceCode);
      const campaignSlug =
        new URLSearchParams(window.location.search).get("campaign") ?? "";
      if (campaignSlug) params.set("campaign", campaignSlug);
      setLocation(`/careers/apply/success?${params.toString()}`);
    } catch {
      setServerError(
        "Unable to connect. Please check your internet connection and try again.",
      );
      setSubmitState("error");
    }
  };

  // Apply CTAs are #apply anchors (deep-linkable, form id="apply" below);
  // a plain click keeps the existing smooth scroll, while modified clicks
  // (new tab/window) follow the anchor natively.
  const scrollToForm = (event?: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event &&
      (event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0)
    ) {
      return;
    }
    event?.preventDefault();
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleApplyFormFocusCapture = () => {
    if (applyStartedRef.current) return;
    applyStartedRef.current = true;
    trackClientEvent("apply_start", { jobSlug: job.slug });
  };

  return (
    <SiteLayout
      title={`${job.title} — Careers at SwiftJob`}
      description={job.summary}
    >
      {/* Breadcrumb */}
      <nav className="job-breadcrumb" aria-label="Breadcrumb">
        <div className="container">
          <ol
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              listStyle: "none",
              margin: 0,
              padding: 0,
            }}
          >
            <li>
              <Link href="/">Home</Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight size={14} />
            </li>
            <li>
              <Link href="/careers">Careers</Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight size={14} />
            </li>
            <li>
              <span aria-current="page">{job.title}</span>
            </li>
          </ol>
        </div>
      </nav>

      {/* Job Header */}
      <div className="job-header section-dark">
        <div className="container">
          <div className="job-header-inner">
            <div>
              <span className="job-header-dept">{job.department}</span>
              <h1 className="job-header-title">{job.title}</h1>
              <div className="job-header-meta">
                <span>
                  <MapPin size={14} /> {job.workArrangement}
                </span>
                <span>
                  <Briefcase size={14} /> {job.employmentType}
                </span>
                <span>
                  <Users size={14} /> {job.experienceLevel}
                </span>
                <span>
                  <Clock size={14} /> {job.experience}
                </span>
                <span>
                  <DollarSign size={14} /> {job.compensation}
                </span>
                {referralReward && (
                  <span title="Paid to the referring account after a verified hire">
                    <Users size={14} /> Refer & earn {referralReward}
                  </span>
                )}
              </div>
            </div>
            <div className="job-header-actions">
              <SavedJobsButton slug={job.slug} title={job.title} />
              <a href="#apply" className="button button-mint" onClick={scrollToForm}>
                {tx("job.applyNow")} <ArrowUpRight size={17} />
              </a>
              <Link
                href="/careers"
                className="text-link light-link"
                style={{ fontSize: 12 }}
              >
                <ArrowLeft size={14} /> {tx("job.allPositions")}
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="job-body">
        <div className="container">
          <div className="job-layout">
            {/* Left: Job Detail */}
            <div className="job-detail">
              {/* Overview */}
              <section className="job-section">
                <h2>{tx("job.about")}</h2>
                <p>{job.overview}</p>
                {referralReward && (
                  <div className="referral-reward-callout" role="note">
                    <strong>Referral reward: {referralReward}</strong>
                    <span>Share this role from your candidate account. The reward is paid after the referred candidate is hired and verified.</span>
                  </div>
                )}
              </section>

              {/* Responsibilities */}
              <section className="job-section">
                <h2>{tx("job.responsibilities")}</h2>
                <ul className="job-list">
                  {job.responsibilities.map((r, i) => (
                    <li key={i}>
                      <CheckCircle size={15} />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Required Qualifications */}
              <section className="job-section">
                <h2>{tx("job.required")}</h2>
                <ul className="job-list">
                  {job.requiredQualifications.map((q, i) => (
                    <li key={i}>
                      <CheckCircle size={15} />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Preferred Qualifications */}
              <section className="job-section">
                <h2>{tx("job.preferred")}</h2>
                <ul className="job-list job-list-preferred">
                  {job.preferredQualifications.map((q, i) => (
                    <li key={i}>
                      <CheckCircle size={15} />
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Skills */}
              <section className="job-section">
                <h2>{tx("job.skills")}</h2>
                <div className="job-skills-grid">
                  {job.skills.map((s) => (
                    <span key={s} className="job-skill-tag">
                      {s}
                    </span>
                  ))}
                </div>
              </section>

              {/* Software & Tools */}
              <section className="job-section">
                <h2>{tx("job.tools")}</h2>
                <div className="job-skills-grid">
                  {job.softwareTools.map((t) => (
                    <span key={t} className="job-skill-tag job-skill-tool">
                      {t}
                    </span>
                  ))}
                </div>
              </section>

              {/* Benefits */}
              <section className="job-section">
                <h2>{tx("job.offers")}</h2>
                <ul className="job-list">
                  {job.benefits.map((b, i) => (
                    <li key={i}>
                      <CheckCircle size={15} />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Working Hours */}
              <section className="job-section">
                <h2>{tx("job.hours")}</h2>
                <p>{job.workingHours}</p>
              </section>

              {/* Employment & Compensation */}
              <section className="job-section">
                <h2>{tx("job.details")}</h2>
                <div className="job-details-grid">
                  <div className="job-detail-item">
                    <span>Employment type</span>
                    <strong>{job.employmentType}</strong>
                  </div>
                  <div className="job-detail-item">
                    <span>Work arrangement</span>
                    <strong>{job.workArrangement}</strong>
                  </div>
                  <div className="job-detail-item">
                    <span>Experience required</span>
                    <strong>{job.experience}</strong>
                  </div>
                  <div className="job-detail-item">
                    <span>Compensation</span>
                    <strong>{job.compensation}</strong>
                  </div>
                  {referralReward && <div className="job-detail-item">
                    <span>Referral reward</span>
                    <strong>{referralReward}</strong>
                  </div>}
                </div>
              </section>

              {/* Hiring Process */}
              <section className="job-section">
                <h2>{tx("job.process")}</h2>
                <div className="hiring-steps">
                  {job.hiringProcess.map((step, i) => (
                    <div key={i} className="hiring-step">
                      <span className="hiring-step-num">0{i + 1}</span>
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Related Jobs */}
              {relatedJobs.length > 0 && (
                <section
                  className="job-section"
                  aria-labelledby="related-jobs-heading"
                >
                  <h2 id="related-jobs-heading">{tx("job.related")}</h2>
                  <ul className="job-list">
                    {relatedJobs.map((relatedJob) => (
                      <li key={relatedJob.slug}>
                        <Link href={`/careers/${relatedJob.slug}`}>
                          {relatedJob.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Equal Opportunity */}
              <section className="job-section job-section-eoe">
                <h2>{tx("job.equal")}</h2>
                <p>
                  SwiftJob is a hiring platform, not the employer for every
                  role listed here. We support equal opportunity in the
                  hiring process and do not discriminate on the basis of
                  race, colour, religion, gender identity, sexual
                  orientation, national origin, disability, age, or any
                  other characteristic protected by applicable law. Hiring
                  decisions for each role should be made on the basis of
                  qualifications, merit, and business needs.
                </p>
              </section>
            </div>

            {/* Right: Sticky Sidebar */}
            <aside className="job-sidebar">
              <div className="job-sidebar-card">
                <div className="sidebar-dept">{job.department}</div>
                <h3 className="sidebar-title">{job.title}</h3>
                <div className="sidebar-meta">
                  <div>
                    <MapPin size={13} />
                    <span>{job.workArrangement}</span>
                  </div>
                  <div>
                    <Briefcase size={13} />
                    <span>{job.employmentType}</span>
                  </div>
                  <div>
                    <Users size={13} />
                    <span>{job.experienceLevel}</span>
                  </div>
                  <div>
                    <DollarSign size={13} />
                    <span>{job.compensation}</span>
                  </div>
                  <div>
                    <Calendar size={13} />
                    <span>
                      Posted{" "}
                      {parseDateOnly(job.postedDate).toLocaleDateString(
                        "en-GB",
                        {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        },
                      )}
                    </span>
                  </div>
                </div>
                <a
                  href="#apply"
                  className="button button-blue sidebar-apply-btn"
                  onClick={scrollToForm}
                >
                  Apply for this role <ArrowUpRight size={15} />
                </a>
                <Link href="/careers" className="sidebar-back">
                  <ArrowLeft size={13} /> All open positions
                </Link>
              </div>
            </aside>
          </div>

          {/* Application Form */}
          <div ref={formRef} className="application-form-section" id="apply">
            <div className="application-form-header">
              <div className="section-kicker" style={{ marginBottom: 12 }}>
                APPLY FOR THIS POSITION
              </div>
              <h2>Submit your application</h2>
              <p>
                Complete the form below to apply for the{" "}
                <strong>{job.title}</strong> role. All fields marked with{" "}
                <span style={{ color: "#c43b3b" }}>*</span> are required.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              onFocusCapture={handleApplyFormFocusCapture}
              noValidate
              className="application-form"
            >
              {profilePrefilled && (
                <div className="application-profile-prefill" role="status">
                  Some details are filled from your candidate profile. Review
                  them before submitting; your answers here will be saved to
                  this application.
                </div>
              )}
              {/* Personal Information */}
              <div className="form-section-title">Personal information</div>
              <div className="app-form-grid">
                <div className="app-field">
                  <label htmlFor="application-full-name">
                    Full name <span className="req">*</span>
                  </label>
                  <input
                    id="application-full-name"
                    type="text"
                    value={form.fullName}
                    onChange={set("fullName")}
                    placeholder="Your full name"
                    className={errors.fullName ? "has-error" : ""}
                  />
                  {errors.fullName && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.fullName}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-email">
                    Email address <span className="req">*</span>
                  </label>
                  <input
                    id="application-email"
                    type="email"
                    value={form.email}
                    onChange={set("email")}
                    readOnly={Boolean(candidateAccountEmail)}
                    placeholder="you@example.com"
                    className={errors.email ? "has-error" : ""}
                  />
                  {candidateAccountEmail && (
                    <span className="app-field-hint">Verified candidate account email</span>
                  )}
                  {errors.email && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.email}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-phone">
                    Phone number <span className="req">*</span>
                  </label>
                  <input
                    id="application-phone"
                    type="tel"
                    value={form.phone}
                    onChange={set("phone")}
                    placeholder="+1 555 000 0000"
                    className={errors.phone ? "has-error" : ""}
                  />
                  {errors.phone && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.phone}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-country">
                    Country <span className="req">*</span>
                  </label>
                  <select
                    id="application-country"
                    value={form.country}
                    onChange={set("country")}
                    className={errors.country ? "has-error" : ""}
                  >
                    <option value="">Select your country</option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                  {errors.country && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.country}
                    </span>
                  )}
                  {form.country === "Other" && (
                    <input
                      type="text"
                      value={otherCountry}
                      maxLength={100}
                      onChange={(e) => setOtherCountry(e.target.value)}
                      placeholder="Your country"
                      aria-label="Your country"
                      style={{ marginTop: 8 }}
                    />
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-city">
                    City <span className="req">*</span>
                  </label>
                  <input
                    id="application-city"
                    type="text"
                    value={form.city}
                    onChange={set("city")}
                    placeholder="Your city"
                    className={errors.city ? "has-error" : ""}
                  />
                  {errors.city && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.city}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-timezone">
                    Time zone <span className="req">*</span>
                  </label>
                  <select
                    id="application-timezone"
                    value={form.timezone}
                    onChange={set("timezone")}
                    className={errors.timezone ? "has-error" : ""}
                  >
                    <option value="">Select your time zone</option>
                    {TIMEZONES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    <option value="Other">Other</option>
                  </select>
                  {errors.timezone && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.timezone}
                    </span>
                  )}
                  {form.timezone === "Other" && (
                    <input
                      type="text"
                      value={otherTimezone}
                      maxLength={100}
                      onChange={(e) => setOtherTimezone(e.target.value)}
                      placeholder="Your time zone"
                      aria-label="Your time zone"
                      style={{ marginTop: 8 }}
                    />
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-linkedin">
                    LinkedIn profile <span className="opt">(optional)</span>
                  </label>
                  <input
                    id="application-linkedin"
                    type="url"
                    value={form.linkedinUrl}
                    onChange={set("linkedinUrl")}
                    placeholder="https://linkedin.com/in/yourprofile"
                    aria-invalid={errors.linkedinUrl ? true : undefined}
                    aria-describedby={
                      errors.linkedinUrl
                        ? "application-linkedin-error"
                        : undefined
                    }
                    className={errors.linkedinUrl ? "has-error" : ""}
                  />
                  {errors.linkedinUrl && (
                    <span
                      className="field-error"
                      id="application-linkedin-error"
                    >
                      <AlertCircle size={12} /> {errors.linkedinUrl}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-portfolio">
                    Portfolio or website <span className="opt">(optional)</span>
                  </label>
                  <input
                    id="application-portfolio"
                    type="url"
                    value={form.portfolioUrl}
                    onChange={set("portfolioUrl")}
                    placeholder="https://yourwebsite.com"
                    aria-invalid={errors.portfolioUrl ? true : undefined}
                    aria-describedby={
                      errors.portfolioUrl
                        ? "application-portfolio-error"
                        : undefined
                    }
                    className={errors.portfolioUrl ? "has-error" : ""}
                  />
                  {errors.portfolioUrl && (
                    <span
                      className="field-error"
                      id="application-portfolio-error"
                    >
                      <AlertCircle size={12} /> {errors.portfolioUrl}
                    </span>
                  )}
                </div>
              </div>

              {/* Position pre-filled */}
              <div className="form-section-title">Position details</div>
              <div className="app-form-grid">
                <div className="app-field">
                  <label htmlFor="application-position">Position applying for</label>
                  <input
                    id="application-position"
                    type="text"
                    value={job.title}
                    readOnly
                    className="readonly-field"
                  />
                </div>
                <div className="app-field">
                  <label htmlFor="application-years-experience">
                    Years of relevant experience <span className="req">*</span>
                  </label>
                  <select
                    id="application-years-experience"
                    value={form.yearsExperience}
                    onChange={set("yearsExperience")}
                    className={errors.yearsExperience ? "has-error" : ""}
                  >
                    <option value="">Select</option>
                    <option>Less than 1 year</option>
                    <option>1–2 years</option>
                    <option>2–3 years</option>
                    <option>3–5 years</option>
                    <option>5–8 years</option>
                    <option>8–10 years</option>
                    <option>10+ years</option>
                  </select>
                  {errors.yearsExperience && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.yearsExperience}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-education">
                    Highest education level <span className="req">*</span>
                  </label>
                  <select
                    id="application-education"
                    value={form.education}
                    onChange={set("education")}
                    className={errors.education ? "has-error" : ""}
                  >
                    <option value="">Select</option>
                    <option>High school diploma or equivalent</option>
                    <option>Associate degree or diploma</option>
                    <option>Bachelor's degree</option>
                    <option>Master's degree</option>
                    <option>Doctoral degree</option>
                    <option>Professional certification</option>
                    <option>Vocational / trade qualification</option>
                    <option>Other</option>
                  </select>
                  {errors.education && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.education}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-english">
                    English proficiency <span className="req">*</span>
                  </label>
                  <select
                    id="application-english"
                    value={form.englishProficiency}
                    onChange={set("englishProficiency")}
                    className={errors.englishProficiency ? "has-error" : ""}
                  >
                    <option value="">Select</option>
                    <option>Native / Bilingual</option>
                    <option>Full professional proficiency (C1–C2)</option>
                    <option>Professional working proficiency (B2)</option>
                    <option>Limited working proficiency (B1)</option>
                    <option>Elementary proficiency (A1–A2)</option>
                  </select>
                  {errors.englishProficiency && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.englishProficiency}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-notice-period">
                    Notice period <span className="req">*</span>
                  </label>
                  <select
                    id="application-notice-period"
                    value={form.noticePeriod}
                    onChange={set("noticePeriod")}
                    className={errors.noticePeriod ? "has-error" : ""}
                  >
                    <option value="">Select</option>
                    <option>Immediately available</option>
                    <option>1 week</option>
                    <option>2 weeks</option>
                    <option>1 month</option>
                    <option>2 months</option>
                    <option>3 months or more</option>
                  </select>
                  {errors.noticePeriod && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.noticePeriod}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-expected-salary">
                    Expected monthly salary (USD) <span className="req">*</span>
                  </label>
                  <input
                    id="application-expected-salary"
                    type="text"
                    value={form.expectedSalary}
                    onChange={set("expectedSalary")}
                    placeholder="e.g. $800–$1,000/month"
                    className={errors.expectedSalary ? "has-error" : ""}
                  />
                  {errors.expectedSalary && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.expectedSalary}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-earliest-start-date">
                    Earliest start date <span className="req">*</span>
                  </label>
                  <input
                    id="application-earliest-start-date"
                    type="date"
                    value={form.earliestStartDate}
                    onChange={set("earliestStartDate")}
                    className={errors.earliestStartDate ? "has-error" : ""}
                    min={new Date().toISOString().split("T")[0]}
                  />
                  {errors.earliestStartDate && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.earliestStartDate}
                    </span>
                  )}
                </div>
                <div className="app-field">
                  <label htmlFor="application-skills">
                    Key skills <span className="req">*</span>
                  </label>
                  <input
                    id="application-skills"
                    type="text"
                    value={form.skills}
                    onChange={set("skills")}
                    placeholder="e.g. Excel, CRM management, communication"
                    className={errors.skills ? "has-error" : ""}
                  />
                  {errors.skills && (
                    <span className="field-error">
                      <AlertCircle size={12} /> {errors.skills}
                    </span>
                  )}
                </div>
              </div>

              <div className="form-section-title">Questions for this role</div>
              <p className="application-role-question-intro">
                The opening question is tailored to this role; the remaining prompts focus on its work area. Your answers are saved with this application instead of a generic cover letter.
              </p>
              <div className="application-role-questions">
                {roleQuestions.map((question, index) => (
                  <div className="app-field app-field-full" key={question.id}>
                    <label htmlFor={`application-role-question-${question.id}`}>
                      {question.prompt}{" "}
                      {question.required ? <span className="req">*</span> : <span className="opt">(optional)</span>}
                    </label>
                    <textarea
                      id={`application-role-question-${question.id}`}
                      value={roleAnswers[question.id] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setRoleAnswers((current) => ({ ...current, [question.id]: value }));
                        setRoleAnswerErrors((current) => {
                          if (!current[question.id]) return current;
                          const next = { ...current };
                          delete next[question.id];
                          return next;
                        });
                      }}
                      rows={index === 0 ? 4 : 3}
                      maxLength={5000}
                      placeholder="Use a specific example where possible."
                      className={roleAnswerErrors[question.id] ? "has-error" : ""}
                      aria-invalid={Boolean(roleAnswerErrors[question.id])}
                    />
                    {roleAnswerErrors[question.id] && (
                      <span className="field-error">
                        <AlertCircle size={12} /> {roleAnswerErrors[question.id]}
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* Resume Upload */}
              <div className="form-section-title">Resume / CV</div>
              <div className="app-field app-field-full">
                <label htmlFor="application-resume">
                  Choose your CV or resume <span className="req">*</span>
                </label>
                {savedResume && (
                  <label className="application-saved-resume">
                    <input
                      type="checkbox"
                      checked={useSavedResume}
                      onChange={(event) => {
                        const selected = event.target.checked;
                        setUseSavedResume(selected);
                        if (selected) {
                          setResumeFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                          setErrors((current) => ({ ...current, resume: undefined }));
                        }
                      }}
                    />
                    <span>
                      Use saved CV <strong>{savedResume.filename}</strong>
                    </span>
                  </label>
                )}
                <div
                  className={`upload-drop-zone ${resumeFile ? "has-file" : ""} ${errors.resume ? "has-error" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label="Upload CV (PDF, DOC or DOCX, max 10 MB)"
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files[0];
                    if (f) handleFileSelect(f);
                  }}
                >
                  {useSavedResume && savedResume ? (
                    <div className="upload-file-info">
                      <CheckCircle size={18} />
                      <span>Using saved CV: {savedResume.filename}</span>
                      <button
                        type="button"
                        className="upload-remove"
                        aria-label="Stop using saved CV"
                        style={{ minWidth: 36, minHeight: 36, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setUseSavedResume(false);
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : resumeFile ? (
                    <div className="upload-file-info">
                      <Upload size={18} />
                      <span>{resumeFile.name}</span>
                      <button
                        type="button"
                        className="upload-remove"
                        aria-label="Remove selected file"
                        style={{ minWidth: 36, minHeight: 36, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setResumeFile(null);
                          if (fileInputRef.current)
                            fileInputRef.current.value = "";
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="upload-prompt">
                      <Upload size={22} />
                      <p>
                        <strong>Click to upload</strong> or drag and drop your
                        file here
                      </p>
                      <small>PDF, DOC, or DOCX · Max 10 MB</small>
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  id="application-resume"
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileSelect(f);
                  }}
                />
                {errors.resume && (
                  <span className="field-error">
                    <AlertCircle size={12} /> {errors.resume}
                  </span>
                )}
              </div>

              {serverError && (
                <div className="app-server-error" role="alert">
                  <AlertCircle size={16} />
                  <span>{serverError}</span>
                  {duplicateApplication && (
                    <Link href="/login" className="app-server-error-link">
                      Open candidate portal <ArrowRight size={14} />
                    </Link>
                  )}
                </div>
              )}

              <div className="app-submit-row">
                <button
                  type="submit"
                  className="button button-blue app-submit-btn"
                  disabled={submitState === "submitting"}
                >
                  {submitState === "submitting" ? (
                    <>
                      <Loader2 size={16} className="spin" /> Submitting…
                    </>
                  ) : (
                    <>
                      Submit application <ArrowUpRight size={16} />
                    </>
                  )}
                </button>
                <p className="app-privacy-note">
                  Your information is used to assess your application for
                  this role. It is shared only with the company considering
                  you for the role, and only at the relevant stage of
                  hiring. See our privacy policy for details.
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>
      <div className="sj-sticky-mobile-cta">
        <a
          href="#apply"
          className="button button-mint"
          onClick={scrollToForm}
          style={{ flex: 1, justifyContent: "center" }}
        >
          {tx("job.applyNow")} <ArrowUpRight size={17} />
        </a>
      </div>
    </SiteLayout>
  );

  function handleFileSelect(file: File) {
    const allowed = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const typeByExt: Record<string, string> = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    const mimeOk = allowed.includes(file.type);
    const extOk =
      ext in typeByExt && (!file.type || typeByExt[ext] === file.type);
    if (!extOk || (file.type ? !mimeOk : false)) {
      setErrors((prev) => ({
        ...prev,
        resume: "Only PDF, DOC, and DOCX files are accepted.",
      }));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        resume: "File size must not exceed 10 MB.",
      }));
      return;
    }
    setResumeFile(file);
    setUseSavedResume(false);
    setErrors((prev) => {
      const n = { ...prev };
      delete n.resume;
      return n;
    });
  }
}
