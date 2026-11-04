# AuraOS — Confirmed Technical Architecture

**Version:** 1.4  
**Date:** 4 November 2026  
**Status:** Confirmed decisions

## 1. Architecture

- Modular architecture.
- Central coordination with controlled direct communication between modules.
- Hybrid AI brain coordinating specialised agents.
- One consistent AuraOS version across supported computers.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Desktop framework | Tauri 2 |
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| Build tool | Vite |
| Backend | Rust |
| AI engine | Python |
| Agent framework | LangGraph |
| Database | SQLite |
| Browser automation | Playwright |
| Computer control | OS APIs + visual control |
| Coding assistant | OpenCode |
| Version control | Git |

## 3. Operating System Support

**Initial release:**
- Windows 10 (64-bit).
- Windows 11 (64-bit).
- Linux Mint Cinnamon (64-bit).

**Future expansion:**
- Expand Linux distribution support gradually.
- Prioritise popular and technically compatible distributions.
- Add other desktop environments after the initial release.

## 4. Hardware Compatibility

- Support a broad range of computers.
- No separate editions for different hardware levels.
- Automatically detect CPU, RAM, GPU, storage and OS capabilities at startup.
- Automatically adapt resource usage.
- Unsupported features appear disabled with an explanation.
- Test on older, mid-range and powerful computers.

## 5. AI Provider Support

- Multiple cloud AI providers.
- Initial planned providers: OpenAI, Google Gemini and Anthropic Claude.
- Flexible support for additional providers.
- Manual provider selection and automatic model routing.
- Support local and cloud AI architectures.

## 6. Voice System

- Speech recognition.
- Text-to-speech.
- Offline voice features where supported.
- No wake-word activation.
- Users activate voice input themselves.

## 7. Computer Control

Hybrid computer control using:
- Native operating system APIs.
- Mouse and keyboard control.
- Screenshot-based visual understanding.
- Terminal and scripts.

## 8. Installation

- Windows: `.exe` installer.
- Linux: `.deb` and AppImage.
- Support installation, updates and uninstallation.

## 9. Data and Communication

- Local-first storage.
- SQLite for structured application data.
- User files remain local by default.
- React communicates with Rust through Tauri.
- Rust communicates with Python through local JSON-RPC over standard input/output.
- Central messaging system coordinates modules.

## 10. Main System Modules

1. Desktop application.
2. User interface.
3. Core system.
4. AI brain and model manager.
5. Multi-agent system.
6. Memory system.
7. Computer control.
8. Browser automation.
9. Security and permissions.
10. Background task manager.
11. Notifications.
12. Backup and update manager.
13. Resource manager.

## 11. Development Order

1. Project foundation.
2. Desktop application and interface.
3. Backend and communication.
4. AI engine and model manager.
5. Agent coordination.
6. Memory and database.
7. Computer control and browser automation.
8. Security and permissions.
9. Voice system.
10. Background tasks and notifications.
11. Backup, updates and resource management.
12. Hardware testing.
13. Final integration and release.

## 12. Development Rules

- Keep modules independent where practical.
- Protect user data and privacy.
- Require approval for sensitive actions.
- Keep user data local by default.
- Avoid unnecessary resource usage.
- Handle unsupported features clearly.
- Test changes before release.
- Keep the architecture expandable.
