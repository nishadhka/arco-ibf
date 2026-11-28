'use client';

import * as d3 from 'd3';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { atPath, formatValue } from 'app/lib/storyline-format';
import { fetchStorylineBasins } from 'app/lib/storylines';
import { useResizeObserver } from 'app/utilities/hooks/useResizeObserver';
import type { StorylineDagResponse } from 'app/types/storylines';

/**
 * The 55 level-4 basins, coloured by whatever `schema.map[window]` names.
 *
 * **The producer decides what this map shows.** Each window carries a `node`,
 * an ordered list of `paths`, a `scale` and a `base`; the frontend resolves the
 * path per basin and picks a ramp from the scale. So a new window, or a
 * different variable for an existing one, needs no frontend change.
 *
 * **A null entry means do not colour.** Five of this event's nineteen windows
 * are null — `s2s_d25`, `era5_season` and the three `month_*` — because their
 * values are event-level, not per-basin. ENSO has no value for one basin.
 * Painting an event-level number across every polygon would assert a spatial
 * pattern the data does not contain, so those windows render the map in
 * neutral with the reason stated.
 */

const PROB = ['#f7fbff', '#deebf7', '#9ecae1', '#4292c6', '#1f6fb4', '#08306b'];
const DIVERGING = ['#8c510a', '#d8b365', '#f6e8c3', '#f5f5f5', '#c7eae5', '#5ab4ac', '#01665e'];
const NEUTRAL = '#eef0f2';

