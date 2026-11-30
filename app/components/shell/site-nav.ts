import type { DisasterType } from 'app/types/emdat';
import type { PipelineStage } from 'app/types/pipeline';

/**
 * The site nav, as data.
 *
 * Mode (what am I looking at) lives here; hazard (which of the two) does not —
 * it is a toggle that applies to whatever is open. Nesting flood/drought under
 * each item would put the same two choices in the menu three times, make
 * switching hazard a menu round-trip where today it is one click, and lose
 * your place while doing it.
 *
 * Every mode is a `?stage=`, never a route. That is not an implementation
 * detail: `?stage=`/`?hazard=`/`?date=`/`?month=`/`?event=`/`?window=`/
 * `?boundary=` are quoted verbatim in 24 places across 9 docs, and
 * `CRMA_LLM_ACCESS.md` tells agents to fetch them literally because several
 * will not assemble a URL themselves. The nav *sets* those parameters; it does
 * not replace them. `PipelineStage` is untouched.
 */

/** What each stage is called in the nav and at the top of the page it opens.
 *  One map, so the menu item and the page title cannot drift apart. */
export const STAGE_LABEL: Record<PipelineStage, string> = {
  'risk-knowledge': 'Disaster events',
  storylines: 'Storylines',
  'risk-monitoring': 'Monitor',
};

/**
 * The page heading, where it differs from the nav label.
 *
 * A nav item has to be short enough to sit in a bar; a page heading should say
 * what the page is. "Storylines" alone is ambiguous on this site — the curated
 * EM-DAT narratives at risk-knowledge are also called storylines — and the
 * heading is where there is room to disambiguate. Falls back to `STAGE_LABEL`,
 * so a stage not listed here cannot end up headingless.
 */
const STAGE_HEADING: Partial<Record<PipelineStage, string>> = {
  storylines: 'Event-Based Climate Storylines',
};

export function stageHeading(stage: PipelineStage): string {
  return STAGE_HEADING[stage] ?? STAGE_LABEL[stage];
}

/** The group a stage sits under, shown above the title as an eyebrow. */
export const STAGE_GROUP: Record<PipelineStage, string> = {
  'risk-knowledge': 'Risk Knowledge',
  storylines: 'Risk Knowledge',
  'risk-monitoring': 'Monitoring',
};

/**
 * The dashboard address for a stage. `hazard` is carried when known so that
 * switching mode keeps the hazard you were reading; omitted when it is not,
 * because an absent `?hazard=` leaves the store's current value alone, where a
 * guessed one would silently flip it.
 */
export function stageHref(stage: PipelineStage, hazard?: DisasterType | null): string {
  const params = new URLSearchParams();
  if (hazard) params.set('hazard', hazard);
  params.set('stage', stage);
  return `/?${params.toString()}`;
}

export interface NavLeaf {
  id: string;
  label: string;
  href: string;
  /** Set when the item selects a dashboard stage; absent for real routes. */
  stage?: PipelineStage;
  /** Set when the item is a route, for active-state matching. */
  path?: string;
  hint?: string;
}

export interface NavEntry {
  id: string;
  label: string;
  href?: string;
  /** Set when the entry itself selects a stage (Monitor), rather than opening a menu. */
  stage?: PipelineStage;
  path?: string;
  children?: NavLeaf[];
}

/** Four leaf destinations plus Home. About and Partners are prose disclosures,
 *  not destinations, so they are rendered by TopBar rather than listed here. */
export function siteNav(hazard?: DisasterType | null): NavEntry[] {
  const hz = hazard ?? null;
  return [
    { id: 'home', label: 'Home', href: '/', path: '/' },
    {
      id: 'risk-knowledge',
      label: 'Risk Knowledge',
      children: [
        {
          id: 'rk-events',
          label: STAGE_LABEL['risk-knowledge'],
          href: stageHref('risk-knowledge', hz),
          stage: 'risk-knowledge',
          hint: 'EM-DAT records, 1990–2025',
        },
        {
          id: 'rk-storylines',
          label: STAGE_LABEL.storylines,
          href: stageHref('storylines', hz),
          stage: 'storylines',
          // No count and no end year: the operational track grows, and both
          // went stale the first time the producer added to it.
          hint: 'Reconstructed and operational events',
        },
        {
          id: 'rk-scenarios',
          label: 'Scenarios',
          // A real route, and it has lived under risk-knowledge since fbf633f.
          href: hz ? `/scenario?hazard=${hz}` : '/scenario',
          path: '/scenario',
          hint: 'Rehearse a decision on a past event',
        },
      ],
    },
    {
      id: 'risk-monitoring',
      label: STAGE_LABEL['risk-monitoring'],
      href: stageHref('risk-monitoring', hz),
      stage: 'risk-monitoring',
      path: '/',
    },
  ];
}

/** Every stage reachable from the nav, for the round-trip test. */
export function navStageTargets(hazard?: DisasterType | null): { stage: PipelineStage; href: string }[] {
  const out: { stage: PipelineStage; href: string }[] = [];
  const walk = (items: (NavEntry | NavLeaf)[]) => {
    for (const it of items) {
      if ('stage' in it && it.stage && it.href) out.push({ stage: it.stage, href: it.href });
      if ('children' in it && it.children) walk(it.children);
    }
  };
  walk(siteNav(hazard));
  return out;
}
