'use client';

import React from 'react';

import {
  KIND_STYLE,
  atPath,
  formatValue,
  isMarginalised,
  kindOf,
  resolveBase,
  type DisplayField,
  type DisplaySpec,
} from 'app/lib/storyline-format';
import type { StorylineDagResponse, StorylineSchema } from 'app/types/storylines';

/**
 * The storyline evidence graph.
 *
 * A separate renderer from `<CrmaMrDag>` on purpose. That one carries a
 * hand-written body per node key, which is right for a network whose nodes
 * change rarely — and wrong here, where the nodes differ per hazard and the
 * producer ships a `schema.display` descriptor precisely so the frontend need
 * not know them. Reusing it also meant four `as never` casts to force the
 * payload through its props, which silenced the type checker exactly where the
 * two shapes differ. This renders from the descriptors and the casts are gone.
 *
 * Every value is styled by its evidence kind, because a forecast and a
 * hindsight explanation of the same number are different claims.
 */

const NW = 168;
const NH = 112;
const GAPX = 54;
const GAPY = 12;
const PADX = 14;
const PADY = 34;

const LAYERS = ['driver', 'evidence', 'hazard', 'observation', 'summary'] as const;

export function StorylineDag({
  dag, window: win, basinId,
}: { dag: StorylineDagResponse; window: string; basinId: string }) {
  const schema = dag.schema as StorylineSchema;
  const display = (schema as unknown as { display?: Record<string, DisplaySpec> }).display ?? {};
  const basin = dag.basins[basinId];

  const layers = [
    ...LAYERS.filter((l) => schema.nodes.some((n) => n.layer === l)),
    ...Array.from(new Set(schema.nodes.map((n) => n.layer)))
      .filter((l) => !(LAYERS as readonly string[]).includes(l)),
  ];

  const pos = new Map<string, { x: number; y: number }>();
  layers.forEach((layer, ci) => {
    schema.nodes.filter((n) => n.layer === layer).forEach((n, ri) => {
      pos.set(n.key, { x: PADX + ci * (NW + GAPX), y: PADY + ri * (NH + GAPY) });
    });
  });
  const rows = Math.max(...layers.map((l) => schema.nodes.filter((n) => n.layer === l).length));
  const width = PADX * 2 + layers.length * NW + (layers.length - 1) * GAPX;
  const height = PADY + rows * (NH + GAPY) + 12;

  /**
   * A node's value for this window, looking in the basin first and the EVENT
   * second.
   *
   * Two scopes, not one. The large-scale nodes — the drivers, the summaries,
   * the ERA5 networks — are properties of the event, not of a basin: ENSO has
   * no per-basin value. They live under `dag.event`, and for several events
   * `basin.static` is an empty object and `basin.windows[era5_season]` has no
   * keys at all.
   *
   * Reading only the basin therefore rendered every event-level node as
   * "marginalised" — which claims the model carried no value where it carried
   * one, the worst direction for this error to go. Basin wins where both have
   * the node, because it is the more specific of the two.
   */
  const valueOf = (key: string): unknown => {
    const isStatic = schema.static?.includes(key);
    const basinSrc = isStatic
      ? (basin?.static as Record<string, unknown> | undefined)
      : (basin?.windows?.[win] as Record<string, unknown> | undefined);
    if (basinSrc && basinSrc[key] !== undefined) return basinSrc[key];
    const ev = dag.event as { static?: Record<string, unknown>;
      windows?: Record<string, Record<string, unknown>> } | undefined;
    const evSrc = isStatic ? ev?.static : ev?.windows?.[win];
    return evSrc?.[key];
  };

  const field = (
    v: unknown, f: DisplayField, node: string, i: number, compact = false,
  ) => {
    const raw = atPath(v, f.path);
    const k = kindOf(node, win, schema, f);
    const st = KIND_STYLE[k];
    const base = resolveBase(v, f);
    if (raw == null) {
      return (
        <div key={i} style={{ fontSize: compact ? '0.6rem' : '0.64rem', color: '#9ca3af' }}>
          {f.label}: <span style={{ fontStyle: 'italic' }}>marginalised</span>
        </div>
      );
    }
    return (
      <div key={i} style={{ fontSize: compact ? '0.6rem' : '0.64rem', lineHeight: 1.45 }}>
        <span style={{ color: '#6b7280' }}>{f.label}: </span>
        <strong style={{
          color: st.ink,
          // Observed atmosphere is outlined rather than filled: it is an
          // explanation computed after the fact, and must not read as a
          // forecast that was available at the time.
          ...(k === 'observed_atmosphere'
            ? { borderBottom: `1.5px dashed ${st.ink}`, paddingBottom: 1 }
            : {}),
        }}>{formatValue(raw, f.format)}</strong>
        {/* Every probability carries its base rate. A probability without one
            is unreadable: 0.44 is high against 0.33 and low against 0.7. */}
        {base != null && (
          <span style={{ color: '#6b7280' }}> (base {formatValue(base, f.format)})</span>
        )}
      </div>
    );
  };

  const body = (key: string) => {
    const spec = display[key];
    const v = valueOf(key);

    if (isMarginalised(v, spec)) {
      return (
        <div style={{ fontSize: '0.64rem', color: '#9ca3af', fontStyle: 'italic' }}>
          marginalised — the model carried no value here
        </div>
      );
    }
    if (!spec) {
      // No descriptor: show the keys that exist rather than the unit, so the
      // box still says something true. The old failure was a box reading
      // "sd" and nothing else.
      const keys = v && typeof v === 'object' ? Object.keys(v as object).slice(0, 4) : [];
      return (
        <div style={{ fontSize: '0.6rem', color: '#6b7280' }}>
          {keys.length ? keys.join(', ') : formatValue(v, 'text')}
        </div>
      );
    }
    if (spec.per_source) {
      // Sources side by side, never averaged: IFS and GEFS disagreeing is the
      // information, and a mean of the two is a number no model produced.
      const srcs = Object.entries((v ?? {}) as Record<string, unknown>);
      return (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {srcs.map(([src, sv]) => (
            <div key={src} style={{ minWidth: 62 }}>
              <div style={{ fontSize: '0.56rem', fontWeight: 700, color: '#374151',
                textTransform: 'uppercase', letterSpacing: '0.04em' }}>{src}</div>
              {sv == null
                ? <div style={{ fontSize: '0.6rem', color: '#9ca3af', fontStyle: 'italic' }}>marginalised</div>
                : (spec.fields ?? []).map((f, i) => field(sv, f, key, i, true))}
            </div>
          ))}
        </div>
      );
    }
    if (spec.dict_of) {
      const ent = Object.entries((v ?? {}) as Record<string, unknown>);
      return (
        <div style={{ fontSize: '0.62rem', lineHeight: 1.5 }}>
          {ent.map(([k2, v2]) => (
            <div key={k2}>
              <span style={{ color: '#6b7280' }}>{k2}: </span>
              <strong style={{ color: '#111827' }}>{formatValue(v2, spec.dict_of as string)}</strong>
            </div>
          ))}
        </div>
      );
    }
    return <div>{(spec.fields ?? []).map((f, i) => field(v, f, key, i))}</div>;
  };

  /** `agreement` on a multi-source driver node — the contested badge. */
  const agreementBadge = (key: string) => {
    const v = valueOf(key) as Record<string, unknown> | undefined;
    const a = v?.agreement;
    if (typeof a !== 'string') return null;
    const bad = a.startsWith('contested') || a === 'contradict';
    return (
      <text x={NW - 8} y={14} textAnchor='end' fontSize='7' fontWeight='700'
        fill={bad ? '#b45309' : '#0d9488'}>
        {bad ? '⚠ contested' : a}
      </text>
    );
  };

  return (
    <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #d4d4d8',
      borderRadius: 10, padding: 6 }}>
      <svg width={width} height={height} role='img'
        aria-label={`Storyline evidence graph for ${dag.event_id}, window ${win}`}>
        {layers.map((l, ci) => (
          <text key={l} x={PADX + ci * (NW + GAPX) + NW / 2} y={18} textAnchor='middle'
            fontSize='8' fontWeight='700' fill='#374151' letterSpacing='0.12em'>
            {l.toUpperCase()}
          </text>
        ))}

        {schema.edges.map((e, i) => {
          const a = pos.get(e.from), b = pos.get(e.to);
          if (!a || !b) return null;
          const back = b.x < a.x;
          const d = back
            ? `M ${a.x} ${a.y + NH / 2} C ${a.x - 26} ${a.y + NH / 2}, ${b.x + NW + 26} ${b.y + NH / 2}, ${b.x + NW} ${b.y + NH / 2}`
            : `M ${a.x + NW} ${a.y + NH / 2} C ${a.x + NW + 26} ${a.y + NH / 2}, ${b.x - 26} ${b.y + NH / 2}, ${b.x} ${b.y + NH / 2}`;
          return <path key={i} d={d} fill='none' stroke='#cbd5e1' strokeWidth={1.1} opacity={0.9} />;
        })}

        {schema.nodes.map((n) => {
          const p = pos.get(n.key);
          if (!p) return null;
          const k = kindOf(n.key, win, schema);
          const st = KIND_STYLE[k];
          const marg = isMarginalised(valueOf(n.key), display[n.key]);
          return (
            <g key={n.key} transform={`translate(${p.x},${p.y})`}>
              <rect width={NW} height={NH} rx={6} fill='#fff'
                stroke={marg ? '#e5e7eb' : st.ink}
                strokeWidth={marg ? 1 : 1.2}
                strokeDasharray={st.rule === 'dashed' ? '4 3' : st.rule === 'dotted' ? '2 2' : undefined}
                opacity={marg ? 0.6 : 1} />
              <text x={8} y={14} fontSize='8.5' fontWeight='700'
                fill={marg ? '#9ca3af' : '#111827'} letterSpacing='0.03em'>
                {n.label.toUpperCase()}
              </text>
              {agreementBadge(n.key)}
              <text x={8} y={24} fontSize='6.5' fill={st.ink}>{st.label}</text>
              <foreignObject x={6} y={28} width={NW - 12} height={NH - 34}>
                <div style={{ fontFamily: 'inherit', overflow: 'hidden', height: '100%' }}>
                  {body(n.key)}
                </div>
              </foreignObject>
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', padding: '4px 4px 2px',
        fontSize: '0.66rem', color: '#374151' }}>
        {(['forecast', 'observed_atmosphere', 'observation'] as const).map((k) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 14, height: 0,
              borderTop: `2px ${KIND_STYLE[k].rule} ${KIND_STYLE[k].ink}` }} />
            {KIND_STYLE[k].label}
          </span>
        ))}
        <span style={{ color: '#9ca3af' }}>greyed = marginalised, not zero</span>
        <span style={{ color: '#b45309' }}>⚠ contested = sources disagree, never averaged</span>
      </div>
    </div>
  );
}
