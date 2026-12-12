import assert from "node:assert/strict";
import { test } from "node:test";
import {
  matchesMeetingDownloadSecret,
  meetingDownloadEventSchema,
} from "./meetingDownloadEvents.ts";

test("anonymous meeting download events accept only the small approved data set", () => {
  const result = meetingDownloadEventSchema.safeParse({
    platform: "windows",
    country: "NG",
    result: "windows",
  });
  assert.equal(result.success, true);
});

test("download event validation rejects identity, precise location, and mismatched routing", () => {
  assert.equal(
    meetingDownloadEventSchema.safeParse({
      platform: "windows",
      country: "NG",
      result: "android",
    }).success,
    false,
  );
  assert.equal(
    meetingDownloadEventSchema.safeParse({
      platform: "android",
      country: "NG",
      result: "android",
      email: "person@example.com",
    }).success,
    false,
  );
  assert.equal(
    meetingDownloadEventSchema.safeParse({
      platform: "android",
      country: "Lagos",
      result: "android",
    }).success,
    false,
  );
});

test("event authentication requires a configured exact shared secret", () => {
  assert.equal(matchesMeetingDownloadSecret(undefined, "secret"), false);
  assert.equal(matchesMeetingDownloadSecret("secret", undefined), false);
  assert.equal(matchesMeetingDownloadSecret("secret", "secret"), true);
  assert.equal(matchesMeetingDownloadSecret("secret", "secreT"), false);
  assert.equal(matchesMeetingDownloadSecret("secret", "secret-longer"), false);
});
