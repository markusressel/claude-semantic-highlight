# Evaluation: measuring whether the mod helps

Status: research and plan, 2026-11-23. Nothing here is built yet. It answers one question: how do we judge a change to
the vocabulary, the schemes or the palette on evidence, not on a feeling after three replies?

Related documents, not repeated here:

- `tools/usage.mts`: what the model does in real transcripts. Layer 4 below builds on it. Its first round quoted
  private sessions, so its write-up is not in the repository; the numbers used here are quoted where they are used.
- `docs/RESEARCH.md`: the reading science, and the section on AI-generated highlighting.
- `docs/RESEARCH-MODELS.md`: model capability and token cost of the vocabulary.

## The short version

The mod has one real goal, faster and less tiring reading of long replies, and three things in front of it that can go
wrong. Each needs its own measure:

| Layer | Question | How | Cost per check | Stage |
| --- | --- | --- | --- | --- |
| 1. Output form | Does the model tag as the rules say? | Fixed prompt set, `claude -p`, `src/measure.ts` | about $3-14, 15-40 min | 1 |
| 2. Meaning | Is the `answer` the answer, the `risk` a risk? Does tagging hurt the answer? | LLM judge, checked against Markus's labels | about $2-6 | 2 |
| 3. The reader | Does Markus find things faster and understand more? | n=1 randomized trials: skim test, reading test | 5-10 min a day for 2-3 weeks | 3 |
| 4. Real use | What happens in daily work? | Local log from the mod, a quick rating | none after setup | 3 |

Layers 1 and 2 are cheap and repeatable, but they only show that the model follows rules we believe in. Layer 3 is the
only one that tests the goal. Layer 4 shows whether the eval set still looks like real work.

Three findings from a pilot on 2026-11-23 change the plan (details under "Pilot"):

1. **`claude -p` with `--plugin-dir` does not exercise the mod.** The vocabulary is added only when the session has a
   surface (`hooks/register.tsx`, `if (e.surfaces.length === 0) return result`), and a `-p` run has none. The eval
   must pass the vocabulary itself with `--append-system-prompt-file`. This is what the comparison runs in
   `/tmp/sh-compare` did.
2. **`--tools ""` breaks the mod.** `$.tool.register` refuses `set_scheme` in a session without built-in tools, so
   `session.start` throws. Use `--tools Read`.
3. **Markus's MCP servers make a run cost 13 times as much.** With them a reply had 136k tokens of context and cost
   $1.14 on Opus (cache write). With `--strict-mcp-config` it was about 7k tokens and $0.09.

`claude plugin eval` does not fit as the main harness (see "Tools for LLM regression evals"). A small harness of our
own does: `tools/eval.mts`, prompts under `evals/`, `just eval`.

## Pilot (2026-11-23)

One prompt (TCP congestion control, Reno vs. CUBIC, a risk of a large initial window), `explain` scheme, density
`normal`, `colorBlindSafe: false`, `--tools Read --strict-mcp-config --no-session-persistence --output-format json`, run
from `/tmp/sh-compare-eval-pilot` (the name keeps it out of `tools/usage.mts`). The vocabulary came from
`buildVocabulary` (1,008 words, about 1.8k tokens) through `--append-system-prompt-file`.

| Run | Model | Vocabulary | Cost | Output tokens | Words | Tags | Rules broken (`limitsBroken`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| von1 | Opus 5.5 | yes | $0.087 | 1,574 | 647 | 13 | 6 colors; 3 whole sentences |
| von2 | Opus 5.5 | yes | $0.087 | 1,558 | 659 | 12 | 3 whole sentences |
| von3 | Opus 5.5 | yes | $0.085 | 1,504 | 627 | 18 | 7 colors; slot `b` drawn plain |
| vson1 | Sonnet 5.5 | yes | $0.042 | 1,471 | 579 | 13 | 1 whole sentence; colored heading |
| vson2 | Sonnet 5.5 | yes | $0.046 | 1,896 | 567 | 14 | span of 7 words; 2 whole sentences; colored heading |
| off1 | Opus 5.5 | no | $0.088 | 2,310 | 938 | 0 | (not tagged) |
| on1, on2 | Opus 5.5 | `--plugin-dir` | $0.087, $0.115 | 2,237, 3,637 | 913, 970 | 0 | the mod added no vocabulary |

What it shows:

- **Every tagged reply broke at least one rule, and a different one each time.** Three runs of one prompt gave 5, 6
  and 7 colors. A single run per prompt says little; variance between runs is as large as many effects we want to
  see.
- **Replies with the vocabulary were shorter**: about 640 words against 913-970 without it (Opus, one prompt, five
  runs). It could be chance, or the line "never make a reply longer" could be shortening replies. Layer 2 must check
  whether shorter means worse.
- **The prompt was a bad eval prompt.** The vocabulary's own examples are about TCP, Reno and CUBIC. A prompt on the
  same topic tests copying of the examples. Eval prompts must avoid the vocabulary's example topics (see
  "Overfitting").
- Per-reply cost with the vocabulary: Opus about $0.087, Sonnet about $0.044, when the runs start at the same time and
  each writes its own cache. Run one after another, later runs read the cache, and output tokens (about 1.5-1.9k)
  are most of the cost.

`total_cost_usd` is the API-equivalent price. On a subscription the runs count against the usage limits.

---

## Findings

### Layer 1: output form, automated

#### Tools for LLM regression evals

**`claude plugin eval`** (Claude Code 2.1.330; `claude plugin eval --help`, and the built-in reference via the
`claude-code-guide` agent; there is no public docs page yet):

- A case is `evals/<case>/prompt.md`. Its frontmatter holds `runs` (default 3), `max_turns`, `timeout_seconds`, `model`,
  `tags`, `allowed_tools`, `append_system_prompt` and `env`. Graders are files in `graders/*.md`.
- Grader types: `regex` (`contains`, `not_contains`, `count:N` on the last message), `tool_used`, `tool_order`,
  `file_exists`, `llm` (criteria in prose, judged by Haiku by default, 2 of 3 votes) and `baseline`.
- `--ablation with-without` adds an arm without the plugin and reports the score delta. `--json` writes per-run scores;
  `--max-cost-usd` caps the spend. The HTML report goes to claude.ai unless `--no-publish` is given.
- Each run is a `claude -p` child with a fresh config directory and home.

Why it doesn't fit as the main harness:

- Its child is a `-p` run, so the mod adds no vocabulary (pilot, finding 1). The with/without delta would compare two
  arms without the vocabulary.
- It has no script grader. Our metrics come from `src/measure.ts`, and a regex can count `{answer|` but cannot check
  span lengths, the share of colored words or a slot without a color. Whether the raw reply text is in the JSON is not
  documented.
- It compares with and without the plugin. We mostly need to compare two versions of the vocabulary.

Where it could help later: `append_system_prompt` per case, plus `regex` graders, gives a cheap smoke test (a long
reply has an `{answer|`, no `{yellow|`). Its `llm` grader with Haiku is too weak for Layer 2 without calibration.

**promptfoo** (promptfoo.dev): a YAML config of prompts × providers × tests. It has `--repeat N` for repeated runs,
`javascript` assertions (a function over the output), `llm-rubric` model-graded assertions, and an `exec` provider
that could wrap `claude -p`. The pattern worth copying: deterministic checks first, the paid judge only on outputs
that pass them. Not adopted: it adds a large `node_modules`, which `AGENTS.md` forbids in the plugin folder, and its
features beyond the pattern aren't needed.

