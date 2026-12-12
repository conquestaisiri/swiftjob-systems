import { ArrowUpRight, Check } from "lucide-react";
import { SiteLayout } from "@/components/site/SiteLayout";

/**
 * Employer page (no public pricing by owner decision): employers talk to
 * us first and terms are confirmed with them before anything is published
 * or charged. Candidates are always free.
 */
const INCLUDED = [
  "Your role published on the SwiftJob careers pages",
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
    title: "We agree terms together",
    copy: "Once your listing is agreed, we confirm the exact terms with you directly. Nothing is published or charged until you have agreed them.",
  },
  {
    number: "04",
    title: "Your role goes live",
    copy: "Your role is published on the careers pages and applications come in through the tracking flow. Talk to us any time to update or extend the post.",
  },
];

const FAQS: { question: string; answer: string }[] = [
  {
    question: "Do candidates pay anything?",
    answer:
      "No. Candidates browse, apply, and use the portal free — always. We never ask candidates for money at any stage, and employer fees are never passed on to them as application charges.",
  },
  {
    question: "How much does posting cost?",
    answer:
      "We do not publish a fixed price. It depends on the role and what you need, so talk to us first — we will confirm the exact terms with you before anything is published or charged.",
  },
  {
    question: "What is included?",
    answer:
      "Your role published on the SwiftJob careers pages, application tracking for everyone who applies, and the technical-check and role-assessment flow candidates complete during hiring. The role assessment opens once a candidate is advanced to Shortlisted.",
  },
  {
    question: "How are taxes handled?",
    answer:
      "We provide an employer invoice for every paid post, and any applicable VAT, GST, or HST is shown on that invoice. Exact terms are confirmed with you before payment.",
  },
  {
    question: "What if I need a refund?",
    answer:
      "Refunds are handled case by case. Contact us about your post and we will discuss it with you — please talk to us first if anything about a post is not right.",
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
      description="Post a remote role on SwiftJob. Talk to us first — we confirm the exact terms with you before anything is published. Candidates always apply free."
    >
      <div className="landing-v2">
        <section className="landing-v2-hero landing-v2-hero-centered">
          <div className="landing-v2-hero-copy">
            <span className="landing-v2-eyebrow">For employers</span>
            <h1>
              Hire remote talent with <em>SwiftJob</em>
            </h1>
            <p>
              Candidates browse roles, apply, and track every application
              here — free, always. Tell us about the role and we will help
              you reach candidates for it. We never ask candidates for money
              at any stage.
            </p>
            <div className="landing-v2-hero-actions">
              <a
                href="/#contact"
                className="landing-v2-button landing-v2-button-dark"
              >
                Talk to us <ArrowUpRight size={16} />
              </a>
            </div>
          </div>
        </section>

        <section className="landing-v2-section" id="getting-started">
          <div className="landing-v2-section-heading">
            <div>
              <span className="landing-v2-eyebrow">Getting started</span>
              <h2>
                One conversation.
                <br />
                <em>Then your role goes live.</em>
              </h2>
            </div>
            <p>
              Posting starts with a conversation, not a checkout. We agree
              the listing and the exact terms with you before anything is
              published or charged.
            </p>
          </div>

          <article style={cardStyle} aria-labelledby="talk-first-title">
            <h3
              id="talk-first-title"
              style={{
                fontSize: 26,
                letterSpacing: "-0.04em",
                margin: "0 0 8px",
              }}
            >
              Talk to us first
            </h3>
            <p style={{ ...mutedNoteStyle, margin: "0 0 18px" }}>
              Every post starts with a message from you. We review the role
              together, agree the listing and the exact terms, and only then
              does anything go live or get charged.
            </p>
            <p
              style={{
                fontSize: 13,
                fontWeight: 700,
                margin: "0 0 10px",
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
              No payment is taken on this page. The exact terms for your
              post are confirmed with you before anything goes live.
            </p>
          </article>
        </section>

        <section
          className="landing-v2-section landing-v2-process"
          id="how-posting-works"
        >
          <div className="landing-v2-section-heading">
            <div>
              <span className="landing-v2-eyebrow">How posting works</span>
              <h2>
                Talk to us.
                <br />
                <em>Go live.</em>
              </h2>
            </div>
            <p>
              Four steps from first message to a live post. You agree the
              listing and the terms with us before anything is published.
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
              <span className="landing-v2-eyebrow">Questions</span>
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
