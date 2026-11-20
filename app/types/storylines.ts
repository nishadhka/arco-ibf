/**
 * The 22 reconstructed forecast events — 11 flood, 11 drought.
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
 *  3. **`verdict` is free text.** 14 distinct strings across the 22 events, 11
 *     appearing exactly once, including "ambiguous: none warranted" and "local
 *     deficit (Karamoja)". Render it verbatim as a label. Do NOT derive a
 *     colour or an ordering from it until the producer emits a closed
 *     `verdict_class` beside it — prefix-matching an expert judgement is how
 *     "high (obs), low (forecast)" turns into a confident green tick.
 */

export type StorylineHazard = 'flood' | 'drought';

export interface StorylineIndexEntry {
  event_id: string;
  hazard: StorylineHazard;
  iso: string;
  /** Free text — see the note above. Label only. */
  verdict: string;
  windows: string[];
  n_basins: number;
  n_storylines: number;
  /** Relative to `layer4/`, e.g. `dag/flood/storyline-dag-ken-flood-2024.json`. */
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
  epistemic: { verdict: string; facts?: string; narrative?: string };
  storylines: StorylineEntry[];
  storyline_flags?: string[];
}

export interface StorylineNarrativeResponse {
  markdown: string;
  hazard: StorylineHazard;
}
