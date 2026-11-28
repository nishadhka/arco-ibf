'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fetchEmdatAdmin1Totals, type EmdatAdmin1Totals } from 'app/lib/api/emdat';
import Link from 'next/link';
import { PipelineProvider, usePipelineStore } from 'app/store/providers/pipeline';
import { getCalendarConfig } from 'app/types/pipeline';
import { isMrInit } from 'app/lib/crma-mr-range';
import { TopBar } from 'app/components/shell/TopBar';
import { STAGE_GROUP, STAGE_LABEL } from 'app/components/shell/site-nav';
import { WindowChips } from './WindowChips';
import { WindowMapRow } from './WindowMapRow';
import { DisasterCalendar } from './DisasterCalendar';
import { DisasterMap } from './DisasterMap';
import { MarkdownPanel } from './MarkdownPanel';
import { HazardChips } from './HazardChips';
import { StagePanels } from './StagePanels';
import { StorylineEventPanel } from './StorylineEventPanel';
import { StorylineList } from './StorylineList';
import { StorylineTimeline } from './StorylineTimeline';
import { BoundaryDagPanel } from './BoundaryDagPanel';
import { BoundaryCrmaMrPanel } from './BoundaryCrmaMrPanel';
import { BoundaryDagPanelDrought } from './BoundaryDagPanelDrought';
import { EventListPanel } from './EventListPanel';
import { ScenarioTile, type ScenarioCard } from 'app/scenario/ScenarioBrowser';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-02-04" -> "04 Feb 2026", "2026-02" -> "Feb 2026". String-only: no Date, no timezone. */
function formatSelected(value: string): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  if (!m) return value;
  const month = MONTHS[Number(m[2]) - 1] ?? m[2];
  return m[3] ? `${m[3]} ${month} ${m[1]}` : `${month} ${m[1]}`;
}

function CalendarIcon() {
  return (
    <svg className='dash-date__icon' viewBox='0 0 16 16' aria-hidden='true' focusable='false'>
      <rect x='1.75' y='2.75' width='12.5' height='11.5' rx='2' fill='none' stroke='currentColor' strokeWidth='1.5' />
      <path d='M1.75 6.25h12.5M5 1.25v3M11 1.25v3' stroke='currentColor' strokeWidth='1.5' strokeLinecap='round' />
    </svg>
  );
}

/**
 * The selected date/month. Read-only here: it is chosen by clicking a cell in
 * the calendar, which the hint says in words (not only in a tooltip).
 */
function SelectedDate({ value, mode }: { value: string | null | undefined; mode: string }) {
  const unit = mode === 'monthly' ? 'month' : 'day';
  return (
    <div className='dash-control dash-date' aria-live='polite'>
      <span className='dash-control__label' id='dash-label-date'>
        Time period
      </span>
      <span className='dash-date__stack'>
        {value ? (
          <span className='dash-date__value'>
            <CalendarIcon />
            <strong>{formatSelected(value)}</strong>
          </span>
        ) : (
          <span className='dash-date__value dash-date__value--empty'>
            <CalendarIcon />
            None selected
          </span>
        )}
        <span className='dash-date__hint'>Pick a {unit} in the calendar</span>
      </span>
    </div>
  );
}

/**
 * Current selection. Display only — every value is read from the store;
 * nothing here changes state.
 *
 * The empty message names the control you would actually use, which depends on
 * the stage: storylines has no calendar, so telling the reader to click a
 * calendar cell there sends them looking for something that is not on the
 * page. That is the same class of mistake as leaving "Monthly, 2016–2024"
 * above a stage whose calendar had been removed.
 */
function ConsoleSelection() {
  const { hazard, stage, selectedMonth, selectedWindow, selectedEventKey } =
    usePipelineStore();
  const lead = hazard === 'flood' && stage === 'risk-monitoring' && isMrInit(selectedMonth);
  const items: { k: string; v: string; mono?: boolean }[] = [];
  if (selectedMonth) items.push({ k: selectedMonth.length === 10 ? 'Date' : 'Month', v: formatSelected(selectedMonth) });
  if (lead && selectedWindow) items.push({ k: 'Lead', v: selectedWindow });
  // An event is chosen at the two stages that offer a choice of one.
  if ((stage === 'risk-knowledge' || stage === 'storylines') && selectedEventKey) {
    items.push({ k: 'Event', v: selectedEventKey, mono: true });
  }
  // Region is shown by name (with a clear ×) in the map header chip; a raw GID here duplicated it.
  const empty =
    stage === 'storylines'
      ? 'Nothing selected. Pick an event from the list or the timeline'
      : 'Nothing selected. Click a calendar cell, then a region on the map';

  return (
    <div className='dash-console__sel'>
      <span className='ds-visually-hidden'>Current selection:</span>
      {items.length === 0 ? (
        <span className='dash-console__sel-empty'>{empty}</span>
      ) : (
        items.map((it) => (
          <span key={it.k} className='ds-badge dash-console__chip'>
            <span className='dash-console__chip-k'>{it.k}</span>
            <span className={it.mono ? 'dash-console__chip-v is-mono' : 'dash-console__chip-v'}>{it.v}</span>
          </span>
        ))
      )}
    </div>
  );
}