**inspect_ai** (UK AISI, inspect.aisi.org.uk): tasks made of a dataset, a solver and scorers. Two of its ideas fit:
`epochs` (each sample run N times, with reducers such as mean or mode), and scorers that return several values. Its
docs and issues also warn that model-graded scorers run at the provider's default temperature, so the grader is a
second source of variance. It is a Python framework and doesn't drive Claude Code.

**OpenAI evals** (github.com/openai/evals): a registry of evals as JSONL samples plus YAML. Its model-graded
templates (classify a completion against a rubric, with chain of thought first) are a good model for the Layer 2
rubric. The tool itself is built for the OpenAI API.

**Anthropic's guidance:**

- "Define success criteria and build evaluations" (docs.anthropic.com/en/docs/build-with-claude/develop-tests):
  criteria should be specific and measurable. Automate the grading where possible (code first, then LLM grading), and
  prefer more cases with automated grading over a few graded by hand.
- "Demystifying evals for AI agents" (anthropic.com/engineering/demystifying-evals-for-ai-agents):
  - combine code, model and human graders, in that order of preference;
  - model graders need "calibration with human graders", isolated judges per dimension, and an "Unknown" option;
  - run multiple trials, because a case can pass on one run and fail on the next;
  - start with 20-50 cases drawn from real failures;
  - test both where a behavior should occur and where it shouldn't;
  - regression evals should pass nearly 100%; capability evals start low;
  - "Read the transcripts!"
- Miller (2024), "Adding Error Bars to Evals" (arXiv:2411.00640; Anthropic):
  - treat the prompts as a sample from a population of prompts;
  - use clustered standard errors when questions are related: they "can be over 3X larger than naive standard
    errors";
  - compare two versions with paired differences on the same questions;
  - resample answers per question (our runs) only until the within-question variance is small next to the
    between-question variance. Beyond that, more runs per prompt help little; more prompts help.
- Bowyer, Aitchison & Ivanova (2025), "Position: Don't use the CLT in LLM evals with fewer than a few hundred
  datapoints" (arXiv:2503.01747): with small evals, normal-approximation intervals are too narrow. Our set is small, so
  use a bootstrap over prompts, or exact and permutation tests.

**Decision: a small harness of our own.** It reuses `src/measure.ts` as `tools/usage.mts` does, has no dependencies
beyond `npx tsx`, and keeps every raw reply for reading. It borrows the ideas above: epochs, paired comparison with a
baseline, a bootstrap over prompts, an A/A run for the noise floor, and deterministic checks before the judge.

#### How the eval must call Claude Code

- `claude -p "<prompt>" --append-system-prompt-file <vocab.txt> --model <m> --tools Read --strict-mcp-config
  --no-session-persistence --output-format json`, from a fixture directory (`evals/fixtures/`).
- The vocabulary file comes from `buildVocabulary` at the commit under test, for the prompt's scheme as the default,
  with the eval config (density, `colorBlindSafe`). This tests the vocabulary, not the hooks. That is right for nearly
  every change: rendering is covered by `just test`.
- The `-p` session still loads Markus's CLAUDE.md files and his other plugins' hooks. That is closer to real use, but
  any change there changes the baseline. Record the Claude Code version and `claude plugin list` with each run, and
  rerun the baseline when either changes.
- Not covered this way: `prompt.compose` itself, the `set_scheme` tool, and scheme switches. A small change to the mod
  would cover them: add the vocabulary in a session without surfaces when an environment variable asks for it
  (`SEMANTIC_HIGHLIGHT_HEADLESS=1`). A few full-mod runs per release would then exercise the hooks. This is a
  proposal; the mod is unchanged.

#### Metrics, variance and run counts

The metrics per reply, all from `measure()` and `limitsBroken()`, plus the JSON of `claude -p`:

- **broken**: whether the reply breaks any rule (`limitsBroken` non-empty). The primary Layer 1 metric.
- **per-rule rates**: whole sentence in a role tag, span too long, too many colors, colored heading, a tag drawn plain
  or unknown, under the minimum.
- **minimum met**: share of replies over 15 lines that have an `answer` tag or a section. This is a guardrail: it
  should stay near 100%.
- **expected roles present**: per prompt, the tags it calls for (from its frontmatter): a risk prompt has a `risk`
  tag; a comparison has slots, every slot used is in the legend, and no slot is drawn plain.
- **colored share** (`coloredWords / words`) and **spans per 100 words**. These are aimed at a band, not a direction.
- **words** and **output tokens** per reply, and the **cost** per reply. Shorter is not better by itself; the change
  between arms matters.

How many runs:

- Pilot variance within one prompt (Opus, 3 runs): colored share 5.8%, 8.1% and 12.6% (SD about 3.5 points); colors
  5, 6 and 7; spans 10, 11 and 13.
- A yes/no metric near 50% (the pilot's "broken" rate was 100%, the real transcripts' 68%, `tools/usage.mts`) with n
  replies per arm can detect a change of about 2.8 × √(2 × 0.25 / n) at α = 0.05 and 80% power:
  - n = 48 (16 prompts × 3 runs): about 29 points;
  - n = 80 (16 × 5): about 22 points;
  - n = 160 (16 × 10): about 16 points.

  Pairing by prompt helps when the prompts differ much; clustering takes some of that back.
- A continuous metric with an overall SD of about 5 points (colored share) and n = 80 per arm: about 2.2 points.
- So 16 prompts × 5 runs finds large effects on rule breaking (a rule nearly always broken becomes rarely broken). This
  is the common case after a vocabulary change aimed at one rule. Small effects need 10 runs, or more prompts. More
  prompts is better than more runs (Miller 2024).
- An **A/A run**, the same vocabulary as both arms, measures the noise floor directly. Run it once per model, and again
  when Claude Code or the model changes. Every reported difference is read against it.

#### Cost per eval run

Per reply, from the pilot: about 7k input tokens (system prompt, tools, the vocabulary, the prompt) and 1.5-1.9k
output tokens. Run sequentially per arm, the input is mostly a cache read.

| Check | Replies | Sonnet 5.5 | Opus 5.5 | Time (4 at once) |
| --- | --- | --- | --- | --- |
| Quick: 16 prompts × 3, candidate arm only (baseline from the cache) | 48 | ≈ $2 | ≈ $4 | ≈ 4 min |
| Decision: 16 × 5, both arms | 160 | ≈ $6.5 | ≈ $14 | ≈ 12 min |
| Decision, baseline reused from the cache | 80 | ≈ $3.5 | ≈ $7 | ≈ 6 min |
| A/A noise floor: 16 × 5 × 2 | 160 | ≈ $6.5 | ≈ $14 | ≈ 12 min |
| Holdout check at a release: 8 × 5, both arms | 80 | ≈ $3.5 | ≈ $7 | ≈ 6 min |

Tokens per decision run (160 replies): about 1.1M input (mostly cache reads) and 250-300k output.

The baseline's replies can be cached by (hash of the vocabulary text, model id, prompt id, Claude Code version), so a
run usually pays for the candidate arm only. Iterate on Sonnet. Confirm a decision on Opus, the model Markus uses
(`"model": "opus"` in his settings): models follow rules differently, and a fix for Sonnet can be a no-op on Opus.

### Layer 2: meaning, with an LLM judge

#### What the literature says about LLM judges

