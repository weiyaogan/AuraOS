/**
 * Emulator Identity Probe Tests
 *
 * Tests the `emulatorIdentityProbe` callable function against the
 * local Auth and Functions emulators using two synthetic identities.
 *
 * Run with: npm run test:emulator
 * (which executes: firebase emulators:exec --only auth,functions --project auraos-51095 "node --test src/services/emulator-identity.test.mjs")
 *
 * Requirements:
 * - Firebase Auth Emulator running on localhost:9099
 * - Firebase Functions Emulator running on localhost:5001
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithCustomToken, signOut } from 'firebase/auth';
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions';
import { initializeApp as initializeAdminApp, getApps as getAdminApps, cert } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';

// Test configuration
const PROJECT_ID = 'auraos-51095';
const AUTH_EMULATOR_HOST = 'localhost:9099';
const FUNCTIONS_EMULATOR_HOST = 'localhost:5001';

// Two synthetic test identities (not real accounts)
const TEST_USER_A = {
  uid: 'test-user-a-uid-123',
  email: 'test-a@example.com',
  displayName: 'Test User A',
};

const TEST_USER_B = {
  uid: 'test-user-b-uid-456',
  email: 'test-b@example.com',
  displayName: 'Test User B',
};

let app;
let auth;
let functions;
let adminAuth;

async function createOrGetTestUser(user) {
  // Use Firebase Admin SDK to create user with specific UID in the Auth Emulator
  // The Admin SDK connects to the Auth Emulator via FIREBASE_AUTH_EMULATOR_HOST env var
  try {
    const userRecord = await adminAuth.getUser(user.uid);
    console.log(`[Test] User ${user.uid} already exists, updating`);
    await adminAuth.updateUser(user.uid, {
      email: user.email,
      displayName: user.displayName,
      emailVerified: true,
    });
    return userRecord;
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      console.log(`[Test] Creating user ${user.uid}`);
      return await adminAuth.createUser({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        emailVerified: true,
      });
    }
    throw error;
  }
}

async function createCustomToken(uid) {
  // Create a custom token using the Admin SDK (connects to Auth Emulator)
  return await adminAuth.createCustomToken(uid);
}

async function signInAsUser(user) {
  // Ensure user exists in Auth Emulator
  await createOrGetTestUser(user);

  // Create custom token and sign in
  const token = await createCustomToken(user.uid);
  await signInWithCustomToken(auth, token);

  const currentUser = auth.currentUser;
  assert.ok(currentUser, `User ${user.uid} should be signed in`);
  assert.strictEqual(currentUser.uid, user.uid);
  return currentUser;
}

describe('Emulator Identity Probe', () => {
  before(async () => {
    // Set up Admin SDK to connect to Auth Emulator
    process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_EMULATOR_HOST;

    // Initialize Admin SDK (uses emulator via env var)
    const adminApp = getAdminApps().length === 0
      ? initializeAdminApp({ projectId: PROJECT_ID }, 'emulator-test-admin')
      : getAdminApps()[0];
    adminAuth = getAdminAuth(adminApp);

    // Initialize client SDK for testing
    const firebaseConfig = {
      projectId: PROJECT_ID,
      apiKey: 'demo-api-key', // Emulator accepts any API key
      authDomain: `${PROJECT_ID}.firebaseapp.com`,
    };

    app = getApps().length === 0 ? initializeApp(firebaseConfig, 'emulator-test') : getApps()[0];

    auth = getAuth(app);
    connectAuthEmulator(auth, `http://${AUTH_EMULATOR_HOST}`, { disableWarnings: true });

    functions = getFunctions(app);
    connectFunctionsEmulator(functions, 'localhost', 5001);

    console.log('[Test] Firebase initialized for emulator testing');
  });

  after(async () => {
    if (auth?.currentUser) {
      await signOut(auth);
    }
    // Note: We don't delete the app as other tests may need it
  });

  it('Account A can authenticate and call emulatorIdentityProbe', async () => {
    await signInAsUser(TEST_USER_A);

    const probe = httpsCallable(functions, 'emulatorIdentityProbe');
    const result = await probe({});

    assert.ok(result.data, 'Function should return data');
    assert.strictEqual(result.data.uid, TEST_USER_A.uid, 'Function should return Account A UID');
    assert.strictEqual(result.data.emulator, true, 'Function should indicate emulator mode');
    console.log('[Test] Account A identity verified:', result.data.uid);
  });

  it('Account B can authenticate and call emulatorIdentityProbe', async () => {
    // Sign out A first
    await signOut(auth);

    await signInAsUser(TEST_USER_B);

    const probe = httpsCallable(functions, 'emulatorIdentityProbe');
    const result = await probe({});

    assert.ok(result.data, 'Function should return data');
    assert.strictEqual(result.data.uid, TEST_USER_B.uid, 'Function should return Account B UID');
    assert.strictEqual(result.data.emulator, true, 'Function should indicate emulator mode');
    console.log('[Test] Account B identity verified:', result.data.uid);
  });

  it('Account A sending Account B UID in payload still identifies as Account A', async () => {
    // Sign out B
    await signOut(auth);

    // Sign in as A
    await signInAsUser(TEST_USER_A);

    const probe = httpsCallable(functions, 'emulatorIdentityProbe');
    // Attempt to spoof by sending B's UID in the request payload
    const result = await probe({ userId: TEST_USER_B.uid, spoofAttempt: true });

    assert.ok(result.data, 'Function should return data');
    assert.strictEqual(result.data.uid, TEST_USER_A.uid, 'Function must identify the actual authenticated user (A), not the spoofed UID');
    assert.strictEqual(result.data.emulator, true, 'Function should indicate emulator mode');
    console.log('[Test] Spoofing rejected - caller identified as:', result.data.uid);
  });

  it('Unauthenticated request is rejected', async () => {
    // Sign out A
    await signOut(auth);

    const probe = httpsCallable(functions, 'emulatorIdentityProbe');

    try {
      await probe({});
      assert.fail('Unauthenticated request should have been rejected');
    } catch (error) {
      // Firebase Functions throws HttpsError with code 'unauthenticated'
      assert.ok(error.code === 'unauthenticated' || error.message?.includes('unauthenticated') || error.message?.includes('Authentication required'),
        `Expected unauthenticated error, got: ${error.code ?? error.message}`);
      console.log('[Test] Unauthenticated request correctly rejected');
    }
  });
});