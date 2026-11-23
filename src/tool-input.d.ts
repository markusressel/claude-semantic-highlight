// The input of the mod's own tool, so a `tool.call` hook on it type-checks.
// Claude Code writes the same into .claude-plugin/types/claude-code-mcp once
// the tool is connected, but that file is generated and not checked in.
import 'claude-code'

declare module 'claude-code' {
  interface McpToolInputs {
    'mcp__semantic-highlight__set_scheme': { scheme: string }
  }
}
