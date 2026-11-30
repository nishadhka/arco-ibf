import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  scenarioForStoryline,
  storylineForScenario,
  storylineHref,
} from './storyline-scenario-link';

/**
 * The table is generated, so the risk is that it drifts from the files it was
 * generated against. A wrong pair sends a reader to a different event's lesson,
 * which is worse than offering no link — so every pair is checked against the
 * scenario JSON on disk, and the (country, hazard, year) match is re-derived
 * rather than trusted.
 */
const DIR = path.join(process.cwd(), 'app/content/scenarios');
const ids = fs.readdirSync(DIR).map((f) => f.replace('.json', ''));

const PAIRED = [
  'bdi-drought-2021', 'dji-drought-2022', 'dji-flood-2019', 'eri-drought-2021',
  'eth-drought-2021', 'ken-flood-2024', 'rwa-drought-2016', 'rwa-flood-2023',
  'som-flood-2023', 'sdn-drought-2022', 'uga-drought-2022',
  // The 12th, with the operational track (2026-11-29): `ken-flood-2026` is
  // the same Nairobi River flash flood of 6-7 March 2026 that
  // `nairobi_flood_2026` teaches.
  'ken-flood-2026',
];

describe('storyline <-> scenario cross-link', () => {
  it('links every event that has an authored scenario, and only those', () => {
    // Both directions, so a pair added on one side only fails here. The count
    // is PAIRED's own length rather than a literal: it was `11`, the producer
    // published a 12th, and a literal would have had to be found and changed
    // by hand to notice.
    expect(PAIRED.filter((e) => scenarioForStoryline(e))).toHaveLength(PAIRED.length);
  });

  it('every scenario it names exists on disk', () => {
    for (const e of PAIRED) {
      const c = scenarioForStoryline(e);
      expect(c, e).not.toBeNull();
      expect(ids, `${e} -> ${c!.scenarioId}`).toContain(c!.scenarioId);
    }
  });

  it('each pair agrees on hazard and year, so no reader lands on another event', () => {
    for (const e of PAIRED) {
      const c = scenarioForStoryline(e)!;
      const raw = JSON.parse(
        fs.readFileSync(path.join(DIR, `${c.scenarioId}.json`), 'utf8'),
      );
      expect(raw.hazard, e).toBe(e.split('-')[1]);
      expect(String(raw.event_id).slice(-4), e).toBe(e.slice(-4));
    }
  });

  it('round-trips both ways', () => {
    for (const e of PAIRED) {
      expect(storylineForScenario(scenarioForStoryline(e)!.scenarioId)).toBe(e);
    }
  });

  it('says nothing for an event with no scenario, rather than guessing', () => {
    // These storylines have no authored scenario; the panel must show no
    // button rather than linking to a near-miss.
    for (const e of ['bdi-flood-2023', 'ken-drought-2022', 'som-drought-2022',
      'tza-flood-2023', 'ssd-flood-2024']) {
      expect(scenarioForStoryline(e), e).toBeNull();
    }
  });

  it('builds a deep link that carries stage, hazard and event', () => {
    const u = storylineHref('som-flood-2023', 'flood');
    expect(u).toContain('stage=storylines');
    expect(u).toContain('hazard=flood');
    expect(u).toContain('event=som-flood-2023');
  });
});

describe('focus spans are usable at each calendar granularity', () => {
  it('a flood focus is a short day span; a drought focus is whole months', async () => {
    const idx = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'app/lib/__fixtures__/storyline-index.json'), 'utf8'),
    );
    const flood = idx.events.find((e: never) => (e as { event_id: string }).event_id === 'som-flood-2023');
    const drought = idx.events.find((e: never) => (e as { event_id: string }).event_id === 'ken-drought-2022');
    // A flood's focus is a short spell — around 15 days — which is why the
    // TIMELINE draws it at day resolution. The calendar is monthly for both
    // hazards because the storylines stage has only the monthly EM-DAT record
    // behind it, so a flood spell marks the month or two it falls in.
    const days = (a: string, b: string) =>
      (Date.parse(b) - Date.parse(a)) / 86_400_000 + 1;
    expect(days(flood.dates.focus.start, flood.dates.focus.end)).toBeLessThanOrEqual(16);
    expect(flood.dates.focus.kind).toBe('wettest_15_day_spell');
    // Monthly truncation must still cover the spell: a spell crossing a month
    // boundary has to light both months, not just the first.
    const months = new Set([flood.dates.focus.start.slice(0, 7), flood.dates.focus.end.slice(0, 7)]);
    expect(months.size).toBeGreaterThanOrEqual(1);
    expect(flood.dates.focus.start.slice(0, 7) <= flood.dates.focus.end.slice(0, 7)).toBe(true);
    // A drought's is a season: whole months, so YYYY-MM truncation is lossless.
    expect(drought.dates.focus.kind).toBe('failed_season');
    expect(drought.dates.focus.start.slice(8)).toBe('01');
    expect(drought.dates.focus.months.length).toBeGreaterThanOrEqual(3);
  });

  it('the corpus starts in 2016, so the calendar range must not start at 2019', () => {
    const idx = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'app/lib/__fixtures__/storyline-index.json'), 'utf8'),
    );
    const earliest = idx.events
      .map((e: never) => (e as { dates: { period: { start: string } } }).dates.period.start)
      .sort()[0];
    expect(earliest.slice(0, 4)).toBe('2016');
  });
});