export function StorylineMap({
  dag, window: win, selectedBasin, onPick,
}: {
  dag: StorylineDagResponse;
  window: string;
  selectedBasin?: string | null;
  onPick?: (id: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const { width } = useResizeObserver(boxRef, 420, 320);
  const [geo, setGeo] = useState<{ features: GeoJSON.Feature[] } | null>(null);
  const [pathIdx, setPathIdx] = useState(0);
  const [hover, setHover] = useState<{ id: string; v: unknown } | null>(null);

  useEffect(() => {
    let dead = false;
    // Fetched once and kept: 920 KB, and it is the same 55 polygons for every
    // event and every window.
    fetchStorylineBasins()
      .then((g) => !dead && setGeo(g as never))
      .catch(() => undefined);
    return () => { dead = true; };
  }, []);

  useEffect(() => setPathIdx(0), [win]);

  const spec = (dag.schema as unknown as {
    map?: Record<string, { node: string; paths: string[]; scale: string;
      base?: number; note?: string } | null>;
  }).map?.[win] ?? null;

  /** basin id -> the value at the chosen path. */
  const byId = useMemo(() => {
    const out = new Map<string, number>();
    if (!spec) return out;
    const p = spec.paths[pathIdx] ?? spec.paths[0];
    for (const [id, b] of Object.entries(dag.basins)) {
      const w = (b.windows as Record<string, unknown>)?.[win];
      const v = atPath(w, p);
      if (typeof v === 'number' && Number.isFinite(v)) out.set(id, v);
    }
    return out;
  }, [dag, win, spec, pathIdx]);

  const colour = useMemo(() => {
    if (!spec || byId.size === 0) return () => NEUTRAL;
    const vals = Array.from(byId.values());
    if (spec.scale === 'sd' || spec.scale === 'ratio') {
      // Diverging, centred on the neutral point — 0 for an anomaly, 1 for a
      // ratio — because the sign is the message and a sequential ramp hides it.
      const mid = spec.scale === 'ratio' ? 1 : 0;
      const m = Math.max(...vals.map((v) => Math.abs(v - mid)), 1e-6);
      return (v: number) => d3.scaleQuantize<string>()
        .domain([mid - m, mid + m]).range(DIVERGING)(v);
    }
    // Probability: single hue, light to dark, fixed 0..1 so two windows are
    // comparable. A data-derived domain would make a weak window look strong.
    return (v: number) => d3.scaleQuantize<string>().domain([0, 1]).range(PROB)(v);
  }, [spec, byId]);

  const h = 300;
  const path = useMemo(() => {
    if (!geo) return null;
    const proj = d3.geoMercator().fitSize([Math.max(200, width), h], geo as never);
    return d3.geoPath(proj);
  }, [geo, width]);

  return (
    <div className='card' ref={boxRef} style={{ margin: 0 }}>
      <div className='card__header' style={{ paddingBottom: 2 }}>
        <div>
          <p className='eyebrow' style={{ margin: 0 }}>Basins · {win}</p>
          {spec ? (
            <p style={{ margin: 0, fontSize: '0.72rem', color: '#374151' }}>
              <code>{spec.paths[pathIdx] ?? spec.paths[0]}</code>
              {spec.base != null && <> · base {formatValue(spec.base, spec.scale)}</>}
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: '0.72rem', color: '#6b7280' }}>
              No per-basin value for this window — it is an event-level
              quantity, so the map stays neutral rather than painting one number
              across every basin.
            </p>
          )}
        </div>
      </div>

      {/* Which variable to show, when the producer offers more than one. The
          choice is never a mean of them: IFS and GEFS disagreeing is the
          information. */}
      {spec && spec.paths.length > 1 && (
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', padding: '0 10px 4px' }}>
          {spec.paths.map((p, i) => (
            <button key={p} type='button' onClick={() => setPathIdx(i)}
              className={`chip ${pathIdx === i ? 'chip--active' : ''}`}
              style={{ fontSize: '0.64rem' }} title={p}>
              {p.split('.').slice(1).join('.') || p}
            </button>
          ))}
        </div>
      )}
      {spec?.note && (
        <p style={{ padding: '0 10px', margin: 0, fontSize: '0.66rem', color: '#6b7280' }}>
          {spec.note}
        </p>
      )}

      <div style={{ position: 'relative' }}>
        <svg width={Math.max(200, width)} height={h} role='img'
          aria-label={`Basin map for ${win}`}>
          {path && (geo as { features: GeoJSON.Feature[] }).features.map((f, i) => {
            const id = String((f.properties as { region_id?: string })?.region_id ?? '');
            const v = byId.get(id);
            const inEvent = id in dag.basins;
            return (
              <path key={i} d={path(f as never) ?? undefined}
                fill={v == null ? NEUTRAL : colour(v)}
                stroke={selectedBasin === id ? '#111827' : '#b9bdc4'}
                strokeWidth={selectedBasin === id ? 1.8 : 0.4}
                // Basins outside this event are drawn faint: the event covers
                // 2-5 of the 55, and hiding the rest would leave a reader
                // unable to see where in the region they are.
                opacity={inEvent ? 1 : 0.35}
                style={{ cursor: inEvent ? 'pointer' : 'default' }}
                onClick={() => inEvent && onPick?.(id)}
                onMouseEnter={() => inEvent && setHover({ id, v })}
                onMouseLeave={() => setHover(null)} />
            );
          })}
        </svg>
        {hover && (
          <div style={{ position: 'absolute', left: 8, bottom: 8, background: '#fff',
            border: '1px solid #d4d4d8', borderRadius: 5, padding: '4px 7px',
            fontSize: '0.68rem', pointerEvents: 'none' }}>
            <code>{hover.id.replace(/^hybas_/, '')}</code>{' '}
            {spec ? formatValue(hover.v, spec.scale) : '—'}
          </div>
        )}
      </div>

      {spec && byId.size > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 3, padding: '4px 10px 8px',
          fontSize: '0.64rem', color: '#374151' }}>
          {(spec.scale === 'sd' || spec.scale === 'ratio' ? DIVERGING : PROB).map((c) => (
            <span key={c} style={{ width: 16, height: 9, background: c,
              border: '1px solid #d4d4d8' }} />
          ))}
          <span style={{ marginLeft: 5 }}>
            {spec.scale === 'prob' ? '0 → 1' : spec.scale === 'sd' ? 'dry ← 0 → wet' : 'low → high'}
            {' · '}{byId.size} of {Object.keys(dag.basins).length} basins have a value
          </span>
        </div>
      )}
    </div>
  );
}
