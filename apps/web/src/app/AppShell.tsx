import type { AqiStandard } from '@caw/estimator';
import type { ReactNode } from 'react';
import type { DataMode } from '../data/useDashboard';
import { href, type Route } from './router';

export interface NavItem {
  route: Route;
  label: string;
}

export interface AppShellProps {
  mode: DataMode;
  aqiStandard: AqiStandard;
  onAqiStandard(s: AqiStandard): void;
  nav: NavItem[];
  current: Route['name'];
  videoMode: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function AppShell({ mode, aqiStandard, onAqiStandard, nav, current, videoMode, children, footer }: AppShellProps) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-5 px-4 py-5 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <a href={href({ name: 'dashboard' })} className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" width={32} height={32} className="rounded-lg" />
          <span>
            <span className="block text-lg font-semibold leading-tight tracking-tight">Clear Air Window</span>
            <span className="block text-xs text-haze-400">Smog-aware cricket practice planner</span>
          </span>
        </a>
        <div className="flex items-center gap-2">
          {!videoMode && (
            <div role="group" aria-label="AQI scale" className="flex rounded-full bg-navy-800 p-0.5 text-xs">
              {(['NAQI', 'US_EPA'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={aqiStandard === s}
                  onClick={() => onAqiStandard(s)}
                  className={`min-h-9 rounded-full px-3 font-medium ${aqiStandard === s ? 'bg-haze-300 text-navy-950' : 'text-haze-300'}`}
                >
                  {s === 'NAQI' ? 'India AQI' : 'US AQI'}
                </button>
              ))}
            </div>
          )}
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${mode === 'live' ? 'bg-aqi-good text-navy-950' : 'bg-haze-300 text-navy-950'}`}
            title={mode === 'live' ? 'Live data' : 'Replaying recorded real data, not live'}
          >
            {mode === 'live' ? 'Live' : 'Demo'}
          </span>
        </div>
      </header>

      {!videoMode && nav.length > 1 && (
        <nav aria-label="Main" className="-mt-1 flex gap-1 overflow-x-auto text-sm">
          {nav.map((n) => (
            <a
              key={n.route.name}
              href={href(n.route)}
              aria-current={current === n.route.name ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 ${current === n.route.name ? 'bg-navy-800 font-semibold text-frost' : 'text-haze-300 hover:text-frost'}`}
            >
              {n.label}
            </a>
          ))}
        </nav>
      )}

      <main className="flex flex-col gap-5">{children}</main>
      {footer}
    </div>
  );
}

export default AppShell;
