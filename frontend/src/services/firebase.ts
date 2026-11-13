import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { 
  getAuth, 
  Auth, 
  setPersistence, 
  browserLocalPersistence 
} from 'firebase/auth';
import { 
  getFirestore, 
  Firestore 
} from 'firebase/firestore';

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
  readonly VITE_USE_FIREBASE_EMULATOR?: string;
  readonly VITE_FIREBASE_AUTH_EMULATOR_HOST?: string;
  readonly VITE_FIREBASE_FIRESTORE_EMULATOR_HOST?: string;
}

// Extend ImportMeta for Vite
declare global {
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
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
 * Initialize Firebase app (singleton)
 */
let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firebaseDb: Firestore | null = null;
let initializationPromise: Promise<void> | null = null;

export async function initializeFirebase(): Promise<void> {
  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    if (!isFirebaseConfigured()) {
      console.warn('[Firebase] Configuration incomplete - cloud features disabled');
      return;
    }

    try {
      // Initialize Firebase App
      firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
      
      // Initialize Auth with appropriate persistence for Tauri desktop
      firebaseAuth = getAuth(firebaseApp);
      
      // Use localStorage-like persistence for Tauri (works in WebView2)
      // browserLocalPersistence uses IndexedDB which works in WebView2
      await setPersistence(firebaseAuth, browserLocalPersistence);
      
      // Initialize Firestore
      firebaseDb = getFirestore(firebaseApp);
      
      // Connect to emulators if configured (development only)
      if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
        const authEmulatorHost = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST || 'localhost:9099';
        const firestoreEmulatorHost = import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST || 'localhost:8080';
        
        const { connectAuthEmulator } = await import('firebase/auth');
        const { connectFirestoreEmulator } = await import('firebase/firestore');
        
        connectAuthEmulator(firebaseAuth, `http://${authEmulatorHost}`, { disableWarnings: true });
        connectFirestoreEmulator(firebaseDb, firestoreEmulatorHost.split(':')[0], parseInt(firestoreEmulatorHost.split(':')[1], 10));
        console.log('[Firebase] Connected to emulators');
      }
      
      console.log('[Firebase] Initialized successfully');
    } catch (error) {
      console.error('[Firebase] Initialization failed:', error);
      throw error;
    }
  })();

  return initializationPromise;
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
    createdAt: user.metadata.creationTime ?? Date.now(),
    lastLoginAt: user.metadata.lastSignInTime ?? Date.now(),
  };
}