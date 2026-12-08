/** Values shared by two or more files. Single-file values stay with their code. */

export const APP_NAME = "FeedbackFlow";

export const LOGIN_PATH = "/login";

export const SYNC_FAILED_MESSAGE =
  "sync failed — check your sources and LLM settings, then try again";

export const SIDEBAR_COLLAPSED_COOKIE = "sidebar-collapsed";

export const DAY_MS = 24 * 60 * 60 * 1000;

export const MAX_RAW_CONTENT_LENGTH = 8000;
export const MAX_SEARCH_TERM_LENGTH = 200;
export const LLM_MAX_TOPICS = 5;

export const HIGH_SEVERITY_THRESHOLD = 4;
export const MAX_SEVERITY = 5;

export const DIGEST_WINDOW_HOURS = 24;

const MINUTE_MS = 60_000;

/** Per-user ceilings, charged before any expensive work. */
export const RATE_LIMITS = {
  action: { maxRequests: 20, windowMs: MINUTE_MS },
  llm: { maxRequests: 15, windowMs: MINUTE_MS },
  sync: { maxRequests: 5, windowMs: MINUTE_MS },
  cron: { maxRequests: 10, windowMs: MINUTE_MS },
} as const;
