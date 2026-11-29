# Supported AI Coding Agents

`web-shield-skill` follows the open [Agent Skills](https://agentskills.io) directory specification (`skills/web-shield/SKILL.md`), plus native plugin manifests for **Google Antigravity** (`plugin.json`) and **Claude Code** (`.claude-plugin/`).

## 1. Install via `npx skills` (70+ Agents)

```bash
# Interactive agent picker
npx skills add kietvnqtb02465-ctrl/web-shield-skill

# Direct install for specific agents (Project scope)
npx skills add kietvnqtb02465-ctrl/web-shield-skill -a antigravity -a cursor -a codex -a opencode -y

# Global user install
npx skills add kietvnqtb02465-ctrl/web-shield-skill -a claude-code -g -y
```

## 2. Install via Built-in Cross-Platform Installer (Zero External Packages)

```bash
git clone https://github.com/kietvnqtb02465-ctrl/web-shield-skill.git
cd web-shield-skill

# Install into a project (.agents/skills, .claude/skills, .opencode/skills, etc.)
node scripts/install.mjs --project /path/to/your-webapp --agent antigravity
node scripts/install.mjs --project /path/to/your-webapp --agent cursor --agent claude --agent opencode

# Install globally for your user profile
node scripts/install.mjs --global --agent codex --agent claude --agent antigravity

# List all supported agent IDs and paths
node scripts/install.mjs --list-agents
```

## 3. Claude Code Native Marketplace

```text
/plugin marketplace add kietvnqtb02465-ctrl/web-shield-skill
/plugin install web-shield-skill@web-shield-skill
```

## Agent Path Matrix

| Agent | `--agent` Flag | Project Directory | Global Directory |
| --- | --- | --- | --- |
| **Google Antigravity** | `antigravity` | `.agents/skills` | `~/.gemini/antigravity/skills` |
| **OpenAI Codex** | `codex` | `.agents/skills` | `~/.agents/skills` |
| **Claude Code** | `claude` / `claude-code` | `.claude/skills` | `~/.claude/skills` |
| **Cursor** | `cursor` | `.agents/skills` | `~/.cursor/skills` |
| **OpenCode** | `opencode` | `.opencode/skills` | `~/.config/opencode/skills` |
| **Windsurf** | `windsurf` | `.windsurf/skills` | `~/.codeium/windsurf/skills` |
| **GitHub Copilot** | `copilot` | `.github/skills` | `~/.copilot/skills` |
| **Gemini CLI** | `gemini` | `.gemini/skills` | `~/.gemini/skills` |
| **Cline / Roo Code / Kiro / Amp** | `cline`, `roo`, `kiro`, `amp` | `.agents/skills` / `.roo/skills` / `.kiro/skills` | User home skill directories |
