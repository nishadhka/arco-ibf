/**
 * The storyline events that have an authored scenario, and nothing else.
 *
 * Storylines and scenarios are **separate artefacts and stay separate**: a
 * storyline is a generated reconstruction with ensemble members and an
 * epistemic verdict; a scenario is an authored teaching replay with quiz
 * rounds, a decision and a debrief. Neither is derivable from the other — the
 * quiz, the decision framing and what to reveal in which round are pedagogy,
 * not data.
 *
 * They do overlap, and only partly. **12 pairs share a country, hazard and
 * year**; the rest of the scenarios have no storyline and the rest of the
 * storylines have no scenario. So this is a cross-link, not a join: it offers
 * the companion where one exists and says nothing where it does not.
 *
 * The 12th arrived with the operational track on 2026-11-29:
 * `ken-flood-2026` is the same Nairobi River flash flood of 6–7 March 2026
 * that `nairobi_flood_2026` teaches — this file's own comment used to name
 * that scenario as one with *no* storyline, which it no longer is. It is also
 * the only flood scenario authored inside the medium-range range, so it is now
 * the one event reachable as a storyline, as a scenario, and on the live
 * monitoring feed.
 *
 * The table is GENERATED from both sides and verified, not hand-typed — the
 * match is on (country, hazard, year) parsed from each scenario's `event_id`
 * against the storyline index. Regenerate it if either set changes; a wrong
 * pair here would send a reader to a different event's lesson.
 */

export interface ScenarioCompanion {
  scenarioId: string;
  scenarioTitle: string;
}

const PAIRS: Record<string, ScenarioCompanion> = {
  'bdi-drought-2021': { scenarioId: 'burundi_drought_2021', scenarioTitle: 'Burundi drought · 2021-2022' },
  'dji-drought-2022': { scenarioId: 'djibouti_drought_2022', scenarioTitle: 'Djibouti drought · 2022' },
  'dji-flood-2019': { scenarioId: 'djibouti_flood_2019', scenarioTitle: 'Djibouti City floods · Nov 2019' },
  'eri-drought-2021': { scenarioId: 'eritrea_highlands_drought_2021', scenarioTitle: 'Eritrea Central Highlands drought · 2021-2023' },
  'eth-drought-2021': { scenarioId: 'ethiopia_blue_nile_drought_2021', scenarioTitle: 'Ethiopia Blue Nile Headwaters drought · 2021-2022' },
  'ken-flood-2024': { scenarioId: 'kenya_nairobi_flood_2024', scenarioTitle: 'Kenya Nairobi floods · April 2024' },
  'ken-flood-2026': { scenarioId: 'nairobi_flood_2026', scenarioTitle: 'Nairobi River flash flood · March 2026' },
  'rwa-drought-2016': { scenarioId: 'rwanda_akagera_drought_2016', scenarioTitle: 'Rwanda Eastern Province (Akagera) drought · 2016-2017' },
  'rwa-flood-2023': { scenarioId: 'rwanda_flood_2023', scenarioTitle: 'Rwanda floods / landslides · May 2023' },
  'som-flood-2023': { scenarioId: 'somalia_flood_2023', scenarioTitle: 'Somalia Deyr floods · 2023' },
  'sdn-drought-2022': { scenarioId: 'sudan_eastern_drought_2022', scenarioTitle: 'Sudan Eastern States drought · 2022' },
  'uga-drought-2022': { scenarioId: 'uganda_karamoja_drought_2022', scenarioTitle: 'Uganda Karamoja drought · 2022' },
};

/** The authored scenario for a storyline event, if there is one. */
export const scenarioForStoryline = (eventId: string): ScenarioCompanion | null =>
  PAIRS[eventId] ?? null;

/** The storyline event for a scenario, if there is one. */
export function storylineForScenario(scenarioId: string): string | null {
  for (const [eventId, v] of Object.entries(PAIRS)) {
    if (v.scenarioId === scenarioId) return eventId;
  }
  return null;
}

/** Deep link into the storylines stage for one event. */
export const storylineHref = (eventId: string, hazard: string) =>
  `/?stage=storylines&hazard=${hazard}&event=${encodeURIComponent(eventId)}`;
