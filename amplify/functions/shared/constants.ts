/** Event names on the custom bus. No SDK imports: backend.ts reads these at synth time. */
export const EVENTS = {
  ingested: { source: 'clear-air.ingest', detailType: 'airdata.ingested' },
  windowsUpdated: { source: 'clear-air.compute', detailType: 'windows.updated' },
} as const;
