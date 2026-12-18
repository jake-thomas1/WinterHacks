import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { getDashboard } from '../functions/get-dashboard/resource';

/**
 * AppSync API. The dashboard is public: guests (Cognito identity pool, unauthenticated role)
 * may call `getDashboard`. The stale simulator runs in the browser on the returned snapshot
 * with the same estimator code, so it needs no server call.
 */
const schema = a.schema({
  getDashboard: a
    .query()
    .arguments({ campus: a.string() })
    .returns(a.json())
    .handler(a.handler.function(getDashboard))
    .authorization((allow) => [allow.guest(), allow.authenticated()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'identityPool' },
});
