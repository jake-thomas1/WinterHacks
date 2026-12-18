/** Structured JSON logs (one line per event) so CloudWatch Logs Insights can query them. */
type Level = 'info' | 'warn' | 'error';

export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, msg, ...fields, ts: new Date().toISOString() });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));
