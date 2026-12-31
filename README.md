# OpenFox-se

**Local-LLM-first agentic coding assistant**

Autonomous coding agent for local LLMs with contract-driven execution.

_Session — Criteria tracking, tool calls, and streaming responses_
![Session](docs/screenshots/session.png)

_Providers — Local LLM backend configuration_
![Providers](docs/screenshots/providers.png)

_Workflows — Contract-driven execution pipeline_
![Workflows](docs/screenshots/workflows.png)

## Quick Start

```bash
npm i -g openfox-se
openfox-se
```

On first run, OpenFox-se automatically detects your local LLM backend (vLLM, sglang, ollama, llamacpp) and configures itself.

Dictation and French speech synthesis are included. They start with OpenFox-se and can be turned off in Settings, under Voice.

## What's New in 2.0

- **Multi-Turn Agent Engine** — Completely rewritten agent loop with EventStore as single source of truth. All modes (builder, planner, verifier, sub-agents, compaction) run through the same unified loop.
- **Provider Dialog** — Comprehensive provider configuration UI with thinking mode (`reasoningEffort`), editable kwargs, profile defaults, and preset management.
- **Auto-Retry Patterns** — Replace the old XML protection toggle with configurable pattern matching. Define your own retry triggers in settings.
- **Unified Image Handling** — Automatic vision model fallback for non-vision models. Images are described before each turn so any model can "see" them.
- **Session Metadata** — Unified `session_metadata` tool replaces separate criterion/todo tools. Interactive criteria editor with CRUD and agent badges.
- **Workflow Sub-Groups** — Run individual workflow steps in isolation. New code review phase in the build-verify pipeline.
- **Parallel `edit_file` Safety** — Per-file mutex prevents race conditions when editing multiple files simultaneously.
- **Firefox Support** — Custom thin scrollbars with hover behavior, cross-browser compatible.

## CLI Commands

```bash
# Start server for current project
openfox-se

# Start on custom port
openfox-se --port 8080

# Start without opening browser
openfox-se --no-browser

# Show current configuration
openfox-se config

# Manage LLM providers
openfox-se provider add      # Add new provider
openfox-se provider list     # List configured providers
openfox-se provider use      # Switch active provider
openfox-se provider remove   # Remove provider

# Check the included voice service
openfox-se voice status
```

## CLI Options

| Option                | Description                 | Default       |
| --------------------- | --------------------------- | ------------- |
| `-p, --port <number>` | Specify server port         | 10369         |
| `--no-browser`        | Don't open browser on start | Opens browser |
| `-h, --help`          | Show help message           | -             |
| `-v, --version`       | Show version number         | -             |

## Requirements

- Node.js >= 24.0.0
- Local LLM backend with OpenAI-compatible API:
  - vLLM
  - sglang
  - ollama
  - llamacpp

## Features

- **Plan → Builder Workflow**: Interactive task breakdown followed by autonomous implementation
- **Contract-Driven Execution**: Acceptance criteria serve as immutable contract
- **Workflows**: Declarative multi-step pipelines (agent turns, sub-agents, shell commands, user gates) with conditional transitions. File format and authoring reference: [docs/WORKFLOWS.md](docs/WORKFLOWS.md)
- **Iterative Verification**: Agent loops until all criteria pass
- **LSP Integration**: Immediate feedback on code validity
- **Real-Time Metrics**: Prefill time, generation speed, context usage

## Plugins

OpenFox-se supports plugins loaded from the `plugins` directory inside its configuration folder. A plugin can contribute LLM providers (auth, transport, presets), model metadata, tools, slash commands, skills, workflow transitions, schema-driven settings, notifications, and declarative UI (header/message/composer actions, session badges, panels).

You can install a plugin from the UI by curated registry entry, GitHub URL, npm package name, or local path — then enable, disable, configure, or remove it without restarting OpenFox-se.

Default plugin directories:

- macOS: `~/Library/Application Support/openfox-se/plugins`
- Linux: `${XDG_CONFIG_HOME:-~/.config}/openfox-se/plugins`
- Windows: `%APPDATA%\openfox-se\plugins`

Authoring guide: [docs/PLUGINS.md](docs/PLUGINS.md) — working reference plugin in [examples/hello-plugin](examples/hello-plugin).

