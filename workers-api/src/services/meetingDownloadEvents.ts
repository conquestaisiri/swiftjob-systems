import { z } from "zod";

export const meetingDownloadEventSchema = z
  .object({
    platform: z.enum(["android", "windows", "macos", "ios", "linux", "other"]),
    country: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .nullable(),
    result: z.enum(["android", "windows", "unsupported"]),
  })
  .strict()
  .refine(
    ({ platform, result }) =>
      (result === "android" && platform === "android") ||
      (result === "windows" && platform === "windows") ||
      (result === "unsupported" &&
        platform !== "android" &&
        platform !== "windows"),
    { message: "Platform and download result do not match" },
  );

export type MeetingDownloadEvent = z.infer<typeof meetingDownloadEventSchema>;

export function matchesMeetingDownloadSecret(
  expected: string | undefined,
  provided: string | undefined,
): boolean {
  if (!expected || !provided) return false;

  const expectedBytes = new TextEncoder().encode(expected);
  const providedBytes = new TextEncoder().encode(provided);
  if (expectedBytes.length !== providedBytes.length) return false;

  let difference = 0;
  for (let index = 0; index < expectedBytes.length; index++) {
    difference |= expectedBytes[index] ^ providedBytes[index];
  }
  return difference === 0;
}
