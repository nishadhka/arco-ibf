'use client';

import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';

import { DagModal } from './DagModal';
import { StorylineDag } from './StorylineDag';
import { StorylineDekadCalendar } from './StorylineDekadCalendar';
import { StorylineEvidence } from './StorylineEvidence';
import { StorylineMap } from './StorylineMap';
import {
  ERA5_BADGE,
  fetchStorylineDag,
  fetchStorylineEventNarrative,
  fetchStorylineFacts,
  fetchStorylineIndex,
  fetchStorylineNarrative,
  isNeutralVerdict,
  isOperational,
  verdictRank,
} from 'app/lib/storylines';
import type {
  EvidenceKind,
  StorylineDagResponse,
  StorylineIndexEntry,
} from 'app/types/storylines';
import { scenarioForStoryline } from 'app/lib/storyline-scenario-link';
import { usePipelineStore } from 'app/store/providers/pipeline';

/**
 * One storyline event: its narrative beside its evidence graph.
 *
 * Two rules from the handover govern the whole panel, and both are about not
 * flattening different kinds of claim into one picture:
 *
 *  1. **The verdict is the headline.** It is a judgement about what the
 *     evidence supports, and it leads — above any probability.
 *  2. **A forecast and a hindcast of the observed atmosphere never share a
 *     scale.** `observed_atmosphere` values are explanations computed after
 *     the fact; presenting them in the same style as a forecast claims
 *     foreknowledge the model did not have. So window chips are grouped by
 *     `window_kind` and each kind is styled distinctly.
 */

const KIND_LABEL: Record<EvidenceKind, string> = {
  forecast: 'Forecast',
  observed_atmosphere: 'Observed atmosphere (hindsight)',
  observation: 'Observation',
  mixed: 'Dekads (forecast + observed)',
  summary: 'Summary',
};

// Ordered so the reader meets them in the order they may be trusted as
// foreknowledge: what was forecast, then what the atmosphere actually did,
// then what was observed on the ground.
const KIND_ORDER: EvidenceKind[] = ['forecast', 'observed_atmosphere', 'mixed', 'observation'];

// The verdict's rank, as a 10px swatch beside the words.
//
// This used to flood the whole card header as a solid bar. Two problems with
// that, and the second is the one that mattered: it is decoration — the
// verdict is already stated in words a line below, so the bar carried no
// information the reader did not have — and on a flood event the blue bar read
// as "this card is the flood colour", which is a hazard claim the colour was
// never making. Charts, maps, legends and probabilities keep their colour;
// a title bar is not one of those.
const VERDICT_SWATCH = ['#f3f4f6', '#deebf7', '#9ecae1', '#4292c6', '#1f6fb4'];

function verdictSwatch(verdict: string): string {
  if (isNeutralVerdict(verdict)) return '#9ca3af';
  const r = verdictRank(verdict);
  return r === null ? '#9ca3af' : VERDICT_SWATCH[r - 1];
}

/** "2023-10-01" + "2023-12-31" → "Oct–Dec 2023"; same month → "Oct 2023". */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
             'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function spanLabel(from?: string, to?: string): string {
  if (!from) return '';
  const fy = from.slice(0, 4), fm = MON[+from.slice(5, 7) - 1];
  if (!to) return `${fm} ${fy}`;
  const ty = to.slice(0, 4), tm = MON[+to.slice(5, 7) - 1];
  if (fy === ty) return fm === tm ? `${fm} ${fy}` : `${fm}–${tm} ${fy}`;
  return `${fm} ${fy} – ${tm} ${ty}`;
}

