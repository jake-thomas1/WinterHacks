import { defineFunction } from '@aws-amplify/backend';

/** Hourly (EventBridge rule in backend.ts): Open-Meteo air quality + weather at every ground and station → DynamoDB. */
export const ingestModel = defineFunction({
  name: 'ingest-model',
  entry: './handler.ts',
  runtime: 24,
  timeoutSeconds: 120,
  memoryMB: 256,
});