/** Scenario entry (Risk Knowledge), tied to the event being read: the event's
 *  own scenario if it has one, then scenarios from the same country, then
 *  recent ones from elsewhere — plus a link to all of them. */
function DecisionScenarios({
  scenarios,
  hazard,
  eventKey,
}: {
  scenarios: ScenarioCard[];
  hazard: string;
  eventKey: string | null | undefined;
}) {
  const forHazard = scenarios.filter((s) => s.hazard === hazard);
  const hz = hazard === 'drought' ? 'drought' : 'flood';
  // EM-DAT keys end in the country ISO ("1991-9686-SDN").
  const eventIso = eventKey?.match(/-([A-Z]{3})$/)?.[1] ?? null;
  const exact = eventKey ? forHazard.find((s) => s.emdat_event_key === eventKey) : undefined;
  const sameCountry = eventIso ? forHazard.filter((s) => s.iso === eventIso && s !== exact) : [];
  const countryName =
    (exact ?? sameCountry[0])?.country ??
    scenarios.find((s) => s.iso === eventIso)?.country ??
    eventIso;

  const picked: { s: ScenarioCard; tag?: string }[] = [];
  if (exact) picked.push({ s: exact, tag: 'This event' });
  sameCountry.forEach((s) => picked.length < 3 && picked.push({ s, tag: `Also ${s.country}` }));
  // No event picked yet: the most recent events, one per country, for
  // variety. Once an event is picked, ONLY scenarios tied to it are shown —
  // unrelated fill-ins read as if they belonged to the event.
  if (!eventKey) {
    [...forHazard]
      .sort((a, b) => b.period_start.localeCompare(a.period_start))
      .forEach((s) => {
        if (picked.length < 3 && !picked.some((p) => p.s.country === s.country)) picked.push({ s });
      });
  }

  const title = exact
    ? `Rehearse this event: ${exact.title}`
    : sameCountry.length > 0
      ? `Rehearse a ${hz} decision in ${countryName}`
      : eventKey
        ? `No scenario for this event yet`
        : `Rehearse a ${hz} decision on a past event`;
  const note = exact
    ? 'The event you are reading has a scenario: replay it round by round as if it were unfolding today, then compare your decisions with what happened.'
    : sameCountry.length > 0
      ? `No scenario replays this exact event, but ${sameCountry.length === 1 ? 'one' : sameCountry.length} ${countryName} ${hz} ${sameCountry.length === 1 ? 'scenario does' : 'scenarios do'}: rehearse a decision in the same place.`
      : eventIso
        ? `There is no ${hz} scenario for this event or for ${countryName} yet.`
        : 'Replay a past event as if it were unfolding today: read the evidence round by round, weigh the uncertainty, and log a decision you can defend.';

  return (
    <section className='ds-card dash-decisions' aria-labelledby='dash-decisions-title'>
      <div className='dash-decisions__head'>
        <div className='dash-decisions__text'>
          <p className='ds-eyebrow'>Next step · Scenario simulation</p>
          <h2 className='ds-card__title' id='dash-decisions-title'>{title}</h2>
          <p className='ds-note'>{note}</p>
        </div>
        <Link className='ds-btn ds-btn--secondary dash-decisions__all' href={`/scenario?hazard=${hz}`}>
          All {forHazard.length} {hz} scenarios <span aria-hidden='true'>→</span>
        </Link>
      </div>
      {picked.length > 0 ? (
        <ul className='scn-browser__grid dash-decisions__grid'>
          {picked.map(({ s, tag }) => (
            <ScenarioTile key={s.event_id} s={s} headingLevel={3} tag={tag} />
          ))}
        </ul>
      ) : (
        <div className='ds-state dash-decisions__none'>
          <p className='ds-state__title'>
            {eventKey ? `No scenario for ${eventKey} yet` : `No ${hz} scenarios yet`}
          </p>
          <Link className='ds-btn ds-btn--secondary' href={`/scenario?hazard=${hz}`}>
            Browse the {forHazard.length} {hz} scenarios <span aria-hidden='true'>→</span>
          </Link>
        </div>
      )}
    </section>
  );
}