export function StorylineEventPanel() {
  const { stage, selectedEventKey } = usePipelineStore();
  const [entry, setEntry] = useState<StorylineIndexEntry | null>(null);
  const [dag, setDag] = useState<StorylineDagResponse | null>(null);
  const [md, setMd] = useState<string>('');
  const [win, setWin] = useState<string | null>(null);
  const [basin, setBasin] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [facts, setFacts] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const on = stage === 'storylines' && !!selectedEventKey;
  const companion = selectedEventKey ? scenarioForStoryline(selectedEventKey) : null;

  useEffect(() => {
    if (!on || !selectedEventKey) return;
    let dead = false;
    setErr(null);
    setDag(null);
    setMd('');
    setWin(null);
    setBasin(null);
    setFacts(null);
    // Facts carry the numbers the narrative cites, and the drought comparison
    // reads its dekadal hit count from them. Tolerated as a failure: it is one
    // bar of one view, not the page.
    fetchStorylineFacts(selectedEventKey)
      .then((f) => !dead && setFacts(f))
      .catch(() => undefined);
    Promise.all([
      fetchStorylineIndex(),
      fetchStorylineDag(selectedEventKey),
      fetchStorylineEventNarrative(selectedEventKey),
    ])
      .then(([idx, d, n]) => {
        if (dead) return;
        setEntry(idx.events.find((e) => e.event_id === selectedEventKey) ?? null);
        setDag(d);
        setMd(n.markdown);
        setWin(d.windows[0] ?? null);
        setBasin(Object.keys(d.basins)[0] ?? null);
      })
      .catch((e) => !dead && setErr(String(e)));
    return () => {
      dead = true;
    };
  }, [on, selectedEventKey]);

  /** Windows grouped by kind, in KIND_ORDER. */
  const groups = useMemo(() => {
    if (!dag) return [] as Array<[EvidenceKind, string[]]>;
    const by = new Map<EvidenceKind, string[]>();
    for (const w of dag.windows) {
      const k = (dag.schema.window_kind?.[w] ?? 'forecast') as EvidenceKind;
      by.set(k, [...(by.get(k) ?? []), w]);
    }
    return KIND_ORDER.filter((k) => by.has(k)).map(
      (k) => [k, by.get(k) as string[]] as [EvidenceKind, string[]],
    );
  }, [dag]);

  if (!on) return null;

  const when = entry
    ? spanLabel(entry.dates.period?.start, entry.dates.period?.end)
    : '';

  return (
    <div className='card sl-story'>
      {/* Neutral surface and a hairline rule, not a coloured bar. */}
      <div className='card__header sl-story__head'>
        <div style={{ minWidth: 0 }}>
          {/* Hazard as a small badge rather than as the colour of the card —
              it is an identity, and a label says it without claiming the
              surface. The event id stays, small and mono: it is the `?event=`
              key, so it is what someone pastes into a link or an issue. */}
          <p className='eyebrow' style={{ margin: 0, display: 'flex', gap: 6,
            alignItems: 'center', flexWrap: 'wrap' }}>
            {entry && <span className='sl-badge'>{entry.hazard}</span>}
            {/* Operational events are built from the forecasts that were
                actually issued, not reconstructed after the fact. The reader
                has to know which they are looking at before reading a lead
                time as foreknowledge. */}
            {entry && isOperational(entry) && (
              <span className='sl-badge' title='Built from the forecasts as issued, not reconstructed after the fact'>
                operational
              </span>
            )}
            {when && <span>{when}</span>}
            <code style={{ fontSize: '0.68rem', textTransform: 'none', letterSpacing: 0 }}>
              {selectedEventKey}
            </code>
          </p>
          <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.05rem', fontWeight: 600 }}>
            {entry?.label ?? selectedEventKey}
          </h3>
          {entry && (
            <>
              {/* The verdict leads. It is the headline claim, and a probability
                  read without it is a number without a warrant. The swatch
                  repeats the timeline's ramp step so the two agree; the words
                  carry it, so the colour is never alone. */}
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: '#111827',
                display: 'flex', alignItems: 'center', gap: 6 }}>
                <span aria-hidden='true' style={{ width: 10, height: 10, borderRadius: 2,
                  background: verdictSwatch(entry.verdict), border: '1px solid #d4d4d8' }} />
                <strong>Verdict: {entry.verdict}</strong>
              </p>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: '#374151' }}>
                {entry.reading} · {ERA5_BADGE[entry.era5_check]}
              </p>
            </>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {/* The authored scenario for this event, where one exists — 11 of the
              22. Storylines and scenarios stay separate artefacts; this offers
              the companion and says nothing when there is none, rather than
              implying every event has a lesson. */}
          {companion && (
            <Link className='usa-button usa-button--small'
              href={`/scenario/${companion.scenarioId}`}
              title={`Authored teaching scenario: ${companion.scenarioTitle}`}>
              Run as scenario →
            </Link>
          )}
          <button type='button' className='usa-button usa-button--outline usa-button--small'
            onClick={() => {
              if (!entry) return;
              fetchStorylineNarrative(entry.hazard)
                .then((n) => setDrawer(n.markdown))
                .catch((e) => setErr(String(e)));
            }}>
            cross-event sections and ledger
          </button>
        </div>
        {err && <span className='usa-tag usa-tag--error'>load failed</span>}
      </div>

      {/* Window chips, grouped by kind. One flat row would invite reading a
          seasonal forecast, a hindcast and a dekad as one progression. */}
      {groups.length > 0 && (
        <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {groups.map(([kind, ws]) => (
            <div key={kind} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{
                fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.08em',
                color: kind === 'observed_atmosphere' ? '#0d9488' : '#6b7280',
                minWidth: 148,
              }}>{KIND_LABEL[kind]}</span>
              {ws.map((w) => (
                <button key={w} type='button'
                  onClick={() => setWin(w)}
                  className={`chip ${win === w ? 'chip--active' : ''}`}
                  style={kind === 'observed_atmosphere'
                    ? { borderStyle: 'dashed', borderColor: '#0d9488' }
                    : undefined}
                  title={kind === 'observed_atmosphere'
                    ? 'Computed after the event from the observed atmosphere — an explanation, not a forecast'
                    : undefined}>
                  {w.replace(/^dekad_/, '').replace(/^month_/, '')}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* The network. CrmaMrDag walks schema.nodes/edges, so it renders this
          payload unchanged — which is why keeping horizontal columns mattered.
          The per-node value bodies for the storyline-only keys (enso, iod,
          regime, river_flow, …) are still to come; until then those boxes show
          their unit. */}
      {dag && win && basin && (
        <>
          {/* The analysed timesteps on a date axis. Above the basin selector
              because "when" precedes "where" when reading an event. */}
          <StorylineDekadCalendar dag={dag} entry={entry} window={win} onPick={setWin} />

          {/* Basins, when the event has more than one. Showing only the first
              was a shortcut; an event spans 2-5 basins and which one you are
              looking at changes every number in the graph. */}
          {Object.keys(dag.basins).length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
              padding: '2px 10px 6px' }}>
              <span style={{ fontSize: '0.64rem', textTransform: 'uppercase',
                letterSpacing: '0.08em', color: '#6b7280', minWidth: 148 }}>
                Basin ({Object.keys(dag.basins).length})
              </span>
              {Object.keys(dag.basins).map((b) => (
                <button key={b} type='button' onClick={() => setBasin(b)}
                  className={`chip ${basin === b ? 'chip--active' : ''}`}
                  title={b}>{b.replace(/^hybas_/, '')}</button>
              ))}
            </div>
          )}
          {/* Graph and map side by side: the map answers "where", the graph
              "why", and reading one without the other is how a basin maximum
              gets taken for a location. */}
          <div style={{ display: 'grid', gap: 8, padding: '0 6px',
            gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)' }}>
            <StorylineDag dag={dag} window={win} basinId={basin} />
            <StorylineMap dag={dag} window={win} selectedBasin={basin} onPick={setBasin} />
          </div>
          <p style={{ padding: '0 10px 6px', fontSize: '0.7rem', color: '#374151' }}>
            Fields come from <code>schema.display</code>; a value&apos;s kind is{' '}
            <code>field.kind ?? node_kind[node] ?? window_kind[window]</code>.{' '}
            <strong style={{ color: '#0d9488' }}>Observed-atmosphere</strong> values are
            explanations in hindsight, never forecasts, and never share a scale with one.
          </p>
        </>
      )}

      {/* The two evidence views: the dekad strip, and the observed atmosphere
          against the forecast. Below the graph because they answer a different
          question — not "what did the network believe" but "was it right, and
          was it right for the right reason". */}
      {dag && <StorylineEvidence dag={dag} facts={facts} />}

      {/* Storylines table */}
      {dag?.storylines?.length ? (
        <div style={{ padding: '0 10px 10px' }}>
          <p className='eyebrow' style={{ margin: '0 0 3px' }}>
            {dag.storylines.length} storylines
            {dag.storyline_flags?.length
              ? ` · ${dag.storyline_flags.join(', ')}`
              : ''}
          </p>
          <table className='usa-table usa-table--borderless' style={{ fontSize: '0.74rem', margin: 0 }}>
            <thead><tr><th>id</th><th>kind</th><th>source</th><th>member</th><th>metric</th></tr></thead>
            <tbody>
              {dag.storylines.map((s, i) => (
                <tr key={String(s.id ?? i)}>
                  <td><code>{String(s.id ?? '—')}</code></td>
                  <td>{String(s.kind ?? '—')}</td>
                  <td>{String(s.source ?? '—')}</td>
                  <td>{s.member == null ? '—' : String(s.member)}</td>
                  <td>{s.metric == null ? '—' : String(s.metric)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <DagModal open={!!drawer} onClose={() => setDrawer(null)}
        title={`${entry?.hazard ?? ''} — cross-event sections and epistemic ledger`}>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.74rem', padding: '0.5rem',
          maxWidth: 820, color: '#111827' }}>{drawer}</pre>
      </DagModal>

      {md && (
        <details style={{ padding: '0 10px 10px' }} open>
          <summary style={{ cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700 }}>
            Narrative
          </summary>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.74rem', color: '#111827',
            maxHeight: 420, overflow: 'auto', margin: '4px 0 0' }}>{md}</pre>
        </details>
      )}
    </div>
  );
}
