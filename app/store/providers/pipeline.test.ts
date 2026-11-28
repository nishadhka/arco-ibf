import { describe, expect, it } from 'vitest';

import { STAGE_ALIASES, VALID_STAGES, buildUrl } from './pipeline';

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
