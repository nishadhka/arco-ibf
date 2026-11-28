'use client';

import { useEffect, useState } from 'react';

import { fetchStorylineIndex } from 'app/lib/storylines';

/**
 * The selected storyline's focus span, at the calendar's granularity.
 *
 * `dates.focus` is the wettest 15-day spell for a flood and the failed season
 * for a drought, so the two need different precision: a flood's spell is
 * meaningless truncated to a month, and a drought's season gains nothing from
 * days. The calendar's `windowStart`/`windowEnd` take whichever matches its
 * own mode, which is why this returns both and the caller picks.
 *
 * One request, shared with the timeline by the browser cache — the index is
 * 30 KB and already fetched for this stage.
 */
export function useStorylineFocus(eventKey?: string | null, mode?: 'monthly' | 'daily') {
  const [span, setSpan] = useState<{ start: string; end: string } | null>(null);

  useEffect(() => {
    if (!eventKey) { setSpan(null); return; }
    let dead = false;
    fetchStorylineIndex()
      .then((d) => {
        if (dead) return;
        const e = d.events.find((x) => x.event_id === eventKey);
        if (!e) { setSpan(null); return; }
        const { start, end } = e.dates.focus;
        setSpan(mode === 'daily'
          ? { start, end }
          // Monthly cells are keyed YYYY-MM, and the comparison is
          // lexicographic, so the span must be truncated rather than padded.
          : { start: start.slice(0, 7), end: end.slice(0, 7) });
      })
      .catch(() => !dead && setSpan(null));
    return () => { dead = true; };
  }, [eventKey, mode]);

  return span;
}
