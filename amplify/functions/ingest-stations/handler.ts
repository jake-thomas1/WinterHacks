import type { Context } from 'aws-lambda';
import { campus } from '../shared/campus.js';
import { dynamoDb } from '../shared/db.js';
import { emit, EVENTS, tableName } from '../shared/events.js';
import { log } from '../shared/log.js';
import { openAq } from '../shared/openaq.js';
import { ingestStations } from '../shared/pipeline.js';

const db = dynamoDb(tableName());

export const handler = async (_event: unknown, context: Context) => {
  const key = process.env.OPENAQ_API_KEY;
  if (!key) log('error', 'OPENAQ_API_KEY secret is not set; stations will go stale and grades fall to D');
  const result = key
    ? await ingestStations({
        db,
        campus,
        openaq: openAq(key),
        deadline: Date.now() + context.getRemainingTimeInMillis() - 30_000,
      })
    : { ok: false, error: 'OPENAQ_API_KEY not set' };
  // Emit even on failure: compute then marks the dashboard degraded instead of silently serving old data.
  await emit(EVENTS.ingested, { source: 'stations', ...result });
  return result;
};
