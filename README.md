# semantic-highlight

A Claude Code mod that lets the model highlight parts of its replies by meaning: the answer, a risk, which things belong together and which must be kept apart, and what can be skipped. The model writes tags that name a meaning (`{answer|...}`, `{term|...}`, `{a|Reno}`); the mod picks the colors and draws them in the transcript, in soft tones that are easy on the eyes. Three roles are the same everywhere; the others come from a scheme for the kind of conversation (coding, research, summary, explain).

Status: prototype, not published.

## How it works

1. **Vocabulary.** A `prompt.compose` hook adds a section to the system prompt. It teaches the syntax, lists the default scheme's roles and the other schemes by name, and gives the rules for using them, with a few whole examples (`src/vocabulary.ts`). Trust rules come with it: an answer only with grounds, a guess or caveat covers the whole doubtful claim with a hedge in words, `verified` only for a check run in the session, and after work or research one "Not checked:" line on what was left out.
2. **Schemes.** The active scheme is kept for the session. The model switches it with the tool `mcp__semantic-highlight__set_scheme`, whose result names the new scheme's roles, and you switch it with `/highlight` (see below).
3. **Renderer.** A `ui.render` hook on `AssistantMessage` parses the reply (`src/parse.ts`) and draws it:
   - Blocks without tags are left to Claude Code's own renderer, untouched.
   - Sections become a native `Markdown` inside a colored frame.
   - Paragraphs with inline tags are drawn by the mod, which re-implements inline bold, italic, code and links for them. Red spans are drawn bold as well while `colorBlindSafe` is on.
   - Some limits hold whatever the model wrote (`src/enforce.ts`): tags in headings are drawn plain, an answer is colored up to the end of its first sentence, colors past the density's limit are drawn plain, and a table is drawn natively with its tags removed.
   - Under a reply that uses a scheme's roles, one dim line names each of them in its color, with its meaning.
4. **Streaming.** While a reply streams, Claude Code draws it itself, so a `classic.MessageDisplay` hook shows each batch of lines with its tags as terminal colors and the section lines dropped (`src/stream.ts`). Once the reply is complete, the renderer above takes over.
5. **Palette.** The model only names meanings. The values live in `src/palette.ts` and can be changed in the config.

The stored message is never changed. Without the mod, the tags read as plain text.

## Syntax

```
Legend: {a|Reno} · {b|CUBIC}

The fix is {answer|restart the service}. {a|Reno} halves the window; {b|CUBIC} climbs back fast.

::: risk
**Irreversible:** this drops the table.
:::
```

Tags in code blocks and inline code are not drawn. A tag the active scheme doesn't have is drawn as plain text; a name that is no tag at all keeps its braces. The color names (`{yellow|...}`, `::: red`) still draw in their color, so older replies keep their look.

## Tags

Three roles are the same in every scheme:

| Tag | Color | Meaning |
| --- | --- | --- |
| `answer` | yellow | the key point or the answer |
| `risk` | red | a risk: irreversible, breaks something, security; always with a word cue such as "Risk:" |
| `skip` | gray | detail, safe to skip |

**Compared things.** When a reply deals with 2-4 things to tell apart or keep together (A vs. B, file X and Y, old vs. new, client and server), each gets a slot, `a` to `d`, for every mention, and the model names them in a legend at the top (`Legend: {a|Reno} · {b|CUBIC}`). The mod gives the slots the free colors (orange, green, teal, blue, purple) the reply's roles don't use, in order. If too few are left, a slot takes the color of the role the reply used last, and that role is drawn plain and left out of the roles' legend: telling the compared things apart comes first.

## Schemes

Each scheme adds five roles, one per free color. The mod draws their legend under the reply, so the model doesn't write one.

| Color | `coding` | `research` | `summary` | `explain` |
| --- | --- | --- | --- | --- |
| orange | `caveat`: a caveat or side effect | `weak`: weak, mixed or disputed evidence | `undecided`: an open issue, not decided | `caveat`: a caveat or exception |
| green | `verified`: verified, done, works | `strong`: strong evidence: meta-analysis, replicated, official | `decision`: a decision or agreement | `rule`: a rule of thumb, or what to do |
| teal | `changed`: what changed | `term`: a definition or key term | `action`: an action item: who does what | `term`: a term being defined |
| blue | `you`: the person's turn: a question for them, or a step only they can take | `source`: a source or citation | `quote`: a quote of, or pointer into, the source | `example`: an example |
| purple | `guess`: unverified: an assumption or a guess | `question`: an open question or speculation | `opinion`: the author's opinion or claim, not established fact | `simplification`: a simplification that isn't exactly true |

A session starts with the default scheme (`coding` unless the config says otherwise). The model switches when the kind of conversation changes; the tool call shows in the transcript. A reply keeps the scheme it was first drawn under, while the mod stays loaded.

- `/highlight` shows the active scheme and its tags.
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
    "coding": { "roles": { "mine": { "meaning": "your config, as opposed to the default", "color": "teal" } } },
    "ops": {
      "description": "running and debugging services in production",
      "roles": {
        "degraded": { "meaning": "degraded", "color": "orange" },
        "healthy": { "meaning": "healthy", "color": "green" },
        "changed": { "meaning": "what changed", "color": "teal" },
        "host": { "meaning": "a host, service or dashboard", "color": "blue" }
      }
    }
  }
}
```

- `density`: how much the model tags. `sparse` follows the research (at most 5 spans and 3 colors per reply), `normal` (default) colors about one phrase per paragraph that matters plus the compared things (labels and key phrases of up to 6 words, an answer at most one sentence), and `rich` colors every mention of the compared things and grays out skippable detail. At every level, a reply over about 15 lines marks at least its answer.
- `colorBlindSafe` (default `true`): red is drawn bold, and the model avoids contrasts between colors that look alike under color vision deficiency. `false` also switches to a palette with blue, teal and purple further apart for normal vision.
- `schemes.<id>.roles`: role names (lowercase letters) with a meaning and one of orange, green, teal, blue, purple. A role given another role's color replaces it, so a scheme keeps one role per color. `answer`, `risk` and `skip` can't be changed. The old form, `colors` with a meaning per color, is still read.

Every field is optional. A scheme in the file changes the roles it names and keeps the rest; a new scheme has only the roles it names. Bad values are skipped and reported once in the transcript. The files are read again on each request, so a change applies to the next message. The model may suggest a change, and edits a file only after you agree.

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

`docs/DESIGN.md` holds the design decisions and open questions. `docs/RESEARCH.md` holds the research on readability and highlighting. `docs/USAGE.md` holds how the mod is used in real transcripts, measured with `tools/usage.mts`.
