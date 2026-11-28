'use client';

import React, { useMemo, useRef } from 'react';

import { KIND_STYLE, atPath, formatValue } from 'app/lib/storyline-format';
import { useResizeObserver } from 'app/utilities/hooks/useResizeObserver';
import type { StorylineDagResponse } from 'app/types/storylines';

/**
 * Two views of the same event, kept apart on purpose.
 *
 * **A forecast and a hindcast of the observed atmosphere never share a scale.**
 * Both are probabilities on 0..1. One was available before the event; the other
 * is computed afterwards from what the atmosphere actually did. Drawn alike they
 * would claim equal standing as foreknowledge, so forecasts are solid bars,
 * the networks are hatched, and observations are dots.
 *
 * Reference lines differ for the same reason: a forecast is read against the
 * 1/3 tercile it was calibrated to, a network against its own `base_rate` —
 * 0.365 for dji-drought-2022's dekadal deficit, not 0.333. Quoting one line for
 * both would make a network look skilful or weak by an accident of framing.
 */

const SRC_INK: Record<string, string> = {
  s2s: '#1d4ed8', gefs_v12: '#7c3aed', ifs_0p4: '#0891b2', ifs_49r1: '#0891b2',
};
const TERCILE = 1 / 3;

type Row = { label: string; kind: 'forecast' | 'observed_atmosphere' | 'observation';
  ink: string; values: (number | null)[]; dashed?: boolean; dots?: boolean };

