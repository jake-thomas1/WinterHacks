import { defineAuth } from '@aws-amplify/backend';

/**
 * Cognito is only needed for the (Tier 2) smog-alert subscription.
 * The dashboard itself is public and uses the identity pool's guest role.
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
});
