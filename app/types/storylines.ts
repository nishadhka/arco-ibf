/**
 * The storyline events: 22 historical reconstructions (11 flood, 11 drought)
 * plus the operational track, which grows. Derive counts from the index —
 * `track` says which corpus an event belongs to.
 *
 * Mirrored into `gs://crma-mdx-store/storylines/` and served by the five
 * `/api/storylines/*` routes. Three differences from the operational
 * medium-range feed matter enough to be stated here, because each one breaks an
 * assumption the rest of the app makes:
 *
 *  1. **Keyed on an event, not a date.** `event_id` is the primary key; the
 *     calendar marks the month an event falls in rather than offering every day.
 *  2. **`windows` is per event.** Eight for a flood (`seas5`, `s2s_d25`,
 *     `s2s_d10`, `mr_D1` … `mr_D8-10`), six or seven for a drought — spanning
 *     three forecast systems with different skill. NOT `CRMA_MR_WINDOWS`, and
 *     not comparable along its own length.
 *  3. **`verdict` is free text.** 14 distinct strings across the 22 historical events, 11
 *     appearing exactly once, including "ambiguous: none warranted" and "local
 *     deficit (Karamoja)". Render it verbatim as a label. Do NOT derive a
 *     colour or an ordering from it until the producer emits a closed
 *     `verdict_class` beside it — prefix-matching an expert judgement is how
 *     "high (obs), low (forecast)" turns into a confident green tick.
 */

export type StorylineHazard = 'flood' | 'drought';

/** The four kinds of evidence, and the reason the whole schema carries them.
 *
 * A forecast and a hindcast of the observed atmosphere are both probabilities
 * on 0..1, and putting them on one colour scale says they are the same kind of
 * claim. They are not: one was available before the event, the other is an
 * explanation computed afterwards. `observed_atmosphere` values are
 * **explanations in hindsight and never forecasts**.
 *
 * `mixed` is a window holding more than one kind — the dekad windows do, which
 * is why a value's kind comes from `node_kind[node] ?? window_kind[window]`
 * and not from the window alone.
 */
export type EvidenceKind =
  | 'forecast'
  | 'observed_atmosphere'
  | 'observation'
  | 'summary'
  | 'mixed';

/** `yes` / `partly` / `no` — a closed set, unlike `verdict`. */
export type Era5Check = 'yes' | 'partly' | 'no';

export interface StorylineFocus {
  /** `wettest_15_day_spell` for a flood, `failed_season` for a drought. */
  kind: string;
  start: string;
  end: string;
  name?: string;
  months?: string[];
}

export interface StorylineDates {
  period: { start: string; end: string };
  /** The thick bar on the timeline. */
  focus: StorylineFocus;
  /** Forecast issue dates per system — `seas5`, `s2s_refc`, `mr`, `mr_peak`. */
  inits: Record<string, string>;
  /**
   * Dekad start dates, **drought events only** (11 of 22). They start on the
   * 1st, 11th and 21st, so the gap after the 21st is the rest of the month: 8
   * days out of February, 10 or 11 otherwise. Do not assume a 10-day stride.
   */
  dekads?: string[];
}

/**
 * Which corpus an event belongs to.
 *
 * `historical` is the 22 reconstructions. `operational` is a recent event
 * built from the forecasts that were actually issued at the time, in the same
 * format — the first is `ken-flood-2026`, the Nairobi River flash flood of
 * 6–7 March 2026.
 *
 * Optional because the field did not exist before 2026-11-29 and a cached or
 * mirrored index may predate it. **Absent means historical**, which is why
 * `isOperational` tests for the value rather than for the field.
 */
export type StorylineTrack = 'historical' | 'operational';

export interface StorylineIndexEntry {
  event_id: string;
  hazard: StorylineHazard;
  iso: string;
  /** See `StorylineTrack`. Absent on an index published before 2026-11-29. */
  track?: StorylineTrack;
  /** e.g. "Somalia, Oct–Dec 2023 flood". */
  label: string;
  /** Free text — see the note above. Label only; use `verdictRank`. */
  verdict: string;
  era5_check: Era5Check;
  /** One sentence, e.g. "explained by the observed atmosphere; partly forecast". */
  reading: string;
  dates: StorylineDates;
  /** Relative to `layer4/`, e.g. `dag/narrative/som-flood-2023.md`. */
  narrative_md: string;
  windows: string[];
  n_basins: number;
  n_storylines: number;
  /** Relative to `layer4/`, e.g. `dag/flood/storyline-dag-som-flood-2023.json`. */
  path: string;
}

