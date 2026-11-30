'use client';

import * as d3 from 'd3';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { useResizeObserver } from 'app/utilities/hooks/useResizeObserver';
import {
  ERA5_BADGE,
  byCountryThenHazard,
  fetchStorylineIndex,
  isNeutralVerdict,
  isOperational,
  verdictRank,
} from 'app/lib/storylines';
import type { StorylineIndexEntry } from 'app/types/storylines';
import { usePipelineStore } from 'app/store/providers/pipeline';

/**
 * The storylines on one time axis — **one hazard at a time**, one row per
 * country, chosen by the hazard toggle.
 *
 * It drew all of them at once, eleven countries each split into a flood row and a
 * drought row. Twenty-two rows of 13px put the two hazards' ramps side by side
 * in one picture, which is exactly the comparison the colour is NOT making:
 * the ramps encode the strength of an epistemic verdict within a hazard, and
 * reading a dark blue against a dark orange invites a severity comparison that
 * does not exist. One hazard at a time halves the height, puts each country on
 * a single row, and makes the toggle do something.
 *
 * **One request, no DAG fetches.** Everything drawn here comes from
 * `/api/storylines/index` (~32 KB): the period, the focus, the forecast issue
 * dates and, for droughts, the dekads. The DAGs are ~20-100 KB each and
 * fetching every one of them would be megabytes to draw a bar chart.
 *
 * Colour is `verdict`, through `verdictRank` — an explicit lookup, never a
 * prefix match. Verdicts that say no judgement is supported ("none warranted",
 * "ambiguous: none warranted") are **grey and never a hazard colour**: a
 * reader scanning for red must not find it where the producer said there is
 * nothing to find.
 */

// One sequential ramp per hazard, light -> dark with verdict rank, so rank is
// readable as depth and hazard as hue. Not the status palette: these are
// strengths of an epistemic judgement, not states.
const FLOOD_RAMP = ['#deebf7', '#9ecae1', '#4292c6', '#1f6fb4', '#08306b'];
const DROUGHT_RAMP = ['#fee6ce', '#fdae6b', '#e6701f', '#bf4f04', '#7f2704'];
const NEUTRAL = '#9ca3af';

const ROW_H = 13;
// 92px when every row carried an ISO label AND a "flood"/"drought" caption in
// a second gutter. The caption is gone (the heading names the hazard once), so
// the gutter only has to hold a three-letter ISO — and the timeline now sits
// in a half-width column, where 50px of dead space is a tenth of the axis.
const PAD_L = 42;
const PAD_R = 14;
const PAD_T = 26;
// Below this the year labels collide and the bars are unreadable, so the chart
// keeps its width and the container scrolls instead of clipping it.
const MIN_W = 420;

function colourOf(e: StorylineIndexEntry): string {
  if (isNeutralVerdict(e.verdict)) return NEUTRAL;
  const r = verdictRank(e.verdict);
  if (r === null) return NEUTRAL;
  return (e.hazard === 'flood' ? FLOOD_RAMP : DROUGHT_RAMP)[r - 1];
}

type Hover = { e: StorylineIndexEntry; x: number; y: number; init?: string } | null;

