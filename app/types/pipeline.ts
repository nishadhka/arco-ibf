import type { DisasterType } from './emdat';
import type { CrmaMrWindow } from './crma-mr';

// Three stages. Risk Decisions was retired — decisions are rehearsed in the
// scenario simulator, whose entry sits in risk-knowledge — and `storylines`
// was added for the 22 historical forecast events (11 flood, 11 drought) that
// live under gs://crma-mdx-store/storylines/. That is a separate stage rather
// than a mode inside risk-knowledge because it is keyed on an EVENT rather
// than a date: its calendar cells are events, its window chips come from the
// payload instead of a constant, and its DAG has nodes the operational network
// does not have.
export type PipelineStage = 'risk-knowledge' | 'risk-monitoring' | 'storylines';

export interface CalendarConfig {
  mode: 'monthly' | 'daily';
  startYear: number;
  endYear: number;
}

export interface PipelineState {
  hazard: DisasterType;
  stage: PipelineStage;
  selectedMonth?: string | null;    // YYYY-MM for monthly, YYYY-MM-DD for daily
  selectedEventKey?: string | null; // derived from selectedMonth (top event)
  selectedBoundary?: string | null; // GID_1 of clicked Admin1 polygon
  // Lead window for the medium-range CRMA feed (flood risk-monitoring, dates
  // inside MR_RANGE). Every medium-range row is keyed (init, window) — a date
  // carries five answers at five leads — so the selected window is state, not a
  // component-local toggle: the calendar, the choropleth and the DAG panel must
  // all read the same one. Ignored outside that feed.
  selectedWindow?: CrmaMrWindow | null;
}

export function getCalendarConfig(stage: PipelineStage, hazard: DisasterType): CalendarConfig {
  switch (stage) {
    case 'risk-knowledge':
      return { mode: 'monthly', startYear: 1990, endYear: 2025 };
    case 'risk-monitoring':
      // Flood RM daily data spans the 2019+ event windows (matches the RK flood
      // storylines from 2019 onward); start at 2019 so none are clipped.
      return hazard === 'flood'
        ? { mode: 'daily', startYear: 2019, endYear: 2026 }
        : { mode: 'monthly', startYear: 1981, endYear: 2026 };
    case 'storylines':
      // Granularity follows what the hazard's focus actually is. A flood's
      // focus is the wettest 15-DAY spell, so a monthly calendar cannot show
      // it — the whole spell collapses into one or two cells. A drought's is a
      // failed season, which is months by construction and gains nothing from
      // a daily grid.
      //
      // The corpus runs 2016-01 to 2024-10, so the range starts at 2016 — an
      // earlier version said 2019 and would have clipped rwa-drought-2016 and
      // the two other 2016 events entirely.
      // MONTHLY for both hazards, and the reason is the data rather than the
      // design. The storylines stage reads the monthly EM-DAT record; there is
      // no per-day dataset behind it. An earlier version set flood to daily so
      // a 15-day spell could be marked precisely, which asked the calendar to
      // show a granularity nothing populates — the same mistake as claiming a
      // dekadal drought axis before the producer emitted one, in the opposite
      // direction.
      //
      // The spell is not lost: the timeline draws the focus bar at DAY
      // resolution, which is where a 15-day window belongs, and the event
      // panel carries the dekads. Here the focus marks the month or two it
      // falls in, against the surrounding record.
      return { mode: 'monthly', startYear: 2016, endYear: 2024 };
  }
}
