/**
 * Reading a storyline node's value the way `schema.display` describes it.
 *
 * The producer ships a field descriptor per node, so the renderer never needs
 * to know what `enso` or `deficit_bn_dekad` contains. That is the point: a node
 * added upstream renders without a frontend release, and — more importantly —
 * no node ends up showing only its unit because nobody wrote a branch for it.
 */
import type { EvidenceKind, StorylineSchema } from 'app/types/storylines';

export interface DisplayField {
  /** Dot path into the value. `""` means the value itself. */
  path: string;
  label: string;
  format: string;
  /** A number, or a dot path into the value that holds one. */
  base?: number | string;
  /** Overrides the node/window kind for this one field. */
  kind?: EvidenceKind;
}

export interface DisplaySpec {
  fields?: DisplayField[];
  /** The value is `{source: {...}}`; render each source's fields side by side. */
  per_source?: boolean;
  /** The value is a flat dict of named numbers, all in this format. */
  dict_of?: string;
}

/** `a.b.c` into an object; `""` returns the object itself. */
export function atPath(value: unknown, path: string): unknown {
  if (!path) return value;
  let cur: unknown = value;
  for (const k of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

export function formatValue(v: unknown, format: string): string {
  if (v == null) return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v);
  switch (format) {
    case 'prob':  return `${(v * 100).toFixed(0)}%`;
    case 'sd':    return `${v > 0 ? '+' : ''}${v.toFixed(2)} sd`;
    case 'degC':  return `${v > 0 ? '+' : ''}${v.toFixed(2)} °C`;
    case 'int':   return String(Math.round(v));
    case 'ratio': return `${v.toFixed(2)}×`;
    case 'mm':    return `${v.toFixed(0)} mm`;
    case 'pct':   return `${v.toFixed(0)}%`;
    default:      return Number.isInteger(v) ? String(v) : v.toFixed(3);
  }
}

/** The base rate for a field: a literal, or a path into the value. */
export function resolveBase(value: unknown, f: DisplayField): number | null {
  if (f.base == null) return null;
  if (typeof f.base === 'number') return f.base;
  const v = atPath(value, f.base);
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * A value's kind: the field's if it declares one, else the node's, else the
 * window's. `deficit_bn.p_seas5` is the case that needs the field level — it
 * sits on an observed-atmosphere node but is itself a forecast.
 */
export function kindOf(
  node: string, window: string, schema: StorylineSchema, field?: DisplayField,
): EvidenceKind {
  return field?.kind ?? schema.node_kind?.[node] ?? schema.window_kind?.[window] ?? 'forecast';
}

/**
 * The visual grammar. A forecast and a hindcast of the observed atmosphere are
 * both probabilities on 0..1; one style for both would claim they are the same
 * kind of evidence, when one was available beforehand and the other is an
 * explanation computed afterwards.
 */
export const KIND_STYLE: Record<EvidenceKind, {
  ink: string; rule: string; label: string; hatch: boolean;
}> = {
  forecast:            { ink: '#1d4ed8', rule: 'solid',  label: 'forecast',           hatch: false },
  observed_atmosphere: { ink: '#0d9488', rule: 'dashed', label: 'observed atmosphere', hatch: true  },
  observation:         { ink: '#4b5563', rule: 'dotted', label: 'observation',        hatch: false },
  summary:             { ink: '#111827', rule: 'solid',  label: 'summary',            hatch: false },
  mixed:               { ink: '#6b7280', rule: 'dashed', label: 'mixed',              hatch: false },
};

/**
 * Marginalised: a null value, or a per-source value whose every source is null.
 * It must read as "the model had nothing here", never as zero — a greyed box
 * and a zero are opposite claims about the same pixel.
 */
export function isMarginalised(value: unknown, spec?: DisplaySpec): boolean {
  if (value == null) return true;
  if (spec?.per_source && typeof value === 'object') {
    const vals = Object.values(value as Record<string, unknown>);
    if (vals.length === 0) return true;
    return vals.every((v) => v == null);
  }
  return false;
}
