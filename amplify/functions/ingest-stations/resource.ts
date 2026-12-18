import { defineFunction, secret } from '@aws-amplify/backend';

/** Every 15 min (EventBridge rule in backend.ts): OpenAQ readings within 25 km of campus → DynamoDB. */
export const ingestStations = defineFunction({
  name: 'ingest-stations',
  entry: './handler.ts',
  runtime: 24,
  // ~60 stations at OpenAQ's 60 requests/minute.
  timeoutSeconds: 240,
  memoryMB: 256,
  environment: { OPENAQ_API_KEY: secret('OPENAQ_API_KEY') },
});