/**
 * Risk Knowledge map with a view toggle: the selected event's regions (as
 * before), or every EM-DAT disaster over the whole calendar period, counted
 * per admin-1, with the most-reported region outlined and named. One request
 * (/api/emdat-admin1-totals), cached per hazard and period.
 */
function RkMap({ startYear, endYear }: { startYear: number; endYear: number }) {
  const { hazard, selectedEventKey } = usePipelineStore();
  const [view, setView] = useState<'event' | 'all'>('event');
  const [totals, setTotals] = useState<EmdatAdmin1Totals | null>(null);
  const [error, setError] = useState(false);
  const label = `${startYear}–${endYear}`;

  // Picking an event from the list means "show me this one".
  const lastEvent = useRef(selectedEventKey);
  useEffect(() => {
    if (selectedEventKey && selectedEventKey !== lastEvent.current) setView('event');
    lastEvent.current = selectedEventKey;
  }, [selectedEventKey]);

  useEffect(() => {
    if (view !== 'all') return;
    let live = true;
    setTotals(null);
    setError(false);
    fetchEmdatAdmin1Totals(hazard, startYear, endYear)
      .then((t) => live && setTotals(t))
      .catch(() => live && setError(true));
    return () => { live = false; };
  }, [view, hazard, startYear, endYear]);

  const allPeriod = useMemo(
    () => (totals
      ? {
          label,
          top: totals.top.map((t) => t.shapeID),
          years: new Map(totals.regions.map((r) => [r.shapeID, [r.first_year, r.last_year] as [number, number]])),
        }
      : { label, top: [] as string[] }),
    [totals, label],
  );

  const opts: { id: 'event' | 'all'; text: string }[] = [
    { id: 'event', text: 'Selected event' },
    { id: 'all', text: `All disasters ${label}` },
  ];

  return (
    <>
      <div className='rk-view' role='radiogroup' aria-label='What the map shows'>
        <span className='rk-view__label' aria-hidden='true'>Map shows</span>
        {opts.map((o) => (
          <button
            key={o.id}
            type='button'
            role='radio'
            aria-checked={view === o.id}
            className={`rk-view__btn${view === o.id ? ' is-active' : ''}`}
            onClick={() => setView(o.id)}
          >
            {o.text}
          </button>
        ))}
        {view === 'all' && totals && (
          <span className='rk-view__note'>
            {totals.n_events} {hazard} disasters across {totals.n_regions} regions
          </span>
        )}
        {view === 'all' && error && (
          <span className='rk-view__note is-error' role='status'>Could not load the all-period totals.</span>
        )}
      </div>
      {view === 'all'
        ? <DisasterMap regions={totals?.regions ?? []} allPeriod={allPeriod} />
        : <DisasterMap />}
    </>
  );
}

