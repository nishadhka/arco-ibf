/**
 * Typed client for the storyline events — 22 historical, plus the
 * operational track.
 *
 * Six routes, all read-only, all proxied through `apiFetch`. The backend reads
 * the GCS mirror (`gs://crma-mdx-store/storylines/`) by default.
 */
import type {
  StorylineDagResponse,
  StorylineIndexEntry,
  StorylineIndexResponse,
  StorylineNarrativeResponse,
} from 'app/types/storylines';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return (await res.json()) as T;
}

export const fetchStorylineIndex = () =>
  get<StorylineIndexResponse>('/api/storylines/index');

export const fetchStorylineDag = (eventId: string) =>
  get<StorylineDagResponse>(`/api/storylines/dag/${encodeURIComponent(eventId)}`);

export const fetchStorylineFacts = (eventId: string) =>
  get<Record<string, unknown>>(`/api/storylines/facts/${encodeURIComponent(eventId)}`);

export const fetchStorylineNarrative = (hazard: 'flood' | 'drought') =>
  get<StorylineNarrativeResponse>(`/api/storylines/narrative/${hazard}`);

export const fetchStorylineEventNarrative = (eventId: string) =>
  get<{ event_id: string; label: string | null; markdown: string }>(
    `/api/storylines/event-narrative/${encodeURIComponent(eventId)}`,
  );

export const fetchStorylineBasins = () =>
  get<{ type: string; features: unknown[] }>('/api/storylines/basins');

// ── verdict → colour rank ───────────────────────────────────────────────────
/**
 * `verdict` is free text: 14 distinct strings across the 22 historical events, 11 appearing
 * exactly once. So this is an explicit lookup with an explicit fallback, not a
 * prefix match on prose — prefix-matching is how a careful
 * "high (obs), low (forecast)" becomes a confident single colour.
 *
 * The ordering is the one the handover specifies:
 * high > medium-high > medium > medium-low > low, with "none warranted" and
 * "ambiguous" in **neutral grey and never a hazard colour** — they are
 * statements that no judgement is supported, not weak judgements.
 *
 * Anything unmatched returns `null`, which the caller must render grey. A new
 * verdict string therefore reads as "not classified" rather than silently
 * taking the colour of whatever it happens to start with.
 */
export type VerdictRank = 1 | 2 | 3 | 4 | 5;

const VERDICT_RANK: Record<string, VerdictRank> = {
  high: 5,
  'high (obs), low (forecast)': 5,
  'high (obs), medium (forecast)': 5,
  'medium-high': 4,
  medium: 3,
  'medium (mesoscale, medium-range predictable)': 3,
  'medium-low': 2,
  'medium-low (CHIRPS weakens)': 2,
  low: 1,
  'low (CHIRPS weakens)': 1,
  'low (needs observed Nile levels)': 1,
};

/** Verdicts that must never take a hazard colour, whatever else they say. */
const VERDICT_NEUTRAL = new Set([
  'none warranted',
  'ambiguous: none warranted',
  'local deficit (Karamoja)',
]);

export function verdictRank(verdict: string): VerdictRank | null {
  const v = verdict.trim();
  if (VERDICT_NEUTRAL.has(v)) return null;
  return VERDICT_RANK[v] ?? null;
}

export const isNeutralVerdict = (verdict: string) =>
  VERDICT_NEUTRAL.has(verdict.trim()) || verdictRank(verdict) === null;

/** `era5_check` IS a closed enum — yes / partly / no — so it can be a badge. */
export const ERA5_BADGE: Record<string, string> = {
  yes: 'ERA5 confirmed',
  partly: 'ERA5 partly',
  no: 'no ERA5',
};

/** Events sorted for the timeline: country, then hazard, then date. */
export function byCountryThenHazard(a: StorylineIndexEntry, b: StorylineIndexEntry) {
  return (
    a.iso.localeCompare(b.iso) ||
    a.hazard.localeCompare(b.hazard) ||
    a.dates.period.start.localeCompare(b.dates.period.start)
  );
}


/**
 * Whether an event is an operational storyline rather than one of the 22
 * historical reconstructions.
 *
 * Tests for the VALUE, not for the field: `track` did not exist before
 * 2026-11-29, so a mirrored or cached index can be missing it entirely, and
 * absent means historical. A `!== 'historical'` test would have called every
 * event in an older index operational.
 */
export const isOperational = (e: { track?: string }): boolean =>
  e.track === 'operational';
