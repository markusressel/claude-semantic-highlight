# semantic-highlight

A Claude Code mod that lets the model color parts of its replies to carry meaning: the answer, a risk, which things belong together and which must be kept apart, and what can be skipped. Yellow, red and gray keep the same role everywhere; the other colors mark the things a reply compares, or else take their meaning from a scheme for the kind of conversation (coding, research, summary, explain). The mod draws the colors in the transcript, in soft tones that are easy on the eyes.

Status: prototype, not published.

## How it works

1. **Vocabulary.** A `prompt.compose` hook adds a section to the system prompt. It teaches the syntax, lists the schemes with their meanings, and gives the rules for using them (`src/vocabulary.ts`).
2. **Schemes.** The active scheme is kept for the session. The model switches it with the tool `mcp__semantic-highlight__set_scheme`, and you switch it with `/highlight` (see below).
3. **Renderer.** A `ui.render` hook on `AssistantMessage` parses the reply (`src/parse.ts`) and draws it:
   - Blocks without tags are left to Claude Code's own renderer, untouched.
   - Sections become a native `Markdown` inside a colored frame.
   - Paragraphs with inline tags are drawn by the mod, which re-implements inline bold, italic, code and links for them. Red spans are drawn bold as well while `colorBlindSafe` is on.
4. **Streaming.** While a reply streams, Claude Code draws it itself, so a `classic.MessageDisplay` hook shows each batch of lines with its tags as terminal colors and the section lines dropped (`src/stream.ts`). Once the reply is complete, the renderer above takes over.
5. **Palette.** The model only names colors. The values live in `src/palette.ts` and can be changed in the config.

The stored message is never changed. Without the mod, the tags read as plain text.

## Syntax

```
Legend: {teal|your config} · {purple|upstream default}

The fix is {yellow|restart the service}.

::: red
**Irreversible:** this drops the table.
:::
```

Colors: `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `gray`. Tags in code blocks and inline code are not drawn. The legend line names each of orange, green, teal, blue and purple that a reply uses; yellow, red and gray need none.

## Colors

Three colors have the same role in every reply:

| Color | Role |
| --- | --- |
| yellow | the key point or the answer |
| red | a risk: irreversible, breaks something, security; always with a word cue such as "Risk:" |
| gray | detail, safe to skip |

**Entity colors.** When a reply deals with 2-4 things to tell apart or keep together (A vs. B, file X and Y, old vs. new, client and server), each gets one of orange, green, teal, blue or purple for every mention, named in a legend at the top:

```
Legend: {teal|Reno} · {purple|CUBIC}

{teal|Reno} halves the window on loss; {purple|CUBIC} climbs back along a cubic curve.
```

## Schemes

In a reply with no things to compare, the five free colors keep the meanings of the active scheme:

| Color | `coding` | `research` | `summary` | `explain` |
| --- | --- | --- | --- | --- |
| orange | caution: a caveat or side effect | weak, mixed or disputed evidence | an open issue, not decided | a caveat or exception |
| green | verified, done, works | strong evidence: meta-analysis, replicated, official | a decision or agreement | a rule of thumb, or what to do |
| teal | what changed | a definition or key term | an action item: who does what | a term being defined |
| blue | the person's turn: a question for them, or a step only they can take | a source or citation | a quote of, or pointer into, the source | an example |
| purple | unverified: an assumption or a guess | an open question or speculation | the author's opinion or claim, not established fact | a simplification that isn't exactly true |

A session starts with the default scheme (`coding` unless the config says otherwise). The model switches when the kind of conversation changes; the tool call shows in the transcript.

- `/highlight` shows the active scheme and what each color means.
- `/highlight research` switches to another scheme.

## Config

Two optional files, laid over the built-in schemes in this order, later ones winning:

- `~/.claude/semantic-highlight.json`, for all projects
- `<project>/.claude/semantic-highlight.json`, for one project

```json
{
  "defaultScheme": "research",
  "density": "rich",
  "colorBlindSafe": false,
  "palette": { "yellow": "#F0DF8C" },
  "schemes": {
    "coding": { "colors": { "teal": "your config, as opposed to the default" } },
    "ops": {
      "description": "running and debugging services in production",
      "colors": {
        "orange": "degraded",
        "green": "healthy",
        "teal": "what changed",
        "blue": "a host, service or dashboard",
        "purple": "unverified"
      }
    }
  }
}
```

- `density`: how much the model colors. `sparse` follows the research (at most 5 spans and 3 colors per reply), `normal` (default) colors about one phrase per paragraph that matters plus the compared things (labels and key phrases of up to 6 words, yellow at most one sentence), and `rich` colors every mention of the compared things and grays out skippable detail. At every level, a reply over about 15 lines marks at least its answer.
- `colorBlindSafe` (default `true`): red is drawn bold, and the model avoids contrasts between colors that look alike under color vision deficiency. `false` also switches to a palette with blue, teal and purple further apart for normal vision.
- `schemes.<id>.colors` sets orange, green, teal, blue and purple; yellow, red and gray can't be changed.

Every field is optional. A scheme in the file changes the meanings it names and keeps the rest. A new scheme takes the `coding` meanings for any color it leaves out. Bad values are skipped and reported once in the transcript. The files are read again on each request, so a change applies to the next message. The model may suggest a change, and edits a file only after you agree.

## Options

`inlineColor` (in `/config`, default on): color short phrases inside paragraphs. Off, the tags are removed and paragraphs are drawn as plain markdown; colored sections keep their frame.

## Install (local)

The repository is its own marketplace, `semantic-highlight-dev`. Installed from it, the mod loads in every new session and is read from this folder, so `/reload-plugins` picks up edits:

```sh
claude plugin marketplace add ~/programming/WebstormProjects/claude-semantic-highlight
claude plugin install semantic-highlight@semantic-highlight-dev
claude plugin disable semantic-highlight@semantic-highlight-dev --scope local   # run in the repository
```

The last line turns the mod off for sessions started in the repository (in `.claude/settings.local.json`), so a session that edits the mod doesn't load it: Claude Code's auto mode can't check edits to a mod the editing session has loaded. `just dev` still loads it for testing.

## Development

Needs Claude Code and `just`. TypeScript runs through `npx`, so there is nothing to install.

| Command | What it does |
| --- | --- |
| `just dev` | starts `claude --plugin-dir .`, which hot-reloads the mod when you save |
| `just validate` | runs `claude plugin validate .` |
| `just typecheck` | runs `tsc` (needs `.claude-plugin/types/`, which Claude Code writes when it loads the mod) |
| `just test` | runs `claude plugin test .` on `tests/*.test.ts(x)` |
| `just check` | runs all of the above |

`tools/palette-check.py` checks the palette in `src/palette.ts`: contrast, separation under color vision deficiency, and distance from the inline code color (`--search <color>` ranks candidates). It needs only Python 3 and is not part of the mod.

`docs/DESIGN.md` holds the design decisions and open questions. `docs/RESEARCH.md` holds the research on readability and highlighting.
