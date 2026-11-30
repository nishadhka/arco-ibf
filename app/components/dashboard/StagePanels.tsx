'use client';

import React from 'react';
import { usePipelineStore } from 'app/store/providers/pipeline';
import type { PipelineStage } from 'app/types/pipeline';
import { getCalendarConfig } from 'app/types/pipeline';
import { MR_RANGE } from 'app/lib/crma-mr-range';

/**
 * One-line description of what the current hazard + stage shows.
 *
 * The stage name itself is already visible in the Stage toggle, so it is not
 * repeated here. Year ranges come from `getCalendarConfig`, the same source the
 * calendar uses, so the text cannot drift from what the calendar offers.
 */
function describe(stage: PipelineStage, hazard: string, range: string): string {
  switch (stage) {
    case 'risk-knowledge':
      return `Historical disaster events and storylines from EM-DAT · monthly calendar, ${range}.`;
    case 'risk-monitoring':
      return hazard === 'flood'
        ? `Daily flood risk, ${range}. Dates from ${MR_RANGE.start} use the medium-range CRMA network (five lead times); earlier dates use the daily BN.`
        : `Monthly drought outlook from the BN, ${range}.`;
    case 'storylines':
      // No `range` here. It comes from getCalendarConfig and describes a
      // calendar's years; this stage has no calendar, so quoting it claimed a
      // monthly grid that is not on the page.
      //
      // The epistemic verdict is the point of these events, and it is per
      // event rather than per hazard, so the panel names what the stage is
      // instead of summarising a judgement it cannot summarise.
      // No counts. It said "22 reconstructed events (11 flood, 11 drought)"
      // and the producer published a 23rd on 2026-11-29 — an operational
      // storyline, which makes it 12 floods. The list and the timeline both
      // count what the index actually returned; a number in this string can
      // only ever disagree with them.
      return `Reconstructed forecast events, and recent ones built from the forecasts as issued, with the observed atmosphere, observations and an epistemic verdict. Pick one from the list or the timeline.`;
  }
}

export function StagePanels() {
  const { stage, hazard } = usePipelineStore();
  const config = getCalendarConfig(stage, hazard);
  const range =
    config.startYear === config.endYear
      ? `${config.startYear}`
      : `${config.startYear}–${config.endYear}`;

  return <p className='dash-subtitle'>{describe(stage, hazard, range)}</p>;
}
