// Public contact addresses. Configure via VITE_SUPPORT_EMAIL and
// VITE_CAREERS_EMAIL; these fallbacks match the API defaults.
export const SUPPORT_EMAIL =
  (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined) ??
  "support@swiftjob.online";

export const CAREERS_EMAIL =
  (import.meta.env.VITE_CAREERS_EMAIL as string | undefined) ??
  "careers@swiftjob.online";

export const PUBLIC_CONTACT_PHONE = "+1 346 255 5031";
export const PUBLIC_CONTACT_PHONE_HREF = "tel:+13462555031";