export interface StorylineIndexResponse {
  events: StorylineIndexEntry[];
}

/**
 * Node layers, in causal order. `driver` and `summary` do not exist in the
 * operational network and sit at the two ends of the order — which is why
 * `_LAYERS` in `CrmaMrDag` names them explicitly: anything it does not know
 * falls in at the end, and without this the four most upstream nodes rendered
 * to the right of the conclusion.
 */
export type StorylineLayer =
  | 'driver'
  | 'evidence'
  | 'hazard'
  | 'observation'
  | 'summary';

/**
 * **The API normalises these.** The producer emits two-element arrays
 * (`["enso", "regime"]`) with no third element, and `CrmaMrDag` reads
 * `from`/`to`/`kind` — so on an array all three are `undefined`, every edge
 * fails its position guard, and the graph draws with no connections at all.
 * `/api/storylines/dag/{event_id}` converts them, defaulting `kind` to
 * `'ordinal'`: the least assertive style there is, because the operational
 * `kind` says whether a link was fitted or merely judged and inventing that
 * for a payload which does not carry it would be worse than a neutral line.
 */
export interface StorylineEdge {
  from: string;
  to: string;
  kind: string;
}

export interface StorylineNodeSpec {
  key: string;
  label: string;
  layer: StorylineLayer | string;
  unit: string;
  /** The producer's prose for the node. `CrmaMrNodeSpec` calls this `note`. */
  doc?: string;
}

export interface StorylineSchema {
  nodes: StorylineNodeSpec[];
  edges: StorylineEdge[];
  static: string[];
  per_window: string[];
  /** Kind per window. Dekad windows are `mixed`. */
  window_kind: Record<string, EvidenceKind>;
  /** Per-node override. **Takes precedence over `window_kind`.** */
  node_kind: Record<string, EvidenceKind>;
  /** Kind per source name — `era5`, `cpc_oni`, `cpc_dmi`, `seas5`, `s2s`. */
  source_kind: Record<string, EvidenceKind>;
}

/**
 * The rule, in one place: a value's kind is the node's if the node declares
 * one, else the window's. Never the window alone — the dekad windows are
 * `mixed` and hold a forecast row beside an observed-atmosphere row.
 */
export function evidenceKindOf(
  node: string,
  window: string,
  schema: StorylineSchema,
): EvidenceKind {
  return schema.node_kind?.[node] ?? schema.window_kind?.[window] ?? 'forecast';
}

export interface StorylineEntry {
  id: string;
  kind: string;
  source?: string;
  member?: string | number | null;
  metric?: number | null;
  [k: string]: unknown;
}

export interface StorylineDagResponse {
  event_id: string;
  hazard: StorylineHazard;
  iso: string;
  label: string;
  dates: StorylineDates;
  narrative_md: string;
  event: Record<string, unknown>;
  windows: string[];
  schema: StorylineSchema;
  /** Keyed by `hybas_*`, each with `static` and `windows` — the shape
   *  `CrmaMrDag` already reads. 2–5 basins per event, against 55
   *  operationally, so a per-event map looks sparse. That is the data. */
  basins: Record<string, { static: Record<string, unknown>; windows: Record<string, unknown> }>;
  /** `verdict` here is identical to the index's — checked on six events, so
   *  there is no cleaner field hiding in the DAG. `facts` names a REPO path;
   *  use `/api/storylines/facts/{event_id}` instead. */
  epistemic: {
    verdict: string;
    /** One sentence, e.g. "forecast caught it; not explained by the
     *  large-scale state (local / mesoscale processes)". The headline reading
     *  of the event, and the caption the evidence views lead with. */
    reading?: string;
    facts?: string;
    narrative?: string;
  };
  storylines: StorylineEntry[];
  storyline_flags?: string[];
}

export interface StorylineNarrativeResponse {
  markdown: string;
  hazard: StorylineHazard;
}
