-- SwiftJob - align the default referral send limit with Resend.
-- Resend Free allows 100 emails/day (paid plans have no daily limit, and
-- admins can raise the setting in Settings). Only rows still on the old
-- factory default of 5 are touched; a custom admin value is preserved.

UPDATE referral_settings
SET daily_send_limit = 100, updated_at = now()
WHERE id = 1 AND daily_send_limit = 5;

ALTER TABLE referral_settings ALTER COLUMN daily_send_limit SET DEFAULT 100;
