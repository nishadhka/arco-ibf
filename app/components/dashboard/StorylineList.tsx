'use client';

import React, { useEffect, useMemo, useState } from 'react';

import {
  ERA5_BADGE, byCountryThenHazard, fetchStorylineIndex, isNeutralVerdict, verdictRank,
} from 'app/lib/storylines';
import type { StorylineIndexEntry } from 'app/types/storylines';
import { usePipelineStore } from 'app/store/providers/pipeline';

/**
 * The 22 events as a plain list — the index for the storylines stage.
 *
 * This replaced a calendar and a choropleth. Both were buildable and neither
 * was usable: a storyline is addressed by EVENT, and a date grid asks the
 * reader to work out which cell holds the event they want before they can open
 * it. A list of twenty-two named things needs no decoding.
 *
 * The timeline below still carries the time structure — period, focus, inits,
 * dekads — which is where that belongs: it answers "when, and for how long",
 * while this answers "which one".
 */
export function StorylineList() {
  const { stage, hazard, selectedEventKey, setHazard, setSelectedEventKey } = usePipelineStore();
  const [events, setEvents] = useState<StorylineIndexEntry[]>([]);

  useEffect(() => {
    if (stage !== 'storylines') return;
    let dead = false;
    fetchStorylineIndex().then((d) => !dead && setEvents(d.events)).catch(() => undefined);
    return () => { dead = true; };
  }, [stage]);

  const groups = useMemo(() => {
    const sorted = events.slice().sort(byCountryThenHazard);
    return (['flood', 'drought'] as const).map(
      (h) => [h, sorted.filter((e) => e.hazard === h)] as const,
    );
  }, [events]);

  if (stage !== 'storylines') return null;

  return (
    <div className='card' style={{ margin: 0 }}>
      <div className='card__header' style={{ paddingBottom: 2 }}>
        <div>
          <p className='eyebrow' style={{ margin: 0 }}>Storylines · {events.length} events</p>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Pick an event</h3>
        </div>
      </div>

      {groups.map(([h, list]) => (
        <div key={h} style={{ padding: '2px 8px 6px' }}>
          <p style={{
            margin: '2px 0 3px', fontSize: '0.64rem', textTransform: 'uppercase',
            letterSpacing: '0.08em', color: '#6b7280',
          }}>{h} · {list.length}</p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {list.map((e) => {
              const sel = selectedEventKey === e.event_id;
              const neutral = isNeutralVerdict(e.verdict);
              const r = verdictRank(e.verdict);
              return (
                <li key={e.event_id}>
                  <button type='button'
                    onClick={() => { setHazard(e.hazard); setSelectedEventKey(e.event_id); }}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
                      padding: '3px 6px', marginBottom: 2, borderRadius: 4,
                      fontFamily: 'inherit', lineHeight: 1.35,
                      background: sel ? '#eef2ff' : 'transparent',
                      border: sel ? '1px solid #1d4ed8' : '1px solid transparent',
                      // Dimmed, not hidden, when the hazard filter is elsewhere:
                      // the other eleven are still the context for these.
                      opacity: hazard === e.hazard ? 1 : 0.55,
                    }}>
                    <span style={{ fontSize: '0.76rem', color: '#111827', fontWeight: sel ? 700 : 400 }}>
                      {e.label}
                    </span>
                    <br />
                    <span style={{ fontSize: '0.64rem' }}>
                      {/* The verdict as a word, never only a colour — and never
                          a hazard colour where the producer said no judgement
                          is warranted. */}
                      <span style={{
                        color: neutral ? '#6b7280' : '#111827',
                        fontStyle: neutral ? 'italic' : 'normal',
                      }}>{e.verdict}</span>
                      {r != null && <span style={{ color: '#6b7280' }}> · {r}/5</span>}
                      <span style={{ color: '#6b7280' }}> · {ERA5_BADGE[e.era5_check]}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
