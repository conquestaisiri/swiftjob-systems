import assert from "node:assert/strict";
import { test } from "node:test";
import type { Resend } from "resend";
import { initEnv } from "../config";
import { emailDeliveryService } from "./emailDelivery";
import { emailUnsubscribeService } from "./emailUnsubscribe";
import {
  buildResendEmailPayload,
  emailService,
  setResendClientForTests,
  formatApplicationHtml,
  formatConfirmationHtml,
  formatContactHtml,
  formatCustomEmailHtml,
  htmlToText,
  formatMagicLinkHtml,
  formatReferralClickHtml,
  formatReferralInvitationHtml,
  formatStatusUpdateHtml,
  formatTechCheckCompletionHtml,
  getEmailPostalAddress,
  getFromAddress,
  getFromAddressForStream,
  getOutreachFromAddress,
  getPublicSiteUrl,
  getSupportEmail,
  getSupportMailbox,
  getTransactionalFromAddress,
} from "./email";

initEnv({
  FRONTEND_URL: "https://swiftjob.online",
  HR_EMAIL: "hiring@example.test",
  EMAIL_FROM: "SwiftJob Careers <careers@swiftjob.online>",
  SUPPORT_EMAIL: "support@swiftjob.online",
} as Parameters<typeof initEnv>[0]);

