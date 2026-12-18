import { campus } from '../shared/campus.js';
import { dynamoDb } from '../shared/db.js';
import { tableName } from '../shared/events.js';
import { readLatest } from '../shared/pipeline.js';

const db = dynamoDb(tableName());

/** Returns null until the first compute has run (the web app then shows the demo with a notice). */
export const handler = async (event: { arguments?: { campus?: string | null } }) => {
  return readLatest(db, event.arguments?.campus || campus.id);
};
