import { ArrowRight, ArrowUpRight, Check } from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";
import { LOCALES, formatMoney, type LocaleId } from "@/lib/locale";

/**
 * Employer pricing page (PLAN sections 3 and 9): candidates are free
 * forever; employers pay per 30-day post. Launch prices are fixed per
 * locale (USD/GBP/CAD/EUR) and never FX-converted. There is no online
 * checkout yet, so every call to action goes to the contact form.
 */
const LAUNCH_PRICES: { locale: LocaleId; region: string; amount: number }[] = [
  { locale: "en-US", region: "United States", amount: 99 },
  { locale: "en-GB", region: "United Kingdom", amount: 79 },
  { locale: "en-CA", region: "Canada", amount: 129 },
  { locale: "en-IE", region: "Ireland", amount: 89 },
];

const INCLUDED = [
  "Published on the SwiftJob careers pages for 30 days from the day it goes live",
  "Candidate tracking dashboard — application status, technical-check completion, and assessment progress in one place",
  "Technical-check and role-assessment flow — every applicant completes the technical check; candidates advanced to Shortlisted can then complete the role assessment",
];

const STEPS: { number: string; title: string; copy: string }[] = [
  {
    number: "01",
    title: "Talk to us",
    copy: "Message us through the contact form and tell us about the role — what it involves, your hours and pay, and who can apply.",
  },
  {
    number: "02",
    title: "We review the post",
    copy: "We go through the role with you and agree the final listing before anything is published. No post goes live unchecked.",
  },
  {
    number: "03",
    title: "Pay for the post",
    copy: "Once your listing is agreed, you pay the launch price for your region. Online checkout is not live yet, so we arrange payment with you directly and provide an employer invoice.",
  },
  {
    number: "04",
    title: "Live for 30 days",
    copy: "Your role is published on the careers pages and applications come in through the tracking flow. After 30 days the post expires — contact us any time to repost.",
  },
];

const FAQS: { question: string; answer: string }[] = [
  {
    question: "Do candidates pay anything?",
    answer:
      "No. Candidates browse, apply, and use the portal free — always. We never ask candidates for money at any stage, and employer posting fees are never passed on to them as application charges.",
  },
  {
    question: "What does the 30-day post include?",
    answer:
      "Your role published on the SwiftJob careers pages for 30 days, application tracking for everyone who applies, and the technical-check and role-assessment flow candidates complete during hiring. The role assessment opens once a candidate is advanced to Shortlisted.",
  },
  {
    question: "How do I pay right now?",
    answer:
      "Online checkout is not available on this page yet. Contact us, we review your role together, then arrange payment directly with you at the launch price for your region. Nothing goes live until the listing and the price are agreed with you.",
  },
  {
    question: "How are taxes handled?",
    answer:
      "Prices are shown in your region's currency — USD, GBP, CAD, or EUR — at a fixed launch price per region. We provide an employer invoice for every paid post, and any applicable VAT, GST, or HST is shown on that invoice.",
  },
  {
    question: "What if I need a refund?",
    answer:
      "Refunds are handled case by case. Contact us about your post and we will discuss it with you — we do not publish fixed refund terms, so please talk to us first if anything about a post is not right.",
  },
  {
    question: "When will Featured be available?",
    answer:
      "Featured is not available yet and is not on sale today. If you would like to be kept in mind when it is ready, mention it when you talk to us.",
  },
];

const cardStyle: React.CSSProperties = {
  background: "var(--lv-glass-strong)",
  border: "1px solid var(--lv-line)",
  padding: 30,
};

const mutedNoteStyle: React.CSSProperties = {
  color: "var(--lv-muted)",
  fontSize: 13,
  lineHeight: 1.6,
};

