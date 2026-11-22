# Notes for agents

- This is a Claude Code mod (function hooks). The plugin folder is the repository root: `.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/register.tsx`.
- The hooks module runs without a DOM or Node. Everything outside it goes through `$`. JSX compiles against the global `h`, and elements come from `$.ui.resolve(e)`.
- Keep the parser in `src/parse.ts` pure, with no `$`, so it can be tested directly.
- The API reference is `.claude-plugin/types/claude-code/index.d.ts`, which Claude Code writes when it loads the mod (gitignored). Grep it for the event or element you need.
- Run `just check` (validate, typecheck, test) before you commit.
- Don't add `node_modules` or other big trees to the repository folder: the engine hashes the plugin folder.
- Design decisions and open questions are in `docs/DESIGN.md`. Update it when a decision changes.
