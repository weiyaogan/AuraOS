/**
 * Firestore Security Rules Tests
 * 
 * Tests the firestore.rules file using the Firebase Rules Unit Testing library.
 * Run with: firebase emulators:exec --only firestore --project auraos-51095 "node --test src/services/firestore-rules.test.mjs"
 * 
 * Requires Firebase Emulator running on localhost:8180
 * Start with: firebase emulators:start --only firestore
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let testEnv;

const PROJECT_ID = 'auraos-51095';
const USER_A_UID = 'user-a-uid-123';
const USER_B_UID = 'user-b-uid-456';

// Helper to create a user profile document
function createUserProfile(uid, overrides = {}) {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: `User ${uid.slice(-4)}`,
    photoURL: null,
    emailVerified: false,
    providerId: 'google.com',
    isAnonymous: false,
    createdAt: Date.now(),
    lastLoginAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

describe('Firestore Security Rules', () => {
  before(async () => {
    // Read rules file from project root (go up from frontend/src/services to project root)
    const rulesPath = path.resolve(__dirname, '../../../firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');
    
    // Initialize test environment with the rules file and emulator connection
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: rules,
        host: '127.0.0.1',
        port: 8180,
      },
    });
  });

  after(async () => {
    await testEnv.cleanup();
  });

  describe('User Profile Access - Authenticated Users', () => {
    let unauthDb;

    before(async () => {
      unauthDb = testEnv.unauthenticatedContext().firestore();
    });

    it('User A can read their own profile', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // First create the document as admin (bypass rules)
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // Now test read with User A's auth
      await assertSucceeds(ref.get());
    });

    it('User A CANNOT read User B profile', async () => {
      // Create fresh contexts for this test
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const userBAuth = testEnv.authenticatedContext(USER_B_UID);
      
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_B_UID);
      
      // Create User B's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_B_UID).set(createUserProfile(USER_B_UID));
      });
      
      // User A should NOT be able to read User B's profile
      await assertFails(ref.get());
    });

    it('User B CANNOT read User A profile', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const userBAuth = testEnv.authenticatedContext(USER_B_UID);
      
      const db = userBAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Create User A's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // User B should NOT be able to read User A's profile
      await assertFails(ref.get());
    });

    it('Unauthenticated users CANNOT read any profile', async () => {
      const ref = unauthDb.collection('users').doc(USER_A_UID);
      
      // Create profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // Unauthenticated should fail
      await assertFails(ref.get());
    });
  });

  describe('User Profile Creation', () => {
    it('User A can create their own profile (document does not exist)', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Ensure document doesn't exist
      await testEnv.clearFirestore();
      
      await assertSucceeds(ref.set(createUserProfile(USER_A_UID)));
    });

    it('User A CANNOT create User B profile', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_B_UID);
      
      await testEnv.clearFirestore();
      
      await assertFails(ref.set(createUserProfile(USER_B_UID)));
    });

    it('User A CAN update their own existing profile using set()', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Pre-create the document as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // Now use set() to update - this is treated as an update when doc exists, should succeed
      const updatedProfile = createUserProfile(USER_A_UID, { displayName: 'Updated Name' });
      await assertSucceeds(ref.set(updatedProfile));
    });
  });

  describe('User Profile Updates', () => {
    it('User A can update their own profile with allowed fields', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Create User A's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // Update allowed fields
      await assertSucceeds(ref.update({
        displayName: 'New Name',
        photoURL: 'https://example.com/photo.jpg',
        updatedAt: Date.now(),
      }));
    });

    it('User A can update lastLoginAt', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Create User A's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      await assertSucceeds(ref.update({
        lastLoginAt: Date.now(),
        updatedAt: Date.now(),
      }));
    });

    it('User A CANNOT update another user\'s profile', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const userBAuth = testEnv.authenticatedContext(USER_B_UID);
      
      // Create User B's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_B_UID).set(createUserProfile(USER_B_UID));
      });
      
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_B_UID);
      
      await assertFails(ref.update({
        displayName: 'Hacked Name',
        updatedAt: Date.now(),
      }));
    });

    it('User A CANNOT change uid field', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Create User A's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // Try to change uid - should fail
      await assertFails(ref.update({
        uid: USER_B_UID,
        updatedAt: Date.now(),
      }));
    });

    it('User A CANNOT add arbitrary fields', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Create User A's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      // Try to add a field not in the allowlist
      await assertFails(ref.update({
        maliciousField: 'hack attempt',
        updatedAt: Date.now(),
      }));
    });

    it('Unauthenticated users CANNOT update profiles', async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      const ref = unauthDb.collection('users').doc(USER_A_UID);
      
      // Create profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      await assertFails(ref.update({
        displayName: 'Hacked',
        updatedAt: Date.now(),
      }));
    });
  });

  describe('User Profile Deletion', () => {
    it('Authenticated users CANNOT delete profiles', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID);
      
      // Create User A's profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      await assertFails(ref.delete());
    });

    it('Unauthenticated users CANNOT delete profiles', async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      const ref = unauthDb.collection('users').doc(USER_A_UID);
      
      // Create profile as admin
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await context.firestore().collection('users').doc(USER_A_UID).set(createUserProfile(USER_A_UID));
      });
      
      await assertFails(ref.delete());
    });
  });

  describe('Unknown Collections', () => {
    it('Authenticated users CANNOT access unknown collections', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('unknown_collection').doc('some-doc');
      
      await assertFails(ref.set({ test: 'data' }));
      await assertFails(ref.get());
      await assertFails(ref.update({ test: 'data' }));
      await assertFails(ref.delete());
    });

    it('Unauthenticated users CANNOT access unknown collections', async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      const ref = unauthDb.collection('unknown_collection').doc('some-doc');
      
      await assertFails(ref.set({ test: 'data' }));
      await assertFails(ref.get());
    });
  });

  describe('Subcollections (if any)', () => {
    it('Subcollections under users are denied by default', async () => {
      const userAAuth = testEnv.authenticatedContext(USER_A_UID);
      const db = userAAuth.firestore();
      const ref = db.collection('users').doc(USER_A_UID).collection('subcollection').doc('doc');
      
      await assertFails(ref.set({ test: 'data' }));
      await assertFails(ref.get());
    });
  });
});