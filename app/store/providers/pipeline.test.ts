import { describe, expect, it } from 'vitest';

import { STAGE_ALIASES, VALID_STAGES, buildUrl, parseUrlState } from './pipeline';

/**
 * The URL is the only place dashboard selection persists — there is no local
 * storage and no server session. So "survives a reload" means exactly: the
 * write half puts it in the query string, and the read half accepts it back.
 */
describe('stage round-trip through the URL', () => {
  it('accepts all three stages', () => {
    expect(VALID_STAGES).toEqual(['risk-knowledge', 'risk-monitoring', 'storylines']);
  });

  it('writes ?event= for a selected storyline, so a reload restores it', () => {
    const u = buildUrl('flood', 'storylines', null, 'som-flood-2023', null, null);
    const p = new URLSearchParams(u.split('?')[1] ?? u);
    expect(p.get('stage')).toBe('storylines');
    expect(p.get('event')).toBe('som-flood-2023');
    // The parse side only accepts a stage in VALID_STAGES, so a URL naming a
    // stage it rejects would drop the event with it.
    expect(VALID_STAGES).toContain(p.get('stage') as never);
  });

  it('still writes ?event= at risk-knowledge', () => {
    const p = new URLSearchParams(
      buildUrl('drought', 'risk-knowledge', '2021-10', 'dr-2021-10-KEN', null, null).split('?')[1],
    );
    expect(p.get('event')).toBe('dr-2021-10-KEN');
  });

  it('does NOT write ?event= at risk-monitoring, where it is derived not chosen', () => {
    const p = new URLSearchParams(
      buildUrl('flood', 'risk-monitoring', '2026-11-18', 'derived-key', 'D1', null).split('?')[1],
    );
    expect(p.get('event')).toBeNull();
    expect(p.get('window')).toBe('D1');
  });

  it('retired risk-decisions links still resolve rather than falling back silently', () => {
    expect(STAGE_ALIASES['risk-decisions']).toBe('risk-knowledge');
  });
});

/**
 * The full round-trip: write, then read back.
 *
 * The earlier version of this file tested `buildUrl` only, and passed while a
 * real bug sat in the read half — `?event=` was honoured at risk-knowledge
 * alone, so every shared storyline link opened the stage with nothing
 * selected and no event panel. Testing one direction of a round-trip proves
 * nothing about the round-trip.
 */
const sp = (url: string) => new URLSearchParams(url.includes('?') ? url.split('?')[1] : url);

describe('URL round-trip: write then read', () => {
  it('a selected storyline survives a reload', () => {
    const back = parseUrlState(sp(buildUrl('flood', 'storylines', null, 'som-flood-2023', null, null)));
    expect(back.stage).toBe('storylines');
    expect(back.selectedEventKey).toBe('som-flood-2023');
    expect(back.hazard).toBe('flood');
  });

  it('a selected EM-DAT event survives a reload', () => {
    const back = parseUrlState(sp(buildUrl('drought', 'risk-knowledge', '2021-10', '2021-0456-KEN', null, null)));
    expect(back.stage).toBe('risk-knowledge');
    expect(back.selectedEventKey).toBe('2021-0456-KEN');
    expect(back.selectedMonth).toBe('2021-10');
  });

  it('risk-monitoring does not resurrect an event key from the URL', () => {
    // Neither written nor read there: the key is derived from the date, so a
    // stale ?event= must not pin an event the date does not imply.
    const back = parseUrlState(sp('?hazard=flood&stage=risk-monitoring&date=2026-11-18&event=stale-key&window=D1'));
    expect(back.selectedEventKey).toBeUndefined();
    expect(back.selectedWindow).toBe('D1');
  });

  it('a retired risk-decisions link opens risk-knowledge and keeps its event', () => {
    const back = parseUrlState(sp('?hazard=flood&stage=risk-decisions&event=2019-0123-UGA'));
    expect(back.stage).toBe('risk-knowledge');
    expect(back.selectedEventKey).toBe('2019-0123-UGA');
  });

  it('every stage round-trips its own name', () => {
    for (const st of VALID_STAGES) {
      expect(parseUrlState(sp(buildUrl('flood', st, null, null, null, null))).stage).toBe(st);
    }
  });

  it('an unknown stage is ignored rather than applied', () => {
    expect(parseUrlState(sp('?stage=not-a-stage')).stage).toBeUndefined();
    expect(Object.keys(STAGE_ALIASES)).toContain('risk-decisions');
  });
});
