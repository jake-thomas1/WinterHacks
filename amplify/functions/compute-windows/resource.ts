import { defineFunction } from '@aws-amplify/backend';

/** On `airdata.ingested` (custom bus): fuse stations + model per ground, rank windows, emit `windows.updated`. */
export const computeWindows = defineFunction({
  name: 'compute-windows',
  entry: './handler.ts',
  runtime: 24,
  timeoutSeconds: 60,
  memoryMB: 512,
});
