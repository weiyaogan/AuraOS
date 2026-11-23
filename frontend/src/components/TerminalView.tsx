import { useEffect, useId, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';

import {
  closeTerminalSession,
  createOutputDecoder,
  createTerminalSession,
  listTerminalShells,
  onTerminalClosed,
  onTerminalOutput,
  resizeTerminalSession,
  writeTerminalSession,
  type TerminalSessionInfo,
  type TerminalShellInfo,
} from '../services/terminal';

export interface TerminalViewProps {
  initialCwd?: string;
  shellId?: string;
  onShellChange?: (shellId: string) => void;
  onCwdChange?: (cwd: string) => void;
  onSessionChange?: (session: TerminalSessionInfo | null) => void;
  /** Smaller default height and tighter spacing for embedded panels. */
  compact?: boolean;
  className?: string;
  /** When true, no session is started (useful for hidden tabs). */
  disabled?: boolean;
}

type TerminalStatus = 'idle' | 'starting' | 'running' | 'closed' | 'error';

const WARNING_KEY = 'auraos.terminal.safety-notice-acknowledged';

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Keep backend error text from injecting ANSI escape sequences into xterm. */
function terminalSafe(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 400);
}

/**
 * Real terminal view. Every byte shown here comes from a native shell started
 * by the Rust backend; there are no simulated commands or canned responses.
 */