export function StorylineTimeline() {
  const { stage, hazard, setSelectedEventKey, selectedEventKey } = usePipelineStore();
  const boxRef = useRef<HTMLDivElement>(null);
  const { width } = useResizeObserver(boxRef, 960, 320);
  const [events, setEvents] = useState<StorylineIndexEntry[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover>(null);

  useEffect(() => {
    if (stage !== 'storylines') return;
    let dead = false;
    fetchStorylineIndex()
      .then((d) => !dead && setEvents(d.events))
      .catch((e) => !dead && setErr(String(e)));
    return () => {
      dead = true;
    };
  }, [stage]);

  // Only the toggled hazard. Eleven of each, so eleven rows either way — but
  // derived from the data rather than assumed, because the producer adds
  // events and the count is not ours to fix.
  const shown = useMemo(
    () => events.filter((e) => e.hazard === hazard).sort(byCountryThenHazard),
    [events, hazard],
  );

  const isos = useMemo(
    () => Array.from(new Set(shown.map((e) => e.iso))).sort(),
    [shown],
  );

  const x = useMemo(
    () =>
      d3
        .scaleUtc()
        // Fixed domain, not data-derived: the axis should not shift when the
        // producer adds an event, and a reader comparing two visits needs the
        // same ruler.
        //
        // It ended at 2024-12 for the 22 historical events, which put the
        // first operational storyline (`ken-flood-2026`, March 2026) past the
        // right edge — drawn, off the chart, invisible. The producer's
        // walkthrough says 2016 to 2026 for exactly this reason. Extend the
        // END when the operational track passes it; a fixed domain is only
        // safe while it contains the data, so this is the one number here that
        // has to be checked against the index rather than trusted.
        .domain([new Date('2016-01-01'), new Date('2026-12-31')])
        .range([PAD_L, Math.max(MIN_W, width) - PAD_R]),
    [width],
  );

  // One row per country now, not two — the hazard is the view, not a sub-row.
  const rowY = (e: StorylineIndexEntry) => PAD_T + isos.indexOf(e.iso) * ROW_H;

  const height = PAD_T + isos.length * ROW_H + 24;
  // The svg is as wide as the scale's range, never narrower — a narrower svg
  // than range clips the right-hand years instead of scrolling to them.
  const svgW = Math.max(MIN_W, width);
  const d = (s: string) => x(new Date(s));

  if (stage !== 'storylines') return null;

  return (
    <div className='card' ref={boxRef}>
      <div className='card__header'>
        <div>
          <p className='eyebrow'>
            Storylines · {shown.length} {hazard} events of {events.length}
          </p>
          <h3>Event timeline — {hazard}</h3>
          {/* Compressed to two lines: in a half-width column the old
              five-line paragraph was taller than the chart it explained. The
              detail it carried is in the per-event tooltip. */}
          <p className='text-base-dark' style={{ fontSize: '0.74rem', margin: '0.2rem 0 0' }}>
            Thin bar: event period · thick bar: focus · ticks: forecast issue
            dates, faint ticks: dekads. Colour is the{' '}
            <strong>epistemic verdict</strong>, not severity; grey means none
            was warranted.
          </p>
        </div>
        {err && <span className='usa-tag usa-tag--error'>index unavailable</span>}
      </div>

      {/* overflowX, so a narrow column scrolls the chart rather than cutting
          the last years off it. */}
      <div style={{ position: 'relative', overflowX: 'auto' }}>
        <svg width={svgW} height={height} role='img'
          aria-label={`Timeline of ${shown.length} ${hazard} storyline events by country`}>
          {/* year gridlines */}
          {d3.utcYear.range(new Date('2016-01-01'), new Date('2027-01-01')).map((t) => (
            <g key={+t}>
              <line x1={x(t)} x2={x(t)} y1={PAD_T - 6} y2={height - 20}
                stroke='#e5e7eb' strokeWidth={1} />
              <text x={x(t)} y={height - 7} textAnchor='middle' fontSize='8' fill='#6b7280'>
                {t.getUTCFullYear()}
              </text>
            </g>
          ))}

          {/* country labels, one per row. The per-row "flood"/"drought"
              captions are gone with the split: the heading names the hazard
              once, and repeating it eleven times said nothing. */}
          {isos.map((iso, i) => (
            <text key={iso} x={PAD_L - 8} y={PAD_T + i * ROW_H + 9}
              textAnchor='end' fontSize='9' fontWeight='700' fill='#374151'>{iso}</text>
          ))}

          {shown.map((e) => {
            const y = rowY(e);
            const c = colourOf(e);
            const sel = selectedEventKey === e.event_id;
            const op = isOperational(e);
            return (
              <g key={e.event_id}
                style={{ cursor: 'pointer' }}
                // No setHazard here any more: every row drawn is already the
                // toggled hazard. Calling it would also be actively wrong —
                // the reducer CLEARS selectedEventKey on a hazard change, so
                // it only worked before because the two dispatches batched in
                // that order.
                onClick={() => setSelectedEventKey(e.event_id)}
                onMouseLeave={() => setHover(null)}>
                {/* period — thin */}
                <rect x={d(e.dates.period.start)} y={y + 5}
                  width={Math.max(1, d(e.dates.period.end) - d(e.dates.period.start))}
                  height={2} fill={c} opacity={0.5} />
                {/* dekads — faint ticks, droughts only */}
                {(e.dates.dekads ?? []).map((k) => (
                  <line key={k} x1={d(k)} x2={d(k)} y1={y + 2} y2={y + 10}
                    stroke={c} strokeWidth={0.5} opacity={0.35} />
                ))}
                {/* focus — thick. Operational storylines are OUTLINED rather
                    than filled (the producer's walkthrough asks for exactly
                    this): they are built from the forecasts that were actually
                    issued, not reconstructed after the fact, and that is a
                    different kind of claim. Outline, not a different hue, so
                    the verdict ramp still reads as the verdict ramp. */}
                <rect x={d(e.dates.focus.start)} y={y + 1}
                  // 4px minimum when outlined, 2px when filled. A flood focus
                  // is a 15-day spell, which is ~2.4px on an eleven-year axis
                  // — and a 2px rect with a 1.2px stroke is all stroke, so the
                  // outline that is supposed to mark it operational reads as
                  // an ordinary thin bar. The list says the word anyway; this
                  // is so the chart does not quietly disagree with it.
                  width={Math.max(op ? 4 : 2, d(e.dates.focus.end) - d(e.dates.focus.start))}
                  height={ROW_H - 4} rx={1.5}
                  fill={op ? '#ffffff' : c}
                  stroke={sel ? '#111827' : op ? c : 'none'}
                  strokeWidth={sel ? 1.4 : op ? 1.2 : 0}
                  onMouseEnter={() => setHover({ e, x: d(e.dates.focus.start), y })} />
                {/* forecast issue dates */}
                {Object.entries(e.dates.inits ?? {}).map(([k, v]) => (
                  <line key={k} x1={d(v)} x2={d(v)} y1={y} y2={y + ROW_H - 2}
                    stroke='#111827' strokeWidth={0.8} opacity={0.65}
                    onMouseEnter={() => setHover({ e, x: d(v), y, init: `${k} ${v}` })} />
                ))}
                {/* era5 badge: a filled dot for yes, hollow for partly, none for no */}
                {e.era5_check !== 'no' && (
                  <circle cx={d(e.dates.focus.end) + 5} cy={y + ROW_H / 2 - 1} r={2.1}
                    fill={e.era5_check === 'yes' ? '#0d9488' : '#ffffff'}
                    stroke='#0d9488' strokeWidth={0.9} />
                )}
              </g>
            );
          })}
        </svg>

        {hover && (
          <div style={{
            position: 'absolute', left: Math.min(hover.x, width - 230), top: hover.y + 18,
            background: '#ffffff', border: '1px solid #d4d4d8', borderRadius: 6,
            padding: '6px 8px', fontSize: '0.72rem', maxWidth: 230,
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)', pointerEvents: 'none', zIndex: 5,
          }}>
            <div style={{ fontWeight: 700, color: '#111827' }}>{hover.e.label}</div>
            {isOperational(hover.e) && (
              <div style={{ color: '#6b7280' }}>operational — forecasts as issued</div>
            )}
            <div style={{ color: '#374151' }}>
              focus {hover.e.dates.focus.start} → {hover.e.dates.focus.end}
              {hover.e.dates.focus.name ? ` · ${hover.e.dates.focus.name}` : ''}
            </div>
            <div style={{ color: '#374151' }}>
              verdict <strong>{hover.e.verdict}</strong>
            </div>
            <div style={{ color: '#374151' }}>{hover.e.reading}</div>
            <div style={{ color: '#6b7280' }}>{ERA5_BADGE[hover.e.era5_check]}</div>
            {hover.init && <div style={{ color: '#6b7280' }}>issued {hover.init}</div>}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap',
        padding: '4px 10px 8px', fontSize: '0.7rem', color: '#374151' }}>
        <span><strong>verdict</strong></span>
        {/* One ramp, the one on screen. Showing both put a blue chip beside an
            orange one at every step, which reads as a scale spanning the two
            hazards — and there is no such scale. */}
        {['low', 'medium-low', 'medium', 'medium-high', 'high'].map((lab, i) => (
          <span key={lab} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2,
              background: (hazard === 'flood' ? FLOOD_RAMP : DROUGHT_RAMP)[i] }} />
            {lab}
          </span>
        ))}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: NEUTRAL }} />
          none warranted / ambiguous
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: '#fff',
            border: `1.2px solid ${hazard === 'flood' ? FLOOD_RAMP[3] : DROUGHT_RAMP[3]}` }} />
          operational (forecasts as issued)
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <svg width='10' height='10'><circle cx='5' cy='5' r='2.1' fill='#0d9488' /></svg>
          ERA5 confirmed
          <svg width='10' height='10'><circle cx='5' cy='5' r='2.1' fill='#fff' stroke='#0d9488' /></svg>
          partly
        </span>
      </div>
    </div>
  );
}
