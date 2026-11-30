import { describe, expect, it } from 'vitest';

import { isOperational } from './storylines';

/**
 * `track` arrived on 2026-11-29 with the first operational storyline
 * (`ken-flood-2026`). Every index published before that has no such field, and
 * the API reads a GCS mirror that can lag source.coop — so "absent" is a state
 * that really happens, not a theoretical one.
 *
 * Absent means historical. A `track !== 'historical'` test would have called
 * every event in an older index operational, which is the worst available
 * failure: it would mark 22 reconstructions as forecasts issued at the time.
 */
describe('which corpus an event belongs to', () => {
  it('reads the operational track', () => {
    expect(isOperational({ track: 'operational' })).toBe(true);
  });

  it('reads the historical track', () => {
    expect(isOperational({ track: 'historical' })).toBe(false);
  });

  it('treats an absent track as historical, not as operational', () => {
    expect(isOperational({})).toBe(false);
    expect(isOperational({ track: undefined })).toBe(false);
  });

  it('treats an unknown track as historical rather than guessing', () => {
    // A value the producer adds later must not silently read as "operational".
    expect(isOperational({ track: 'reforecast' })).toBe(false);
  });
});