export function TerminalView({
  initialCwd,
  shellId,
  onShellChange,
  onCwdChange,
  onSessionChange,
  compact = false,
  className = '',
  disabled = false,
}: TerminalViewProps) {
  const [shells, setShells] = useState<TerminalShellInfo[]>([]);
  const [selectedShellId, setSelectedShellId] = useState(shellId ?? '');
  const [session, setSession] = useState<TerminalSessionInfo | null>(null);
  const [status, setStatus] = useState<TerminalStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [exitNote, setExitNote] = useState<string | null>(null);
  const [restartKey, setRestartKey] = useState(0);
  const [warningVisible, setWarningVisible] = useState(() => {
    try {
      return window.localStorage.getItem(WARNING_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const shellSelectId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const decoderRef = useRef<((base64: string) => string) | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const resizeTimerRef = useRef<number | null>(null);
  const callbacksRef = useRef({ onShellChange, onCwdChange, onSessionChange });
  callbacksRef.current = { onShellChange, onCwdChange, onSessionChange };

  // Discover shells and honour a requested shell id when it is actually
  // installed. Otherwise select the first available shell and tell the parent.
  useEffect(() => {
    let cancelled = false;
    void listTerminalShells()
      .then((found) => {
        if (cancelled) return;
        setShells(found);

        const requested = shellId || 'powershell';
        let chosen = found.find((shell) => shell.id === requested && shell.available);
        if (!chosen) {
          chosen = found.find((shell) => shell.available) ?? undefined;
          if (chosen) callbacksRef.current.onShellChange?.(chosen.id);
        }
        if (!chosen) {
          setError('No supported shell (PowerShell, PowerShell 7 or Command Prompt) was found.');
          setStatus('error');
          return;
        }
        setSelectedShellId(chosen.id);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(describeError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [shellId]);

  // One effect owns the xterm instance, its event listeners and the native
  // session. React StrictMode remounts effects in development; the cleanup
  // below cancels any in-flight create and closes the session it created.
  useEffect(() => {
    const container = containerRef.current;
    if (disabled || !selectedShellId || !container) {
      setStatus('idle');
      if (sessionIdRef.current !== null) {
        sessionIdRef.current = null;
        setSession(null);
        callbacksRef.current.onSessionChange?.(null);
      }
      return;
    }

    let cancelled = false;
    let createdSessionId: string | null = null;
    const unlisteners: Array<() => void> = [];

    const term = new Terminal({
      allowProposedApi: false,
      convertEol: false,
      cursorBlink: true,
      cursorStyle: 'bar',
      fontFamily: '"Cascadia Code", Consolas, "DejaVu Sans Mono", monospace',
      fontSize: 12,
      lineHeight: 1.25,
      scrollback: 2000,
      theme: {
        background: '#0d1511',
        foreground: '#d7e3d8',
        cursor: '#9fd0ad',
        cursorAccent: '#0d1511',
        selectionBackground: '#496957aa',
        black: '#1b2620',
        red: '#d98b8b',
        green: '#9fd0ad',
        yellow: '#d8c48c',
        blue: '#8fadc9',
        magenta: '#b79bc9',
        cyan: '#8cc4bd',
        white: '#d7e3d8',
        brightBlack: '#6f8375',
        brightRed: '#efaaaa',
        brightGreen: '#bce7c8',
        brightYellow: '#efdca8',
        brightBlue: '#aac7e0',
        brightMagenta: '#d4b9de',
        brightCyan: '#a9dcd6',
        brightWhite: '#f2f7f2',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(new WebLinksAddon());
    term.open(container);
    terminalRef.current = term;
    decoderRef.current = createOutputDecoder();

    try {
      fitAddon.fit();
    } catch {
      // Container can be hidden (zero-sized); keep xterm's default geometry.
    }

    const startCols = Math.max(20, term.cols || 80);
    const startRows = Math.max(5, term.rows || 24);

    setStatus('starting');
    setError(null);
    setExitNote(null);
    setSession(null);
    sessionIdRef.current = null;

    const reportError = (cause: unknown) => {
      if (cancelled) return;
      const message = describeError(cause);
      setError(message);
      setStatus('error');
      term.write(`\r\n\x1b[38;2;217;139;139m${terminalSafe(message)}\x1b[0m\r\n`);
    };

    // A failed keystroke is visible but does not mean the shell died.
    const reportWriteError = (cause: unknown) => {
      if (cancelled) return;
      const message = describeError(cause);
      setError(message);
      term.write(`\r\n\x1b[38;2;217;139;139m${terminalSafe(message)}\x1b[0m\r\n`);
    };

    void (async () => {
      try {
        // Register listeners before spawning so early shell output is not lost.
        const [offOutput, offClosed] = await Promise.all([
          onTerminalOutput((payload) => {
            if (cancelled || payload.sessionId !== sessionIdRef.current) return;
            try {
              const text = decoderRef.current?.(payload.data) ?? '';
              if (text) term.write(text);
            } catch (cause) {
              if (!cancelled) setError(`Could not decode terminal output: ${describeError(cause)}`);
            }
          }),
          onTerminalClosed((payload) => {
            if (cancelled || payload.sessionId !== sessionIdRef.current) return;
            sessionIdRef.current = null;
            createdSessionId = null;
            setSession(null);
            setStatus('closed');
            setExitNote(payload.exitCode === null ? null : `Exit code ${payload.exitCode}`);
            callbacksRef.current.onSessionChange?.(null);
            term.write('\r\n\x1b[38;2;143;191;159m[process exited]\x1b[0m\r\n');
          }),
        ]);

        if (cancelled) {
          offOutput();
          offClosed();
          return;
        }
        unlisteners.push(offOutput, offClosed);

        const info = await createTerminalSession({
          shellId: selectedShellId,
          cwd: initialCwd ?? null,
          cols: startCols,
          rows: startRows,
        });

        if (cancelled) {
          // Unmounted while the session was being created: do not leak it.
          void closeTerminalSession(info.sessionId).catch(() => undefined);
          return;
        }

        createdSessionId = info.sessionId;
        sessionIdRef.current = info.sessionId;
        setSession(info);
        setStatus('running');
        callbacksRef.current.onSessionChange?.(info);
        callbacksRef.current.onCwdChange?.(info.cwd);

        try {
          fitAddon.fit();
        } catch {
          // Ignore zero-sized containers.
        }
      } catch (cause) {
        reportError(cause);
      }
    })();

    const dataDisposable = term.onData((data) => {
      const activeId = sessionIdRef.current;
      if (!activeId) return;
      void writeTerminalSession(activeId, data).catch(reportWriteError);
    });

    const resizeDisposable = term.onResize(({ cols, rows }) => {
      const activeId = sessionIdRef.current;
      if (!activeId) return;
      if (resizeTimerRef.current !== null) window.clearTimeout(resizeTimerRef.current);
      resizeTimerRef.current = window.setTimeout(() => {
        resizeTimerRef.current = null;
        if (cancelled) return;
        void resizeTerminalSession(activeId, cols, rows).catch((cause: unknown) => {
          if (!cancelled) setError(describeError(cause));
        });
      }, 80);
    });

    const observer = new ResizeObserver(() => {
      if (cancelled) return;
      try {
        fitAddon.fit();
      } catch {
        // Ignore zero-sized containers.
      }
    });
    observer.observe(container);

    return () => {
      cancelled = true;
      observer.disconnect();
      if (resizeTimerRef.current !== null) {
        window.clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
      dataDisposable.dispose();
      resizeDisposable.dispose();
      for (const unlisten of unlisteners) unlisten();
      const ownedId = createdSessionId;
      sessionIdRef.current = null;
      terminalRef.current = null;
      decoderRef.current = null;
      term.dispose();
      if (ownedId) void closeTerminalSession(ownedId).catch(() => undefined);
    };
  }, [selectedShellId, restartKey, initialCwd, disabled]);

  const handleClose = () => {
    const activeId = sessionIdRef.current;
    if (!activeId) return;
    sessionIdRef.current = null;
    setSession(null);
    setStatus('closed');
    callbacksRef.current.onSessionChange?.(null);
    void closeTerminalSession(activeId).catch((cause: unknown) => setError(describeError(cause)));
  };

  const acknowledgeWarning = () => {
    setWarningVisible(false);
    try {
      window.localStorage.setItem(WARNING_KEY, '1');
    } catch {
      // Storage can be unavailable; the notice simply shows again next time.
    }
  };

  const statusLabel =
    status === 'running'
      ? `Running · ${session?.shellName ?? selectedShellId}`
      : status === 'starting'
        ? 'Starting…'
        : status === 'error'
          ? 'Error'
          : status === 'closed'
            ? 'Closed'
            : 'No session';

  const statusColor =
    status === 'running'
      ? 'bg-[#9fd0ad]'
      : status === 'starting'
        ? 'bg-[#d8c48c]'
        : status === 'error'
          ? 'bg-[#d98b8b]'
          : 'bg-[#6f8375]';

  return (
    <div
      className={`flex flex-col min-h-0 rounded-xl border border-[#2f4438] bg-[#111a16] ${
        compact ? 'h-[280px] p-2' : 'h-[440px] p-3'
      } ${className}`}
    >
      {warningVisible && (
        <div className="mb-2 rounded-lg border border-[#6b5a34]/60 bg-[#2a2417] px-3 py-2 text-[11px] leading-relaxed text-[#e5d6a8]">
          <div className="flex items-start justify-between gap-3">
            <p>
              Terminal sessions run with your current user privileges. They are not sandboxed and
              AuraOS does not request administrator elevation. Commands you type can read or change
              files your account can access.
            </p>
            <button
              type="button"
              onClick={acknowledgeWarning}
              className="flex-shrink-0 rounded border border-[#8a7444] px-2 py-0.5 text-[#e5d6a8] hover:bg-[#3a3120] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9fd0ad]"
              aria-label="Dismiss terminal safety notice"
            >
              I understand
            </button>
          </div>
        </div>
      )}

      <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-[#2f4438] pb-2">
        <label htmlFor={shellSelectId} className="sr-only">
          Shell
        </label>
        <select
          id={shellSelectId}
          value={selectedShellId}
          onChange={(event) => {
            const nextShell = event.target.value;
            setSelectedShellId(nextShell);
            callbacksRef.current.onShellChange?.(nextShell);
          }}
          className="rounded-md border border-[#3c5847] bg-[#18261e] px-2 py-1 text-[12px] text-[#d7e3d8] focus:border-[#9fd0ad] focus:outline-none"
        >
          {shells.length === 0 && <option value="">Detecting shells…</option>}
          {shells.map((shell) => (
            <option key={shell.id} value={shell.id} disabled={!shell.available}>
              {shell.name}
              {shell.available ? '' : ' (not installed)'}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setRestartKey((key) => key + 1)}
          className="rounded-md border border-[#3c5847] px-2.5 py-1 text-[12px] text-[#d7e3d8] hover:bg-[#243a2e] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9fd0ad]"
          title="Close this session and start a fresh one"
        >
          New session
        </button>
        <button
          type="button"
          onClick={() => terminalRef.current?.clear()}
          className="rounded-md border border-[#3c5847] px-2.5 py-1 text-[12px] text-[#d7e3d8] hover:bg-[#243a2e] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9fd0ad]"
          title="Clear the visible terminal output"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={handleClose}
          disabled={!session}
          className="rounded-md border border-[#5b3a3a] px-2.5 py-1 text-[12px] text-[#e3b7b7] hover:bg-[#3a2424] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#d98b8b]"
          title="Terminate the shell process"
        >
          Close
        </button>

        <div className="ml-auto flex min-w-0 items-center gap-2 text-[11px] text-[#9aad9e]">
          <span className={`h-2 w-2 flex-shrink-0 rounded-full ${statusColor}`} aria-hidden="true" />
          <span className="truncate" role="status">
            {statusLabel}
          </span>
        </div>
      </div>

      {error && (
        <div
          className="mb-2 rounded-md border border-[#5b3a3a] bg-[#2b1c1c] px-2 py-1 text-[11px] text-[#e3b7b7]"
          role="alert"
        >
          {error}
        </div>
      )}

      {exitNote && !error && (
        <div className="mb-2 text-[11px] text-[#9aad9e]" role="status">
          {exitNote}
        </div>
      )}

      <div
        ref={containerRef}
        className="min-h-0 w-full flex-1 overflow-hidden rounded-lg border border-[#263a30] bg-[#0d1511]"
        aria-label="Interactive terminal"
      />

      {session && (
        <div className="mt-2 truncate text-[10px] text-[#7f9586]" title={session.cwd}>
          {session.cwd}
        </div>
      )}
      {!session && disabled && (
        <div className="mt-2 text-[11px] text-[#7f9586]">Terminal is hidden. No shell is running.</div>
      )}
    </div>
  );
}

export default TerminalView;