export function StorylineEvidence({
  dag, facts,
}: { dag: StorylineDagResponse; facts: Record<string, unknown> | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const { width } = useResizeObserver(boxRef, 860, 300);

  const dekads = useMemo(
    () => dag.windows.filter((w) => w.startsWith('dekad_')).sort(),
    [dag.windows],
  );

  /** Event-level first: the dekadal networks and observations are event-wide. */
  const at = (win: string, path: string): unknown => {
    const ev = (dag.event as { windows?: Record<string, unknown> })?.windows?.[win];
    const v = atPath(ev, path);
    if (v !== undefined) return v;
    const b = Object.values(dag.basins)[0] as { windows?: Record<string, unknown> } | undefined;
    return atPath(b?.windows?.[win], path);
  };

  const isFlood = dag.hazard === 'flood';

  const rows = useMemo<Row[]>(() => {
    if (dekads.length === 0) return [];
    const out: Row[] = [];

    // Forecast: one row per source. Never merged — a mean of S2S and GEFS is a
    // number neither model produced.
    const srcs = new Set<string>();
    for (const w of dekads) {
      const f = at(w, 'dekad_forecast');
      if (f && typeof f === 'object') Object.keys(f).forEach((s) => srcs.add(s));
    }
    for (const s of Array.from(srcs).sort()) {
      out.push({
        label: s, kind: 'forecast', ink: SRC_INK[s] ?? '#1d4ed8',
        values: dekads.map((w) => {
          const v = at(w, `dekad_forecast.${s}.p_below`);
          return typeof v === 'number' ? v : null;
        }),
      });
    }

    // Observed atmosphere: the fitted dekadal network, and the same network
    // run on circulation alone — the dashed row is the part not explained by
    // rainfall-adjacent predictors.
    const node = isFlood ? 'heavy_bn_dekad' : 'deficit_bn_dekad';
    const main = isFlood ? 'p_heavy' : 'p_below';
    const only = isFlood ? 'p_heavy_circulation_only' : 'p_below_circulation_only';
    const hasNet = dekads.some((w) => at(w, `${node}.${main}`) != null);
    if (hasNet) {
      out.push({
        label: `${node} (${main})`, kind: 'observed_atmosphere', ink: KIND_STYLE.observed_atmosphere.ink,
        values: dekads.map((w) => {
          const v = at(w, `${node}.${main}`); return typeof v === 'number' ? v : null;
        }),
      });
      out.push({
        label: 'circulation only', kind: 'observed_atmosphere', dashed: true,
        ink: KIND_STYLE.observed_atmosphere.ink,
        values: dekads.map((w) => {
          const v = at(w, `${node}.${only}`); return typeof v === 'number' ? v : null;
        }),
      });
    }

    // Observation: what happened. Dots, not bars — it is a single realisation,
    // not a distribution.
    const obsPath = isFlood ? 'dekad_observed.observed_frac_heavy' : 'dekad_observed.frac_basins_below';
    if (dekads.some((w) => at(w, obsPath) != null)) {
      out.push({
        label: obsPath.split('.')[1], kind: 'observation', dots: true,
        ink: KIND_STYLE.observation.ink,
        values: dekads.map((w) => {
          const v = at(w, obsPath); return typeof v === 'number' ? v : null;
        }),
      });
    }
    return out;
  }, [dekads, dag, isFlood]);

  /** The network's own base rate, per dekad — not the tercile. */
  const netBase = useMemo(() => {
    const node = isFlood ? 'heavy_bn_dekad' : 'deficit_bn_dekad';
    for (const w of dekads) {
      const v = at(w, `${node}.base_rate`);
      if (typeof v === 'number') return v;
    }
    return null;
  }, [dekads, isFlood, dag]);

  const inSpell = useMemo(
    () => new Set(dekads.filter((w) => at(w, 'in_spell') === true || at(w, 'heavy_bn_dekad.in_spell') === true)),
    [dekads, dag],
  );

  // ── View B: observed atmosphere vs forecast ────────────────────────────────
  const compare = useMemo(() => {
    if (isFlood) {
      const obs = at('era5_spell', 'heavy_bn_dekad.max_p_heavy');
      const base = at('era5_spell', 'heavy_bn_dekad.base_rate');
      // The forecast peak: the largest per-source median across the mr_* windows.
      let peak: number | null = null;
      for (const w of dag.windows.filter((x) => x.startsWith('mr_'))) {
        const hr = at(w, 'heavy_rain');
        if (hr && typeof hr === 'object') {
          for (const sv of Object.values(hr as Record<string, unknown>)) {
            const m = atPath(sv, 'median');
            if (typeof m === 'number' && (peak == null || m > peak)) peak = m;
          }
        }
      }
      return {
        obsLabel: 'observed atmosphere (ERA5 spell, max)',
        obs: typeof obs === 'number' ? obs : null,
        fcLabel: 'forecast heavy_rain peak (largest source median)',
        fc: peak,
        base: typeof base === 'number' ? base : null,
      };
    }
    const season = atPath(facts, 'drought_bn_dekadal.season') as Record<string, unknown> | undefined;
    const hits = typeof season?.hits === 'number' ? season.hits : null;
    const n = typeof season?.dekads_obs_majority_below === 'number'
      ? season.dekads_obs_majority_below : null;
    const sp = at('seas5_season', 'spi3_forecast.p_below_normal');
    return {
      obsLabel: hits != null && n != null
        ? `dekadal network: ${hits} of ${n} dekads called`
        : 'dekadal network',
      obs: hits != null && n ? hits / n : null,
      fcLabel: 'SEAS5 P(season below normal)',
      fc: typeof sp === 'number' ? sp : null,
      base: TERCILE,
    };
  }, [dag, facts, isFlood]);

  if (dekads.length === 0 && compare.obs == null && compare.fc == null) return null;

  const LW = 150;
  const W = Math.max(420, width);
  const cw = dekads.length ? (W - LW - 16) / dekads.length : 0;
  const RH = 22;
  const H = 26 + rows.length * RH + 30;
  const y0 = 22;
  const bar = (v: number) => Math.max(1, v * (RH - 7));

  return (
    <div className='card' ref={boxRef}>
      <div className='card__header'>
        <div>
          <p className='eyebrow'>Evidence · {dag.label}</p>
          <h3 style={{ margin: 0 }}>What was forecast, what the atmosphere did, what happened</h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.74rem', color: '#374151' }}>
            {dag.epistemic?.reading}
          </p>
        </div>
      </div>

      {/* ── A. the season strip ───────────────────────────────────────────── */}
      {dekads.length > 0 && (
        <div style={{ overflowX: 'auto', padding: '0 6px' }}>
          <svg width={W} height={H} role='img' aria-label='Dekad season strip'>
            {dekads.map((w, i) => (
              <g key={w}>
                {inSpell.has(w) && (
                  <rect x={LW + i * cw} y={y0 - 4} width={cw} height={rows.length * RH + 6}
                    fill='#fef3c7' />
                )}
                <text x={LW + i * cw + cw / 2} y={14} textAnchor='middle' fontSize='6.5'
                  fill='#6b7280'>{w.replace('dekad_', '').slice(5)}</text>
              </g>
            ))}
            {rows.map((r, ri) => {
              const yTop = y0 + ri * RH;
              const yBase = yTop + RH - 5;
              const ref = r.kind === 'forecast' ? TERCILE : netBase;
              return (
                <g key={r.label + ri}>
                  <text x={LW - 6} y={yBase - 1} textAnchor='end' fontSize='7'
                    fill={r.ink} fontWeight={r.dashed ? 400 : 700}>{r.label}</text>
                  {/* reference: the tercile for a forecast, the node's own base
                      rate for a network. Different lines, deliberately. */}
                  {ref != null && (
                    <line x1={LW} x2={W - 16} y1={yBase - bar(ref)} y2={yBase - bar(ref)}
                      stroke={r.ink} strokeWidth={0.6} strokeDasharray='3 3' opacity={0.55} />
                  )}
                  {r.values.map((v, i) => {
                    if (v == null) return null;
                    const x = LW + i * cw + 1.5;
                    const bw = Math.max(1.5, cw - 3);
                    if (r.dots) {
                      return <circle key={i} cx={x + bw / 2} cy={yBase - bar(v)} r={2.4}
                        fill={r.ink} />;
                    }
                    return (
                      <rect key={i} x={x} y={yBase - bar(v)} width={bw} height={bar(v)}
                        fill={r.kind === 'observed_atmosphere' ? 'none' : r.ink}
                        stroke={r.ink}
                        strokeWidth={r.kind === 'observed_atmosphere' ? 1 : 0}
                        strokeDasharray={r.dashed ? '2 2' : undefined}
                        opacity={r.kind === 'forecast' ? 0.85 : 1} />
                    );
                  })}
                  <line x1={LW} x2={W - 16} y1={yBase} y2={yBase} stroke='#e5e7eb' strokeWidth={0.5} />
                </g>
              );
            })}
          </svg>
          <p style={{ margin: 0, fontSize: '0.66rem', color: '#374151' }}>
            Solid = forecast (reference 33%, the tercile it was calibrated to).
            Outlined = the fitted network on the <strong style={{ color: KIND_STYLE.observed_atmosphere.ink }}>observed
            atmosphere</strong>, dashed = circulation only; reference is its own
            base rate{netBase != null ? ` (${formatValue(netBase, 'prob')})` : ''}, not the tercile.
            Dots = what was observed. {inSpell.size > 0 && 'Shaded dekads are in the rain spell.'}
          </p>
        </div>
      )}

      {/* ── B. observed atmosphere vs forecast ────────────────────────────── */}
      <div style={{ padding: '8px 10px 10px' }}>
        <p className='eyebrow' style={{ margin: '0 0 4px' }}>
          Observed atmosphere against the forecast
        </p>
        {([['observed_atmosphere', compare.obsLabel, compare.obs],
           ['forecast', compare.fcLabel, compare.fc]] as const).map(([kind, label, v]) => {
          const st = KIND_STYLE[kind as 'forecast' | 'observed_atmosphere'];
          const pct = v == null ? 0 : Math.max(0, Math.min(1, v));
          return (
            <div key={label} style={{ marginBottom: 6 }}>
              <div style={{ fontSize: '0.7rem', color: '#374151' }}>
                {label}: <strong style={{ color: st.ink }}>
                  {v == null ? '—' : formatValue(v, 'prob')}</strong>
              </div>
              <div style={{ position: 'relative', height: 13, background: '#f3f4f6',
                borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ width: `${pct * 100}%`, height: '100%',
                  background: kind === 'forecast' ? st.ink : 'transparent',
                  border: kind === 'forecast' ? 'none' : `1.5px dashed ${st.ink}`,
                  boxSizing: 'border-box' }} />
                {compare.base != null && (
                  <div style={{ position: 'absolute', left: `${compare.base * 100}%`, top: 0,
                    bottom: 0, width: 0, borderLeft: '1.5px dotted #111827' }}
                    title={`base ${formatValue(compare.base, 'prob')}`} />
                )}
              </div>
            </div>
          );
        })}
        <p style={{ margin: 0, fontSize: '0.66rem', color: '#6b7280' }}>
          Dotted line = base rate{compare.base != null ? ` (${formatValue(compare.base, 'prob')})` : ''}.
          The outlined bar is a hindsight explanation, not a forecast; the two are
          not on one colour scale for that reason.
        </p>
      </div>
    </div>
  );
}