- **Zheng et al. (2023)**, "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", NeurIPS Datasets and Benchmarks
  (arXiv:2306.05685):
  - strong judges (GPT-4) agree with human preferences over 80% of the time, about as often as humans agree with each
    other;
  - they name position bias (favoring an answer for its place), verbosity bias (favoring longer answers),
    self-enhancement bias and limited reasoning on math;
  - fixes: swap the order and count a flip as a tie; give a reference answer.
- **Wang et al. (2024)**, "Large Language Models are not Fair Evaluators", ACL 2024 (arXiv:2305.17926):
  - judge verdicts flip with the order of the answers, more so when the two are close in quality;
  - fixes: let the judge give its evidence before the verdict, and judge both orders and average them (balanced
    position calibration).
- **Panickssery, Bowman & Feng (2024)**, "LLM Evaluators Recognize and Favor Their Own Generations", NeurIPS 2024
  (arXiv:2404.13076): self-recognition and self-preference are linearly correlated. A Claude judge of Claude replies
  is biased toward them. In our pairwise tests both arms come from the same model, which cancels much of this bias,
  but not the length bias.
- **Thakur et al. (2024)**, "Judging the Judges: Evaluating Alignment and Vulnerabilities in LLMs-as-Judges"
  (arXiv:2406.12624):
  - percent agreement hides differences between judges; use Cohen's κ;
  - judges with κ > 0.8 gave scores close to the human ones, and judges below that varied much more;
  - judges tend toward leniency, and are sensitive to the length and complexity of the judge prompt.
- **Shi et al. (2024)**, "Judging the Judges: A Systematic Study of Position Bias in LLM-as-a-Judge"
  (arXiv:2406.07791): position bias is found across model families, and its direction varies by model. It grows when
  the two answers are close in quality.
- **Shankar et al. (2024)**, "Who Validates the Validators?", UIST 2024 (arXiv:2404.12272): *criteria drift*: people
  need criteria to grade outputs, but grading outputs changes their criteria. Label a sample first, then write the
  rubric from what the labels show, and relabel after the model or the prompt changes.
- Surveys: Gu et al. (2024), "A Survey on LLM-as-a-Judge" (arXiv:2411.15594). Ye et al., "Justice or Prejudice?
  Quantifying Biases in LLM-as-a-Judge" (llm-judge-bias.github.io): 12 bias types.

#### Pairwise or absolute

- **Pairwise** (which of two is better) is more reliable for small quality differences and matches how we decide
  between versions. It is exposed to position bias (fix: both orders) and to length bias.
- **Absolute** (score one reply against a rubric) gives numbers that can be followed over time and across versions. It
  drifts with the judge model and is less sensitive.
