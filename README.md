<h1 align="center">claude-semantic-highlight</h1>
<h4 align="center">A Claude Code mod that lets the model color its replies by meaning.</h4>

<div align="center">

[![Programming Language](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)]()
[![Claude Code](https://img.shields.io/badge/Claude_Code-mod-D97757?logo=claude&logoColor=white)](https://claude.com/claude-code)
[![License](https://img.shields.io/badge/license-AGPLv3-blue.svg)](/LICENSE)

<img src="docs/images/demo-compare.png" width="90%" alt="A reply comparing TCP Reno and CUBIC: the answer in yellow, Reno and CUBIC each in their own color for every mention, key terms in teal, and a legend of the roles under the reply">

</div>

Long replies in a terminal are tiring to read: white text on black, and the one line that matters somewhere in the
middle. With this mod, the model marks what its words *mean*: the answer, a risk, the things you compare, what you can
skip. It writes tags such as `{answer|...}` or `{a|Reno}`, and the mod picks the colors and draws them in soft tones
in the transcript. Without the mod, the tags read as plain text.

Status: prototype. Changes to the vocabulary are measured (see [Research](#research)), but expect the tags and the
config to change.

# Features

* [x] Three roles that mean the same in every reply: `answer` (yellow), `risk` (red, always with a word cue such as
  "Risk:") and `skip` (gray, detail that is safe to skip)
* [x] Compared things: when a reply deals with 2-4 things to tell apart (A vs. B, old vs. new, client and server),
  each one keeps its own color for every mention, named in a one-line legend
* [x] Schemes for the kind of conversation (`coding`, `research`, `summary`, `explain`), each adding five roles, e.g.
  `verified`, `caveat` and `guess` when coding, `strong` and `weak` evidence when researching. The model switches the
  scheme itself, you can with `/highlight`
* [x] A legend of the roles used, drawn under each reply by the mod, so it is always right and costs no tokens
* [x] Colored sections (`::: risk` ... `:::`) drawn as a frame around native markdown
* [x] Limits enforced by the renderer, whatever the model wrote: no colored headings, an answer colored up to its first
  sentence, no more colors than the density allows
* [x] Colors while the reply streams in
* [x] Trust rules: an answer only with grounds, guesses marked as guesses, `verified` only for a check that was run, and
  after real work one "Not checked:" line on what was left out
* [x] Color vision deficiency safe by default: red is also bold, and colors that collapse under CVD never carry a
  contrast in the same reply
* [x] Configurable palette, density and schemes, per user and per project

<p align="center"><img src="docs/images/demo-coding.png" width="90%" alt="A reply in the coding scheme on dropping a column in production Postgres: the answer in yellow, the risk in red, a caveat in orange"></p>

# Research

The design rests on two literature reviews and a measurement harness. They are in [docs/](docs/), with sources:

* **[Reading research](docs/RESEARCH.md)**: what the evidence says about highlighting, color coding, dark mode and
  contrast, in about 1,300 lines. The short version:
  * Highlighting what matters helps reliably but moderately (d ≈ 0.4). Highlighting the wrong thing *lowers*
    comprehension, so the rules for *what* to color matter more than the hex values.
  * Keep it sparse (about 1-3 spans per screen, at most 10% of the words, 3 colors) and keep meanings fixed across a
    session. The `sparse` density follows this. The default, `normal`, colors more, by choice.
  * Color is never the only cue: about 8% of men have a red-green color vision deficiency.
  * Text inside a colored section stays in the body color. Light pastels suit short spans, not paragraphs.
  * Don't expect large gains: syntax highlighting, the closest analogue, shows mostly null effects on comprehension.
    Short replies with the answer first matter more.
  * A second round covers AI-chosen highlights. In the closest study, highlights in LLM answers sped up checking, but
    made readers accept wrong answers more often (54.8% vs. 72.2% accuracy on them): emphasis looks like a check.
    That is where the trust rules come from.
* **[Model research](docs/RESEARCH-MODELS.md)**: how reliably models tag their own replies, and what it costs. The
  chance of following all of ~25 rules at once falls roughly exponentially with their number, and counted limits ("at
  most 6 words") are among the weakest instructions. So the hard limits moved into the renderer. The tags cost about
  5% of a reply's output tokens.
* **[Evaluation](docs/EVALUATION.md)**: how a change to the vocabulary is judged on evidence instead of a feeling
  after three replies. A harness (`tools/eval.mts`, `just eval`) runs 16 fixed prompts 10 times per variant, measures
  every reply with `src/measure.ts`, and compares against an A/A noise floor. Five vocabulary variants were tested
  this way. The adopted one, D2, cut whole sentences in a role from 21.9% to 3.1% of replies and overlong role spans
  from 21.3% to 5.0%, for about $18 in total.
* **[Design](docs/DESIGN.md)**: the decisions, why they were made, and the open questions.

`tools/palette-check.py` checks the palette for contrast, separation under color vision deficiency and distance from
the inline code color (`--search <color>` ranks candidates). It needs only Python 3.

# How to use

## Installation

Needs [Claude Code](https://claude.com/claude-code) with mod support. The repository is its own marketplace:

```shell
claude plugin marketplace add markusressel/claude-semantic-highlight
claude plugin install semantic-highlight@semantic-highlight-dev
```

New sessions load the mod. The tags only show up in sessions with a terminal: `claude -p` and the SDK get the text
unchanged.

## Syntax

```
Legend: {a|Reno} · {b|CUBIC}

The fix is {answer|restart the service}. {a|Reno} halves the window; {b|CUBIC} climbs back fast.

::: risk
**Irreversible:** this drops the table.
:::
```

Tags in code blocks and inline code are not drawn. A tag the active scheme doesn't have is drawn as plain text; a name
that is no tag at all keeps its braces. The color names (`{yellow|...}`, `::: red`) still draw in their color, so
older replies keep their look.

## Tags

Three roles are the same in every scheme:

| Tag      | Color  | Meaning                                                                                 |
|----------|--------|-----------------------------------------------------------------------------------------|
| `answer` | yellow | the key point or the answer                                                             |
| `risk`   | red    | a risk: irreversible, breaks something, security; always with a word cue such as "Risk:" |
| `skip`   | gray   | detail, safe to skip                                                                    |

**Compared things.** When a reply deals with 2-4 things to tell apart or keep together, each gets a slot, `a` to `d`,
for every mention, and the model names them in a legend at the top (`Legend: {a|Reno} · {b|CUBIC}`). The slots get the
free colors (orange, green, teal, blue, purple) the reply's roles don't use, in order. If too few are left, a slot takes
the color of the role the reply used last, and that role is drawn plain: telling the compared things apart comes first.

## Schemes

Each scheme adds five roles, one per free color. The mod draws their legend under the reply.

| Color  | `coding`                                                                      | `research`                                                     | `summary`                                                      | `explain`                                                  |
|--------|-------------------------------------------------------------------------------|----------------------------------------------------------------|----------------------------------------------------------------|------------------------------------------------------------|
| orange | `caveat`: a caveat or side effect                                             | `weak`: weak, mixed or disputed evidence                       | `undecided`: an open issue, not decided                        | `caveat`: a caveat or exception                            |
| green  | `verified`: verified, done, works                                             | `strong`: strong evidence: meta-analysis, replicated, official | `decision`: a decision or agreement                            | `rule`: a rule of thumb, or what to do                     |
| teal   | `changed`: what changed                                                       | `term`: a definition or key term                               | `action`: an action item: who does what                        | `term`: a term being defined                               |
| blue   | `you`: the person's turn: a question for them, or a step only they can take   | `source`: a source or citation                                 | `quote`: a quote of, or pointer into, the source               | `example`: an example                                      |
| purple | `guess`: unverified: an assumption or a guess                                 | `question`: an open question or speculation                    | `opinion`: the author's opinion or claim, not established fact | `simplification`: a simplification that isn't exactly true |

A session starts with the default scheme (`coding` unless the config says otherwise). The model switches when the kind
of conversation changes; the tool call shows in the transcript. A reply keeps the scheme it was first drawn under.

* `/highlight` shows the active scheme and its tags
* `/highlight research` switches to another scheme

## Configuration

Two optional files, laid over the built-in schemes in this order, later ones winning:

* `~/.claude/semantic-highlight.json`, for all projects
* `<project>/.claude/semantic-highlight.json`, for one project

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

* `density`: how much the model tags. `sparse` follows the research (at most 5 spans and 3 colors per reply),
  `normal` (default) colors about one phrase per paragraph that matters plus the compared things, and `rich` colors
  every mention of the compared things and grays out skippable detail. At every level, a reply over about 15 lines
  marks at least its answer.
* `colorBlindSafe` (default `true`): red is drawn bold, and the model avoids contrasts between colors that look alike
  under color vision deficiency. `false` also switches to a palette with blue, teal and purple further apart.
* `schemes.<id>.roles`: role names (lowercase letters) with a meaning and one of orange, green, teal, blue, purple. A
  role given another role's color replaces it. `answer`, `risk` and `skip` can't be changed.

Every field is optional. A scheme in the file changes the roles it names and keeps the rest; a new scheme has only the
roles it names. Bad values are skipped and reported once in the transcript. The files are read again on each request,
so a change applies to the next message. The model may suggest a change, and edits a file only after you agree.

In `/config`, `inlineColor` (default on) turns off the colors inside paragraphs: the tags are removed and paragraphs
are drawn as plain markdown, while colored sections keep their frame.

# How it works

1. **Vocabulary.** A `prompt.compose` hook adds a section to the system prompt that teaches the syntax, the active
   scheme's roles and the rules, with a few whole examples (`src/vocabulary.ts`).
2. **Schemes.** The active scheme is kept for the session. The model switches it with the tool
   `mcp__semantic-highlight__set_scheme`, whose result names the new scheme's roles.
3. **Renderer.** A `ui.render` hook on `AssistantMessage` parses the reply (`src/parse.ts`). Blocks without tags are
   left to Claude Code's own renderer. Sections become a native `Markdown` inside a colored frame. Only paragraphs with
   inline tags are drawn by the mod, and `src/enforce.ts` applies the limits.
4. **Streaming.** While a reply streams, a `classic.MessageDisplay` hook shows each batch of lines with its tags as
   terminal colors (`src/stream.ts`). Once the reply is complete, the renderer takes over.

The stored message is never changed.

# Development

Needs Claude Code and [just](https://github.com/casey/just). TypeScript runs through `npx`, so there is nothing to
install.

| Command         | What it does                                                                     |
|-----------------|----------------------------------------------------------------------------------|
| `just dev`      | starts `claude --plugin-dir .`, which hot-reloads the mod when you save          |
| `just validate` | runs `claude plugin validate .`                                                  |
| `just typecheck`| runs `tsc` (needs `.claude-plugin/types/`, which Claude Code writes when it loads the mod) |
| `just test`     | runs `claude plugin test .` on `tests/*.test.ts(x)`                              |
| `just check`    | runs all of the above                                                            |
| `just eval`     | compares two vocabularies on the eval prompts (see [docs/EVALUATION.md](docs/EVALUATION.md)) |

To work on the mod with a local checkout, add the folder as the marketplace instead:

```shell
claude plugin marketplace add /path/to/claude-semantic-highlight
claude plugin install semantic-highlight@semantic-highlight-dev
# in the repository: keep the mod out of sessions that edit it
claude plugin disable semantic-highlight@semantic-highlight-dev --scope local
```

The mod is then read from the folder, so `/reload-plugins` picks up edits. The last line matters: Claude Code's auto
mode can't check edits to a mod the editing session has loaded. `just dev` still loads it for testing.

# Similar Projects

* [Highlyt](https://highlyt.app): a reading app where you highlight text by hand and hand the highlights to an AI over
  MCP. Its per-document color meanings inspired the legend here.

# License

```
claude-semantic-highlight
Copyright (C) 2026  Markus Ressel

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published
by the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.
```
