/** Publish to the custom EventBridge bus (`clear-air-bus`): the glue between the Lambdas. */
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { EVENTS } from './constants.js';
import { errMsg, log } from './log.js';

export { EVENTS };

const client = new EventBridgeClient({});

export async function emit(ev: (typeof EVENTS)[keyof typeof EVENTS], detail: Record<string, unknown>): Promise<void> {
  const bus = process.env.CLEAR_AIR_BUS_NAME;
  if (!bus) throw new Error('CLEAR_AIR_BUS_NAME not set');
  try {
    const r = await client.send(
      new PutEventsCommand({
        Entries: [{ EventBusName: bus, Source: ev.source, DetailType: ev.detailType, Detail: JSON.stringify(detail) }],
      }),
    );
    if (r.FailedEntryCount) throw new Error(r.Entries?.[0]?.ErrorMessage ?? 'PutEvents failed');
    log('info', 'event emitted', { detailType: ev.detailType });
  } catch (e) {
    log('error', 'event emit failed', { detailType: ev.detailType, error: errMsg(e) });
    throw e;
  }
}

export const tableName = (): string => {
  const t = process.env.AIR_TABLE_NAME;
  if (!t) throw new Error('AIR_TABLE_NAME not set');
  return t;
};
