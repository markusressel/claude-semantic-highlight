# semantic-highlight

A Claude Code mod that lets the model color parts of its replies to carry meaning: the main point, things that belong together, things that must be kept apart. The model picks what each color means in each reply. The mod draws the colors in the transcript, in soft tones that are easy on the eyes.

Status: prototype, not published.

## How it works

1. **Vocabulary.** A `prompt.compose` hook adds a short section to the system prompt. It teaches the syntax and the color names, with defaults but no fixed meanings (`src/vocabulary.ts`).
2. **Renderer.** A `ui.render` hook on `AssistantMessage` parses the reply (`src/parse.ts`) and draws it:
   - Blocks without tags are left to Claude Code's own renderer, untouched.
   - Sections become a native `Markdown` inside a colored frame.
   - Paragraphs with inline tags are drawn by the mod, which re-implements inline bold, italic, code and links for them.
3. **Palette.** The model only names colors. The values live in `src/palette.ts`.

The stored message is never changed. ctrl+o shows the raw text, and without the mod the tags read as plain text.

## Syntax

```
Legend: {teal|your config} · {purple|upstream default}

The fix is {yellow|restart the service}.

::: red
**Irreversible:** this drops the table.
:::
```

Colors: `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `gray`. Tags in code blocks and inline code are not drawn.

## Development

Needs Claude Code and `just`. TypeScript runs through `npx`, so there is nothing to install.

| Command | What it does |
| --- | --- |
| `just dev` | starts `claude --plugin-dir .`, which hot-reloads the mod when you save |
| `just validate` | runs `claude plugin validate .` |
| `just typecheck` | runs `tsc` (needs `.claude-plugin/types/`, which Claude Code writes when it loads the mod) |
| `just test` | runs `claude plugin test .` on `tests/*.test.ts(x)` |
| `just check` | runs all of the above |

`docs/DESIGN.md` holds the design decisions and open questions. `docs/RESEARCH.md` holds the research on readability and highlighting.