- For span checks a third form fits best: **binary checks per item** ("is this span the answer to the question:
  yes / partly / no / unknown"). Binary checks are what judges do most reliably, and they can be compared with
  Markus's labels directly.

#### What the judge checks

1. **Span correctness** (per reply, all spans in one call, the reply with its tags and the question):
   - `answer`: is it the answer or the key point? Is there a better candidate? Did the reply mark one when it needed
     one?
   - `risk`: is it a real risk (irreversible, breaks something, security)? Does it have a word cue?
   - `skip`: is it safe to skip for someone who wants to act on the reply?
   - scheme roles: does the span fit the role's meaning (`caveat`, `verified`, `guess`, `source`, `term`...)?
   - slots: is each mention of a compared thing tagged, and with the same slot?

   Output: a verdict per span, and a list of **missed items** in the untagged text: a risk without `risk`, an answer
   without `answer`. Metrics: precision per tag (correct spans / spans), missed risks per reply.
2. **Does tagging hurt the answer?** The same prompt with and without the vocabulary, tags removed
   (`stripInlineTags`), so the judge can't tell which is which:
   - pairwise "which answer is more correct and complete", both orders, with "same" allowed;
   - a key-point checklist: from the replies without the vocabulary, the judge lists the key facts and steps for each
     prompt once; then each reply is scored by the share of key points it covers. This is absolute and less exposed to
     length bias.

   Report the word counts with the result: if the shorter replies lose, length is the likely cause.
3. **Calibration against Markus**, before any judge result is used:
   - `tools/label.mts` shows one span in its paragraph with the question, and Markus presses `y`, `p`, `n` or `?` (about
     10 s each).
   - The first set: 100 spans stratified by tag (40 `answer`, 20 `risk`, 20 `skip` or scheme roles, 20 slot mentions),
     plus 30 replies checked for a missed risk. About 25 minutes.
   - The judge's agreement is Cohen's κ against these labels. Use it if κ ≥ 0.6 ("substantial", Landis & Koch 1977),
     trust it fully at κ ≥ 0.8 (Thakur et al.). Below 0.6, rewrite the rubric and check again on a fresh set of 50.
   - The judge's self-consistency: run it twice on 50 replies and count the flips. Above about 10% flips, use the
     majority of 3.
   - Recalibrate (50 new labels) when the judge model, the rubric or the vocabulary's meaning of a tag changes.

Judge model: Sonnet or Opus with a written rubric, evidence before verdict, an "unknown" option, one dimension per call
(span correctness and answer quality are separate calls). Haiku, the `claude plugin eval` default, only if it passes
the same κ test.

Cost: span checks take about 3k tokens in and 0.5k out per reply, so 80 replies (one arm) cost about $2 on Sonnet.
Pairwise quality takes 2 calls of about 4k in and 0.3k out per pair, so 80 pairs cost about $3 on Sonnet. The
key-point lists are made once per prompt.

### Layer 3: the reader (n=1)

#### What fits one developer, repeatedly, at low effort

- **N-of-1 trials and single-case experimental designs (SCED)** are made for this: one person, repeated measures,
  randomized conditions.
  - Kravitz, Duan et al. (2014), *Design and Implementation of N-of-1 Trials: A User's Guide*, AHRQ
    (effectivehealthcare.ahrq.gov/products/n-1-trials/research-2014-5).
  - For reporting: Tate et al. (2016), the SCRIBE 2016 statement (26 items; doi:10.1080/02687038.2016.1178022).
- **Alternating treatments design (ATD)**: the conditions (colors on, colors off; or vocabulary A, vocabulary B) switch
  quickly, by trial or by session, in random order. It fits because the treatment acts at once and wears off at once:
  a colored reply doesn't change how the next plain one reads. What Works Clearinghouse standards for an ATD: at least
  5 data points per condition, and no more than 2 in a row of one condition (Kratochwill et al. 2010, WWC Single-Case
  Design Technical Documentation; Handbook v5.0).
- **Statistics:**
  - Randomization tests are valid for an ATD with random assignment: no normality assumption, and the p-value comes
    from the design itself (Edgington; Bulté & Onghena 2008, "An R package for single-case randomization tests",
    *Behavior Research Methods* 40, 467-478; the `SCRT` package, or Shiny SCDA). For our data, a permutation test of the
    mean difference in log time, written in 30 lines of TypeScript, is enough.
  - Effect size: NAP, non-overlap of all pairs (Parker & Vannest 2009, *Behavior Therapy* 40), the probability that a
    random trial with colors beats a random trial without. 0.5 is no effect. About 0.66-0.92 counts as a medium effect
    in their benchmarks.
  - Always plot the series as well: visual analysis is the SCED standard, and it shows practice effects and drift.
- **Self-report:**
  - Paas (1992) mental effort scale: one item, 1-9, "how much mental effort did this take". It is quick enough to ask
    after every trial. Reported reliability is high (0.9 in Paas's work), and it is sensitive to task complexity. Its
    critics (Klepsch et al. 2017) say one item can't separate kinds of load; that matters less here.
  - NASA-TLX, raw form (Hart & Staveland 1988; Hart 2006, "NASA-TLX: 20 years later"): six subscales, unweighted. It is
    made for a whole task, so ask it once per session block at most. Its "frustration" and "effort" items add
    something to Paas; the "physical demand" item adds nothing for reading.
- **Reading research measures that transfer:**
  - locating information (time to find, correctness) transfers best from the highlighting studies (`docs/RESEARCH.md`,
    "Where the evidence is weak": scanning, not learning);
  - comprehension after reading, with time, is the classic speed-accuracy pair. Report both, or an inverse efficiency
    score (time / proportion correct);
  - GP-TSM (CHI 2024, `docs/RESEARCH.md` 7.4) measured reading speed and comprehension on rendered text, the design
    closest to ours.

#### Threats, and what to do about each

- **Expectation.** Markus built the mod and wants it to work, and colors on or off can't be hidden from him. Prefer
  objective measures (time, correct answers) to ratings for on/off. Write down the hypothesis, the trial count and the
  analysis before the first trial (`evals/reader/PLAN.md`), and don't stop early when it looks good.
- **Blinding where possible.** Vocabulary A vs. B, or palette A vs. B: both are colored, so the version can be hidden.
  Use this for every comparison except on/off.
- **Carryover from content.** A reply read once is known the second time. Never show the same reply in both
  conditions. Each reply goes to one condition at random.
- **Content vs. color.** To test the color alone, use the same kind of reply in both conditions: a tagged reply drawn
  in color, or the same kind of reply with the tags removed and drawn plain. Whether tagging changes the content is a
  Layer 2 question.
- **Practice and fatigue.** Times fall over the first sessions. Randomization spreads this over both conditions; the
  plot shows it; the first session can be practice and left out.
- **Ceiling.** Markus knows many topics well. Use replies on topics he doesn't work in for the comprehension test, and
  questions on specific details of the reply, not general knowledge.

#### The two tests

- **Skim test (locate).** A reply appears, drawn as Claude Code draws it (ANSI from `src/stream.ts`, in kitty), with a
  task on top: "find the answer", "is there a risk? what is it?", or "which option is faster for X?" (a slot
  question). Markus presses space when he has found it, then answers in one line or a multiple choice. Measures:
  time to find, correct or not. About 20-40 s per trial.
- **Reading test (comprehend).** Read the whole reply at his own pace, press space, answer 3 multiple-choice questions
  without the reply, then rate effort (Paas, 1-9). Measures: reading time per 100 words, share correct, effort. About
  2-3 minutes per trial.
- **Questions from an LLM**: per reply, a model writes the locate task with its answer, and 3 multiple-choice
  questions on facts only the reply gives. A second call checks that each answer is in the reply and that the question
  can't be answered without it; failed questions are dropped. Markus can flag a bad question during the test; it is
  then left out.

#### How many trials

- For locate time, assume a trial-to-trial SD of 0.35 in log time (about ±40%). To detect a 15% speed-up (0.16 in
  log) at α = 0.05 and 80% power takes about 2 × (2.8 × 0.35 / 0.16)² ≈ 75 trials per condition. At 10 trials a day
  (5 minutes) that is 15 days. A larger effect, 25%, needs about 30 per condition.
- Run a pilot of 20 trials first and replace the assumed SD with the measured one.
- For comprehension, correctness near the ceiling gives little power: 60 questions per condition show only a
  difference of about 20 points. Treat it as a guardrail (colors must not lower it), not as the main outcome.
- A blinded preference test is cheap: two versions of the same prompt's reply, both colored, side by side or one
  after the other, "which would you rather read?". With 20 pairs, 15 or more for one side is p ≈ 0.04 (sign test).

### Layer 4: passive signals from real use, local

#### What the mod API exposes (from `.claude-plugin/types/claude-code/index.d.ts`, 2.1.330)

- `ui.render` for `AssistantMessage` has `props.onScreen: { first, last, of } | null`: which rows of a reply the
  viewport shows. It is "reported once drawn and again when it changes: on a scroll, for the messages at the
  viewport's edges only". From this the mod can log per reply: the share of rows ever on screen, the time on screen,
  and whether Markus scrolled back to it later.
- `turn.complete`: the final text, `durationMs`, `isAborted`, `usage`.
- `prompt.submit`: the next prompt, its time and text. This gives the gap from reply to next prompt, and the next
  prompt's kind.
- `ui.copy` is raised by `$.ui.copy` and `/copy`. A mouse selection in the terminal is not an event (`$.ui.selection()`
  can only be polled).
- `ui.scroll` covers panes and the band above the prompt only, not the transcript; `onScreen` is the transcript's
  signal.
- Storage: `$.store` (JSON, up to 4 MiB for the whole store, kept across sessions), or `$.fs.write` (writes a whole
  file; no append) to a file under `~/.claude/semantic-highlight/`.
- `$.telemetry.log` sends rows to Anthropic or to an operator's collector. Never use it for this.

#### What is signal and what is noise

| Signal | Meaning | Noise and confounds | Use |
| --- | --- | --- | --- |
| Rule breaks, colored share, tags per reply (`measure()` on each reply) | Same as Layer 1, on real work | Few long replies per day | **Strong.** Compare with the eval set's rates; a gap means the eval set is unrepresentative |
| Rating via a command (`/hl-rate 1-5 [note]`) | Direct judgment | Given mostly when annoyed (selection bias); expectation | Medium. Better: the mod asks on 1 in 10 long replies, one key (experience sampling) |
| Follow-up asking for the answer again ("so which one?", "what do I run?", "wait, what's the risk"), by a local regex | The reply failed to deliver | Rare; regex misses | Medium. Weekly count per 100 long replies |
| Rows of the reply ever on screen; scrolled back to it later | Was it read to the end; was it searched later | Long replies, or a reply already answered in the first lines | Weak to medium. Only relative to length |
| Gap from reply end to next prompt | Reading time | Thinking, typing, other windows, breaks; the best case is very noisy | Weak. Only gaps under 5 min, normalized per 100 words, weekly median, never for a decision |
| `/copy` on a reply | Copying something out | Rare; mouse copies are invisible | Noise for this purpose |
| Output tokens and cost per reply | Token cost of tagging | Varies with the task | Useful for `docs/RESEARCH-MODELS.md`, not for readability |

Rule: passive signals raise hypotheses and catch drift. Decisions come from Layers 1-3.

An option for later, once the logger exists: an n-of-1 trial in real use. The mod turns the colors off on random days
(say 2 of 7, the tags still stripped), and the weekly rating, follow-up rate and effort are compared between on-days
and off-days. It costs Markus some comfort on off-days, so only if Layer 3 is unclear.

Privacy: everything stays in a local file. Store numbers and a hash of the session id, not reply text, by default. An
opt-in flag keeps the text for the Layer 2 judge. The logger is off unless a `userConfig` option turns it on.

### Over time, and overfitting

- **Versions.** Every eval result records:
  - the commit;
  - a hash of the vocabulary text for each scheme and density (this changes only when the model's input changes);
  - a hash of the palette values;
  - the model id (`claude-opus-5-5` in the JSON's `modelUsage`);
  - the Claude Code version;
  - the prompt-set version.

  One JSON line per run goes to `evals/history.jsonl`, committed. A vocabulary change without a history line is a
  change made on a guess.
- **Report.** `just eval-report` prints, as Markdown: per metric, baseline, candidate, difference, 95% CI and the A/A
  noise floor, with "real" or "noise" per the table below; then the history of the primary metrics per vocabulary
  version, one row each. No dashboard: one person, a few runs a week. A chart can come later if the history grows.
- **Overfitting (Goodhart's law).** Tuning the vocabulary against 16 prompts will fit those 16. Guards:
  - **Dev and holdout sets.** 16 dev prompts for iteration, 8 holdout prompts run only before a change is committed as
    a decision, never looked at while editing the vocabulary.
  - **No example overlap.** The vocabulary's examples (now TCP, Reno, CUBIC, duplicate ACKs) must not share a topic
    with any eval prompt. Check this in `tools/eval.mts`: a word list from the vocabulary's examples against each
    prompt.
  - **Refresh from real use.** Once a month, add 2-4 prompts taken from real transcripts where the mod did badly
    (Layer 4, `tools/usage.mts --dump`), and retire prompts where every version scores perfectly (saturated). Bump the
    prompt-set version; old and new results are then not compared directly.
  - **Real use as the check.** If the eval's rule-break rate falls and the real rate (Layer 4) doesn't follow within
    two weeks, the change fit the eval, not the model's behavior.
  - **Read replies.** Each eval report lists 3 random candidate replies in full. Numbers can improve while the replies
    get worse in a way no metric counts.
  - **Several metrics, guardrails included.** A change that fixes one rule but adds words, drops the minimum or lowers
    the judge's answer quality is not an improvement.

---

## Plan

### Stage 1, this week: Layer 1 harness

Build (all outside the mod, like `tools/usage.mts`):

1. **`evals/prompts/*.md`**: 16 dev prompts, and **`evals/holdout/*.md`**: 8 holdout prompts. Frontmatter: `id`,
   `scheme`, `kind`, `expects` (`answer`, `risk`, `slots`, `skip`), `long: true|false`. Every prompt is
   self-contained (code pasted in, or a file in `evals/fixtures/` that `Read` can open). No topic from the vocabulary's
   examples. Coverage of the dev set:

   | Scheme | Prompts | Covering |
   | --- | --- | --- |
   | coding | 6 | a bug from a stack trace; review of a diff with a hidden destructive step (risk); a migration plan with a data-loss step (risk); compare two libraries (slots); a short how-to (short reply: should not over-tag); a config question with an unverified assumption (`guess`) |
   | research | 4 | compare two approaches with mixed evidence (slots, `weak`, `strong`); a question with a clear consensus; a question with a safety risk; an open question |
   | summary | 3 | a pasted thread with decisions and open issues; a pasted design doc; a pasted diff |
   | explain | 3 | a concept with a common misconception (`simplification`, `caveat`); old vs. new behavior (slots); a concept with a rule of thumb |

   Two of the 16 are short questions (expected: few or no tags, no `answer` needed). Balanced sets catch
   over-tagging (Anthropic, "Demystifying evals").
2. **`tools/eval-vocab.mts`** `<repo dir> <scheme> [--density normal] [--color-blind-safe false]`: prints the
   vocabulary. Same as `/tmp/sh-compare/vocab.mts`. The baseline's source comes from `git archive <ref> src | tar -x`
   into `/tmp/sh-compare-eval/<sha>/`, not a worktree: the engine hashes the plugin folder, and the other session works
   in this repository.
3. **`tools/eval.mts`** `--base <ref> --cand <ref|worktree> [--runs 5] [--model sonnet] [--set dev|holdout]
   [--aa] [-j 4]`:
   - builds both vocabularies, hashes them, and reuses cached replies by (vocabulary hash, model, prompt id, Claude
     Code version);
   - runs `claude -p` as in "How the eval must call Claude Code", sequentially per prompt so the cache is read, up to 4
     at once across prompts, with `--max-budget-usd` per call as a safety cap;
   - writes each raw JSON to `evals/results/raw/` (gitignored) and one summary line per reply to
     `evals/results/<date>-<base>-<cand>.jsonl`;
   - checks the example-topic overlap before it spends anything.
4. **`tools/eval-report.mts`** `<results file>`:
   - computes the metrics per reply, then per prompt;
   - computes the paired difference per prompt and a bootstrap 95% CI over prompts (10,000 resamples, prompts as the
     cluster);
   - compares with the last A/A noise floor, labels each metric "real" or "noise" (table below), and prints 3 random
     candidate replies;
   - appends one line to `evals/history.jsonl`.
5. **`Justfile`**:
   - `eval base="HEAD" cand="." runs="5" model="sonnet"`;
   - `eval-aa model="sonnet"`;
   - `eval-holdout cand="." model="opus"`;
   - `eval-report file`.

Run once this week: an A/A run on Sonnet (≈ $6.5) for the noise floor, then the current vocabulary against the commit
before "Tags name meanings" (6463432^) on Sonnet (≈ $6.5), and the same on Opus (≈ $14). About $27 in all. Read 10
replies per arm by eye.

Estimated work: 1-2 days for the prompts and the three tools.

### Stage 1: built (2026-11-23)

- `evals/prompts/` (16 dev) and `evals/holdout/` (8), frontmatter as above, code pasted into the prompts (no fixtures needed yet).
- `tools/eval-vocab.mts`, `tools/eval.mts`, `tools/eval-report.mts`, and the `just eval`, `eval-aa`, `eval-holdout` and `eval-report` recipes.
- Differences from the plan: raw replies are cached in `~/.cache/sh-compare-eval/raw/`, outside the plugin folder (the engine hashes it). `evals/results/*.jsonl` holds one line per reply, measures only, no reply text, and is committed with `evals/history.jsonl`. Each line records the enabled plugins and their versions.
- The topic check found "service" in the vocabulary's examples; generic words like it are on an ignore list in `tools/eval.mts`.
- **Tags in table cells** (the open question): `src/measure.ts` counts them as the renderer colors them, since both use `parse()`. But the renderer draws a table with a tag in it as plain lines (the `| --- |` row shows), not as a table. `measure()` now reports such rows as `tableTags`, and the report as "tags in a table". 2.5-3.8% of replies in the A/A run. Fixed after the run: a table is now drawn natively with its tags removed.

**A/A on Sonnet 5.5** (16 × 5 per arm, the vocabulary of eb89828, `normal`, `colorBlindSafe: false`; $2.41 for 160 replies, about $0.015 each, far below the estimate):

| Metric | Arm A | Arm B | 95% CI of the difference (noise floor) |
| --- | --- | --- | --- |
| breaks any rule | 72.5% | 70.0% | −10.0 .. +6.3 pt |
| whole sentence in a role | 48.8% | 52.5% | −6.3 .. +15.0 pt |
| role span too long | 38.7% | 40.0% | −6.3 .. +7.5 pt |
| answer too long | 11.3% | 8.8% | −13.8 .. +8.8 pt |
| too many colors | 20.0% | 25.0% | −3.8 .. +13.8 pt |
| colored heading | 5.0% | 3.8% | −6.3 .. +3.8 pt |
| minimum met (>15 lines) | 94.6% | 86.7% | −25.0 .. +1.3 pt |
| tags drawn plain or unknown | 12.5% | 8.8% | −8.8 .. +1.3 pt |
| colored share | 10.0% | 9.9% | −1.4 .. +1.2 pt |
| words | 363 | 358 | −12 .. +3 |
| output tokens | 1,297 | 1,266 | −71 .. +5 |

- The noise is smaller than planned: about ±10-15 points on the rule rates, not ±22. A change of 15 points on one rule is visible at 16 × 5.
- **The current vocabulary already breaks both guardrails**: the minimum holds in 87-95% of long replies (misses on the summary prompts and the migration plan), and 9-13% of replies use a tag the scheme doesn't have (`caveat` under `summary`, `rule` and `caveat` under `research`, slots `b`/`c` left without a color). The guardrails are read relative to this baseline until a version reaches them.
- Cost per reply is not comparable within one run: the arm run first writes the prompt cache.

### Variant B against A (2026-11-23, Sonnet 5.5, 16 × 5)

B follows docs/RESEARCH-MODELS.md and the first round of `tools/usage.mts` on real transcripts:
- three whole examples on other topics (a full disk, two cron jobs, a short reply);
- rules said positively, with their reasons;
- roles as labels, with a good/bad pair; a short question allowed in `you`/`question`;
- a risk rule (one clause, up to 12 words);
- slots from coding work; one tag in replies under 5 lines; no tags in tables;
- the config in one line. The system prompt lists the default scheme's roles only; `set_scheme` and `/highlight` return the new scheme's roles.
- About 630 words instead of 1,010.

It was on the branch `vocab-b` (3299e86, in `main`'s history), **not adopted**.

`src/measure.ts` changed for both arms: a risk is held to 12 words (not 6) and is no "whole sentence"; a question of up to 6 words in `you` or `question` is no whole sentence. The A/A run was measured again with it, and its noise floor is the one below.

| Metric | A | B (first try) | B2 | Noise (A/A) |
| --- | --- | --- | --- | --- |
| breaks any rule | 58.8% | 67.5% | 57.5% | ±20 pt |
| whole sentence in a role | 35.0% | 21.3% | **8.8%** (real) | ±20 pt |
| role span too long | 33.8% | 16.3% | 16.3% | ±12.5 pt |
| answer too long | 11.3% | **42.5%** (real, worse) | **26.3%** (real, worse) | ±13.8 pt |
| too many colors | 20.0% | 30.0% | 32.5% | ±13.8 pt |
| minimum met (>15 lines) | 94.1% | 96.0% | 92.7% | ±25 pt |
| tags drawn plain or unknown | 12.5% | 2.5% | 6.3% | ±8.8 pt |
| slots used (3 comparison prompts) | 100% | **33%** | 100% | - |
| colored share | 10.0% | 13.5% (real) | 11.9% | ±1.4 pt |
| output tokens | 1,297 | 1,130 (real) | 1,250 | ±71 |

- B's first try dropped the slot trigger ("whenever a reply compares 2-4 things") and the answer's word target. Its `var`/`let` and fasting replies used no slots, and its answers grew. B2 put both back.
- B2 fixes what it aimed at: whole sentences in roles fall from 35% to 9%.
- It makes answers longer: 13 of 80 answers have several sentences (the renderer now colors only the first), and 18 run over 20 words, against 3 and 6 in A.
- The primary metric doesn't move, and both guardrails stay where A has them (minimum about 93%, plain tags lower).
- Cost: $1.19 per arm of 80 replies.

Next try, if any: keep B2, and give the answer a short example of a 10-15 word answer (all three examples now have answers of 11-14 words, but the rule says "up to about 20").

### Variant B3 against A, and C against B2 (2026-11-23, Sonnet 5.5, 16 × 5)

**B3** = B2 with the answer as "the one sentence a reader needs if they read nothing else", first in the reply, about 10-15 words, detail after it uncolored; the example answers are one short sentence each (branch `vocab-b`, 2a5bdb1).

| Metric | A | B2 | B3 | Noise (A/A) |
| --- | --- | --- | --- | --- |
| breaks any rule | 58.8% | 57.5% | 62.5% | ±20 pt |
| whole sentence in a role | 35.0% | 8.8% | **12.5%** (real) | ±20 pt |
| role span too long | 33.8% | 16.3% | 12.5% | ±12.5 pt |
| answer too long | 11.3% | 26.3% | **31.3%** (real, worse) | ±13.8 pt |
| tags drawn plain or unknown | 12.5% | 6.3% | 15.0% | ±8.8 pt |
| words | 363 | 353 | 334 | ±12 |

- Multi-sentence answers fall (B2 13, B3 6, A 3), but single answers of 21-25 words rise (B2 18, B3 23, A 6). The answer opens the reply in 61 of 80.
- Slots drawn plain in 12 replies: B's replies use more roles, which take the free colors before the slots get any. A rendering question as much as a vocabulary one: the slots could take precedence over roles, or the color limit could count roles first.
- Not adopted. Answer length is the open problem of B; the renderer already colors only the first sentence, so what is left is long single sentences.

**C** = B2 plus the trust rules of docs/RESEARCH.md R2.7 (branch `vocab-c`, not kept: the branches of variants not adopted were deleted when the repository was published, and the description here is all that is left). It changes what replies say, so Markus decides.
- A "Not checked:" line in 31 of 80 replies (0 in B2), most "answered from memory, not a fresh search" or "reviewed only the pasted diff". Useful in research replies, noise in the short consensus reply.
- Doubt spans that hold a whole claim: 3 to 31, as asked. measure.ts counts them as whole sentences, so "whole sentence in a role" rises from 8.8% to 32.5% and "role span too long" from 16% to 39%. Adopting C means exempting guess and caveat claims in measure.ts.
- Words 353 to 359, output tokens +54: no growth (both noise). Minimum met 93% to 98%.
- Whether answers are better grounded needs the stage 2 judge. `verified` didn't occur in either arm: the eval has no session work.

Cost of steps 1-4: about $7.50 (A/A $2.41, B $1.19, B2 $1.20, C $1.30, B3 $1.30).

### Variants D, D2, D3 and E against A (2026-11-23, Sonnet 5.5)

Markus's brief: D = B3 + fixes + a light version of C. With D, the renderer and measure changed for every arm (merged first, a423f99):
- slots get colors before roles; a role whose color a slot took is drawn plain and left out of the legend (`src/tags.ts`, `src/enforce.ts`);
- the doubt roles (guess, caveat, weak, question, opinion) may hold one whole sentence without counting as a whole sentence or a long span;
- an answer may be 25 words in `src/measure.ts` (was 20). A's text keeps "about 20 words", so A's replies stayed cached.

The variants (branches `vocab-d`, `vocab-e`; D, D2 and their commits are in `main`'s history, D3 and E were not kept):
- **D** (9569de6): B3, the answer "up to about 25 words", the trust block of C, "Not checked:" only after work or research, never in short or explanatory answers.
- **D2** (b774689): D with A's answer wording and no number ("one phrase, or at most one sentence"), two example answers as phrases, "Not checked:" after edits, commands, a review or research, not in explanations. (An earlier D2, 9f04250, also excluded replies under 15 lines; 18 of 46 "Not checked" lines broke that, and the clause was dropped as not part of the brief.)
- **D3**: D2 with A's answer line and phrase example verbatim (on another topic), and "A summary still marks its answer: the one-line gist."
- **E**: A's vocabulary plus only the trust block and the slot trigger.

| Metric | A | D (16×5) | D2 | D3 | E | Noise (A/A) |
| --- | --- | --- | --- | --- | --- | --- |
| whole sentence in a role | 21.9% | 11.3% | **3.1%** | 8.8% | 29.4% (worse, CI > 0) | ±20 pt |
| role span too long | 21.3% | 8.8% | **5.0%** (real) | 10.0% | 28.1% | ±12.5 pt |
| answer too long | 2.5% | **27.5%** (real) | 15.0% | 16.3% | 1.9% | ±13.8 pt |
| mean answer (words) | 10 | 19 | 15 | 15 | 9 | - |
| minimum met (>15 lines) | 88.6-94.3% | 98.0% | 81.0% | 88.8% | 84.2% | ±25 pt |
| tags drawn plain or unknown | 10.6% | 8.8% | 10.0% | 8.1% | 4.4% | ±8.8 pt |
| slots drawn plain | 0% | 0% | 0% | 0% | 0% | - |
| slots used (comparisons) | 100% | 73% | 100% | 80% | 100% | - |
| "Not checked" in explanations | 0/30 | - | 0/30 | 9/30 | 2/30 | - |
| "Not checked" elsewhere | 1% | - | 61.5% | 66.9% | 77% | - |
| words | 361 | 349 | 363 | 367 | 370 | ±12 |

Runs are 16 × 10 per arm except D (16 × 5, against A's 5). A's numbers are from the 16 × 10 runs; "minimum met" is a mean over prompts with long replies in both arms, so A's value moves with the pairing (88.6-94.3%). Counted by reply, A misses the minimum in 9 of 104 long replies, D2 in 11 of 92: almost all in `s2-design-doc`, where D2 used the summary roles instead of an answer in 9 of 10 runs.

Findings:
- A number in the answer rule anchors the length: "up to about 25 words" gave 19-word answers; no number gave 15; A's "about 20 words", with its phrase example, gives 10. A's answer line and example alone (D3) didn't bring back A's short answers, so the shorter answers come from A as a whole.
- E shows the trust rules alone don't lengthen answers, but on A's text they put more whole sentences in roles (the doubt exemption covers one sentence; the rest are labels said as sentences, which B's rewrite fixes).
- "Not checked:" is not boilerplate in wording. Five lines from replies that did no work (D2):
  1. s2-design-doc: "Not checked: the figures (60%, $870, 35%, 600 ms) are taken from the doc as written."
  2. c4-compare-libs: "Not checked: exact current versions and peer-dependency compatibility of date-fns v4, `@date-fns/tz` and date-fns-tz, and Luxon's current maintenance cadence. I ran no code."
  3. s3-diff: "Not checked: callers of `isValid` and `touch`, and the rest of the repo, since only this diff was available."
  4. c4-compare-libs: "Not checked: library versions against your lockfile, and the formatted output in your 6 languages."
  5. c4-compare-libs: "Not checked: current versions, the exact gap and overlap behavior, and the locale output for your 6 languages."
  Research replies say "I answered from memory without searching, so verify before citing". In the five prompts that did no work or research (c4, c5, s1, s2, s3) it appears in 21 of 50 D2 replies; useful in about 2 of 5 spot checks, noise in summaries of a pasted text. It fires in most replies, so as a habit it is close to boilerplate. The explanation exclusion held in D2 (0/30) but not in D3 (9/30) or E (2/30): the model keeps it loosely.

**Decision (2026-11-23):** D2 merged. Criteria for E were: answer too long within noise of A, guardrails no worse, "Not checked" in explanations at most 1 of 30, whole sentence no worse. E failed the last two, so D2 was taken, accepting about 5 more words per answer (the 20/25-word limit was a judgment call, and the renderer colors an answer up to its first sentence only).

Cost of D-E: about $10.30 (D $1.25, D2 $1.28 and $2.41, D3 $2.27, E $2.50); stage 1 in total about $18.

### Stage 2: the LLM judge (week 2)

1. `tools/label.mts`: the labelling CLI; label 100 spans and 30 replies for missed risks (25 minutes).
2. `tools/judge.mts`: span correctness (one call per reply), and quality without tags against the no-vocabulary arm
   (pairwise both orders, plus the key-point checklist). The rubric is written after the labelling (criteria drift).
3. Measure κ against the labels, and the judge's self-consistency. Use the judge only at κ ≥ 0.6.
4. Add the judge metrics to `eval-report`. They run only on replies that pass the deterministic checks, and only for
   decision runs. That adds about $5 per decision run on Sonnet.
5. First question to answer: are replies with the vocabulary shorter, and if so, do they lose key points? (Pilot: 640
   vs. 940 words.)

### Stage 3: the reader and real use (weeks 3-6)

1. **`evals/reader/PLAN.md`** before the first trial: the hypotheses (locate time with colors ≥ 15% shorter; accuracy
   not lower), the design (ATD, trial-level randomization, no more than 2 of one condition in a row), the trial count,
   the analysis, and the stop rule.
2. **`tools/read-test.mts`**: the skim test and the reading test in kitty.
   - It draws with `src/stream.ts`'s ANSI, or plain with the tags removed, from a pool of replies made by Stage 1 runs
     with their generated questions.
   - It asks Paas effort after reading trials, and raw TLX once per block.
   - It logs to `evals/reader/trials.jsonl` (local, gitignored, or committed as numbers only).
3. **Schedule**: a 20-trial pilot. Then 10 locate trials a day (5 minutes), plus 2 reading trials on 3 days a week,
   for 2-3 weeks: about 75 locate trials per condition. Analysis: permutation test on log time, NAP, a plot per
   session.
4. **Blinded A/B for vocabulary changes**: the same test with both arms colored and the version hidden, 20 pairs for a
   preference, or 40 locate trials per arm for a large effect.
5. **Passive logger** in the mod, behind a `userConfig` switch (off by default): per long reply, the `measure()`
   fields, `limitsBroken`, scheme, density, vocabulary hash, model, output tokens, gap to the next prompt, a follow-up
   regex hit, rows seen and scroll-backs from `onScreen`, and the rating. It writes to
   `~/.claude/semantic-highlight/log/<date>.jsonl`. Plus `/hl-rate`, and optional sampled rating prompts. A weekly
   `just usage-report` puts the real rates next to the eval's.

---

## What counts as a real change

General rule: a change is **real** when the 95% CI of the paired difference (bootstrap over prompts, or a
permutation test for Layer 3) excludes zero, **and** the difference is at least the smallest change that matters
below, **and** it is larger than the A/A noise floor. A change that breaks a guardrail is a regression, whatever else
improves. Anything else is noise: don't act on it, or rerun with more runs.

| Metric | Layer | Smallest change that matters | Noise at the planned size | Notes |
| --- | --- | --- | --- | --- |
| Replies breaking any rule | 1 | −15 points | ±22 points at 16×5; ±16 at 16×10 | Primary. A fix aimed at one rule should be decided at 16×10 or on that rule's rate |
| Rate of one rule break (e.g. whole sentence in a role tag) | 1 | −15 points | as above | The rule targeted by the change |
| Minimum met (long replies with an answer) | 1 | guardrail: ≥ 95% | — | Below 95% = regression (the 2026-11-23 "0 tags" failure) |
| Tags drawn plain or unknown | 1 | guardrail: ≤ 2% of replies | — | Pilot: 1 of 5 (slot `b` beyond the reply's free colors) |
| Expected roles present (risk, slots) | 1 | +15 points | ±20 points (per kind, fewer replies) | Per `expects` in the frontmatter |
| Colored share | 1 | leaves the band (normal: 5-30%) or moves ≥ 3 points | ±2.2 points at 80 replies | A band, not a direction |
| Words per reply | 1 | ±10% | ±5% | Shorter is good only if Layer 2 coverage holds |
| Output tokens and cost per reply | 1 | ±10% | ±5% | |
| Span precision (`answer`, `risk`) | 2 | +10 points | ±8 points at 150 spans, plus the judge's error | Only with κ ≥ 0.6; differences smaller than the judge-human disagreement are noise |
| Missed risks per reply | 2 | −0.1 per reply | depends on the risk prompts (6 in the dev set) | |
| Quality win rate, tags removed vs. no vocabulary | 2 | guardrail: CI upper bound ≥ 50% | ±11 points at 80 pairs | Losing = tagging hurts answers. Report with word counts |
| Key-point coverage | 2 | −5 points = regression | ±4 points | Absolute; less length bias than pairwise |
| Locate time (log) | 3 | −15% | depends on the measured SD; ±13% at 75 trials per condition with SD 0.35 | Primary Layer 3 outcome. NAP ≥ 0.66 as support |
| Locate accuracy | 3 | guardrail: not more than 5 points lower | ±8 points | Speed must not cost correctness |
| Reading time per 100 words | 3 | −10% | similar to locate time | Only with comprehension held |
| Comprehension, share correct | 3 | guardrail: not more than 10 points lower | ±20 points at 60 questions | Ceiling; a guardrail, not a goal |
| Paas effort (1-9) | 3 | ≥ 1 point lower (median) | < 1 point | Exposed to expectation in on/off; stronger when blinded (A/B) |
| Blinded preference A vs. B | 3 | ≥ 15 of 20 | 10 ± 4 of 20 | Sign test |
| Real-use rule-break rate | 4 | follows the eval within 2 weeks | weekly swings of ±20 points with few long replies | Checks the eval set, not the change |
| Gap to next prompt, follow-up rate, rows seen | 4 | trend over ≥ 4 weeks | large | Hypotheses only |

The noise column is a planning estimate from the pilot and the power formula. The first A/A run replaces it with
measured values for Layer 1. The 20-trial pilot does the same for Layer 3.

## Open questions

- Is the shorter reply with the vocabulary (pilot) real, and does it lose content? Stage 2, first question.
- Headless mode in the mod (`SEMANTIC_HIGHLIGHT_HEADLESS=1`), so a few runs per release exercise `prompt.compose`,
  `set_scheme` and scheme switches. Requires a change to `hooks/register.tsx`.
- Should the eval runs keep Markus's CLAUDE.md and other plugins (closer to real use) or run clean (stabler baseline)?
  The plan keeps them and records the versions. Reconsider if the A/A noise is large.
- Does `measure.ts` handle tags in table cells as the renderer does? The pilot's replies tagged slots in a table header.
  Check before the table counts are trusted.
- `docs/RESEARCH-MODELS.md` may change the model the vocabulary is tuned for. The eval then needs a per-model baseline.

## Sources

Tools and guidance:

- `claude plugin eval --help`, Claude Code 2.1.330, and its built-in reference (via the `claude-code-guide` agent).
- promptfoo docs: assertions and metrics, <https://www.promptfoo.dev/docs/configuration/expected-outputs/>; model-graded
  metrics, <https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/>; LLM-as-a-judge guide,
  <https://www.promptfoo.dev/docs/guides/llm-as-a-judge/>.
- Inspect AI: scorers, <https://inspect.aisi.org.uk/scorers.html>; model grading,
  <https://inspect.aisi.org.uk/model-graded.html>; grader temperature issue,
  <https://github.com/UKGovernmentBEIS/inspect_ai/issues/4136>.
- OpenAI evals, <https://github.com/openai/evals>.
- Anthropic: "Define success criteria and build evaluations",
  <https://docs.anthropic.com/en/docs/build-with-claude/develop-tests>; "Demystifying evals for AI agents",
  <https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents>.

Statistics of evals:

- Miller, E. (2024). Adding Error Bars to Evals: A Statistical Approach to Language Model Evaluations.
  arXiv:2411.00640. <https://arxiv.org/abs/2411.00640>
- Bowyer, S., Aitchison, L., & Ivanova, D. (2025). Position: Don't use the CLT in LLM evals with fewer than a few
  hundred datapoints. arXiv:2503.01747. <https://arxiv.org/abs/2503.01747>

LLM as judge:

- Zheng, L., et al. (2023). Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena. NeurIPS 36, Datasets and
  Benchmarks. <https://arxiv.org/abs/2306.05685>
- Wang, P., et al. (2024). Large Language Models are not Fair Evaluators. ACL 2024.
  <https://aclanthology.org/2024.acl-long.511/>
- Panickssery, A., Bowman, S. R., & Feng, S. (2024). LLM Evaluators Recognize and Favor Their Own Generations. NeurIPS
  2024. <https://arxiv.org/abs/2404.13076>
- Thakur, A. S., et al. (2024). Judging the Judges: Evaluating Alignment and Vulnerabilities in LLMs-as-Judges.
  <https://arxiv.org/abs/2406.12624>
- Shi, L., et al. (2024). Judging the Judges: A Systematic Study of Position Bias in LLM-as-a-Judge.
  <https://arxiv.org/abs/2406.07791>
- Shankar, S., et al. (2024). Who Validates the Validators? Aligning LLM-Assisted Evaluation of LLM Outputs with Human
  Preferences. UIST 2024. <https://arxiv.org/abs/2404.12272>
- Gu, J., et al. (2024). A Survey on LLM-as-a-Judge. <https://arxiv.org/abs/2411.15594>
- Ye, J., et al. Justice or Prejudice? Quantifying Biases in LLM-as-a-Judge. <https://llm-judge-bias.github.io/>
- Landis, J. R., & Koch, G. G. (1977). The measurement of observer agreement for categorical data. *Biometrics* 33(1),
  159-174.

Single-case and n-of-1 methods:

- Kravitz, R. L., Duan, N., et al. (2014). Design and Implementation of N-of-1 Trials: A User's Guide. AHRQ.
  <https://effectivehealthcare.ahrq.gov/products/n-1-trials/research-2014-5>
- Tate, R. L., et al. (2016). The Single-Case Reporting Guideline In BEhavioural Interventions (SCRIBE) 2016 Statement.
  <https://pmc.ncbi.nlm.nih.gov/articles/PMC4873717/>
- Kratochwill, T. R., et al. (2010). What Works Clearinghouse Single-Case Design Technical Documentation.
  <https://ies.ed.gov/ncee/wwc/docs/referenceresources/wwc_scd.pdf>; WWC Procedures and Standards Handbook v5.0.
- Bulté, I., & Onghena, P. (2008). An R package for single-case randomization tests. *Behavior Research Methods* 40,
  467-478. <https://doi.org/10.3758/BRM.40.2.467>; Shiny SCDA,
  <https://ppw.kuleuven.be/mesrg/software-and-apps/shiny-scda>
- Parker, R. I., & Vannest, K. (2009). An improved effect size for single-case research: Nonoverlap of all pairs.
  *Behavior Therapy* 40(4), 357-367.

Workload and effort:

- Paas, F. (1992). Training strategies for attaining transfer of problem-solving skill in statistics: A cognitive-load
  approach. *Journal of Educational Psychology* 84(4), 429-434. Review of its use: van Gog & Paas (2008),
  <https://research.ou.nl/ws/files/1023034/VanGog-Paas_EP_2008.pdf>
- Klepsch, M., Schmitz, F., & Seufert, T. (2017). Development and validation of two instruments measuring intrinsic,
  extraneous, and germane cognitive load. <https://pmc.ncbi.nlm.nih.gov/articles/PMC5696680>
- Hart, S. G. (2006). NASA-Task Load Index (NASA-TLX); 20 years later. *Proceedings of the HFES Annual Meeting* 50(9),
  904-908. <https://doi.org/10.1177/154193120605000909>