function DashboardContent({ scenarios }: { scenarios: ScenarioCard[] }) {
  const { stage, hazard, selectedMonth, selectedEventKey } = usePipelineStore();
  const calendarConfig = getCalendarConfig(stage, hazard);
  // Three stages, so a three-way choice. `isRK` was a boolean, which meant
  // every `isRK ? a : b` below silently gave the storylines stage the
  // risk-monitoring layout — a monitoring calendar and lead-window maps above
  // a timeline of 2016-2024 events. A boolean cannot express three states, and
  // the compiler cannot warn about the branch it folds into the default.
  const isRK = stage === 'risk-knowledge';
  const isSL = stage === 'storylines';
  // No `isRM`: storylines renders no calendar/map panes at all, so inside
  // those panes the only remaining choice is risk-knowledge or
  // risk-monitoring, and a third arm would be dead. A `? :` that folded
  // storylines into the monitoring branch is exactly how this stage silently
  // inherited the monitoring layout once.

  return (
    <>
    {/* The navbar carries the mode (Home / Risk Knowledge ▾ / Monitor); it is
        sticky, which is why it sits outside the content shell. The hero band
        that used to stand between it and the data is gone: it was a title, a
        lede and four standing facts, none of which were controls, and it cost
        the operational view the top of the first screen. */}
    <div className='app-topbar'>
      <TopBar />
    </div>
    <div className='pipeline-shell grid-container-widescreen dash-shell dash-shell--wide'>

      {/* Content header: which mode is open, one line on what it shows, and
          the hazard toggle. Hazard is a filter on whatever mode is open — not
          a destination — so it stays visible here rather than being nested
          under each nav item. The stage title comes from the same map the nav
          labels come from, so the menu item and the page cannot disagree. */}
      <header className='dash-head'>
        <div className='dash-head__text'>
          <p className='ds-eyebrow'>{STAGE_GROUP[stage]}</p>
          <h1 className='dash-head__title'>{STAGE_LABEL[stage]}</h1>
          <StagePanels />
        </div>
        <div className='dash-head__controls'>
          <HazardChips />
          {/* No date control where there is no calendar to pick one in. */}
          {!isSL && <SelectedDate value={selectedMonth} mode={calendarConfig.mode} />}
          {/* Renders null outside flood risk-monitoring. */}
          <WindowChips />
        </div>
        <div className='dash-head__sel'>
          <ConsoleSelection />
        </div>
      </header>

      {/* Operational console: calendar + map in ONE card. The bar that used to
          head it repeated the hazard and the stage — both of which the header
          above now states once — and titled the card "Calendar & map", which
          was wrong at any stage without a calendar. */}
      <section className='ds-card dash-console' aria-label={`${STAGE_LABEL[stage]} console`}>
        {/* Four panes in reading order, one row on wide screens (stacked in
            task order on phones; see _ui-palette.scss "quad"):
            Risk Knowledge: the month's EM-DAT disasters | calendar | the
              picked disaster's regions on the map | its storyline.
            Monitoring: the date's event detail | calendar | map with its lead
              times | the outlook for the clicked region. */}
        {/* Storylines render no quad console at all — the timeline and
            event panel below are the whole stage. */}
        <div className={`dash-console__body dash-console__body--quad${
          isRK ? ' dash-console__body--rk' : ''}${isSL ? ' dash-console__body--sl' : ''}`}>
          <div className='dash-console__pane dash-console__pane--event'>
            {isRK ? <EventListPanel /> : isSL ? <StorylineList /> : <MarkdownPanel />}
          </div>
          {/* The calendar and map panes are NOT RENDERED at storylines, rather
              than rendered empty.
              No calendar, because a date grid is the wrong index for a thing
              addressed by event: it asks the reader to work out which cell
              holds the event they want before they can open it. The list in
              the pane above names all eleven of the chosen hazard, and the
              timeline below carries the time structure — period, focus, inits,
              dekads — which is where that belongs.
              They used to render as empty divs, which left the list in one
              half of a two-column grid with the other half blank — and the
              list has three columns to fit. An empty grid cell still takes its
              track; `:empty` only ever hid the detail pane. */}
          {!isSL && (
            <>
              <div className='dash-console__pane dash-console__pane--cal'>
                <DisasterCalendar
                  mode={calendarConfig.mode}
                  startYear={calendarConfig.startYear}
                  endYear={calendarConfig.endYear}
                />
              </div>
              <div className='dash-console__pane dash-console__pane--map'>
                {/* The map and its lead row as one block in the map column. */}
                <div className='dash-console__stick'>
                  {isRK ? (
                    <RkMap startYear={calendarConfig.startYear} endYear={calendarConfig.endYear} />
                  ) : (
                    <>
                      {/* Flood monitoring on a medium-range date: the five lead
                          windows as small maps (renders null otherwise). */}
                      <WindowMapRow />
                      <DisasterMap />
                    </>
                  )}
                </div>
              </div>
              {isRK ? (
                <div className='dash-console__pane dash-console__pane--detail' role='region' aria-label='Event storyline'>
                  <MarkdownPanel />
                </div>
              ) : (
                // Each panel renders null when its hazard/stage does not match; the
                // pane hides itself when all do (CSS :empty). The diagram stays
                // expandable to a full-screen copy.
                <div className='dash-console__pane dash-console__pane--detail dash-console__detail'
                  role='region' aria-label='Selected region in detail'>
                  <BoundaryDagPanel expandable />
                  <BoundaryCrmaMrPanel expandable />
                  <BoundaryDagPanelDrought expandable />
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Scenario simulator entry — the former Risk Decisions stage. Knowledge
          of past events leads straight into rehearsing a decision on one, so
          it sits under the Risk Knowledge console. The simulator itself
          (/scenario, /scenario/[eventId]) is unchanged. */}
      {stage === 'risk-knowledge' && (
        <DecisionScenarios scenarios={scenarios} hazard={hazard} eventKey={selectedEventKey} />
      )}

      {/* Storylines: the 22 reconstructed events. The timeline is the stage's
          index — a click selects an event, and the panels below read that. It
          sits outside the quad console because its x-axis is nine years wide
          and a quarter-pane would compress 2016-2024 into something unreadable.
          Self-gating, like the DAG panels. */}
      {stage === 'storylines' && (
        <div className='grid-row margin-top-1'>
          <div className='tablet:grid-col-12'>
            <StorylineTimeline />
            <StorylineEventPanel />
          </div>
        </div>
      )}


    </div>
    </>
  );
}

export function DashboardShell({ scenarios = [] }: { scenarios?: ScenarioCard[] }) {
  return (
    <PipelineProvider>
      <DashboardContent scenarios={scenarios} />
    </PipelineProvider>
  );
}
