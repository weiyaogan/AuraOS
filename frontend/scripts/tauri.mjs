#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptDir, '..');
const backendDir = path.resolve(frontendDir, '..', 'backend');
const cliPath = path.join(
  frontendDir,
  'node_modules',
  '@tauri-apps',
  'cli',
  'tauri.js',
);

if (!existsSync(cliPath)) {
  console.error('Tauri CLI not found. Run "npm install" inside frontend/ first.');
  process.exit(1);
}

const cliArgs = [...process.argv.slice(2)];

// Emulator builds need explicit local origins in the WebView CSP. Keep normal
// production builds unchanged by supplying this as a build-time config merge.
if (process.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
  // The Functions emulator's Admin SDK uses the CLI's legacy default bucket.
  // Match it in emulator builds so finalize sees the object uploaded by the UI.
  const emulatorProjectId = process.env.VITE_FIREBASE_PROJECT_ID || 'auraos-51095';
  const emulatorStorageBucket =
    process.env.VITE_FIREBASE_EMULATOR_STORAGE_BUCKET || `${emulatorProjectId}.appspot.com`;
  process.env.VITE_FIREBASE_STORAGE_BUCKET = emulatorStorageBucket;
  console.log(`[tauri] emulator storage bucket: ${emulatorStorageBucket}`);

  const baseConfig = JSON.parse(readFileSync(path.join(backendDir, 'tauri.conf.json'), 'utf8'));
  const baseCsp = baseConfig.app?.security?.csp;
  if (typeof baseCsp !== 'string' || !baseCsp.includes('connect-src')) {
    console.error('Tauri CSP is missing connect-src; cannot enable emulator origins.');
    process.exit(1);
  }

  const hosts = [
    process.env.VITE_FIREBASE_AUTH_EMULATOR_HOST || 'localhost:9099',
    process.env.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST || 'localhost:8180',
    process.env.VITE_FIREBASE_STORAGE_EMULATOR_HOST || 'localhost:9199',
    process.env.VITE_FIREBASE_FUNCTIONS_EMULATOR_HOST || 'localhost:5001',
  ];
  const origins = hosts.flatMap((host) => [`http://${host}`, `ws://${host}`]);
  const csp = baseCsp.replace(
    /(connect-src[^;]*)(;)/,
    (_match, directive, semicolon) => `${directive} ${origins.join(' ')}${semicolon}`
  );

  cliArgs.push('--config', JSON.stringify({ app: { security: { csp } } }));
  console.log(`[tauri] emulator CSP origins: ${origins.join(', ')}`);
}

const child = spawn(process.execPath, [cliPath, ...cliArgs], {
  cwd: frontendDir,
  env: {
    ...process.env,
    TAURI_APP_PATH: backendDir,
    TAURI_FRONTEND_PATH: frontendDir,
  },
  stdio: 'inherit',
});

child.on('error', (error) => {
  console.error(`Failed to start the Tauri CLI: ${error.message}`);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 1);
});
