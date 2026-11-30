'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  ERA5_BADGE, byCountryThenHazard, fetchStorylineIndex, isNeutralVerdict, isOperational,
  verdictRank,
} from 'app/lib/storylines';
import type { StorylineIndexEntry } from 'app/types/storylines';
import { usePipelineStore } from 'app/store/providers/pipeline';

/**
 * The events as a list — the index for the storylines stage, **one hazard at a
 * time**, in three columns.
 *
 * This replaced a calendar and a choropleth. Both were buildable and neither
 * was usable: a storyline is addressed by EVENT, and a date grid asks the
 * reader to work out which cell holds the event they want before they can open
 * it. A list of named things needs no decoding.
 *
 * It showed all 22, with the other hazard's eleven **dimmed** on the grounds
 * that they were context. They were not: dimmed text that is still clickable
 * reads as disabled, so half the list looked broken, and it made the list long
 * enough to scroll in a pane that does not need to. The hazard toggle is three
 * centimetres away. Eleven in three columns is four rows and no scroll.
 *
 * The timeline below still carries the time structure — period, focus, inits,
 * dekads — which is where that belongs: it answers "when, and for how long",
 * while this answers "which one".
 */
export function StorylineList() {
  const { stage, hazard, selectedEventKey, setSelectedEventKey } = usePipelineStore();
  const [events, setEvents] = useState<StorylineIndexEntry[]>([]);

  useEffect(() => {
    if (stage !== 'storylines') return;
    let dead = false;
    fetchStorylineIndex().then((d) => !dead && setEvents(d.events)).catch(() => undefined);
    return () => { dead = true; };
  }, [stage]);

  // Eleven of each today. Filtered and counted from the data, not asserted,
  // because the producer adds events and the count is not ours to fix.
  const shown = useMemo(
    () => events.filter((e) => e.hazard === hazard).sort(byCountryThenHazard),
    [events, hazard],
  );
  const nOp = useMemo(() => shown.filter(isOperational).length, [shown]);

  /**
   * Keep the selected event in view.
   *
   * The list scrolls inside its own column now, so a selection made on the
   * TIMELINE can land on a row the reader cannot see — and then the list and
   * the storyline disagree about what is selected as far as they can tell.
   * `block: 'nearest'` scrolls the minimum needed and does nothing when the
   * row is already visible, so it cannot yank the page on every click.
   */
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!selectedEventKey) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-event-id="${CSS.escape(selectedEventKey)}"]`,
    );
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedEventKey]);

  if (stage !== 'storylines') return null;

  return (
    <div className='card'>
      <div className='card__header' style={{ paddingBottom: 2, alignItems: 'flex-start' }}>
        <div>
          <p className='eyebrow' style={{ margin: 0 }}>
            Storylines · {shown.length} {hazard} of {events.length}
            {nOp > 0 && ` · ${nOp} operational`}
          </p>
          <h3 style={{ margin: 0, fontSize: '0.95rem' }}>Pick a {hazard} event</h3>
        </div>
      </div>

      {/* Three columns, filling row by row, so eleven events are four rows.
          A class rather than an inline style because the narrow-pane fallback
          to one column is a media query, and those cannot be inlined — see
          `.story-list` in _ui-dashboard.scss. */}
      <ul className='story-list' ref={listRef}>
        {shown.map((e) => {
          const sel = selectedEventKey === e.event_id;
          const neutral = isNeutralVerdict(e.verdict);
          const r = verdictRank(e.verdict);
          const op = isOperational(e);
          return (
            <li key={e.event_id} style={{ minWidth: 0 }}>
              <button type='button'
                onClick={() => setSelectedEventKey(e.event_id)}
                aria-pressed={sel}
                data-event-id={e.event_id}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
                  padding: '3px 6px', borderRadius: 4,
                  fontFamily: 'inherit', lineHeight: 1.35,
                  background: sel ? '#eef2ff' : 'transparent',
                  border: sel ? '1px solid #1d4ed8' : '1px solid transparent',
                }}>
                <span style={{ fontSize: '0.76rem', color: '#111827', fontWeight: sel ? 700 : 400 }}>
                  {e.label}
                  {/* The operational track, named rather than only outlined:
                      the timeline can show it as an outline because it has a
                      legend, a list row has neither. */}
                  {op && (
                    <span className='sl-badge sl-badge--op' title='Built from the forecasts as issued, not reconstructed after the fact'>
                      operational
                    </span>
                  )}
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
  );
}
