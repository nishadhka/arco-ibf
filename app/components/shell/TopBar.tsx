'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { DisasterType } from 'app/types/emdat';
import { siteNav, type NavEntry, type NavLeaf } from './site-nav';

type DropId = 'about' | 'partners';

/**
 * The mode nav: Home, Risk Knowledge ▾ (Disaster events / Storylines /
 * Scenarios), Monitor. Each mode item is a link that sets `?stage=`, so deep
 * links keep the shape every doc quotes and the browser's own back button
 * still walks the selection history.
 *
 * It reads `?hazard=` and carries it across, so switching mode does not reset
 * the hazard you were reading. It is a separate component because
 * `useSearchParams` makes the subtree client-rendered, and TopBar is mounted
 * in the Scenario Mode layout too — a Suspense boundary there keeps that page
 * statically renderable.
 */
function SiteNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawHazard = searchParams.get('hazard');
  const hazard: DisasterType | null =
    rawHazard === 'flood' || rawHazard === 'drought' ? rawHazard : null;
  const stage = searchParams.get('stage');

  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerRef.current?.focus();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // A leaf is current when the URL names its stage, or when it is a route and
  // we are on it. A stage leaf is NOT current on a bare `/` just because
  // risk-knowledge is the default: that would mark two items at once (Home and
  // Disaster events), and `aria-current='page'` on two items tells a screen
  // reader the page is in two places.
  const isCurrent = (leaf: NavLeaf | NavEntry): boolean => {
    if ('stage' in leaf && leaf.stage) return pathname === '/' && stage === leaf.stage;
    if (leaf.path && leaf.path !== '/') return pathname.startsWith(leaf.path);
    return pathname === '/' && !stage && !hazard;
  };

  const items = siteNav(hazard);

  return (
    <>
      {items.map((item) => {
        if (!item.children) {
          const current = isCurrent(item);
          return (
            <Link
              key={item.id}
              href={item.href ?? '/'}
              className={`topbar__link ${current ? 'is-active' : ''}`}
              aria-current={current ? 'page' : undefined}
            >
              {item.label}
            </Link>
          );
        }
        const groupCurrent = item.children.some(isCurrent);
        // One group today, so one ref. A second `children` entry would need a
        // ref per group — the click-outside would otherwise watch only the last.
        return (
          <div className='navitem-wrap' key={item.id} ref={wrapRef}>
            <button
              type='button'
              ref={triggerRef}
              className={`topbar__link navitem${open ? ' open' : ''}${groupCurrent ? ' is-active' : ''}`}
              aria-expanded={open}
              aria-controls={`topbar-menu-${item.id}`}
              onClick={() => setOpen((v) => !v)}
            >
              {item.label} <span className='caret' aria-hidden='true' />
            </button>
            {/* A menu of destinations, so it is a list of links — not the prose
                disclosure panel About and Partners use. */}
            <ul
              id={`topbar-menu-${item.id}`}
              className={`dropdown dropdown--menu${open ? ' on' : ''}`}
              aria-label={item.label}
            >
              {item.children.map((leaf) => {
                const current = isCurrent(leaf);
                return (
                  <li key={leaf.id}>
                    <Link
                      href={leaf.href}
                      className={`navmenu__item${current ? ' is-current' : ''}`}
                      aria-current={current ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                    >
                      <span className='navmenu__label'>{leaf.label}</span>
                      {leaf.hint && <span className='navmenu__hint'>{leaf.hint}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

/** Static stand-in while SiteNav resolves its search params. Same markup, no
 *  hazard carried and nothing marked current — not a spinner, because the nav
 *  shifting in is worse than the nav arriving plain. */
function SiteNavFallback() {
  return (
    <>
      <Link href='/' className='topbar__link'>Home</Link>
      <span className='topbar__link navitem'>
        Risk Knowledge <span className='caret' aria-hidden='true' />
      </span>
      <Link href='/?stage=risk-monitoring' className='topbar__link'>Monitor</Link>
    </>
  );
}

/**
 * Top bar. Mode lives in the nav (SiteNav); hazard is a toggle on the page,
 * because it is a filter on whatever mode is open rather than a destination.
 *
 * About / Partners are disclosure panels (button with aria-expanded +
 * aria-controls), not menus: they hold prose, not commands. Escape closes and
 * returns focus to the trigger; outside click or focus leaving the nav closes
 * too.
 */
export function TopBar() {
  const [open, setOpen] = useState<DropId | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerRefs.current[open]?.focus();
        setOpen(null);
      }
    };
    const onFocus = (e: FocusEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
    };
  }, [open]);

  const toggle = (id: DropId) => () => setOpen((cur) => (cur === id ? null : id));

  const disclosure = (id: DropId, label: string, body: React.ReactNode) => {
    const isOpen = open === id;
    return (
      <div className='navitem-wrap'>
        <button
          type='button'
          ref={(el) => {
            triggerRefs.current[id] = el;
          }}
          className={`topbar__link navitem${isOpen ? ' open' : ''}`}
          aria-expanded={isOpen}
          aria-controls={`topbar-panel-${id}`}
          onClick={toggle(id)}
        >
          {label} <span className='caret' aria-hidden='true' />
        </button>
        <div
          id={`topbar-panel-${id}`}
          className={`dropdown${isOpen ? ' on' : ''}`}
          role='region'
          aria-label={label}
        >
          {body}
        </div>
      </div>
    );
  };

  return (
    <header className='topbar'>
      <div className='topbar__in'>
        {/* ICPAC branding, as on ICPAC's Flood Watch: the ICPAC logo, then the
            product wordmark in a corner-bracket frame (white over gold). */}
        <div className='topbar__brand'>
          <a className='topbar__icpac' href='https://www.icpac.net' target='_blank' rel='noopener noreferrer'>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src='/icpac-logo.svg' alt='IGAD ICPAC' width={132} height={65} />
          </a>
          <Link href='/' className='topbar__wordmark' aria-label='CRMA home'>
            <span className='topbar__wm-top'>Continuous Risk</span>
            <span className='topbar__wm-main'>Monitoring</span>
            <span className='topbar__wm-main'>&amp; Assessment</span>
          </Link>
        </div>

        <nav className='topbar__nav' aria-label='Primary' ref={navRef}>
          <Suspense fallback={<SiteNavFallback />}>
            <SiteNav />
          </Suspense>

          {disclosure(
            'about',
            'About',
            <>
              <h4>Continuous Risk Monitoring &amp; Assessment</h4>
              <p>
                An early-warning view of flood and drought across East Africa: recorded
                EM-DAT disaster events, Admin-1 frequency choropleths, and impact-based
                forecast pipelines.
              </p>
              <p>
                <b>Scenario simulation</b> replays a past event as it unfolded, so a
                decision can be rehearsed against what the record later showed.
              </p>
            </>,
          )}

          {disclosure(
            'partners',
            'Partners',
            <>
              <span className='soon'>Coming soon</span>
              <h4>Partners &amp; collaborators</h4>
              <p>
                This space will list the organisations and institutions collaborating on
                CRMA: partner logos, roles and links will be populated here.
              </p>
            </>,
          )}
        </nav>
      </div>
    </header>
  );
}
