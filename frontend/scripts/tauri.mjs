#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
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

const child = spawn(process.execPath, [cliPath, ...process.argv.slice(2)], {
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
