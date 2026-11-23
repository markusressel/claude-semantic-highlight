# Design

## Goal

Make long Claude Code replies in a terminal faster to parse and less tiring to read. Color carries meaning, not decoration. The model that writes the reply decides what gets colored, because only it knows what it meant.

## Decisions

These were settled between 2026-11-11 and 2026-11-23.

- **A renderer is needed.** Markdown alone gives fixed styles (inline code, links, diff blocks), no palette the model can choose from. Raw ANSI codes from the model are not an option.
- **Keep the native styling.** Untagged blocks go to `next(e)`, and sections wrap a native `Markdown`. Only paragraphs with inline tags are drawn by the mod, which is the one place where its look can differ from the native one.
- **Fixed palette, the meanings set by a scheme.** The model gets the syntax and 8 color names. The renderer owns the color values, so contrast stays good. What each color means comes from the active scheme, not from the model in each reply. This replaces option A, free meanings per reply with a legend, because the research says meanings that change from reply to reply are the weakest part of that design (docs/RESEARCH.md, "Design implications", point 3).
  - Rejected for now: option B, where a second model (Haiku) colors replies afterwards. It costs no tokens in the main context, but it only guesses at the meaning.
- **Schemes for kinds of conversation.** The built-in schemes are `coding`, `research` and `summary` (`src/schemes.ts`). Each gives all 8 colors one meaning, chosen to match common associations (red = danger, yellow = the key point, green = verified, gray = aside). A legend is needed only when a reply uses a color outside its meaning. The model switches the scheme when the kind of conversation changes, through the tool `mcp__semantic-highlight__set_scheme`. The tool's result is one line (`Scheme: research.`), and the model doesn't announce the switch again, since the tool row already shows it (live test, 2026-11-23: the old 9-line result plus the model's own line was noisy). The person switches it with `/highlight <scheme>`. The active scheme is kept in `$.state` for the session; the config's `defaultScheme` applies until one is chosen.
- **Configurable, and the model may suggest changes.** `~/.claude/semantic-highlight.json` (user) and `<project>/.claude/semantic-highlight.json` (project) are laid over the built-ins in that order: `defaultScheme`, `palette` (hex values) and `schemes.<id>.{description, colors}`. Bad values are skipped and reported once with `$.ui.log`. The model may suggest a lasting change in one line, and edits a file only after the person agrees. The files are read again on each request, so a change applies to the next message.
- **The system prompt does not name the active scheme.** The vocabulary section lists every scheme with its meanings and names the default. It depends on the config only, because a change in the system prompt invalidates the prompt cache for the whole conversation. A switch reaches the model through the tool's result, or the `context` of `/highlight`, which stay in the transcript.
- **When the model writes a legend.** A one-line legend opens a reply (a) on the first colored reply after the session starts or the scheme is switched, (b) whenever teal, blue or purple are used, since those meanings aren't intuitive, and (c) when a color departs from the scheme's meaning. This keeps part of the research rule (docs/RESEARCH.md, "Fixed meanings"). Its third case, a legend whenever a reply uses 3 or more colors, was left out: with meanings fixed by the scheme, the number of colors alone doesn't make a reply harder to decode.
- **Hard limits, not soft guidance.** In the live test on 2026-11-23, Sonnet 5.5 ignored "about 1-3 spans per screen": it colored a 23-word sentence, put tags in a heading and used about 10 blue spans in one reply. The vocabulary now opens its rules with hard limits for every reply: at most 5 spans (about 1-3 per screen) and 3 colors, spans of 2-8 words, and no color on headings or on what markdown already marks (inline code, links, bold). `src/measure.ts` counts these in a reply, so they can be tested and measured.
- **The other rules follow the research:** none in short replies; no contrast between pairs that collapse under color vision deficiency; red always with a word cue; the answer first; text inside sections in the body color.
- **Coding blue means "the person's turn"** (a question for them, or a step only they can take), no longer "a reference: file, symbol, command, doc". References are mostly inline code already, and the palette blue looks nearly the same as the inline code color, so blue spans next to code read as code. Orange became "a caveat or side effect" so the two don't overlap.
- **Blue is `#59C8E8`, away from inline code.** Inline code is `#B1B9F9` (theme key `permission`, dark theme, measured in a screenshot), and the first blue, `#9AC9FA`, was only ΔE_OK 4.7 from it. `#59C8E8` is 10.2 away and passes the contrast and CVD checks (`tools/palette-check.py`; the note under the palette table in docs/RESEARCH.md). Purple `#D7B3F3` is also close to inline code (ΔE_OK 5.3) and is left for now.
- **Inline code in tagged paragraphs uses the theme key `permission`,** the same color as native markdown's inline code (checked against a natively drawn line in a screenshot on 2026-11-23). The mod can't read theme colors, so it names the key.
- **Red is drawn bold** (`BOLD_COLORS` in `src/palette.ts`), so it doesn't rest on hue alone.
- **Sections use a thin `round` border.** Checked live on 2026-11-22: it reads as thin, which is fine.
- **Graceful failure.** If the hook throws or returns a bad tree, Claude Code draws its own version. Without the mod, the tags read as plain text.

## From Highlyt (highlyt.app)

Highlyt is a reading and annotation app. The user highlights text manually, color meanings are set per document, and an MCP server hands both to an AI.

- Taken: meanings are set per document (here per reply) and travel with the text (the legend).
- Done differently: **meanings stay stable across a session.** Instead of keeping each reply's legend, a scheme fixes the meanings (see Decisions).
- Skipped: labeled links between highlights (supports, contradicts), the knowledge graph, search and export. They fit a reading library, not chat replies.

## Open questions

- Links inside tagged paragraphs are drawn underlined, and their address is lost. Try `Link` inside `Text`.
- The palette is tuned for dark themes. Read the theme and switch to a light palette there.
- Purple is ΔE_OK 5.3 from inline code. If purple spans get mistaken for code in use, move it the same way (`tools/palette-check.py --search purple`).
- Soft text color for the whole UI (eye strain): `$.theme.set` can set theme colors. See `docs/RESEARCH.md`.
- After `/compact`, the model knows the active scheme only if the summary mentions the switch. Check this, and if it gets lost, add the active scheme to the compaction prompt or remind the model after a compaction.
- `set_scheme` is not deferred, so its schema is in every request. Check whether the model finds it behind ToolSearch as well.
- `NO_COLOR` and output without a terminal: drop the markup and keep the text (docs/RESEARCH.md, "Rules for the renderer").
- Token cost and overuse: measure real replies with `src/measure.ts`, and tighten the rules further if the model still overdoes it. The renderer could also enforce limits, for example by drawing tags in headings plain.
- **Copying must keep the full text (hard requirement).** In the live test on 2026-11-23, text copied from a tagged paragraph lost the continuation rows of each wrapped line, although it looked right on screen. Natively drawn markdown copies fine, and the engine documents that a copy rejoins wrapped rows. The first version drew each line as one `Text` holding a nested `Text` per span. The option `paragraphs` (plugin.json `userConfig`, a row in `/config`) switches how tagged paragraphs are drawn, to find out what copies intact:
  - `paragraph` (default): one `Text` per paragraph, lines joined by `\n`, spans nested. Closest to one wrapped block of text, so the most likely to copy whole.
  - `line-wrap`: one `Text` per line with an explicit `wrap="wrap"`.
  - `line`: the first version, to reproduce the bug.
  - `plain`: the fallback. No inline color; tagged paragraphs go to the engine as markdown with the tags removed, and sections keep their frame around native `Markdown` (which copies fine).

  If neither `paragraph` nor `line-wrap` copies whole, the options for a lasting fallback, for Markus to choose from:
  - **Sections only** (`plain` as the default): copying is native everywhere. Inline color is lost; the model would be told to use sections only.
  - **Inline color only where no line wraps:** draw a tagged paragraph only when every line fits in the viewport width (`e.viewport`), otherwise hand it to the engine with the tags removed. Keeps short colored lines, but whether a span is colored then depends on the window width.
  - **Color carried outside the text:** native markdown for the paragraph, plus a colored gutter bar (`▌`) or a one-line colored "key points" row above it that repeats the spans. Copy stays native, but the spans repeat, and the gutter shows only which lines hold a span.

  If it is an engine bug, the report for /bug: "Copying a soft-wrapped `Text` drawn by a `ui.render` hook on `AssistantMessage` drops the continuation rows. Repro: a hook returns `<Box flexDirection="column"><Text>{'word '.repeat(80)}<Text color="#F0DF8C">colored</Text></Text></Box>` for any reply; select the reply with the mouse in the fullscreen transcript and copy; the paste holds only the first row of the line. Natively drawn markdown of the same text copies whole. `UiSelection.text` documents that wrapped rows are joined back into their lines."
