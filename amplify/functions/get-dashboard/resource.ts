import { defineFunction } from '@aws-amplify/backend';

/** AppSync resolver for the `getDashboard` query: serves the latest computed snapshot. */
export const getDashboard = defineFunction({
  name: 'get-dashboard',
  entry: './handler.ts',
  runtime: 24,
  timeoutSeconds: 10,
  memoryMB: 256,
});
