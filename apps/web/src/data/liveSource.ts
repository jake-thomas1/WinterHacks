/**
 * Live data source (`?live=1`): calls the AppSync `getDashboard` query as a guest
 * (Cognito identity pool) and unpacks the snapshot the compute Lambda stored. The browser
 * then runs the same estimator as the Lambda, so the stale simulator works on live data too.
 *
 * Everything AWS is loaded lazily, so the demo (the default) never downloads Amplify.
 */
import { loadEpisode, type AirSnapshot, type EpisodeFile, type EstimatorParams } from '@caw/estimator';
import { campus } from './demoSource';

export interface SourceStatus {
  ok: boolean;
  at: string;
  lastOk?: string;
  error?: string;
}

export interface LiveData {
  snapshot: AirSnapshot;
  meta: EpisodeFile['meta'];
  computedAt: Date;
  status: { stations?: SourceStatus; model?: SourceStatus };
  params?: Partial<EstimatorParams>;
}

interface LivePayload {
  campusId: string;
  computedAt: string;
  snapshotGz: string;
  status: LiveData['status'];
  params?: Partial<EstimatorParams>;
}

/** Why live data isn't showing, in words for the banner. */
export class LiveUnavailable extends Error {}

// Present only after `ampx sandbox` / an Amplify Hosting build writes it; absent in a plain checkout.
const outputsModules = import.meta.glob<{ default: Record<string, unknown> }>('../../amplify_outputs.json');

const QUERY = /* GraphQL */ `
  query GetDashboard($campus: String) {
    getDashboard(campus: $campus)
  }
`;

async function gunzipBase64(b64: string): Promise<string> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** AWSJSON arrives as a JSON string (sometimes double-encoded); unwrap to the object. */
function unwrap(v: unknown): unknown {
  let x = v;
  for (let i = 0; i < 2 && typeof x === 'string'; i++) x = JSON.parse(x);
  return x;
}

export async function loadLive(): Promise<LiveData> {
  const load = outputsModules['../../amplify_outputs.json'];
  if (!load) throw new LiveUnavailable("the AWS backend isn't connected to this build yet");
  const [{ default: outputs }, { Amplify }, { generateClient }] = await Promise.all([
    load(),
    import('aws-amplify'),
    import('aws-amplify/api'),
  ]);
  Amplify.configure(outputs);
  const client = generateClient();
  let raw: unknown;
  try {
    const res = (await client.graphql({ query: QUERY, variables: { campus: campus.id }, authMode: 'identityPool' })) as {
      data?: { getDashboard?: unknown };
    };
    raw = res.data?.getDashboard;
  } catch (e) {
    console.error('getDashboard failed', e);
    throw new LiveUnavailable("we couldn't reach the live data service");
  }
  const payload = unwrap(raw) as LivePayload | null;
  if (!payload) throw new LiveUnavailable('the backend is running but has not computed its first forecast yet (it runs every 15 minutes)');
  const file = JSON.parse(await gunzipBase64(payload.snapshotGz)) as EpisodeFile;
  return {
    snapshot: loadEpisode(file),
    meta: file.meta,
    computedAt: new Date(payload.computedAt),
    status: payload.status ?? {},
    params: payload.params,
  };
}
