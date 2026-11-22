# Design

## Goal

Make long Claude Code replies in a terminal faster to parse and less tiring to read. Color carries meaning, not decoration. The model that writes the reply decides what gets colored, because only it knows what it meant.

## Decisions

These were settled on 2026-11-11 and 2026-11-22.

- **A renderer is needed.** Markdown alone gives fixed styles (inline code, links, diff blocks), no palette the model can choose from. Raw ANSI codes from the model are not an option.
- **Keep the native styling.** Untagged blocks go to `next(e)`, and sections wrap a native `Markdown`. Only paragraphs with inline tags are drawn by the mod, which is the one place where its look can differ from the native one.
- **Fixed palette, free meanings (option A).** The model gets the syntax and about 8 color names, with no fixed meanings. It writes a one-line legend when a meaning isn't obvious. The renderer owns the color values, so contrast stays good.
  - Rejected for now: option B, where a second model (Haiku) colors replies afterwards. It costs no tokens in the main context, but it only guesses at the meaning.
- **Defaults for when there is no legend:** yellow = key point or answer, red = risk or irreversible, green = verified or done, gray = aside. These make colors predictable without hardcoding a tag set.
- **Graceful failure.** If the hook throws or returns a bad tree, Claude Code draws its own version. Without the mod, the tags read as plain text.

## From Highlyt (highlyt.app)

Highlyt is a reading and annotation app. The user highlights text manually, color meanings are set per document, and an MCP server hands both to an AI.

- Taken: meanings are set per document (here per reply) and travel with the text (the legend).
- To do: **meanings stay stable across a session.** Keep each legend in `$.state` and feed the current one back through `prompt.compose`, so amber still means "your config" three replies later.
- Skipped: labeled links between highlights (supports, contradicts), the knowledge graph, search and export. They fit a reading library, not chat replies.

## Open questions

- Sections are drawn with a full `round` border. A left bar alone would be quieter, but `Box` has no per-side borders. Try `borderStyle: 'quote'`.
- Links inside tagged paragraphs are drawn underlined, and their address is lost. Try `Link` inside `Text`.
- The color for inline code in tagged paragraphs uses the theme key `permission`, which is a guess. Compare it with the native look.
- The palette is tuned for dark themes. Read the theme and switch to a light palette there.
- Soft text color for the whole UI (eye strain): `$.theme.set` can set theme colors. See `docs/RESEARCH.md`.
- Token cost and overuse: measure how often the model tags, and tighten the rules if it overdoes it.
