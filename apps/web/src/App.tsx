/**
 * Phase 0 shell. The real dashboard lands in Phase 3; until then this page
 * only proves the build, styling and hosting pipeline work end to end.
 */
const params = new URLSearchParams(window.location.search);
const isLive = params.get('live') === '1';

export default function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 px-5 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Clear Air Window</h1>
        <span
          className={
            'rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ' +
            (isLive ? 'bg-aqi-good text-navy-950' : 'bg-haze-300 text-navy-950')
          }
        >
          {isLive ? 'Live' : 'Demo'}
        </span>
      </header>

      <section className="rounded-2xl bg-navy-800 p-5 shadow-lg ring-1 ring-white/10">
        <p className="text-sm text-haze-400">Best practice window</p>
        <p className="mt-2 text-2xl font-semibold">Coming together…</p>
        <p className="mt-3 text-sm text-haze-300">
          We compare nearby air-quality stations and a forecast model for each ground, and show how
          fresh and how close every reading is.
        </p>
      </section>
    </main>
  );
}
