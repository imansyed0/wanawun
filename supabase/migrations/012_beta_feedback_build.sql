-- Beta feedback: record the build number as well as the version.
--
-- app_version is the store version ("1.0.0"), which stays the same across every
-- TestFlight / Play build, so on its own it can't say which build a report came
-- from. app_build is the iOS build number / Android version code (e.g. "22").
-- Null for rows sent before this, and on web.
alter table public.beta_feedback
  add column app_build text check (app_build is null or char_length(app_build) <= 32);
