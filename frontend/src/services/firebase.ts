import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  type Auth,
  setPersistence,
  browserLocalPersistence,
  connectAuthEmulator,
} from 'firebase/auth';
import {
  getFirestore,
  type Firestore,
  connectFirestoreEmulator,
} from 'firebase/firestore';
import {
  getStorage,
  type FirebaseStorage,
  connectStorageEmulator,
} from 'firebase/storage';
import {
  getFunctions,
  type Functions,
  connectFunctionsEmulator,
} from 'firebase/functions';

// Firebase configuration from environment variables
// Use type assertion for Vite's import.meta.env
interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN: string;
  readonly VITE_FIREBASE_PROJECT_ID: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string;
  readonly VITE_FIREBASE_APP_ID: string;
  readonly VITE_GOOGLE_OAUTH_CLIENT_ID: string;
  readonly VITE_GOOGLE_DESKTOP_CLIENT_ID: string;
  readonly VITE_USE_FIREBASE_EMULATOR?: string;
  readonly VITE_FIREBASE_AUTH_EMULATOR_HOST?: string;
  readonly VITE_FIREBASE_FIRESTORE_EMULATOR_HOST?: string;
  readonly VITE_FIREBASE_STORAGE_EMULATOR_HOST?: string;
  readonly VITE_FIREBASE_FUNCTIONS_EMULATOR_HOST?: string;
}

