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


/** `mr_D2-3` → [2, 3]; `mr_D1` → [1, 1]. The lead lives in the window name. */
function leadDays(win: string): [number, number] | null {
  const m = /^mr_D(\d+)(?:-(\d+))?$/.exec(win);
  if (!m) return null;
  const a = Number(m[1]);
  return [a, m[2] ? Number(m[2]) : a];
}

/** init + n days, as YYYY-MM-DD, in UTC so there is no timezone drift. */
function plusDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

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

  /** The mr_* leads, with the valid dates their leads resolve to. */
  const leads = useMemo(() => {
    const out: { win: string; from: string; to: string }[] = [];
    for (const w of dag.windows) {
      const ld = leadDays(w);
      if (!ld) continue;
      const init = at(w, 'init');
      if (typeof init !== 'string') continue;
      out.push({ win: w, from: plusDays(init, ld[0]), to: plusDays(init, ld[1]) });
    }
    return out.sort((a, b) => a.from.localeCompare(b.from));
  }, [dag]);

  const leadInit = useMemo(() => {
    const inits = new Set(
      dag.windows.filter(leadDays).map((w) => at(w, 'init')).filter((v) => typeof v === 'string'),
    );
    // One init is the normal case and the point worth stating; more than one
    // would mean the producer had started emitting a sequence.
    return inits.size === 1 ? (Array.from(inits)[0] as string) : null;
  }, [dag]);

  if (dekads.length === 0 && leads.length === 0) return null;

  const focus = entry?.dates.focus;
  const inFocus = (d: string) => {
    if (!focus) return false;
    const day = d.replace('dekad_', '');
    return day >= focus.start.slice(0, 10) && day <= focus.end.slice(0, 10);
  };

  return (
    <div style={{ padding: '2px 10px 8px' }}>
      {dekads.length > 0 && (<>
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

      </>)}

      {/* The five medium-range leads, as a LEAD axis off one init.
          This is the piece that was illegible: the dekads above are dates,
          while mr_D1..mr_D8-10 are leads from a single run, so showing them in
          the same row would imply five inits. Each is labelled with the valid
          date its lead resolves to, which is what makes "five-day init" mean
          something concrete — one run on the init date, reaching D1 to D8-10. */}
      {isFlood && leads.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <p className='eyebrow' style={{ margin: '0 0 3px' }}>
            Medium-range leads{leadInit ? <> · one init, {leadInit}</> : null}
          </p>
          <div style={{ display: 'flex', gap: 2 }}>
            {leads.map(({ win: win2, from, to }) => {
              const active = win2 === win;
              return (
                <button key={win2} type="button" onClick={() => onPick(win2)}
                  title={`${win2} — valid ${from}${to !== from ? ` to ${to}` : ''}`}
                  style={{
                    flex: 1, minWidth: 0, padding: '4px 2px', cursor: 'pointer',
                    background: '#fff',
                    border: active ? '2px solid #111827' : '1px solid #d4d4d8',
                    borderRadius: 4, fontFamily: 'inherit', lineHeight: 1.3,
                  }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#1d4ed8' }}>
                    {win2.replace("mr_", "")}
                  </div>
                  <div style={{ fontSize: '0.54rem', color: '#6b7280' }}>
                    {from.slice(5)}{to !== from ? `–${to.slice(5)}` : ''}
                  </div>
                </button>
              );
            })}
          </div>
          <p style={{ margin: '3px 0 0', fontSize: '0.62rem', color: '#6b7280' }}>
            All five leads come from the <strong>same</strong> run. Extending this
            to a daily sequence of inits — to watch the forecast converge or
            diverge as the event approached — needs the producer to emit one
            window per init; it is not a view that can be assembled here.
          </p>
        </div>
      )}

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
