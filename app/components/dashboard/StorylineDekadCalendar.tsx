'use client';

import React, { useMemo } from 'react';

import { atPath, formatValue } from 'app/lib/storyline-format';
import type { StorylineDagResponse, StorylineIndexEntry } from 'app/types/storylines';

/**
 * The event's analysed timesteps on a date axis — a dekad calendar.
 *
 * **These are the only timesteps that exist**, which is why this is not a day
 * grid. Both hazards carry nine `dekad_*` windows over the event period; a
 * flood additionally has five NAMED forecast inits (`seas5`, `s2s_refc`, `mr`,
 * `s2s_d1_10`, `mr_peak`) and its five `mr_D*` lead windows all hang off the
 * single `mr` init, not off one init per day. So a daily calendar would offer
 * cells nothing was computed for.
 *
 * Dekads are not a 10-day stride either: they start on the 1st, 11th and 21st,
 * so the third runs to month-end — 8 days out of February. Each cell is drawn
 * at its true width.
 */

const BAND = '#fef3c7';

export function StorylineDekadCalendar({
  dag, entry, window: win, onPick,
}: {
  dag: StorylineDagResponse;
  entry: StorylineIndexEntry | null;
  window: string | null;
  onPick: (w: string) => void;
}) {
  const dekads = useMemo(
    () => dag.windows.filter((w) => w.startsWith('dekad_')).sort(),
    [dag.windows],
  );

  /** Event-level first: the dekadal networks and observations are event-wide. */
  const at = (w: string, p: string): unknown => {
    const ev = (dag.event as { windows?: Record<string, unknown> })?.windows?.[w];
    const v = atPath(ev, p);
    if (v !== undefined) return v;
    const b = Object.values(dag.basins)[0] as { windows?: Record<string, unknown> } | undefined;
    return atPath(b?.windows?.[w], p);
  };

  const isFlood = dag.hazard === 'flood';
  const headline = isFlood ? 'heavy_bn_dekad.p_heavy' : 'deficit_bn_dekad.p_below';

  const months = useMemo(() => {
    const out: { key: string; n: number }[] = [];
    for (const d of dekads) {
      const m = d.slice(6, 13); // dekad_YYYY-MM-DD → YYYY-MM
      const last = out[out.length - 1];
      if (last && last.key === m) last.n += 1;
      else out.push({ key: m, n: 1 });
    }
    return out;
  }, [dekads]);

  if (dekads.length === 0) return null;

  const focus = entry?.dates.focus;
  const inFocus = (d: string) => {
    if (!focus) return false;
    const day = d.replace('dekad_', '');
    return day >= focus.start.slice(0, 10) && day <= focus.end.slice(0, 10);
  };

  return (
    <div style={{ padding: '2px 10px 8px' }}>
      <p className='eyebrow' style={{ margin: '0 0 3px' }}>
        Analysed dekads · {dekads.length}
        {entry && <> · period {entry.dates.period.start} → {entry.dates.period.end}</>}
      </p>

      {/* month spans above the dekad cells, so a reader can see where in the
          season a dekad sits without reading nine dates */}
      <div style={{ display: 'flex', gap: 2, marginBottom: 2 }}>
        {months.map((m) => (
          <div key={m.key} style={{ flex: m.n, fontSize: '0.6rem', color: '#6b7280',
            textAlign: 'center', borderBottom: '1px solid #e5e7eb' }}>{m.key}</div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 2 }}>
        {dekads.map((d) => {
          const v = at(d, headline);
          const num = typeof v === 'number' ? v : null;
          const active = win === d;
          const focused = inFocus(d);
          return (
            <button key={d} type='button' onClick={() => onPick(d)}
              title={`${d.replace('dekad_', '')} — ${headline} ${num == null ? 'no value' : formatValue(num, 'prob')}`}
              style={{
                flex: 1, minWidth: 0, padding: '4px 2px', cursor: 'pointer',
                background: focused ? BAND : '#fff',
                border: active ? '2px solid #111827' : '1px solid #d4d4d8',
                borderRadius: 4, fontFamily: 'inherit', lineHeight: 1.3,
              }}>
              <div style={{ fontSize: '0.58rem', color: '#6b7280' }}>
                {d.replace('dekad_', '').slice(8)}
              </div>
              {/* the dekad's own headline probability, as a small column, so the
                  calendar carries the analysis rather than only addressing it */}
              <div style={{ height: 22, display: 'flex', alignItems: 'flex-end',
                justifyContent: 'center' }}>
                <div style={{
                  width: '58%',
                  height: num == null ? 2 : Math.max(2, num * 22),
                  background: num == null ? '#e5e7eb'
                    : isFlood ? '#1d4ed8' : '#b45309',
                }} />
              </div>
              <div style={{ fontSize: '0.56rem', color: num == null ? '#9ca3af' : '#111827' }}>
                {num == null ? '—' : formatValue(num, 'prob')}
              </div>
            </button>
          );
        })}
      </div>

      {/* A flood's named inits, on the same axis. Five dates, not fifteen: the
          medium-range windows all hang off `mr`, so there is no daily series to
          draw and pretending otherwise would invent runs nobody made. */}
      {isFlood && entry && Object.keys(entry.dates.inits ?? {}).length > 0 && (
        <p style={{ margin: '4px 0 0', fontSize: '0.64rem', color: '#374151' }}>
          <strong>Forecast inits:</strong>{' '}
          {Object.entries(entry.dates.inits).map(([k, v]) => (
            <span key={k} style={{ marginRight: 8 }}>
              <code>{k}</code> {v}
            </span>
          ))}
          <br />
          <span style={{ color: '#6b7280' }}>
            One init per model, not one per day — the five <code>mr_D*</code> lead
            windows all come off <code>mr</code>.
          </span>
        </p>
      )}

      <p style={{ margin: '3px 0 0', fontSize: '0.64rem', color: '#6b7280' }}>
        Shaded dekads fall inside the focus
        {focus ? ` (${focus.kind.replace(/_/g, ' ')}, ${focus.start} → ${focus.end})` : ''}.
        Bars are <code>{headline}</code>. Click a dekad to load its evidence.
      </p>
    </div>
  );
}
