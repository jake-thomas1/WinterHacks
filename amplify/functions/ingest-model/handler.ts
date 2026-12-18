import { campus } from '../shared/campus.js';
import { dynamoDb } from '../shared/db.js';
import { emit, EVENTS, tableName } from '../shared/events.js';
import { fetchModel } from '../shared/openmeteo.js';
import { ingestModel } from '../shared/pipeline.js';

const db = dynamoDb(tableName());

export const handler = async () => {
  const result = await ingestModel({ db, campus, fetchModel: (points) => fetchModel(points) });
  await emit(EVENTS.ingested, { source: 'model', ...result });
  return result;
};