// Extend ImportMeta for Vite
declare global {
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

const viteEnv: Partial<ImportMetaEnv> =
  typeof import.meta !== 'undefined' && (import.meta as any).env ? ((import.meta as any).env as Partial<ImportMetaEnv>) : {};

const firebaseConfig = {
  apiKey: viteEnv.VITE_FIREBASE_API_KEY,
  authDomain: viteEnv.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: viteEnv.VITE_FIREBASE_PROJECT_ID,
  storageBucket: viteEnv.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: viteEnv.VITE_FIREBASE_APP_ID,
  // measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID, // Optional - see notes
};

/**
 * Check if Firebase configuration is complete
 */
export function isFirebaseConfigured(): boolean {
  return !!(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
  );
}

/**
 * Check if emulator mode is explicitly enabled.
 * Fail-closed: if VITE_USE_FIREBASE_EMULATOR is 'true' but emulators are unavailable,
 * initialization will throw rather than silently falling back to live Firebase.
 */
export function isEmulatorMode(): boolean {
  return viteEnv.VITE_USE_FIREBASE_EMULATOR === 'true';
}

/**
 * Firebase app names for isolation.
 * Using a separate named app for emulator mode prevents synthetic auth state
 * from contaminating a real user's session in the default app.
 */
const EMULATOR_APP_NAME = 'auraos-emulator';
const DEFAULT_APP_NAME = '[DEFAULT]';

/**
 * Initialize Firebase app (singleton per mode).
 * Returns the app instance for the active mode.
 */
let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firebaseDb: Firestore | null = null;
let firebaseStorage: FirebaseStorage | null = null;
let firebaseFunctions: Functions | null = null;
let initializationPromise: Promise<void> | null = null;
let activeMode: 'emulator' | 'production' | null = null;

export async function initializeFirebase(): Promise<void> {
  if (initializationPromise) {
    return initializationPromise;
  }

  const requestedMode = isEmulatorMode() ? 'emulator' : 'production';

  // If already initialized in a different mode, this is a programming error.
  // In development with HMR, we allow re-initialization only if the mode matches.
  if (activeMode !== null && activeMode !== requestedMode) {
    throw new Error(
      `Firebase mode mismatch: already initialized as ${activeMode}, requested ${requestedMode}. ` +
      'Restart the application to switch modes.'
    );
  }

  // If already initialized in the same mode, return existing promise.
  if (activeMode === requestedMode && firebaseApp) {
    return Promise.resolve();
  }

  initializationPromise = (async () => {
    if (!isFirebaseConfigured()) {
      console.warn('[Firebase] Configuration incomplete - cloud features disabled');
      activeMode = requestedMode;
      return;
    }

    try {
      // Initialize Firebase App with mode-specific name for isolation
      const appName = requestedMode === 'emulator' ? EMULATOR_APP_NAME : DEFAULT_APP_NAME;
      firebaseApp = getApps().find((app) => app.name === appName) ?? initializeApp(firebaseConfig, appName);

      // Initialize Auth with appropriate persistence for Tauri desktop
      firebaseAuth = getAuth(firebaseApp);

      // Initialize Firestore
      firebaseDb = getFirestore(firebaseApp);

      // Initialize Storage
      firebaseStorage = getStorage(firebaseApp);

      // Initialize Functions
      firebaseFunctions = getFunctions(firebaseApp);

      // Connect to emulators before setPersistence starts Auth rehydration.
      // Otherwise a persisted user triggers a production lookup and Auth can no
      // longer be pointed at the local emulator.
      if (requestedMode === 'emulator') {
        await connectEmulators();
      }

      // Use localStorage-like persistence for Tauri (works in WebView2)
      // browserLocalPersistence uses IndexedDB which works in WebView2
      await setPersistence(firebaseAuth, browserLocalPersistence);

      activeMode = requestedMode;
      console.log(`[Firebase] Initialized successfully in ${requestedMode} mode`);
    } catch (error) {
      console.error('[Firebase] Initialization failed:', error);
      // Clear state on failure so a retry is possible
      firebaseApp = null;
      firebaseAuth = null;
      firebaseDb = null;
      firebaseStorage = null;
      firebaseFunctions = null;
      activeMode = null;
      initializationPromise = null;
      throw error;
    }
  })();

  return initializationPromise;
}

/**
 * Connect all Firebase services to their local emulators.
 * Fail-closed: any connection failure throws rather than falling back to live services.
 */
async function connectEmulators(): Promise<void> {
  if (!firebaseAuth || !firebaseDb || !firebaseStorage || !firebaseFunctions) {
    throw new Error('Firebase services not initialized before emulator connection');
  }

  const authEmulatorHost = viteEnv.VITE_FIREBASE_AUTH_EMULATOR_HOST || 'localhost:9099';
  const firestoreEmulatorHost = viteEnv.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST || 'localhost:8180';
  const storageEmulatorHost = viteEnv.VITE_FIREBASE_STORAGE_EMULATOR_HOST || 'localhost:9199';
  const functionsEmulatorHost = viteEnv.VITE_FIREBASE_FUNCTIONS_EMULATOR_HOST || 'localhost:5001';

  try {
    // Connect Auth Emulator
    connectAuthEmulator(firebaseAuth, `http://${authEmulatorHost}`, { disableWarnings: true });
    console.log(`[Firebase] Auth emulator connected to http://${authEmulatorHost}`);

    // Connect Firestore Emulator
    const [fsHost, fsPortStr] = firestoreEmulatorHost.split(':');
    connectFirestoreEmulator(firebaseDb, fsHost, parseInt(fsPortStr, 10));
    console.log(`[Firebase] Firestore emulator connected to ${firestoreEmulatorHost}`);

    // Connect Storage Emulator
    const [stHost, stPortStr] = storageEmulatorHost.split(':');
    connectStorageEmulator(firebaseStorage, stHost, parseInt(stPortStr, 10));
    console.log(`[Firebase] Storage emulator connected to ${storageEmulatorHost}`);

    // Connect Functions Emulator
    const [fnHost, fnPortStr] = functionsEmulatorHost.split(':');
    connectFunctionsEmulator(firebaseFunctions, fnHost, parseInt(fnPortStr, 10));
    console.log(`[Firebase] Functions emulator connected to ${functionsEmulatorHost}`);
  } catch (error) {
    // Fail-closed: any emulator connection failure aborts initialization
    console.error('[Firebase] Emulator connection failed - failing closed:', error);
    throw new Error(
      `Failed to connect to Firebase emulators. ` +
      `Ensure all emulators are running. ` +
      `Original error: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Get the active Firebase mode.
 */
export function getActiveMode(): 'emulator' | 'production' | null {
  return activeMode;
}

/**
 * Get Firebase Auth instance (initializes if needed)
 */
export function getFirebaseAuth(): Auth | null {
  return firebaseAuth;
}

/**
 * Get Firestore instance (initializes if needed)
 */
export function getFirestoreDb(): Firestore | null {
  return firebaseDb;
}

/**
 * Get Firebase Storage instance (initializes if needed)
 */
export function getFirebaseStorage(): FirebaseStorage | null {
  return firebaseStorage;
}

/**
 * Get Cloud Functions instance (initializes if needed)
 */
export function getFirebaseFunctions(): Functions | null {
  return firebaseFunctions;
}

/**
 * Get current Firebase user (synchronous, may be null if not initialized)
 */
export function getCurrentFirebaseUser() {
  return firebaseAuth?.currentUser ?? null;
}

/**
 * Check if Firebase is initialized and ready
 */
export function isFirebaseReady(): boolean {
  return firebaseAuth !== null && firebaseDb !== null;
}

/**
 * Auth state change listener helper
 */
export function onAuthStateChanged(callback: (user: any | null) => void): () => void {
  if (!firebaseAuth) {
    callback(null);
    return () => {};
  }
  return firebaseAuth.onAuthStateChanged(callback);
}

/**
 * Sign out and clear local state
 */
export async function signOut(): Promise<void> {
  if (firebaseAuth) {
    await firebaseAuth.signOut();
  }
}

/**
 * Convert Firebase User to our UserProfile format
 */
export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerId: string;
  isAnonymous: boolean;
  createdAt: number;
  lastLoginAt: number;
}

export function firebaseUserToProfile(user: any): UserProfile {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    providerId: user.providerData[0]?.providerId ?? 'unknown',
    isAnonymous: user.isAnonymous ?? false,
    createdAt: user.metadata.creationTime ?? Date.now(),
    lastLoginAt: user.metadata.lastSignInTime ?? Date.now(),
  };
}