import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesAdminLoginIdentifier, matchesAdminPassword } from "./adminLogin";

// Obviously fake test credential — never a real ADMIN_PASSWORD value.
const CONFIGURED_PASSWORD = "test-only-password-not-real";

test("admin login accepts configured email or username, ignoring case and surrounding spaces", () => {
  assert.equal(
    matchesAdminLoginIdentifier(" admin@swiftjob.online ", "admin@swiftjob.online", "conquest"),
    true,
  );
  assert.equal(
    matchesAdminLoginIdentifier("Conquest", "admin@swiftjob.online", "conquest"),
    true,
  );
});

test("admin login rejects identifiers that are not configured", () => {
  assert.equal(
    matchesAdminLoginIdentifier("unknown", "admin@swiftjob.online", "conquest"),
    false,
  );
  assert.equal(
    matchesAdminLoginIdentifier("", "admin@swiftjob.online", "conquest"),
    false,
  );
});

test("admin password comparison requires the exact password, including letter casing", () => {
  assert.equal(matchesAdminPassword(CONFIGURED_PASSWORD, CONFIGURED_PASSWORD), true);
});

test("admin password comparison rejects wrong-case variants of the configured password", () => {
  assert.equal(matchesAdminPassword("TEST-ONLY-PASSWORD-NOT-REAL", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword("Test-only-password-not-real", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword("test-ONLY-password-not-real", CONFIGURED_PASSWORD), false);
});

test("admin password comparison still requires the exact characters", () => {
  // Missing separator, truncated, extended, space-padded, and empty candidates.
  assert.equal(matchesAdminPassword("test-only-passwordnot-real", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword("test-only-password-not-rea", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword("test-only-password-not-realx", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword(" test-only-password-not-real ", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword("", CONFIGURED_PASSWORD), false);
  assert.equal(matchesAdminPassword(CONFIGURED_PASSWORD, ""), false);
});
