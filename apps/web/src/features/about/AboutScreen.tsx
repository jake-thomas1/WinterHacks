/**
 * "How it works / Built on AWS": the architecture in plain words, a diagram of
 * the data flow, and why each AWS service is there. Filmed for the video.
 */
import type { ReactNode } from 'react';

interface Node {
  service: string;
  role: string;
  detail: string;
}

const FLOW: { step: string; nodes: Node[] }[] = [
  {
    step: '1 · Collect',
    nodes: [
      { service: 'Amazon EventBridge', role: 'Schedules', detail: 'A rule every 15 minutes, another every hour' },
      { service: 'AWS Lambda', role: 'ingest-stations', detail: 'Pulls readings from ~60 monitors within 25 km (OpenAQ), keyed by the time the station reported' },
      { service: 'AWS Lambda', role: 'ingest-model', detail: 'Pulls the CAMS air-quality forecast and weather (Open-Meteo) at every ground and monitor' },
    ],
  },
  {
    step: '2 · Store',
    nodes: [{ service: 'Amazon DynamoDB', role: 'One time-series table', detail: 'Readings, model runs, estimates and windows; old readings expire after 14 days' }],
  },
  {
    step: '3 · Decide',
    nodes: [
      { service: 'Amazon EventBridge', role: 'Custom event bus', detail: 'New data publishes "airdata.ingested"' },
      { service: 'AWS Lambda', role: 'compute-windows', detail: 'Fuses monitors and model per ground, with an honest uncertainty band, then ranks practice windows' },
    ],
  },
  {
    step: '4 · Serve',
    nodes: [
      { service: 'AWS AppSync', role: 'getDashboard query', detail: 'A GraphQL API backed by a small Lambda' },
      { service: 'Amazon Cognito', role: 'Guest access', detail: 'Lets anyone read the dashboard without signing up' },
      { service: 'AWS Amplify Hosting', role: 'This web app', detail: 'Builds and deploys the site and the whole backend from one GitHub repo' },
    ],
  },
];

const WHY: { service: string; why: string }[] = [
  { service: 'AWS Amplify (Gen 2)', why: 'One TypeScript repo defines the site and every AWS resource; a git push deploys both.' },
  { service: 'Amazon EventBridge', why: 'Rules run the ingest on a timer with no server, and a custom bus decouples "new data" from "recompute", so later features (alerts) just subscribe.' },
  { service: 'AWS Lambda', why: 'Each job runs for seconds a few times an hour, so paying per run costs almost nothing.' },
  { service: 'Amazon DynamoDB', why: 'Time-series items under one key per station or ground make "everything since X" one fast query; TTL deletes old data for free.' },
  { service: 'AWS AppSync + Amazon Cognito', why: 'A typed API with guest read access: no API keys in the browser, nothing to expire before judging.' },
];

const Arrow = () => (
  <div aria-hidden="true" className="flex justify-center py-1 text-2xl leading-none text-sky-300/70">
    ↓
  </div>
);

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-3xl bg-navy-800 p-5 ring-1 ring-white/10 sm:p-6">{children}</section>;
}

export function AboutScreen() {
  return (
    <>
      <Card>
        <h2 className="text-2xl font-semibold">How it works</h2>
        <p className="mt-2 text-haze-300">
          Most air-quality apps show the nearest number. But in a Delhi winter the nearest monitor might be 10 km away, or it went quiet
          three hours ago. Clear Air Window combines every nearby monitor with a forecast model, gives each one a weight based on how
          close, how fresh, how reliable and how upwind it is, and tells you how much to trust the result.
        </p>
        <ol className="mt-4 space-y-2 text-sm text-haze-300">
          <li>
            <span className="font-semibold text-frost">An honest range, not one number.</span> Every estimate has an 80% band that widens
            when the evidence is far away or old.
          </li>
          <li>
            <span className="font-semibold text-frost">Stale data is shifted, not discarded.</span> A three-hour-old reading is moved
            forward using how the forecast model says the air changed since.
          </li>
          <li>
            <span className="font-semibold text-frost">Decisions by chance of safe air.</span> Windows are ranked by the probability PM2.5
            stays under the limit for the whole session, in daylight, with comfortable weather.
          </li>
        </ol>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Built on AWS</h2>
        <p className="mt-1 text-sm text-haze-300">Serverless end to end: nothing runs between updates, and it fits in the AWS Free Tier.</p>
        <div className="mt-4">
          {FLOW.map((stage, i) => (
            <div key={stage.step}>
              {i > 0 && <Arrow />}
              <div className="rounded-2xl border border-white/10 bg-navy-900/60 p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-sky-200">{stage.step}</p>
                <ul className="grid gap-2 sm:grid-cols-3">
                  {stage.nodes.map((n) => (
                    <li key={n.role} className="rounded-xl bg-navy-800 p-3 ring-1 ring-white/10">
                      <p className="text-xs font-semibold text-amber-200">{n.service}</p>
                      <p className="font-semibold">{n.role}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-haze-300">{n.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-haze-400">
          Your browser runs the same estimator code as the compute Lambda on the data it receives, which is how the "make quiet"
          simulator can recompute instantly.
        </p>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Why each service</h2>
        <dl className="mt-3 space-y-3 text-sm">
          {WHY.map((w) => (
            <div key={w.service}>
              <dt className="font-semibold">{w.service}</dt>
              <dd className="text-haze-300">{w.why}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </>
  );
}

export default AboutScreen;
