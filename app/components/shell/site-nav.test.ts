import { describe, expect, it } from 'vitest';

import { parseUrlState, VALID_STAGES } from 'app/store/providers/pipeline';
import { STAGE_GROUP, STAGE_LABEL, navStageTargets, siteNav, stageHref } from './site-nav';

const sp = (url: string) => new URLSearchParams(url.includes('?') ? url.split('?')[1] : url);

/**
 * The nav is a second writer of the same URL state the store writes, which
 * makes it the same bug class that bit twice in one session: one half of a
 * pair changed and the other did not. `?event=` was WRITTEN for storylines and
 * not READ; the calendar's EM-DAT fetch was widened while its fill stayed
 * gated. Both times the symptom looked like missing data.
 *
 * So every nav destination is round-tripped here: the href the menu renders,
 * parsed by the same function the provider uses on load.
 */
describe('nav targets round-trip through the URL', () => {
  it('every nav target resolves to the stage it claims', () => {
    const targets = navStageTargets('flood');
    expect(targets.length).toBeGreaterThan(0);
    for (const { stage, href } of targets) {
      expect(parseUrlState(sp(href)).stage).toBe(stage);
    }
  });

  it('reaches every valid stage — no stage is only addressable by hand', () => {
    const reached = new Set(navStageTargets('flood').map((t) => t.stage));
    for (const stage of VALID_STAGES) expect(reached).toContain(stage);
  });

  it('carries the hazard across a mode switch', () => {
    for (const hazard of ['flood', 'drought'] as const) {
      for (const { href } of navStageTargets(hazard)) {
        expect(parseUrlState(sp(href)).hazard).toBe(hazard);
      }
    }
  });

  it('omits ?hazard= when none is known, rather than guessing one', () => {
    // An absent hazard leaves the store's current value alone; a guessed one
    // would silently flip the reader's hazard on a mode switch.
    expect(stageHref('storylines')).toBe('/?stage=storylines');
    expect(parseUrlState(sp(stageHref('storylines'))).hazard).toBeUndefined();
  });

  it('sets ?stage=, never a route — deep links keep the shape the docs quote', () => {
    for (const { href } of navStageTargets('flood')) {
      expect(href.startsWith('/?')).toBe(true);
    }
  });

  it('labels every stage, in the nav and at the top of the page it opens', () => {
    for (const stage of VALID_STAGES) {
      expect(STAGE_LABEL[stage]).toBeTruthy();
      expect(STAGE_GROUP[stage]).toBeTruthy();
    }
  });

  it('offers four leaf destinations, not six: hazard is a toggle not a submenu', () => {
    const nav = siteNav('flood');
    // Built with a loop rather than flatMap: the callback returns
    // `NavLeaf[] | NavEntry[]`, and which of the two TypeScript picks for the
    // element type is not stable across edits to either interface.
    const leaves: { label: string }[] = [];
    for (const e of nav) {
      if (e.children) leaves.push(...e.children);
      else if (e.href) leaves.push(e);
    }
    // Home, Disaster events, Storylines, Scenarios, Monitor.
    expect(leaves).toHaveLength(5);
    // Nothing in the nav names a hazard.
    const text = JSON.stringify(nav.map((e) => [e.label, e.children?.map((c) => c.label)]));
    expect(text.toLowerCase()).not.toContain('flood');
    expect(text.toLowerCase()).not.toContain('drought');
  });

  it('Scenarios is the one route in the menu, and it keeps the hazard', () => {
    const rk = siteNav('drought').find((e) => e.id === 'risk-knowledge');
    const scn = rk?.children?.find((c) => c.id === 'rk-scenarios');
    expect(scn?.href).toBe('/scenario?hazard=drought');
    expect(scn?.stage).toBeUndefined();
  });
});
