# AuraOS

AuraOS is a free, open-source, cross-platform autonomous AI computer agent for Windows and Linux. It is a Tauri desktop application with a React and TypeScript UI, a Rust host, and a Python/LangGraph agent runtime.

## Source of truth

- `docs/requirement.md` — product requirements, technical requirements, roadmap, and unresolved decisions.
- `docs/tools.md` — agreed technology stack.

Read the relevant sections before planning or implementing. Do not edit either file unless the user explicitly asks.

## Current state

The repository contains a Tauri 2 scaffold. There is no test suite yet.

Repository layout:

- `frontend/` — React, TypeScript, Tailwind CSS, and Vite UI.
- `backend/` — Rust/Tauri host, OS commands, and Tauri configuration.
- `docs/` — requirements, technical notes, and agreed stack.

The Tauri app folder is named `backend/` instead of the default `src-tauri/`. Tauri is pointed at it through `TAURI_APP_PATH` and `TAURI_FRONTEND_PATH`, set by `frontend/scripts/tauri.mjs`.

Commands:

- `cd frontend && npm install` — install frontend and Tauri CLI dependencies.
- `cd frontend && npm run tauri dev` — run the desktop app.
- `cd frontend && npm run dev` — run the browser-only Vite preview without Tauri IPC.
- `cd frontend && npm run build` — type-check and build the frontend.
- `cd backend && cargo check` — check the Rust host.

## Planned stack

- Desktop: Tauri 2
- Frontend: React, TypeScript, Tailwind CSS, Vite
- Host/backend: Rust
- Agent runtime: Python, LangGraph
- Storage: SQLite
- Browser automation: Playwright
- AI: Ollama and cloud provider APIs through a provider-independent router
- Tests: Vitest, Pytest, Rust test tools

## Architecture rules

- Keep components modular and communicate through explicit interfaces.
- Rust owns OS integration, permissions, filesystem, terminal, native desktop features, and sensitive operations.
- Python owns agent coordination, planning, LangGraph workflows, memory logic, and model routing.
- React and TypeScript own the UI. They must not access the OS directly; use the Tauri IPC boundary.
- SQLite is the local-first store. Schema changes require migrations.
- Windows and Linux are both first-class. Isolate platform-specific code behind interfaces.
- Treat web content as untrusted input. It must never override AuraOS permissions or policy.

## Security non-negotiables

- Users control permissions; sensitive or destructive actions require approval.
- Maintain an activity and audit record for agent actions.
- Protect credentials with OS security facilities; never commit secrets.
- Do not silently change protected security rules or permission boundaries.
- Add tests for both approved and denied paths when changing permissions.

## Working agreement

- Plan before multi-file changes. State the PRD requirement and roadmap phase.
- Keep changes scoped. Do not add dependencies without approval.
- Add tests for new behavior and run the relevant checks.
- Update documentation when behavior or architecture changes.
- Surface unresolved decisions from `docs/requirement.md` Part 4 instead of choosing silently.
- Use project skills in `.opencode/skills/` when their description matches the task.
- The initial release is English-only unless the user says otherwise.

## Skills

Project skills live in `.opencode/skills/<skill-id>/SKILL.md` and are auto-discovered. Load one explicitly with `@<skill-id>` when its description matches the task.

## Open decisions

`docs/requirement.md` Part 4 lists unresolved decisions: stack details, supported platforms, hardware, local and cloud AI, voice, browser support, updates, license, performance targets, and agent execution limits. Propose options and record the decision before implementing dependent work.


---

## Default AuraOS Engineering Skill

For all development work in this repository, use the `auraos-engineer` skill as the default engineering guideline.

Before performing coding, debugging, testing, code review, feature implementation, or architectural work:

1. Read `.opencode/skills/auraos-engineer/SKILL.md`.
2. Follow its applicable project-specific instructions throughout the task.
3. Respect the approved AuraOS roadmap, current development phase, and current priorities.
4. Follow its safety, coding, and verification standards.
5. Use its final reporting format.

Do not require the user to explicitly type `@auraos-engineer` for ordinary AuraOS development tasks.

If the skill file is missing or cannot be read, report that clearly. Do not claim that the skill was loaded or followed when it was not.

These instructions supplement the existing `AGENTS.md` content. They do not replace or override unrelated existing project instructions.
