import { campus } from '../shared/campus.js';
import { dynamoDb } from '../shared/db.js';
import { emit, EVENTS, tableName } from '../shared/events.js';
import { computeWindows } from '../shared/pipeline.js';

const db = dynamoDb(tableName());

export const handler = async () => {
  const { computedAt, dashboard } = await computeWindows({ db, campus });
  const detail = {
    campusId: campus.id,
    computedAt,
    degraded: dashboard.status.degraded,
    windows: dashboard.windows.map((w) => ({ groundId: w.groundId, start: w.start, end: w.end, pSafe: w.pSafe, grade: w.grade })),
  };
  // Tier 2: scheduleAlerts subscribes to this to create/delete one-time EventBridge Scheduler schedules.
  await emit(EVENTS.windowsUpdated, detail);
  return detail;
};
