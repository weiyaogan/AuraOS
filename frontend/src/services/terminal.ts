/**
 * Typed IPC wrappers for the native ConPTY terminal subsystem.
 *
 * The Rust side streams raw PTY bytes as Base64 over Tauri events; decoding
 * helpers below turn those chunks back into text (with UTF-8 state kept across
 * chunks so multi-byte characters are never split incorrectly).
 */

import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export const TERMINAL_OUTPUT_EVENT = 'terminal://output';
export const TERMINAL_CLOSED_EVENT = 'terminal://closed';

export interface TerminalShellInfo {
  id: string;
  name: string;
  executable: string;
  available: boolean;
}

export interface TerminalSessionInfo {
  sessionId: string;
  shellId: string;
  shellName: string;
  cwd: string;
  cols: number;
  rows: number;
}

export interface TerminalOutputEvent {
  sessionId: string;
  /** Base64-encoded raw bytes from the PTY master. */
  data: string;
}

export interface TerminalClosedEvent {
  sessionId: string;
  /** Null when the exit status could not be determined. */
  exitCode: number | null;
}

export interface CreateTerminalSessionParams {
  shellId: string;
  cwd?: string | null;
  cols: number;
  rows: number;
}

function contextError(context: string, error: unknown): Error {
  const detail = error instanceof Error ? error.message : String(error);
  return new Error(`${context}: ${detail}`);
}

export async function listTerminalShells(): Promise<TerminalShellInfo[]> {
  try {
    return await invoke<TerminalShellInfo[]>('terminal_list_shells');
  } catch (error) {
    throw contextError('Could not detect available shells', error);
  }
}

export async function createTerminalSession(
  params: CreateTerminalSessionParams,
): Promise<TerminalSessionInfo> {
  try {
    // Tauri maps snake_case Rust arguments to camelCase keys.
    return await invoke<TerminalSessionInfo>('terminal_create_session', {
      shellId: params.shellId,
      cwd: params.cwd ?? null,
      cols: params.cols,
      rows: params.rows,
    });
  } catch (error) {
    throw contextError('Could not start terminal session', error);
  }
}

export async function writeTerminalSession(sessionId: string, data: string): Promise<void> {
  try {
    await invoke<void>('terminal_write', { sessionId, data });
  } catch (error) {
    throw contextError('Could not write to terminal', error);
  }
}

export async function resizeTerminalSession(
  sessionId: string,
  cols: number,
  rows: number,
): Promise<void> {
  try {
    await invoke<void>('terminal_resize', { sessionId, cols, rows });
  } catch (error) {
    throw contextError('Could not resize terminal', error);
  }
}

export async function closeTerminalSession(sessionId: string): Promise<void> {
  try {
    await invoke<void>('terminal_close', { sessionId });
  } catch (error) {
    throw contextError('Could not close terminal session', error);
  }
}

export async function listTerminalSessions(): Promise<TerminalSessionInfo[]> {
  try {
    return await invoke<TerminalSessionInfo[]>('terminal_list_sessions');
  } catch (error) {
    throw contextError('Could not list terminal sessions', error);
  }
}

/** Listen to output from every terminal session. Returns an unlisten function. */
export async function onTerminalOutput(
  handler: (payload: TerminalOutputEvent) => void,
): Promise<UnlistenFn> {
  return listen<TerminalOutputEvent>(TERMINAL_OUTPUT_EVENT, (event) => handler(event.payload));
}

/** Listen to session exits/closes. Returns an unlisten function. */
export async function onTerminalClosed(
  handler: (payload: TerminalClosedEvent) => void,
): Promise<UnlistenFn> {
  return listen<TerminalClosedEvent>(TERMINAL_CLOSED_EVENT, (event) => handler(event.payload));
}

/** Convenience listener that ignores events for other sessions. */
export async function onSessionOutput(
  sessionId: string,
  handler: (data: string) => void,
): Promise<UnlistenFn> {
  return onTerminalOutput((payload) => {
    if (payload.sessionId === sessionId) {
      handler(payload.data);
    }
  });
}

/** Convenience listener that ignores events for other sessions. */
export async function onSessionClosed(
  sessionId: string,
  handler: (exitCode: number | null) => void,
): Promise<UnlistenFn> {
  return onTerminalClosed((payload) => {
    if (payload.sessionId === sessionId) {
      handler(payload.exitCode);
    }
  });
}

/** Decode a Base64 string into the raw bytes emitted by the Rust PTY reader. */
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/**
 * Create a stateful decoder for one session. Each call consumes one Base64
 * chunk and returns text; incomplete UTF-8 sequences are buffered until the
 * next chunk arrives.
 */
export function createOutputDecoder(): (base64: string) => string {
  const decoder = new TextDecoder('utf-8');
  return (base64: string) => decoder.decode(base64ToBytes(base64), { stream: true });
}

/** One-shot decode helper for tests or non-streaming consumers. */
export function decodeOutputChunk(base64: string): string {
  return createOutputDecoder()(base64);
}
