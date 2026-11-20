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
      // The 22 events run 2019-2024. Monthly, because an event is a period
      // rather than an initialisation — the calendar marks the month an event
      // falls in and the click selects the event, not the day.
      return { mode: 'monthly', startYear: 2019, endYear: 2024 };
  }
}
