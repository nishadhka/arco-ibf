import { describe, expect, it } from 'vitest';

import { atPath, formatValue, isMarginalised, resolveBase } from './storyline-format';

describe('display-driven value reading', () => {
  it('reads dot paths, and "" means the value itself', () => {
    const v = { sources: { era5: { dmi_degC: -0.5 } }, value: -0.79 };
    expect(atPath(v, 'sources.era5.dmi_degC')).toBe(-0.5);
    expect(atPath(v, '')).toBe(v);
    expect(atPath(v, 'sources.cpc_dmi.dmi_degC')).toBeUndefined();
  });

  it('formats each kind the producer declares', () => {
    expect(formatValue(0.646, 'prob')).toBe('65%');
    expect(formatValue(-0.5, 'degC')).toBe('-0.50 °C');
    expect(formatValue(-0.79, 'sd')).toBe('-0.79 sd');
    expect(formatValue(null, 'prob')).toBe('—');
  });

  it('resolves base from a literal or a path', () => {
    expect(resolveBase({}, { path: 'p', label: 'p', format: 'prob', base: 0.333 })).toBe(0.333);
    expect(resolveBase({ base_rate: 0.155 },
      { path: 'max_p_heavy', label: 'm', format: 'prob', base: 'base_rate' })).toBe(0.155);
    expect(resolveBase({}, { path: 'p', label: 'p', format: 'prob' })).toBeNull();
  });

  it('a per-source value with every source null is marginalised, not zero', () => {
    // som-flood-2023 mr_D1: IFS 0.4deg carried no vertical/convective.
    expect(isMarginalised({ gefs_v12: null, ifs_0p4: null }, { per_source: true })).toBe(true);
    expect(isMarginalised({ gefs_v12: null, ifs_0p4: 0.58 }, { per_source: true })).toBe(false);
    expect(isMarginalised(null)).toBe(true);
    expect(isMarginalised(0)).toBe(false);   // zero is a value, not an absence
  });
});