- To authenticate with a ChatGPT Plus or Pro account, you can install the [`openfox-se-chatgpt`](https://github.com/arthurlacoste/openfox-chatgpt) plugin.
- To authenticate with a Github copilot account, you can install the [`openfox-se-github-copilot`](https://github.com/JamesDAdams/openfox-github-copilot) plugin.
- To authenticate with a Google Antigravity account, you can install the [`openfox-se-google-antigravity`](https://github.com/JamesDAdams/openfox-google-antigravity) plugin.
- To authenticate with an X (xAI) SuperGrok subscription, you can install the [`openfox-se-xai-supergrok`](https://github.com/Olgean-Group/openfox-xai-supergrok) plugin.
- To use free OpenRouter models, you can install the [`openfox-se-openrouter-free`](https://github.com/JamesDAdams/openfox-openrouter-free) plugin.
- To use free OpenCode models, you can install the [`openfox-se-opencode-free`](https://github.com/JamesDAdams/openfox-opencode-free) plugin.

## Screenshots

_Homepage — Project overview and session history_
![Homepage](docs/screenshots/homepage.png)

_Project Selected — Active session with context stats_
![Project Selected](docs/screenshots/project-selected.png)

_Stats — Prefill time, generation speed, token usage_
![Stats](docs/screenshots/stats.png)

_Terminal — Integrated terminal for running commands_
![Terminal](docs/screenshots/terminal.png)

_Notifications — Event log and system messages_
![Notifications](docs/screenshots/notifications.png)

_Agents — Sub-agent management and execution_
![Agents](docs/screenshots/agents.png)

_General Instructions — Global custom instructions_
![General Instructions](docs/screenshots/general-instructions.png)

_Vision Fallback — Image processing configuration_
![Vision Fallback](docs/screenshots/vision-fallback.png)

## Environment Variables

| Variable                                | Default                    | Description                                                     |
| --------------------------------------- | -------------------------- | --------------------------------------------------------------- |
| `OPENFOX_SE_LLM_URL`                    | `http://localhost:8000/v1` | LLM API base URL                                                |
| `OPENFOX_SE_VLLM_URL`                   | —                          | Deprecated alias for `OPENFOX_SE_LLM_URL`                       |
| `OPENFOX_SE_BACKEND`                    | `unknown`                  | Backend type: `vllm`, `sglang`, `ollama`, `llamacpp`, `unknown` |
| `OPENFOX_SE_BASE_PATH`                  | `/`                        | Web app base path for subpath deployments (e.g. `/openfox-se/`) |
| `OPENFOX_SE_MODEL_NAME`                 | `''`                       | Override default model name                                     |
| `OPENFOX_SE_MAX_CONTEXT`                | `200000`                   | Max context window in tokens                                    |
| `OPENFOX_SE_LLM_TIMEOUT`                | `300000`                   | LLM request timeout in ms                                       |
| `OPENFOX_SE_LLM_IDLE_TIMEOUT`           | `300000`                   | LLM stream idle timeout in ms                                   |
| `OPENFOX_SE_PORT`                       | `10369`                    | Server listen port                                              |
| `OPENFOX_SE_HOST`                       | `127.0.0.1`                | Server bind host                                                |
| `OPENFOX_SE_PUBLIC_URL`                 | —                          | Public origin used to build the MCP OAuth redirect URI          |
| `OPENFOX_SE_WORKDIR`                    | `cwd`                      | Working directory                                               |
| `OPENFOX_SE_DB_PATH`                    | `./openfox-se.db`          | SQLite database path                                            |
| `OPENFOX_SE_LOG_LEVEL`                  | `info`                     | Log level: `debug`, `info`, `warn`, `error`                     |
| `OPENFOX_SE_REASONING_EFFORT`           | —                          | Reasoning effort (e.g. `none`, `low`, `medium`, `high`)         |
| `OPENFOX_SE_DEV`                        | `false`                    | Enable dev mode                                                 |
| `OPENFOX_SE_MODE`                       | `production`               | Force mode: `production`, `development`, `test`                 |
| `OPENFOX_SERVICE`                       | `false`                    | Run as systemd service (suppresses browser open)                |
| `OPENFOX_SE_GIT_POLL_INTERVAL`          | `10000`                    | Git status poll interval in ms                                  |
| `OPENFOX_SE_DISABLE_AUTO_SESSION_TITLE` | `false`                    | Disable automatic session title generation                      |

## License

MIT
