import { Check, ChevronsUpDown, Moon, Wind, SunMedium, ChartNoAxesCombined, BookOpen } from 'lucide-react';
import type { AqiStandard } from '@caw/estimator';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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

function MobileScale({ aqiStandard, onAqiStandard }: Pick<AppShellProps, 'aqiStandard' | 'onAqiStandard'>) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const scales = { NAQI: 'India AQI', US_EPA: 'US AQI' };

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      className="mobile-scale"
      ref={container}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <button
        ref={trigger}
        aria-expanded={open}
        aria-controls="scale-options"
        aria-label={`AQI scale, ${scales[aqiStandard]}`}
        onClick={() => setOpen(!open)}
      >
        {scales[aqiStandard]} <ChevronsUpDown size={14} />
      </button>
      <div id="scale-options" role="group" aria-label="Air quality index" hidden={!open}>
        <p>Air quality index</p>
        {(['NAQI', 'US_EPA'] as const).map((value) => (
          <button
            key={value}
            aria-pressed={value === aqiStandard}
            onClick={() => {
              onAqiStandard(value);
              close();
            }}
          >
            {scales[value]} {value === aqiStandard && <Check size={17} />}
          </button>
        ))}
      </div>
    </div>
  );
}

function ThemeToggle({ hidden }: { hidden: boolean }) {
  const [preference, setPreference] = useState(() => {
    try {
      return localStorage.getItem('caw:appearance');
    } catch {
      return null;
    }
  });
  const theme = preference === 'dark' ? 'dark' : 'light';
  const next = theme === 'dark' ? 'light' : 'dark';

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#10172e' : '#f4f8fc');
  }, [theme]);

  function toggle() {
    setPreference(next);
    try {
      localStorage.setItem('caw:appearance', next);
    } catch {
      /* Keep the selection for this session when storage is unavailable. */
    }
  }

  if (hidden) return null;
  return (
    <button className="appearance" title={`Switch to ${next} mode`} aria-label={`Switch to ${next} mode`} onClick={toggle}>
      {theme === 'dark' ? <SunMedium size={20} /> : <Moon size={19} />}
    </button>
  );
}

export function AppShell({ mode, aqiStandard, onAqiStandard, nav, current, videoMode, children, footer }: AppShellProps) {
  return (
    <div className="shell">
      <header className="mast">
        <a href={href({ name: 'dashboard' })} className="brand">
          <Wind size={31} />
          Clear Air Window
        </a>
        <div className="settings">
          {!videoMode && (
            <div role="group" aria-label="AQI scale" className="switch">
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
          {!videoMode && <MobileScale aqiStandard={aqiStandard} onAqiStandard={onAqiStandard} />}
          {mode === 'live' && <span className="live">Live</span>}
          <ThemeToggle hidden={videoMode} />
        </div>
        {!videoMode && nav.length > 1 && (
          <nav data-route={current} aria-label="Main" className="-mt-1 flex gap-1 overflow-x-auto text-sm">
            {nav.map((n) => (
              <a
                key={n.route.name}
                href={href(n.route)}
                aria-current={current === n.route.name ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 ${current === n.route.name ? 'bg-navy-800 font-semibold text-frost' : 'text-haze-300 hover:text-frost'}`}
              >
                {n.route.name === 'dashboard' ? (
                  <SunMedium />
                ) : n.route.name === 'accuracy' ? (
                  <ChartNoAxesCombined />
                ) : (
                  <BookOpen />
                )}
                {n.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main className={current}>{children}</main>
      {footer}
    </div>
  );
}

export default AppShell;
