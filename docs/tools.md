# AuraOS — Development Tools & Frameworks

## 1. Desktop Application Framework

**Tauri 2**
- Creates AuraOS as a desktop application.
- Allows AuraOS to run on Windows and Linux.
- Connects the visual interface to the computer's operating system.
- Helps package AuraOS into installers.

## 2. Frontend (What Users See)

**React**
- Builds AuraOS's visual interface.
- Creates the dashboard, chat window, settings, menus and floating AI companion.
- Updates the interface when the AI performs tasks.

**TypeScript**
- The programming language used to develop the React interface.
- Helps prevent coding mistakes.
- Makes large projects easier to maintain.

**Tailwind CSS**
- Controls the appearance of AuraOS.
- Handles colours, spacing, layouts, themes and styling.
- Helps create a consistent and customizable design.

**Vite**
- Runs the frontend during development.
- Builds and prepares the interface for the finished application.
- Makes development faster.

## 3. Backend (How AuraOS Works)

**Rust**
- Handles communication with Windows and Linux.
- Provides access to system functions, files and applications.
- Manages permissions and sensitive computer operations.
- Handles background processes and native desktop features.
- Helps keep computer-control operations reliable.

**Python**
- Runs the main AI agent system.
- Handles task planning and decision-making.
- Coordinates specialized AI agents.
- Manages complex workflows and error recovery.
- Connects the AI system to other tools and services.

**LangGraph**
- Organizes AI agents and their workflows.
- Allows the AI to break complicated tasks into smaller steps.
- Manages task progress and shared information.
- Supports workflows that pause for user approval.
- Helps agents recover from errors and continue tasks.

## 4. Artificial Intelligence

**Ollama**
- Runs AI models locally on the user's computer.
- Allows AuraOS to work with local AI models.
- Provides an interface for communicating with locally hosted models.

**Cloud AI Provider APIs**
- Connect AuraOS to cloud-based AI models.
- Give AuraOS access to more powerful models when needed.
- Allow different AI providers to be used without depending on just one.

**AI Model Router (Custom AuraOS Component)**
- Selects which AI model should handle each task.
- Automatically chooses between local and cloud models.
- Allows users to manually select their preferred model.
- Considers model capability, speed, availability and computer resources.

## 5. Memory and Data Storage

**SQLite**
- Stores conversations, settings, memories and task history.
- Keeps important information available between sessions.
- Provides a local database without requiring a separate database server.

**Custom AuraOS Memory System**
- Organizes long-term memories and project-specific memories.
- Stores user preferences and useful information.
- Allows users to search, edit, export and delete memories.
- Controls what information the AI can remember.

## 6. Computer and Browser Control

**Playwright**
- Controls supported web browsers.
- Allows AuraOS to click buttons, type text and navigate websites.
- Automates forms, downloads and browser workflows.
- Helps perform web research and online tasks.

**Operating System APIs**
- Allow AuraOS to interact with Windows and Linux.
- Help open applications, manage files and access system information.
- Provide native computer-control functionality.

**Terminal and Command Execution**
- Allows AuraOS to execute approved system commands.
- Supports programming, troubleshooting and system management.
- Must follow permission rules and safety checks.

**Computer Vision (Future Component)**
- Helps AuraOS understand screenshots and visual information.
- Allows it to recognize interface elements.
- Supports visual computer control when direct application integrations are unavailable.

## 7. Development and Quality Assurance

**Git**
- Tracks changes to the project's source code.
- Allows developers to return to previous versions.
- Helps prevent lost work and makes collaboration easier.

**Vitest**
- Tests the frontend code.
- Checks whether individual interface components behave correctly.

**Pytest**
- Tests the Python AI system.
- Checks task planning, memory and agent behaviour.

**Rust Testing Tools**
- Test the Rust backend.
- Check system operations and important application functions.

**OpenCode**
- Acts as the AI coding assistant during development.
- Reads, writes and edits project files.
- Creates application features.
- Runs terminal commands and development tools.
- Helps debug errors and improve existing code.
- Can coordinate specialized coding agents for different parts of AuraOS.

## 8. Installation and Distribution

**Tauri Build Tools**
- Compile the application for Windows and Linux.
- Prepare the application for distribution.

**Platform-Specific Installer Tools**
- Package AuraOS into installers.
- Allow users to install and uninstall AuraOS normally.
- Support the chosen Windows and Linux distribution formats.

## 9. Additional Components to Develop for AuraOS

These are not necessarily third-party frameworks. They are features and systems we will build ourselves.

**Permission and Security Manager**
- Controls what AuraOS is allowed to do.
- Requests approval before sensitive or destructive operations.
- Maintains activity records.

**Multi-Agent Coordinator**
- Assigns tasks to specialized AI agents.
- Coordinates their work.
- Combines their results into one completed task.

**Task Manager**
- Tracks active, completed and failed tasks.
- Supports pausing, resuming and cancelling tasks.
- Manages background activities while AuraOS is running.

**Notification System**
- Displays important updates and approval requests.
- Supports customizable notifications and quiet hours.

**Backup and Recovery System**
- Creates backups of selected AuraOS data.
- Maintains previous versions.
- Helps restore information after failures.

**Update Manager**
- Checks for AuraOS updates.
- Explains important changes.
- Installs approved updates and supports recovery.

**Resource Manager**
- Monitors CPU, RAM, GPU, storage and battery usage.
- Adjusts AI activity according to available hardware resources.

---

## 10. Main Development Tool

**OpenCode will be our primary AI programming assistant.**

It will help us develop, test, debug and maintain the entire AuraOS project.

It is not a replacement for the frameworks above. It uses them to help us build the actual application.

## Summary

| Category | Main tools |
|---|---|
| Desktop application | Tauri 2 |
| Interface | React, TypeScript, Tailwind CSS, Vite |
| Backend | Rust, Python |
| AI agent framework | LangGraph |
| Local AI | Ollama |
| Cloud AI | Provider APIs |
| Model selection | Custom AI Model Router |
| Database | SQLite |
| Browser automation | Playwright |
| Computer control | OS APIs, terminal, computer vision |
| Development | OpenCode, Git |
| Testing | Vitest, Pytest, Rust tests |
| Distribution | Tauri build tools and platform installers |

**Important:** This is the proposed technology stack for AuraOS, not a list of software that must all be installed immediately. We will introduce each tool when its part of the project is ready to be developed.
