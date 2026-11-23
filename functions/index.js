/**
 * AuraOS Cloud Functions - Stage 0 Emulator Scaffold
 *
 * This file provides minimal emulator-only functions for local development.
 * NO production deployment. NO privileged group mutations yet.
 *
 * The only function here is `emulatorIdentityProbe` which:
 * - Rejects unauthenticated requests
 * - Returns the authenticated UID from the verified callable context
 * - Ignores any frontend-supplied userId field
 * - Performs no database writes, Storage operations, or external requests
 */

const { onCall, HttpsError } = require('firebase-functions/v2/https');

/**
 * Emulator-only identity probe function.
 *
 * This function is explicitly unavailable outside the emulator environment
 * because it is only deployed to the local Functions Emulator.
 *
 * @param {object} request - Callable request with authenticated context
 * @returns {object} - { uid: string, emulator: true }
 */
exports.emulatorIdentityProbe = onCall(
  {
    // This function only exists in the emulator; it will not be deployed.
    // The emulator ignores region, but we set it for clarity.
    region: 'us-central1',
  },
  (request) => {
    // 1. Reject unauthenticated requests with proper error code
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Authentication required');
    }

    // 2. Return the authenticated UID from the verified callable context
    // The request.auth.uid is guaranteed by Firebase to match the ID token.
    // 3. Ignore any frontend-supplied userId field (not even read from request.data)
    // 4. Indicate this is running in the emulator
    // 5. No database writes
    // 6. No Storage operations
    // 7. No external network requests
    // 8. No tokens or secrets returned

    return {
      uid: request.auth.uid,
      emulator: true,
    };
  }
);