export function ForEmployersPage() {
  return (
    <SiteLayout
      title="For employers — Hire remote talent | SwiftJob"
      description="Post a remote role on SwiftJob for 30 days at launch pricing. Candidates always apply free — employers pay per post. USD, GBP, CAD and EUR prices listed by region."
    >
      <div className="landing-v2">
        <section className="landing-v2-hero landing-v2-hero-centered">
          <div className="landing-v2-hero-copy">
            <span className="landing-v2-eyebrow">
              <i /> For employers
            </span>
            <h1>
              Hire remote talent with <em>SwiftJob</em>
            </h1>
            <p>
              Candidates browse roles, apply, and track every application
              here — free, always. Employers pay a single launch price to
              publish a post for 30 days. We never ask candidates for money
              at any stage.
            </p>
            <div className="landing-v2-hero-actions">
              <a
                href="/#contact"
                className="landing-v2-button landing-v2-button-dark"
              >
                Talk to us <ArrowUpRight size={16} />
              </a>
              <a href="#pricing" className="landing-v2-text-link">
                See launch pricing <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        <section className="landing-v2-section" id="pricing">
          <div className="landing-v2-section-heading">
            <div>
              <span className="landing-v2-eyebrow">
                <i /> Launch pricing
              </span>
              <h2>
                One post.
                <br />
                <em>Thirty days.</em>
              </h2>
            </div>
            <p>
              A single fixed price per post, listed in the currency for
              each region. Candidates always apply free — the fee is for
              publishing your role, never for applicants.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
              gap: 20,
              alignItems: "start",
            }}
          >
            <article style={cardStyle} aria-labelledby="single-post-title">
              <span
                style={{
                  color: "var(--lv-accent-deep)",
                  fontSize: 10,
                  letterSpacing: "0.13em",
                  textTransform: "uppercase",
                  fontWeight: 750,
                }}
              >
                Launch pricing
              </span>
              <h3
                id="single-post-title"
                style={{
                  fontSize: 26,
                  letterSpacing: "-0.04em",
                  margin: "12px 0 8px",
                }}
              >
                Single 30-day post
              </h3>
              <p style={{ ...mutedNoteStyle, margin: "0 0 18px" }}>
                One live role on the SwiftJob careers pages for 30 days
                from the day it goes live.
              </p>
              <ul
                style={{ listStyle: "none", margin: 0, padding: 0 }}
                aria-label="Launch prices by region"
              >
                {LAUNCH_PRICES.map(({ locale, region, amount }) => (
                  <li
                    key={locale}
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      justifyContent: "space-between",
                      gap: 16,
                      padding: "10px 0",
                      borderTop: "1px solid var(--lv-line)",
                    }}
                  >
                    <span style={{ fontSize: 14 }}>
                      {region}{" "}
                      <span style={{ color: "var(--lv-muted)", fontSize: 12 }}>
                        · {LOCALES[locale].currency}
                      </span>
                    </span>
                    <strong style={{ fontSize: 18, whiteSpace: "nowrap" }}>
                      {formatMoney(amount, locale)}
                    </strong>
                  </li>
                ))}
              </ul>
              <p style={{ ...mutedNoteStyle, margin: "14px 0 0" }}>
                Per post. Each price is fixed for its region — amounts are
                not converted between currencies.
              </p>

              <p
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  margin: "24px 0 10px",
                }}
              >
                What&apos;s included
              </p>
              <ul
                style={{
                  listStyle: "none",
                  padding: 0,
                  margin: "0 0 24px",
                  display: "grid",
                  gap: 12,
                }}
              >
                {INCLUDED.map((item) => (
                  <li
                    key={item}
                    style={{
                      display: "flex",
                      gap: 9,
                      fontSize: 13,
                      lineHeight: 1.55,
                    }}
                  >
                    <Check
                      size={16}
                      style={{
                        flexShrink: 0,
                        color: "var(--lv-accent-deep)",
                        marginTop: 2,
                      }}
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <a
                href="/#contact"
                className="landing-v2-button landing-v2-button-dark"
                style={{ width: "100%", justifyContent: "center" }}
              >
                Talk to us <ArrowUpRight size={16} />
              </a>
              <p style={{ ...mutedNoteStyle, margin: "12px 0 0" }}>
                Payment is not taken on this page yet — posting starts with
                a conversation, and the price for your post is confirmed
                with you before anything goes live.
              </p>
            </article>

            <article
              style={{
                ...cardStyle,
                background: "transparent",
                borderStyle: "dashed",
                opacity: 0.85,
              }}
              aria-labelledby="featured-title"
            >
              <span
                style={{
                  color: "var(--lv-muted)",
                  fontSize: 10,
                  letterSpacing: "0.13em",
                  textTransform: "uppercase",
                  fontWeight: 750,
                }}
              >
                Coming soon
              </span>
              <h3
                id="featured-title"
                style={{
                  fontSize: 26,
                  letterSpacing: "-0.04em",
                  margin: "12px 0 8px",
                }}
              >
                Featured
              </h3>
              <p style={{ ...mutedNoteStyle, margin: "0 0 18px" }}>
                A placement option we are planning for the future —
                pinning a post so it stays prominent in listings for extra
                days. It is not available yet, and there is no price to
                show today.
              </p>
              <p style={{ ...mutedNoteStyle, margin: "0 0 24px" }}>
                Interested? Tell us when you get in touch and we will let
                you know if and when it launches.
              </p>
              <a
                href="/#contact"
                className="landing-v2-button"
                style={{
                  width: "100%",
                  justifyContent: "center",
                  opacity: 0.75,
                }}
                aria-label="Featured is coming soon. Contact us to register your interest."
              >
                Register interest <ArrowUpRight size={16} />
              </a>
              <p style={{ ...mutedNoteStyle, margin: "12px 0 0" }}>
                No checkout here — Featured is not on sale yet.
              </p>
            </article>
          </div>

          <p style={{ ...mutedNoteStyle, margin: "20px 0 0" }}>
            These are launch prices and may change for future posts. The
            price for your post is always confirmed with you before you
            pay.
          </p>
        </section>

        <section
          className="landing-v2-section landing-v2-process"
          id="how-posting-works"
        >
          <div className="landing-v2-section-heading">
            <div>
              <span className="landing-v2-eyebrow">
                <i /> How posting works
              </span>
              <h2>
                Talk to us.
                <br />
                <em>Go live.</em>
              </h2>
            </div>
            <p>
              Four steps from first message to a live post. You agree the
              listing and the price with us before anything is published.
            </p>
          </div>
          <div className="landing-v2-portal-steps">
            {STEPS.map((step) => (
              <article key={step.number}>
                <span>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-v2-section" id="faq">
          <div className="landing-v2-section-heading">
            <div>
              <span className="landing-v2-eyebrow">
                <i /> Questions
              </span>
              <h2>
                Employer <em>FAQ</em>
              </h2>
            </div>
            <p>
              Anything else about posting a role? Use the contact form and
              pick the employer option — a real person will reply.
            </p>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
              gap: "28px 44px",
            }}
          >
            {FAQS.map((faq) => (
              <article key={faq.question}>
                <h3
                  style={{
                    fontSize: 18,
                    letterSpacing: "-0.03em",
                    margin: "0 0 8px",
                  }}
                >
                  {faq.question}
                </h3>
                <p
                  style={{
                    ...mutedNoteStyle,
                    margin: 0,
                    borderTop: "1px solid var(--lv-line)",
                    paddingTop: 12,
                  }}
                >
                  {faq.answer}
                </p>
              </article>
            ))}
          </div>
          <div style={{ marginTop: 40 }}>
            <a
              href="/#contact"
              className="landing-v2-button landing-v2-button-dark"
            >
              Talk to us <ArrowUpRight size={16} />
            </a>
          </div>
        </section>
      </div>
    </SiteLayout>
  );
}

export default ForEmployersPage;