function assertSharedEmailShell(html: string) {
  assert.match(html, /name="color-scheme" content="light dark"/);
  assert.match(html, /@media \(prefers-color-scheme: dark\)/);
  assert.match(html, /\[data-ogsc\]/);
  assert.match(html, /class="email-logo-image"/);
  assert.match(html, /#EEF9F0/);
  assert.match(html, /email-table-label/);
  assert.match(html, /https:\/\/swiftjob\.online\/swiftjob-email-lockup\.png\?v=white-lockup-20260924/);
  assert.doesNotMatch(html, /email-logo-(?:light|dark)-mode|swiftjob-logo-light\.png/);
  assert.equal((html.match(/class="email-logo-image"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /undefined|null/);
}

test("application notification is concise, escaped, and links to its own admin record", () => {
  const html = formatApplicationHtml({
    applicationId: "app-123",
    position: "Captioner & Subtitler",
    fullName: "Sam <Candidate>",
  });

  assertSharedEmailShell(html);
  assert.match(html, /Sam &lt;Candidate&gt;/);
  assert.match(html, /Captioner &amp; Subtitler/);
  assert.match(html, /app-123/);
  assert.match(html, /https:\/\/swiftjob\.online\/admin\/applications\?search=app-123/);
});

test("applicant confirmation names the right role and states the real next-step order", () => {
  const html = formatConfirmationHtml({
    fullName: "Sam <Candidate>",
    position: "Captioner / Subtitler",
    applicationId: "app-123",
    referenceCode: "SJ-REF-123",
  });

  assertSharedEmailShell(html);
  assert.match(html, /Hi <strong>Sam &lt;Candidate&gt;<\/strong>/);
  assert.match(html, /Captioner \/ Subtitler/);
  assert.match(html, /2–3 business days/);
  assert.match(html, /required technical check/);
  assert.match(html, /If your application advances/);
  assert.match(html, /SJ-REF-123/);
  assert.match(html, /href="https:\/\/swiftjob\.online\/login"/);
  const text = htmlToText(html);
  assert.match(text, /Open candidate portal \(https:\/\/swiftjob\.online\/login\)/);
  assert.doesNotMatch(text, /<a\b|<style\b/);
});

test("status emails use accurate concise copy for each supported transition", () => {
  const cases = [
    ["Reviewing", "being reviewed by our recruitment team"],
    ["Shortlisted", "moved to the next stage"],
    ["Rejected", "move forward with other candidates"],
    ["Hired", "marked as hired"],
  ] as const;

  for (const [status, expectedCopy] of cases) {
    const html = formatStatusUpdateHtml({
      fullName: "Sam Candidate",
      position: "Captioner / Subtitler",
      status,
      message: `Fallback for ${status}`,
      referenceCode: "SJ-REF-123",
    });
    assertSharedEmailShell(html);
    assert.match(html, /Sam Candidate/);
    assert.match(html, /Captioner \/ Subtitler/);
    assert.match(html, new RegExp(expectedCopy));
    assert.match(html, new RegExp(`email-status-${status.toLowerCase()}`));
    assert.match(html, /SJ-REF-123/);
  }
});

test("magic link mail is short, one-time, expiring, and escapes its personalized greeting", () => {
  const html = formatMagicLinkHtml({
    fullName: "Sam <Candidate>",
    linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
  });

  assertSharedEmailShell(html);
  assert.match(html, /Sam &lt;Candidate&gt;/);
  assert.match(html, /one-time link/);
  assert.match(html, /Expires in 15 minutes/);
  assert.match(html, /https:\/\/swiftjob\.online\/auth\/verify\?token=abc123/);
  assert.match(html, /If you did not request this link, you can ignore this email/);
  assert.match(
    htmlToText(html),
    /Sign in to my portal \(https:\/\/swiftjob\.online\/auth\/verify\?token=abc123\)/,
  );
});

test("referral invitation uses the selected role and escapes authored content", () => {
  const html = formatReferralInvitationHtml({
    fullName: "Sam Candidate",
    referredBy: "Alex Referrer",
    position: "Support Specialist",
    referralUrl: "https://swiftjob.online/referral/SJREF-ABCD1234",
    content: {
      emailGreeting: "Hi Sam <Candidate>,",
      emailBody: "Please review this <role>.",
      emailCtaLabel: "Review role",
      emailClosing: "Thanks & good luck.",
    },
  });

  assertSharedEmailShell(html);
  assert.match(html, /Support Specialist/);
  assert.match(html, /Sam &lt;Candidate&gt;/);
  assert.match(html, /Please review this &lt;role&gt;\./);
  assert.match(html, /Thanks &amp; good luck\./);
  assert.match(html, /href="https:\/\/swiftjob\.online\/referral\/SJREF-ABCD1234"/);
  assert.doesNotMatch(html, /<role>/);
});

test("technical-check notice points to the matching application and excludes report/email details", () => {
  const html = formatTechCheckCompletionHtml({
    applicationId: "app-123",
    referenceCode: "SJ-REF-123",
    fullName: "Sam Candidate",
    position: "Support Specialist",
  });

  assertSharedEmailShell(html);
  assert.match(html, /Sam Candidate/);
  assert.match(html, /Support Specialist/);
  assert.match(html, /SJ-REF-123/);
  assert.match(html, /search=app-123/);
  assert.match(html, /full report is available only in the authorized application record/);
});

test("referral click notice renders the lead, source, device, and timestamp", () => {
  const html = formatReferralClickHtml({
    fullName: "Sam Candidate",
    referredBy: "Alex Referrer",
    position: "Support Specialist",
    referralCode: "SJREF-ABCD1234",
    deviceType: "desktop",
    clickedAt: new Date("2026-09-24T12:30:00.000Z"),
  });

  assertSharedEmailShell(html);
  assert.match(html, /Sam Candidate/);
  assert.match(html, /Alex Referrer/);
  assert.match(html, /Support Specialist/);
  assert.match(html, /PC \/ laptop/);
  assert.match(html, /2026-09-24 12:30/);
});

test("referral click notice does not label an unknown device as a laptop", () => {
  const html = formatReferralClickHtml({
    fullName: "Sam Candidate",
    position: "Support Specialist",
    referralCode: "SJREF-ABCD1234",
    deviceType: "unknown",
    clickedAt: new Date("2026-09-24T12:30:00.000Z"),
  });

  assertSharedEmailShell(html);
  assert.match(html, /Device not identified/);
  assert.doesNotMatch(html, /Laptop confirmed|PC \/ laptop/);
});

test("contact notification escapes form content and supports multiline messages", () => {
  const html = formatContactHtml({
    firstName: "<Sam>",
    email: "sam@example.test",
    interest: "Employer & hiring",
    message: "<script>alert('no')</script>\nA second line",
  });

  assertSharedEmailShell(html);
  assert.match(html, /&lt;Sam&gt;/);
  assert.match(html, /Employer &amp; hiring/);
  assert.match(html, /&lt;script&gt;alert\(&#39;no&#39;\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>alert\(/);
  assert.match(html, /white-space: pre-wrap/);
  assert.match(html, /mailto:sam@example\.test/);
});

test("administrator-authored messages retain the shared shell and escape subject/body", () => {
  const html = formatCustomEmailHtml(
    "Notice <for everyone>",
    "First paragraph\n\nSecond <line>",
  );

  assertSharedEmailShell(html);
  assert.match(html, /Notice &lt;for everyone&gt;/);
  assert.match(html, /Second &lt;line&gt;/);
  assert.doesNotMatch(html, /<line>/);
  assert.match(html, /mailto:support@swiftjob\.online/);
});

test("optional outreach templates include a visible unsubscribe link; transactional mail does not", () => {
  const unsubscribeUrl = "https://swiftjob.online/api/email/unsubscribe?token=opaque-token";
  const custom = formatCustomEmailHtml("Role update", "A new role is open.", unsubscribeUrl);
  const referral = formatReferralInvitationHtml({
    fullName: "Sam Candidate",
    position: "Support Specialist",
    referralUrl: "https://swiftjob.online/referral/TEST1234",
    unsubscribeUrl,
    content: {},
  });
  const transactional = formatConfirmationHtml({
    fullName: "Sam Candidate",
    position: "Support Specialist",
    applicationId: "app-123",
  });

  assert.ok(custom.includes(unsubscribeUrl));
  assert.match(custom, /Unsubscribe from outreach/);
  assert.ok(referral.includes(unsubscribeUrl));
  assert.match(referral, /Unsubscribe from outreach/);
  assert.doesNotMatch(transactional, /unsubscribe/i);
});

test("email identity, reply-to, and public links are pinned to swiftjob.online", () => {
  assert.equal(getFromAddress(), "SwiftJob Careers <careers@swiftjob.online>");
  assert.equal(getSupportEmail(), "support@swiftjob.online");
  assert.equal(getPublicSiteUrl(), "https://swiftjob.online");

  initEnv({
    EMAIL_FROM: "Careers <careers@unrelated.invalid>",
    FRONTEND_URL: "https://unrelated.invalid",
  } as Parameters<typeof initEnv>[0]);
  assert.throws(() => getFromAddress(), /verified swiftjob\.online domain/);
  assert.equal(getPublicSiteUrl(), "https://swiftjob.online");

  initEnv({
    FRONTEND_URL: "https://swiftjob.online",
    HR_EMAIL: "hiring@example.test",
    SUPPORT_EMAIL: "support@swiftjob.online",
    EMAIL_FROM: "SwiftJob Careers <careers@swiftjob.online>",
  } as Parameters<typeof initEnv>[0]);
});

function baseEmailEnv(
  overrides: Record<string, string> = {},
): Parameters<typeof initEnv>[0] {
  return {
    FRONTEND_URL: "https://swiftjob.online",
    HR_EMAIL: "hiring@example.test",
    SUPPORT_EMAIL: "support@swiftjob.online",
    EMAIL_FROM: "SwiftJob Careers <careers@swiftjob.online>",
    ...overrides,
  } as Parameters<typeof initEnv>[0];
}

function restoreBaseEmailEnv() {
  initEnv(baseEmailEnv());
}

test("transactional and outreach senders fall back to EMAIL_FROM when stream-specific vars are unset", () => {
  try {
    initEnv(baseEmailEnv());
    assert.equal(getFromAddress(), "SwiftJob Careers <careers@swiftjob.online>");
    assert.equal(
      getTransactionalFromAddress(),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
    assert.equal(
      getOutreachFromAddress(),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
    assert.equal(
      getFromAddressForStream("transactional"),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
    assert.equal(
      getFromAddressForStream("outreach"),
      "SwiftJob Careers <careers@swiftjob.online>",
    );

    // Blank/whitespace-only stream vars count as unset and still fall back.
    initEnv(
      baseEmailEnv({
        EMAIL_FROM_TRANSACTIONAL: "   ",
        EMAIL_FROM_OUTREACH: "",
      }),
    );
    assert.equal(
      getTransactionalFromAddress(),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
    assert.equal(
      getOutreachFromAddress(),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
  } finally {
    restoreBaseEmailEnv();
  }
});

test("stream-specific senders select transactional vs outreach From addresses", () => {
  try {
    initEnv(
      baseEmailEnv({
        EMAIL_FROM: "SwiftJob Careers <careers@swiftjob.online>",
        EMAIL_FROM_TRANSACTIONAL: "SwiftJob Careers <careers@swiftjob.online>",
        EMAIL_FROM_OUTREACH: "SwiftJob Updates <news@swiftjob.online>",
      }),
    );
    // Existing no-arg behaviour is unchanged.
    assert.equal(getFromAddress(), "SwiftJob Careers <careers@swiftjob.online>");
    assert.equal(
      getTransactionalFromAddress(),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
    assert.equal(
      getOutreachFromAddress(),
      "SwiftJob Updates <news@swiftjob.online>",
    );
    assert.equal(
      getFromAddressForStream("transactional"),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
    assert.equal(
      getFromAddressForStream("outreach"),
      "SwiftJob Updates <news@swiftjob.online>",
    );

    // A verified subdomain (the planned news.swiftjob.online outreach
    // stream) is a swiftjob.online sender and is accepted.
    initEnv(
      baseEmailEnv({
        EMAIL_FROM_OUTREACH: "SwiftJob Updates <hello@news.swiftjob.online>",
      }),
    );
    assert.equal(
      getOutreachFromAddress(),
      "SwiftJob Updates <hello@news.swiftjob.online>",
    );
    // Transactional still falls back to EMAIL_FROM in this configuration.
    assert.equal(
      getTransactionalFromAddress(),
      "SwiftJob Careers <careers@swiftjob.online>",
    );
  } finally {
    restoreBaseEmailEnv();
  }
});

test("invalid sender domains are rejected for EMAIL_FROM and both stream-specific vars", () => {
  try {
    const invalidCases: Array<{
      overrides: Record<string, string>;
      getAddress: () => string;
    }> = [
      {
        overrides: { EMAIL_FROM: "Careers <careers@unrelated.invalid>" },
        getAddress: () => getFromAddress(),
      },
      {
        overrides: {
          EMAIL_FROM_TRANSACTIONAL: "Bad <careers@unrelated.invalid>",
        },
        getAddress: () => getTransactionalFromAddress(),
      },
      {
        overrides: { EMAIL_FROM_OUTREACH: "Bad <news@unrelated.invalid>" },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Lookalike: hyphenated prefix is not a swiftjob.online subdomain.
        overrides: {
          EMAIL_FROM_OUTREACH: "Bad <news@evil-swiftjob.online>",
        },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Lookalike: swiftjob.online as a subdomain of an attacker's domain.
        overrides: {
          EMAIL_FROM_TRANSACTIONAL: "Bad <careers@swiftjob.online.evil.com>",
        },
        getAddress: () => getTransactionalFromAddress(),
      },
      {
        // Fallback path also rejects an invalid EMAIL_FROM.
        overrides: { EMAIL_FROM: "Careers <careers@unrelated.invalid>" },
        getAddress: () => getTransactionalFromAddress(),
      },
      {
        overrides: { EMAIL_FROM: "Careers <careers@unrelated.invalid>" },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Leading dot: empty first subdomain label.
        overrides: { EMAIL_FROM: "Bad <x@.swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Leading consecutive dots: empty subdomain labels.
        overrides: {
          EMAIL_FROM_TRANSACTIONAL: "Bad <x@..swiftjob.online>",
        },
        getAddress: () => getTransactionalFromAddress(),
      },
      {
        // Consecutive dots inside the subdomain.
        overrides: { EMAIL_FROM_OUTREACH: "Bad <x@foo..swiftjob.online>" },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Leading hyphen in a subdomain label.
        overrides: { EMAIL_FROM: "Bad <x@-bad.swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Trailing hyphen in a subdomain label.
        overrides: { EMAIL_FROM_OUTREACH: "Bad <x@bad-.swiftjob.online>" },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Address-list smuggle: the last "@" would otherwise extract a
        // valid swiftjob.online domain.
        overrides: { EMAIL_FROM: "a@evil.com, b@swiftjob.online" },
        getAddress: () => getFromAddress(),
      },
      {
        // Trailing dot: empty final label.
        overrides: {
          EMAIL_FROM_TRANSACTIONAL: "Bad <x@swiftjob.online.>",
        },
        getAddress: () => getTransactionalFromAddress(),
      },
      {
        // Underscore is not a valid domain-label character.
        overrides: { EMAIL_FROM: "Bad <x@news_.swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Domain label longer than 63 chars.
        overrides: {
          EMAIL_FROM: `Bad <x@${"a".repeat(64)}.swiftjob.online>`,
        },
        getAddress: () => getFromAddress(),
      },
      {
        // Total domain longer than 253 chars (every label itself is legal).
        overrides: {
          EMAIL_FROM_OUTREACH: `Bad <x@${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(46)}.swiftjob.online>`,
        },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Local part is only consecutive dots.
        overrides: { EMAIL_FROM: "Bad <..@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Local part with a leading dot.
        overrides: {
          EMAIL_FROM_TRANSACTIONAL: "Bad <.x@swiftjob.online>",
        },
        getAddress: () => getTransactionalFromAddress(),
      },
      {
        // Local part with a trailing dot.
        overrides: { EMAIL_FROM_OUTREACH: "Bad <x.@swiftjob.online>" },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Local part with consecutive dots in the middle.
        overrides: { EMAIL_FROM: "Bad <x..y@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Local part longer than 64 chars.
        overrides: {
          EMAIL_FROM: `Bad <${"a".repeat(65)}@swiftjob.online>`,
        },
        getAddress: () => getFromAddress(),
      },
      {
        // Bare form is local-part validated too.
        overrides: { EMAIL_FROM: ".x@swiftjob.online" },
        getAddress: () => getFromAddress(),
      },
      {
        // Local part outside ASCII atext: non-ASCII letter.
        overrides: { EMAIL_FROM: "Bad <é@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Local part outside ASCII atext: unquoted quote / parens / colon /
        // brackets / backslash / separators are not atext characters.
        overrides: { EMAIL_FROM: 'Bad <a"b@swiftjob.online>' },
        getAddress: () => getFromAddress(),
      },
      {
        overrides: { EMAIL_FROM: "Bad <a(b@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        overrides: { EMAIL_FROM: "Bad <a)b@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        overrides: { EMAIL_FROM: "Bad <a:b@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        overrides: { EMAIL_FROM: "Bad <a[b@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        overrides: { EMAIL_FROM: "Bad <a\\b@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Bare non-ASCII local part is rejected the same way.
        overrides: { EMAIL_FROM: "é@swiftjob.online" },
        getAddress: () => getFromAddress(),
      },
      {
        // Total address over 254 chars: a 64-char local part with a
        // 253-char domain (318 chars overall) fails closed.
        overrides: {
          EMAIL_FROM: `Bad <${"a".repeat(64)}@${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(45)}.swiftjob.online>`,
        },
        getAddress: () => getFromAddress(),
      },
      {
        // Total address over 254 chars even with a 1-char local part:
        // 1 + "@" + a 253-char domain is 255 chars.
        overrides: {
          EMAIL_FROM: `x@${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(45)}.swiftjob.online`,
        },
        getAddress: () => getFromAddress(),
      },
      {
        // Unquoted comma in the display name (address-list separator).
        overrides: { EMAIL_FROM: "Bad, Name <x@swiftjob.online>" },
        getAddress: () => getFromAddress(),
      },
      {
        // Unquoted semicolon in the display name (address-list separator).
        overrides: {
          EMAIL_FROM_OUTREACH: "Bad; Name <news@swiftjob.online>",
        },
        getAddress: () => getOutreachFromAddress(),
      },
      {
        // Unbalanced (unterminated) quote in the display name.
        overrides: { EMAIL_FROM: '"unterminated <x@swiftjob.online>' },
        getAddress: () => getFromAddress(),
      },
      {
        // Unbalanced quote after unquoted display text.
        overrides: {
          EMAIL_FROM_TRANSACTIONAL: 'Bad "unterminated <x@swiftjob.online>',
        },
        getAddress: () => getTransactionalFromAddress(),
      },
    ];

    for (const { overrides, getAddress } of invalidCases) {
      initEnv(baseEmailEnv(overrides));
      assert.throws(getAddress, /verified swiftjob\.online domain/);
    }
  } finally {
    restoreBaseEmailEnv();
  }
});

test("sender lengths at the caps are accepted and quoted display names with separators work", () => {
  try {
    // A 63-char label is within the label cap, and an address of exactly
    // 254 chars total (1-char local + "@" + a 252-char domain) is accepted.
    // A 253-char domain with this local part totals 255 chars and is
    // rejected by the total-length cap (covered in the invalid cases).
    const domain252 = `${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(44)}.swiftjob.online`;
    assert.equal(domain252.length, 252);
    assert.equal(`x@${domain252}`.length, 254);
    initEnv(baseEmailEnv({ EMAIL_FROM: `x@${domain252}` }));
    assert.equal(getFromAddress(), `x@${domain252}`);

    // A 64-char local part and a dotted (non-consecutive) local part are valid.
    initEnv(
      baseEmailEnv({ EMAIL_FROM: `${"a".repeat(64)}@swiftjob.online` }),
    );
    assert.equal(getFromAddress(), `${"a".repeat(64)}@swiftjob.online`);
    initEnv(baseEmailEnv({ EMAIL_FROM: "first.last@swiftjob.online" }));
    assert.equal(getFromAddress(), "first.last@swiftjob.online");

    // Other RFC atext characters are valid in the local part.
    for (const validLocal of ["a+b@swiftjob.online", "a!b@swiftjob.online", "a_b@swiftjob.online", "-x@swiftjob.online", "x-@swiftjob.online", "o'brien@swiftjob.online"]) {
      initEnv(baseEmailEnv({ EMAIL_FROM: validLocal }));
      assert.equal(getFromAddress(), validLocal);
    }

    // Quoted display names may contain commas, "@", and escaped quotes;
    // the bracketed mailbox stays the validated sender either way.
    initEnv(baseEmailEnv({ EMAIL_FROM: '"Bad, Name" <x@swiftjob.online>' }));
    assert.equal(getFromAddress(), '"Bad, Name" <x@swiftjob.online>');
    initEnv(baseEmailEnv({ EMAIL_FROM: '"a@evil.com" <b@swiftjob.online>' }));
    assert.equal(getFromAddress(), '"a@evil.com" <b@swiftjob.online>');
    initEnv(
      baseEmailEnv({
        EMAIL_FROM: '"Bad \\"Name\\", Jr." <x@swiftjob.online>',
      }),
    );
    assert.equal(
      getFromAddress(),
      '"Bad \\"Name\\", Jr." <x@swiftjob.online>',
    );
  } finally {
    restoreBaseEmailEnv();
  }
});

test("legitimate unquoted and whole-quoted display names are accepted", () => {
  try {
    const validFroms = [
      // Plain unquoted names: apostrophes, hyphens, dots, and non-ASCII
      // letters are legitimate display-name characters.
      "O'Brien <x@swiftjob.online>",
      "Anne-Marie <x@swiftjob.online>",
      "José García <x@swiftjob.online>",
      "J. R. Smith <x@swiftjob.online>",
      "SwiftJob Careers <x@swiftjob.online>",
      // The whole display is one quoted-string; separators and escaped
      // quotes/backslashes inside it are fine.
      '"Bad, Name" <x@swiftjob.online>',
      '"Semi;colon" <x@swiftjob.online>',
      '"a\\\\" <x@swiftjob.online>',
    ];
    for (const from of validFroms) {
      initEnv(baseEmailEnv({ EMAIL_FROM: from }));
      assert.equal(getFromAddress(), from);
    }
  } finally {
    restoreBaseEmailEnv();
  }
});

test("display names with escapes outside quotes and loose quoted shapes are rejected", () => {
  try {
    const invalidFroms = [
      // Backslash escapes are honored only inside a quoted-string.
      "Bad\\@evil <x@swiftjob.online>",
      "Bad\\, Name <x@swiftjob.online>",
      'Bad\\"Name <x@swiftjob.online>',
      "Bad\\ <x@swiftjob.online>",
      // Quotes are only valid as one whole-display quoted-string.
      'Bad "Name" <x@swiftjob.online>',
      '"a" "b" <x@swiftjob.online>',
      '"a" Bad <x@swiftjob.online>',
      // Empty display names: no display at all, and empty/blank quoted ones.
      "<x@swiftjob.online>",
      '"" <x@swiftjob.online>',
      '"  " <x@swiftjob.online>',
      // Unquoted separators/specials and control characters.
      "Bad@evil <x@swiftjob.online>",
      "Bad (Name) <x@swiftjob.online>",
      "Bad\tName <x@swiftjob.online>",
    ];
    for (const from of invalidFroms) {
      initEnv(baseEmailEnv({ EMAIL_FROM: from }));
      assert.throws(() => getFromAddress(), /verified swiftjob\.online domain/);
    }
  } finally {
    restoreBaseEmailEnv();
  }
});

test("postal address appears in the shared footer only when EMAIL_POSTAL_ADDRESS is configured", () => {
  const sample = {
    fullName: "Sam Candidate",
    position: "Support Specialist",
    applicationId: "app-123",
  };
  try {
    // Unset: footer unchanged, no address rendered, no invented placeholder.
    initEnv(baseEmailEnv());
    assert.equal(getEmailPostalAddress(), "");
    const withoutPostal = formatConfirmationHtml(sample);
    assertSharedEmailShell(withoutPostal);
    assert.match(withoutPostal, /Remote opportunities with SwiftJob/);
    assert.doesNotMatch(withoutPostal, /Test Street|Testville/);

    // Whitespace-only counts as unset.
    initEnv(baseEmailEnv({ EMAIL_POSTAL_ADDRESS: "   \n  " }));
    assert.equal(getEmailPostalAddress(), "");
    assert.doesNotMatch(formatConfirmationHtml(sample), /Test Street/);

    // Configured: rendered escaped, under "SwiftJob", before the tagline,
    // in both the HTML and the derived plain-text part.
    initEnv(
      baseEmailEnv({
        EMAIL_POSTAL_ADDRESS:
          "SwiftJob Ltd\n123 Test Street\nTestville AB1 2CD",
      }),
    );
    assert.equal(
      getEmailPostalAddress(),
      "SwiftJob Ltd\n123 Test Street\nTestville AB1 2CD",
    );
    const withPostal = formatConfirmationHtml(sample);
    assertSharedEmailShell(withPostal);
    assert.match(withPostal, /123 Test Street/);
    assert.match(withPostal, /Testville AB1 2CD/);
    const swiftJobIdx = withPostal.indexOf('font-weight: 600;">SwiftJob</p>');
    const postalIdx = withPostal.indexOf("123 Test Street");
    const taglineIdx = withPostal.indexOf("Remote opportunities with SwiftJob");
    assert.notEqual(swiftJobIdx, -1);
    assert.notEqual(postalIdx, -1);
    assert.notEqual(taglineIdx, -1);
    assert.ok(swiftJobIdx < postalIdx && postalIdx < taglineIdx);
    assert.match(htmlToText(withPostal), /123 Test Street/);
    // The shared layout applies the footer to every template.
    assert.match(
      formatMagicLinkHtml({
        linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
      }),
      /123 Test Street/,
    );

    // Configured values are escaped, never injected as markup.
    initEnv(
      baseEmailEnv({
        EMAIL_POSTAL_ADDRESS: "<script>123 Test Street</script>",
      }),
    );
    const escaped = formatConfirmationHtml(sample);
    assert.match(escaped, /&lt;script&gt;123 Test Street&lt;\/script&gt;/);
    assert.doesNotMatch(escaped, /<script>123 Test Street<\/script>/);
  } finally {
    restoreBaseEmailEnv();
  }
});

test("support email accepts the apex and valid swiftjob.online subdomains, and skips malformed ones", () => {
  try {
    initEnv(baseEmailEnv({ SUPPORT_EMAIL: "support@swiftjob.online" }));
    assert.equal(getSupportEmail(), "support@swiftjob.online");

    initEnv(baseEmailEnv({ SUPPORT_EMAIL: "support@news.swiftjob.online" }));
    assert.equal(getSupportEmail(), "support@news.swiftjob.online");

    initEnv(
      baseEmailEnv({ SUPPORT_EMAIL: "support@mail.news.swiftjob.online" }),
    );
    assert.equal(getSupportEmail(), "support@mail.news.swiftjob.online");

    // A multi-label verified subdomain is also a valid sender (same rule).
    initEnv(
      baseEmailEnv({
        EMAIL_FROM_OUTREACH:
          "SwiftJob Updates <hello@mail.news.swiftjob.online>",
        SUPPORT_EMAIL: "Support <support@news.swiftjob.online>",
      }),
    );
    assert.equal(
      getOutreachFromAddress(),
      "SwiftJob Updates <hello@mail.news.swiftjob.online>",
    );
    assert.equal(getSupportEmail(), "Support <support@news.swiftjob.online>");

    // Malformed subdomain labels are skipped (same rule as senders), falling
    // through to a valid HR_EMAIL, then to the careers@ fallback.
    initEnv(
      baseEmailEnv({
        SUPPORT_EMAIL: "support@-bad.swiftjob.online",
        HR_EMAIL: "hiring@swiftjob.online",
      }),
    );
    assert.equal(getSupportEmail(), "hiring@swiftjob.online");

    initEnv(
      baseEmailEnv({
        SUPPORT_EMAIL: "support@.swiftjob.online",
        HR_EMAIL: "hiring@example.test",
      }),
    );
    assert.equal(getSupportEmail(), "careers@swiftjob.online");
  } finally {
    restoreBaseEmailEnv();
  }
});

test("getSupportMailbox is bare for replyTo/mailto while getSupportEmail keeps the display form for visible text", async () => {
  type CapturedPayload = ReturnType<typeof buildResendEmailPayload>;
  const captured: CapturedPayload[] = [];
  const stubResend = {
    emails: {
      send: async (payload: CapturedPayload) => {
        captured.push(payload);
        return { data: { id: "stub-email-id" }, error: null };
      },
    },
  };
  const originalIsSuppressed = emailDeliveryService.isSuppressed;
  try {
    // Bare config: both getters agree.
    initEnv(baseEmailEnv({ SUPPORT_EMAIL: "support@swiftjob.online" }));
    assert.equal(getSupportMailbox(), "support@swiftjob.online");

    // Display form: getSupportEmail keeps it, the mailbox getter strips it.
    initEnv(
      baseEmailEnv({ SUPPORT_EMAIL: "Support <support@news.swiftjob.online>" }),
    );
    assert.equal(getSupportEmail(), "Support <support@news.swiftjob.online>");
    assert.equal(getSupportMailbox(), "support@news.swiftjob.online");

    // Quoted display form (comma inside quotes) also strips cleanly.
    initEnv(
      baseEmailEnv({
        SUPPORT_EMAIL: '"Support, Team" <support@swiftjob.online>',
      }),
    );
    assert.equal(getSupportMailbox(), "support@swiftjob.online");

    // HR fallback and the last-resort fallback are bare too.
    initEnv(
      baseEmailEnv({
        SUPPORT_EMAIL: "support@-bad.swiftjob.online",
        HR_EMAIL: "HR <hiring@swiftjob.online>",
      }),
    );
    assert.equal(getSupportMailbox(), "hiring@swiftjob.online");
    initEnv(
      baseEmailEnv({
        SUPPORT_EMAIL: "support@.swiftjob.online",
        HR_EMAIL: "hiring@example.test",
      }),
    );
    assert.equal(getSupportMailbox(), "careers@swiftjob.online");

    // Templates: the mailto href is the bare mailbox; the visible link
    // text keeps the display form.
    initEnv(
      baseEmailEnv({ SUPPORT_EMAIL: "Support <support@news.swiftjob.online>" }),
    );
    const customHtml = formatCustomEmailHtml(
      "Role update",
      "A new role is open.",
    );
    assert.match(customHtml, /href="mailto:support@news\.swiftjob\.online"/);
    assert.match(
      customHtml,
      /Support &lt;support@news\.swiftjob\.online&gt;/,
    );
    assert.doesNotMatch(customHtml, /mailto:Support/);
    const referralHtml = formatReferralInvitationHtml({
      fullName: "Sam Candidate",
      position: "Support Specialist",
      referralUrl: "https://swiftjob.online/referral/TEST1234",
      content: {},
    });
    assert.match(
      referralHtml,
      /href="mailto:support@news\.swiftjob\.online"/,
    );
    assert.match(
      referralHtml,
      /Support &lt;support@news\.swiftjob\.online&gt;/,
    );
    assert.doesNotMatch(referralHtml, /mailto:Support/);

    // replyTo is the bare mailbox even when SUPPORT_EMAIL has a display name.
    emailDeliveryService.isSuppressed = async () => false;
    setResendClientForTests(stubResend as unknown as Resend);
    await emailService.sendMagicLink({
      email: "candidate@example.test",
      linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
    });
    assert.equal(captured.length, 1);
    assert.equal(captured[0].replyTo, "support@news.swiftjob.online");
  } finally {
    emailDeliveryService.isSuppressed = originalIsSuppressed;
    setResendClientForTests(null);
    restoreBaseEmailEnv();
  }
});

test("postal address is trimmed and capped, and the footer caps lines and line length", () => {
  const sample = {
    fullName: "Sam Candidate",
    position: "Support Specialist",
    applicationId: "app-123",
  };
  try {
    initEnv(
      baseEmailEnv({ EMAIL_POSTAL_ADDRESS: `  ${"X".repeat(500)}  ` }),
    );
    assert.equal(getEmailPostalAddress(), "X".repeat(300));
    const longLineHtml = formatConfirmationHtml(sample);
    assert.match(longLineHtml, /X{200}/);
    assert.doesNotMatch(longLineHtml, /X{201}/);

    initEnv(
      baseEmailEnv({
        EMAIL_POSTAL_ADDRESS: Array.from(
          { length: 12 },
          (_, index) => `PostalLine${index + 1}`,
        ).join("\n"),
      }),
    );
    const manyLinesHtml = formatConfirmationHtml(sample);
    assert.match(manyLinesHtml, /PostalLine8/);
    assert.doesNotMatch(manyLinesHtml, /PostalLine9/);
  } finally {
    restoreBaseEmailEnv();
  }
});

test("postal caps slice on code-point boundaries and never split a surrogate pair", () => {
  const emoji = "\u{1F600}";
  const sample = {
    fullName: "Sam Candidate",
    position: "Support Specialist",
    applicationId: "app-123",
  };
  try {
    // Getter: 299 ASCII chars + emoji is exactly 300 code points. The tail
    // is dropped whole instead of leaving a lone high surrogate behind.
    initEnv(
      baseEmailEnv({
        EMAIL_POSTAL_ADDRESS: `${"X".repeat(299)}${emoji}TAIL`,
      }),
    );
    assert.equal(
      getEmailPostalAddress(),
      `${"X".repeat(299)}${emoji}`,
    );
    assert.equal(Array.from(getEmailPostalAddress()).length, 300);

    // Footer line cap: 199 ASCII chars + emoji is exactly 200 code points.
    initEnv(
      baseEmailEnv({
        EMAIL_POSTAL_ADDRESS: `${"Y".repeat(199)}${emoji}${"Q".repeat(50)}`,
      }),
    );
    const html = formatConfirmationHtml(sample);
    assert.match(html, new RegExp(`Y{199}${emoji}`));
    assert.doesNotMatch(html, /QQQ/);
    assert.doesNotMatch(
      html,
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/,
    );
  } finally {
    restoreBaseEmailEnv();
  }
});

test("buildResendEmailPayload enumerates provider fields and never leaks internal fields", () => {
  const payload = buildResendEmailPayload(
    {
      stream: "outreach",
      to: "candidate@example.test",
      subject: "Hello",
      html: "<p>Hi <strong>there</strong></p>",
      headers: {
        "List-Unsubscribe": "<https://swiftjob.online/unsubscribe>",
      },
      tags: [{ name: "category", value: "admin_outreach" }],
    },
    "SwiftJob Updates <hello@news.swiftjob.online>",
    "support@swiftjob.online",
  );
  assert.equal(payload.to, "candidate@example.test");
  assert.equal(payload.subject, "Hello");
  assert.equal(payload.text, "Hi there");
  assert.equal(payload.from, "SwiftJob Updates <hello@news.swiftjob.online>");
  assert.equal(payload.replyTo, "support@swiftjob.online");
  assert.ok(!("stream" in payload));
  assert.deepEqual(Object.keys(payload).sort(), [
    "from",
    "headers",
    "html",
    "replyTo",
    "subject",
    "tags",
    "text",
    "to",
  ]);

  const minimal = buildResendEmailPayload(
    {
      stream: "transactional",
      to: "candidate@example.test",
      subject: "Hello",
      html: "<p>Hi</p>",
    },
    "SwiftJob Careers <careers@swiftjob.online>",
    "support@swiftjob.online",
  );
  assert.ok(!("stream" in minimal));
  assert.deepEqual(
    Object.entries(minimal)
      .filter(([, value]) => value !== undefined)
      .map(([key]) => key)
      .sort(),
    ["from", "html", "replyTo", "subject", "text", "to"],
  );
});

test("every emailService method sends from its documented stream with a clean Resend payload", async () => {
  const transactionalFrom = "SwiftJob <transactional@swiftjob.online>";
  const outreachFrom = "SwiftJob Updates <hello@news.swiftjob.online>";
  type CapturedPayload = ReturnType<typeof buildResendEmailPayload>;
  const captured: CapturedPayload[] = [];
  const stubResend = {
    emails: {
      send: async (payload: CapturedPayload) => {
        captured.push(payload);
        return { data: { id: "stub-email-id" }, error: null };
      },
    },
  };
  const originalIsSuppressed = emailDeliveryService.isSuppressed;
  const originalIsUnsubscribed = emailUnsubscribeService.isUnsubscribed;
  const originalCreateLink = emailUnsubscribeService.createLink;
  try {
    initEnv(
      baseEmailEnv({
        EMAIL_FROM_TRANSACTIONAL: transactionalFrom,
        EMAIL_FROM_OUTREACH: outreachFrom,
        SUPPORT_EMAIL: "support@swiftjob.online",
      }),
    );
    // Stub the DB-backed guards and the provider; no real mail is sent.
    emailDeliveryService.isSuppressed = async () => false;
    emailUnsubscribeService.isUnsubscribed = async () => false;
    emailUnsubscribeService.createLink = async () =>
      "https://swiftjob.online/api/email/unsubscribe?token=test-token";
    setResendClientForTests(stubResend as unknown as Resend);

    const candidate = "candidate@example.test";
    const cases: Array<{
      name: string;
      invoke: () => Promise<void>;
      expectedFrom: string;
      expectedTo: string;
      expectedTag: string;
      outreach?: boolean;
    }> = [
      {
        name: "sendContactNotification",
        invoke: () =>
          emailService.sendContactNotification({
            firstName: "Sam",
            email: "sam@example.test",
            interest: "Employer",
            message: "Hello",
          }),
        expectedFrom: transactionalFrom,
        expectedTo: "hiring@example.test",
        expectedTag: "contact_notification",
      },
      {
        name: "sendMagicLink",
        invoke: () =>
          emailService.sendMagicLink({
            email: candidate,
            linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
          }),
        expectedFrom: transactionalFrom,
        expectedTo: candidate,
        expectedTag: "candidate_sign_in",
      },
      {
        name: "sendStatusUpdate",
        invoke: () =>
          emailService.sendStatusUpdate({
            email: candidate,
            fullName: "Sam Candidate",
            position: "Support Specialist",
            status: "Reviewing",
          }),
        expectedFrom: transactionalFrom,
        expectedTo: candidate,
        expectedTag: "application_status",
      },
      {
        name: "sendApplicationNotification",
        invoke: () =>
          emailService.sendApplicationNotification({
            applicationId: "app-123",
            position: "Support Specialist",
            fullName: "Sam Candidate",
          }),
        expectedFrom: transactionalFrom,
        expectedTo: "hiring@example.test",
        expectedTag: "application_notification",
      },
      {
        name: "sendTechCheckCompletionNotification",
        invoke: () =>
          emailService.sendTechCheckCompletionNotification({
            applicationId: "app-123",
            referenceCode: "SJ-REF-123",
            fullName: "Sam Candidate",
            position: "Support Specialist",
          }),
        expectedFrom: transactionalFrom,
        expectedTo: "hiring@example.test",
        expectedTag: "tech_check",
      },
      {
        name: "sendApplicantConfirmation",
        invoke: () =>
          emailService.sendApplicantConfirmation({
            position: "Support Specialist",
            fullName: "Sam Candidate",
            email: candidate,
            applicationId: "app-123",
          }),
        expectedFrom: transactionalFrom,
        expectedTo: candidate,
        expectedTag: "application_confirmation",
      },
      {
        name: "sendReferralClickNotification",
        invoke: () =>
          emailService.sendReferralClickNotification({
            fullName: "Sam Candidate",
            position: "Support Specialist",
            referralCode: "SJREF-ABCD1234",
            deviceType: "desktop",
            clickedAt: new Date("2026-09-24T12:30:00.000Z"),
          }),
        expectedFrom: transactionalFrom,
        expectedTo: "hiring@example.test",
        expectedTag: "referral_click",
      },
      {
        name: "sendReferralInvitation",
        invoke: () =>
          emailService.sendReferralInvitation({
            email: candidate,
            fullName: "Sam Candidate",
            referralCode: "SJREF-ABCD1234",
            subject: "Your referral briefing",
            greeting: "Hi Sam,",
            body: "Please review this role.",
            ctaLabel: "Open my briefing",
            closing: "Thanks.",
          }),
        expectedFrom: outreachFrom,
        expectedTo: candidate,
        expectedTag: "referral_invitation",
        outreach: true,
      },
      {
        name: "sendCustomEmail",
        invoke: () =>
          emailService.sendCustomEmail({
            email: candidate,
            subject: "Role update",
            body: "A new role is open.",
          }),
        expectedFrom: outreachFrom,
        expectedTo: candidate,
        expectedTag: "admin_outreach",
        outreach: true,
      },
    ];

    for (const testCase of cases) {
      captured.length = 0;
      await testCase.invoke();
      assert.equal(captured.length, 1, testCase.name);
      const payload = captured[0];
      assert.equal(payload.from, testCase.expectedFrom, testCase.name);
      assert.equal(payload.to, testCase.expectedTo, testCase.name);
      assert.equal(payload.replyTo, "support@swiftjob.online", testCase.name);
      assert.deepEqual(
        payload.tags,
        [{ name: "category", value: testCase.expectedTag }],
        testCase.name,
      );
      // No internal fields (stream / idempotency options) reach the provider.
      assert.ok(!("stream" in payload), testCase.name);
      assert.ok(!("idempotencyKey" in payload), testCase.name);
      assert.deepEqual(
        Object.entries(payload)
          .filter(([, value]) => value !== undefined)
          .map(([key]) => key)
          .sort(),
        testCase.outreach
          ? [
              "from",
              "headers",
              "html",
              "replyTo",
              "subject",
              "tags",
              "text",
              "to",
            ]
          : ["from", "html", "replyTo", "subject", "tags", "text", "to"],
        testCase.name,
      );
      if (testCase.outreach) {
        assert.match(
          payload.headers?.["List-Unsubscribe"] ?? "",
          /token=test-token/,
          testCase.name,
        );
        assert.equal(
          payload.headers?.["List-Unsubscribe-Post"],
          "List-Unsubscribe=One-Click",
          testCase.name,
        );
      } else {
        assert.equal(payload.headers, undefined, testCase.name);
      }
      assert.ok(payload.text.length > 0, testCase.name);
      assert.doesNotMatch(payload.text, /</, testCase.name);
    }
  } finally {
    emailDeliveryService.isSuppressed = originalIsSuppressed;
    emailUnsubscribeService.isUnsubscribed = originalIsUnsubscribed;
    emailUnsubscribeService.createLink = originalCreateLink;
    setResendClientForTests(null);
    restoreBaseEmailEnv();
  }
});

test("sendEmail retries a transient provider error with the same idempotency key, then succeeds", async () => {
  type CapturedPayload = ReturnType<typeof buildResendEmailPayload>;
  type CapturedOptions = { idempotencyKey?: string };
  const capturedPayloads: CapturedPayload[] = [];
  const capturedOptions: CapturedOptions[] = [];
  let attempts = 0;
  const stubResend = {
    emails: {
      send: async (payload: CapturedPayload, options?: CapturedOptions) => {
        capturedPayloads.push(payload);
        capturedOptions.push(options ?? {});
        attempts++;
        if (attempts === 1) {
          return {
            data: null,
            error: { name: "rate_limit_exceeded", message: "Rate limit exceeded" },
          };
        }
        return { data: { id: "stub-email-id" }, error: null };
      },
    },
  };
  const originalIsSuppressed = emailDeliveryService.isSuppressed;
  try {
    initEnv(baseEmailEnv());
    emailDeliveryService.isSuppressed = async () => false;
    setResendClientForTests(stubResend as unknown as Resend);

    await emailService.sendMagicLink({
      email: "candidate@example.test",
      linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
    });

    assert.equal(attempts, 2);
    assert.equal(capturedPayloads.length, 2);
    assert.equal(capturedPayloads[0].to, "candidate@example.test");
    assert.equal(capturedOptions.length, 2);
    assert.equal(typeof capturedOptions[0].idempotencyKey, "string");
    assert.ok((capturedOptions[0].idempotencyKey ?? "").length > 0);
    // One idempotency key is reused across every attempt of this send.
    assert.equal(capturedOptions[1].idempotencyKey, capturedOptions[0].idempotencyKey);
  } finally {
    emailDeliveryService.isSuppressed = originalIsSuppressed;
    setResendClientForTests(null);
    restoreBaseEmailEnv();
  }
});

test("sendEmail does not retry a permanent provider error", async () => {
  type CapturedOptions = { idempotencyKey?: string };
  const capturedOptions: CapturedOptions[] = [];
  let attempts = 0;
  const stubResend = {
    emails: {
      send: async (_payload: unknown, options?: CapturedOptions) => {
        capturedOptions.push(options ?? {});
        attempts++;
        return {
          data: null,
          error: { name: "validation_error", message: "Invalid recipient" },
        };
      },
    },
  };
  const originalIsSuppressed = emailDeliveryService.isSuppressed;
  try {
    initEnv(baseEmailEnv());
    emailDeliveryService.isSuppressed = async () => false;
    setResendClientForTests(stubResend as unknown as Resend);

    await assert.rejects(
      () =>
        emailService.sendMagicLink({
          email: "candidate@example.test",
          linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
        }),
      /validation_error: Invalid recipient/,
    );

    assert.equal(attempts, 1);
    assert.equal(capturedOptions.length, 1);
    assert.equal(typeof capturedOptions[0].idempotencyKey, "string");
  } finally {
    emailDeliveryService.isSuppressed = originalIsSuppressed;
    setResendClientForTests(null);
    restoreBaseEmailEnv();
  }
});

test("sendEmail throws for a suppressed recipient before any provider send", async () => {
  let attempts = 0;
  const stubResend = {
    emails: {
      send: async (_payload: unknown, _options?: unknown) => {
        attempts++;
        return { data: { id: "stub-email-id" }, error: null };
      },
    },
  };
  const originalIsSuppressed = emailDeliveryService.isSuppressed;
  try {
    initEnv(baseEmailEnv());
    emailDeliveryService.isSuppressed = async () => true;
    setResendClientForTests(stubResend as unknown as Resend);

    await assert.rejects(
      () =>
        emailService.sendMagicLink({
          email: "candidate@example.test",
          linkUrl: "https://swiftjob.online/auth/verify?token=abc123",
        }),
      /suppressed/,
    );

    assert.equal(attempts, 0);
  } finally {
    emailDeliveryService.isSuppressed = originalIsSuppressed;
    setResendClientForTests(null);
    restoreBaseEmailEnv();
  }
});
