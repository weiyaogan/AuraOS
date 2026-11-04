# AuraOS — Technical Architecture Specification

**Version:** 1.3  
**Date:** 4 November 2026  
**Status:** Planning

## 1. Architecture Overview

AuraOS will use a **modular architecture**. Each major system will work as a separate module while communicating through a central coordination system.

This makes AuraOS easier to develop, maintain and expand.

## 2. Proposed Technology Stack

| Component | Technology |
|---|---|
| Desktop framework | Tauri 2 |
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| Frontend build tool | Vite |
| Main backend | Rust |
| AI engine | Python |
| Agent framework | LangGraph |
| Database | SQLite |
| Browser automation | Playwright |
| Computer control | OS APIs + visual control |
| Coding assistant | OpenCode |
| Version control | Git |

These are the selected architecture choices for planning. They can be reviewed if development reveals technical problems.

## 3. System Modules

1. Desktop application
2. User interface
3. Core system
4. AI brain and model manager
5. Multi-agent system
6. Memory system
7. Computer control
8. Browser automation
9. Security and permissions
10. Background task manager
11. Notifications
12. Backup and update manager
13. Resource manager

## 4. Communication Architecture

- React communicates with Rust through Tauri.
- Rust communicates with Python through local JSON-RPC over standard input/output.
- A central messaging system coordinates modules.
- Agents may communicate directly when appropriate and permitted.

## 5. Data and Storage

- Local-first storage.
- SQLite for structured application data.
- User files remain on their original storage by default.
- Users control their data.
- Data export and deletion must be supported.
- No private files are uploaded without permission.

## 6. CONFIRMED DECISIONS

### 6.1 Operating System Support

**Initial release:**
- Windows 10 (64-bit).
- Windows 11 (64-bit).
- Linux Mint Cinnamon (64-bit).

**Future expansion:**
- Linux support will expand gradually.
- Popular and technically compatible distributions will be prioritised.
- Other desktop environments will be considered after the initial release.

### 6.2 Hardware Compatibility

- One consistent AuraOS version for all supported computers.
- No separate editions for older and newer computers.
- Designed to support a broad range of hardware.
- Automatically detect CPU, RAM, GPU, storage and OS capabilities at startup.
- Automatically adapt resource usage.
- Unsupported features will appear disabled with an explanation.
- Test on older, mid-range and powerful computers.

### 6.3 AI Providers

- Support multiple cloud AI providers.
- Initial planned providers: OpenAI, Google Gemini and Anthropic Claude.
- Allow additional providers through flexible integration.
- Users can select providers manually or use automatic model routing.
- Support both local and cloud AI architectures.

### 6.4 Voice System

- Speech recognition.
- Text-to-speech.
- Offline voice features where supported.
- No wake-word activation.
- Voice input is activated by the user.

### 6.5 Computer Control

Use a hybrid system:
- Native operating system APIs.
- Mouse and keyboard control.
- Screenshot-based visual understanding.
- Terminal and scripts.

### 6.6 Installation

- Windows: `.exe` installer.
- Linux: `.deb` and AppImage.
- Support installation, updating and uninstallation.

## 7. POSTPONED DECISIONS

These decisions are intentionally postponed and must not be treated as confirmed.

1. **Local AI runtime:** Choosing the technology for running local AI models.
2. **Cloud synchronization:** Choosing the synchronization method and detailed design.
3. **Open-source licence:** Selecting the final licence, such as GPL-3.0.
4. **Source-code distribution:** Final confirmation of how source code will be published and distributed.

These decisions can be revisited later.

## 8. OTHER UNDECIDED TECHNICAL DETAILS

These still need decisions or technical research:

1. Exact minimum and recommended hardware specifications.
2. Specific cloud AI provider integration methods and APIs.
3. Speech recognition and text-to-speech technologies.
4. Wake-word technology is not required.
5. Detailed visual computer-control implementation.
6. Exact Linux distribution expansion schedule.
7. Final security implementation and encryption technologies.
8. Detailed update and recovery implementation.
9. Final testing tools and automated testing strategy.

## 9. Development Structure

Proposed project structure:

```text
AuraOS/
├── desktop/
├── frontend/
├── backend/
├── ai-engine/
├── agents/
├── modules/
│   ├── memory/
│   ├── computer-control/
│   ├── browser/
│   ├── security/
│   ├── notifications/
│   ├── backups/
│   └── resource-manager/
├── database/
├── tests/
└── documentation/
```

## 10. Development Order

1. Project foundation and development environment.
2. Desktop application and user interface.
3. Rust backend and module communication.
4. AI engine and model manager.
5. Agent coordination system.
6. Memory and database.
7. Computer control and browser automation.
8. Security and permission system.
9. Voice system.
10. Background tasks and notifications.
11. Backup, updates and resource management.
12. Hardware compatibility testing.
13. Final integration and release preparation.

## 11. Development Rules

- Keep modules independent where practical.
- Prioritise security and user permission.
- Never perform sensitive actions without required approval.
- Keep user data local by default.
- Avoid unnecessary background resource usage.
- Unsupported hardware features must be handled clearly.
- Test changes before releasing them.
- Keep the architecture expandable.

---

**Document status:** Planning in progress. Confirmed decisions are separated from postponed and undecided items. No postponed decision should be assumed to have been selected.
