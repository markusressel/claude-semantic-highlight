# Research: how well models tag their own replies, and how to make it cheaper and more reliable

Written 2026-11-23. Scope: Claude Sonnet- and Opus-class models marking parts of their replies with inline tags (`{answer|…}`, `{risk|…}`, `{skip|…}`, scheme roles, slots `{a|…}`, `::: role` sections), as taught by `src/vocabulary.ts`. Part A is the literature and vendor docs, Part B a small offline measurement, and the end has ranked proposals.

Source labels: **[peer-reviewed]** (conference or journal), **[preprint]** (arXiv, not yet peer-reviewed as far as found), **[vendor]** (Anthropic docs or another company's own claim), **[blog]** (practitioner write-up, anecdotal). "Here" means a measurement made for this document.

## Summary

- The mod asks the model to follow about 25 rules at once while it writes a reply about something else. Research on many simultaneous instructions finds that the chance of following *all* of them falls roughly exponentially with their number. So a reply that breaks at least one rule is the expected case, not a sign of a bad prompt. Reliability has to come from fewer rules and from the renderer, not from wording.
- Counted limits ("at most 6 words", "about 20 words") are among the weakest kinds of instruction. Models are good at long-range length targets (hundreds of words) and poor at exact or "at most" limits. A limit per span inside generated prose is harder still. A renderer can enforce such limits deterministically.
- Anthropic's own guidance for current Claude models: say what to do rather than what not to do; give the reason; use 3-5 diverse examples, because examples steer format more reliably than rules; and drop aggressive or overcorrecting language, because these models follow the system prompt closely. The zero-tag failure fits that last point.
- Inline tagging has no measured "format tax" of the kind Tam et al. found for JSON. The closest study, HoT (tags around facts in chain-of-thought), found that inline tags *raised* accuracy. Its human study also found that highlights made readers trust *wrong* answers more. The risk of this mod is not lower answer quality but misplaced trust.
- Tokens: a tag costs about 4 output tokens whatever its name (`{a|x}`, `{answer|x}` and `{yellow|x}` all cost the same). Shorter tag names save nothing. In 56 real replies the tags were 5.2% of the output tokens. The vocabulary is about 1.3k-1.5k tokens (legacy tokenizer; about 1.3k-2.0k on the current one). Cached, it costs well under a cent per request.
- The cheapest real gains: trim the vocabulary (the config paragraph and the scheme list are about 35% of it), turn rules into 3-4 short good/bad examples, and move the length, heading and count limits into the renderer.

## Part A: literature and docs

### A1. Instruction following for format and length

**Benchmarks.**

- IFEval (Zhou et al. 2023, arXiv 2311.07911) **[preprint, but the de-facto standard]** tests 25 kinds of "verifiable" instructions: word, sentence or paragraph counts, keywords, forbidden words, formats. It scores each instruction alone and all of a prompt's instructions together (strict "prompt-level" accuracy). Top models now score above 85-90% on it, so it no longer tells strong models apart. It also has only one to three instructions per prompt, far fewer than this vocabulary.
- FollowBench (Jiang et al., ACL 2024) **[peer-reviewed]** adds one constraint per level (content, situation, style, format, example) and finds that every model it tested drops as the constraints add up. [GitHub](https://github.com/YJiangcm/FollowBench), [paper](https://aclanthology.org/2024.acl-long.257.pdf)
- ComplexBench (Wen et al., NeurIPS 2024 Datasets & Benchmarks) **[peer-reviewed]** combines constraints with "and", "chain" and "selection" (if-then) structure and reports "significant deficiencies" with nested, conditional combinations. The vocabulary has exactly such conditionals: "*when* a reply deals with 2-4 things…", "*only* skip may cover whole sentences", density-dependent limits. [paper](https://arxiv.org/pdf/2407.03978)
- "Curse of Instructions" / ManyIFEval (Harada et al., arXiv Oct 2024) **[preprint; an ICLR 2025 acceptance could not be confirmed]**: the success rate for following all N instructions is about the single-instruction rate to the power N. GPT-4o followed all 10 instructions only about 15% of the time. Asking the model to check its output against the instructions and fix it roughly doubled that. [summary](https://maxpool.dev/research-papers/curse_of_instructions_report.html)
- IFScale (Jaroslawicz et al., arXiv 2507.11538, 2025) **[preprint]**: 10-500 simultaneous instructions across 20 models. The best reached 68% at 500. Three degradation patterns tied to model size and reasoning, and a **bias toward earlier instructions** (primacy). [arXiv](https://arxiv.org/abs/2507.11538)
- KCIF (arXiv 2410.12972) **[preprint]**: instructions that do not apply to the task ("distractors") still cost 5-30%. In this vocabulary, the config paragraph and the three schemes that are not active are such distractors in almost every reply.

**Length limits.**

- LIFEBench (NeurIPS 2025 Datasets & Benchmarks) **[peer-reviewed]**: 26 models, targets of 16-8192 words, "equal to", "at most" and "at least". For targets of 512 words or fewer, 23 of 26 models score above 90. "At most" stays hard, *especially for short constraints*, and "equal to" is the hardest form. [arXiv](https://arxiv.org/abs/2505.16234)
- What that means here: LIFEBench limits a whole output, which a model can plan for. The vocabulary limits *each span* (6 words, about 20 words for an answer) inside prose whose content comes first. No benchmark found tests that, but it combines the hard case ("at most", short) with many instances per reply. The live failures (23-word answer spans, whole-sentence role spans) are what that predicts.

**Prohibitions versus positive rules.**

- Anthropic, "Prompting best practices", section "Control the format of responses" **[vendor]**: "Tell Claude what to do instead of what not to do". Its example is "Do not use markdown in your response" replaced by "Your response should be composed of smoothly flowing prose paragraphs." Section "Add context to improve performance": a bare "NEVER use ellipses" is "less effective" than the same rule with its reason, because "Claude can generalize from the explanation." [docs](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- The same page, on tool triggering for Opus 4.5 and later: newer models "are more responsive to the system prompt", and prompts written against undertriggering "might now overtrigger. The fix is to soften any aggressive language" (for example "CRITICAL: You MUST" becomes "Use this tool when…") **[vendor]**. The reverse holds too: a stack of "never" and "at most" pushes these models toward doing less. That matches the zero-tag reply after the "overcorrected" prompt (docs/DESIGN.md, "A minimum at every density").
- "Suppressing Pink Elephants" (Castricato et al., arXiv 2402.07896, 2024) **[preprint]**: naming an unwanted topic in the prompt made 7B-13B models mention it as often or more often. Newer work (arXiv 2605.13829, 2026) **[preprint]** says current large models handle negation in the prompt well in general, but stay vulnerable to the effect. For Claude-class models the evidence that a prohibition backfires is weak. The evidence that a positive form plus an example works better is stronger, though mostly from the vendor.
- The vocabulary has about 20 negative or limiting words for the normal density ("never" 6, "don't" 5, "not" 6, "at most" 5) and about 26 bullet rules.

### A2. Inline markup by the model itself, and the "format tax"

- "Let Me Speak Freely?" (Tam et al., EMNLP 2024 Industry) **[peer-reviewed]**: forcing JSON, XML or YAML output, and above all constrained decoding (JSON mode), lowered reasoning accuracy. Stricter formats cost more. Classification, by contrast, improved. The causes the authors name are key order (answer before reasoning) and coupling reasoning to format compliance. Their remedy is to answer in natural language, then convert. [ACL Anthology](https://aclanthology.org/2024.emnlp-industry.91/)
  - Follow-ups: .txt's "Say What You Mean" (late 2024) **[vendor blog]** argued that the drops came from prompts and parsing, not from structure itself. A 2026 podcast with Tam **[blog]** keeps the split: structure hurts reasoning and helps discrete classification. No peer-reviewed replication was found.
  - How far it carries over here: not far. The mod's tags are light inline markup in free prose, with no schema and no constrained decoding, and the answer keeps its natural order. That is the "looser format" end, where Tam et al. found the smallest or no cost.
- HoT, "Highlighted Chain of Thought" (Nguyen et al., arXiv 2503.02003, 2025) **[preprint]** is the closest direct evidence. The model wraps facts in XML tags (`<fact1>…</fact1>`) in the question and again where its answer uses them. Taught with 8 examples, not rules. Results:
  - accuracy *rose* over plain chain-of-thought on 17-22 tasks (up to +14.6 points on AQUA);
  - tagging the answer alone helped too;
  - in the human study, highlights raised the verification accuracy of correct answers (78.8% to 84.5%), but *when the model was wrong, highlights made people more likely to accept the answer*.

  [arXiv](https://arxiv.org/abs/2503.02003), [project](https://highlightedchainofthought.github.io/)
- Uncertainty highlighting (Vasconcelos et al., ACM TOCHI 2024/25) **[peer-reviewed]**: in code completions, highlighting tokens with low generation probability did *not* help programmers. Highlighting what a separate model predicted would be edited made them faster and more accurate. A highlight helps when it marks what the reader will act on, not the model's internal uncertainty. That supports roles like `you` and `risk` over a `guess` that would mark low confidence. [ACM](https://doi.org/10.1145/3702320)
- Verbal uncertainty markers can hurt as well as help reliance ("I'm Not Sure, But…", Kim et al., FAccT 2024) **[peer-reviewed]**. LLM output with injected errors leads to over-reliance (CHI 2026, DOI 10.1145/3772318.3790332) **[peer-reviewed]**.
- Inline versus after-the-fact citations, the nearest analogue to "tag inline versus annotate afterwards": a holistic comparison (Saxena et al., arXiv 2509.21557) **[preprint]** finds a stable trade-off. After-the-fact citation gives higher coverage; citation during generation gives higher precision. "Attribute First, then Generate" (Slobodkin et al., ACL 2024) **[peer-reviewed]** kept or raised quality by deciding the content first. Several papers warn that after-the-fact attribution "post-rationalizes", that is, it does not reflect what the generating model meant. That is the argument DESIGN.md already gives against option B.
- Format sensitivity (Sclar et al., ICLR 2024) **[peer-reviewed]**: small changes in prompt format moved few-shot accuracy by up to 76 points on LLaMA-2-13B, and neither scale nor more examples removed this. This is one reason the mod sees variation from run to run. A small rewording of the vocabulary can move behavior more than expected, so a change should be checked over several replies, not one.

### A3. Prompt design for a tag vocabulary

- **Examples or rules.** Anthropic **[vendor]**: "Examples are one of the most reliable ways to steer Claude's output format, tone, and structure." Make them relevant, diverse ("so Claude doesn't pick up unintended patterns") and wrapped in `<example>` tags. "Include 3–5 examples for best results." The vocabulary has rules plus inline fragments: one good/bad pair for span length, one legend example, two short inline examples. It has no example of a whole tagged reply.
- **Contrastive pairs.** Gao & Das, "Customizing Language Model Responses with Contrastive In-Context Learning" (AAAI 2024) **[peer-reviewed]**: good/bad pairs beat plain few-shot. Pairs without an instruction often beat an instruction without pairs, and both together did best. Negative examples taken from the model's own zero-shot output worked as well as human-written ones. The live failures in DESIGN.md (the 23-word sentence, the green "Rule of thumb: …." sentence) are such natural negatives. [arXiv](https://arxiv.org/abs/2401.17390)
- **The risk of examples:** models copy their surface features. Anthropic's "diverse" advice and the ICLR 2025 "Don't take things out of context" result (single tokens in demonstrations can derail generation) **[peer-reviewed]** both say this. All current examples use one networking topic (Reno, CUBIC, congestion window), so they invite copying of that topic or of its exact shape.
- **How many rules.** See A1: success on all rules decays roughly exponentially with their number (ManyIFEval). Instructions that do not apply still cost (KCIF). Earlier instructions get more weight (IFScale). So: fewer rules, and the important ones first. In the vocabulary, the binding span-length rules come in the second half, after about 750 tokens of scheme and slot text.
- **Placement.** Anthropic **[vendor]**: long documents at the top, the query and instructions at the end ("up to 30 percent" better in their tests, for long multi-document input). In Claude Code the vocabulary sits in the system prompt and the reply is generated many thousands of tokens later, after tool output. Nothing found measures where an output-format instruction is best placed inside an agent system prompt. A short reminder late in the context is the general remedy for drift. The mod already avoids system-prompt changes for the sake of the cache, and a mid-conversation system message would keep the cache, but Claude Code does not expose that to a mod (not checked).
- **Matching the prompt's style to the output** **[vendor]**: "removing markdown from your prompt can reduce the volume of markdown in the output." By the same logic, a vocabulary that *shows* tagged text in its own prose (instead of describing tags) teaches the output style by being in it.
- **Literal instruction following:** Anthropic's per-model pages for Sonnet 5 and Opus 4.8 list "literal instruction following" as a behavior change **[vendor]**. A literal reader takes "about one tag per paragraph" and "at most about a third of the words" as targets, which explains overuse at the normal density.

### A4. Tokens and caching

- Anthropic's tokenizer for current models is not public. The skill reference for the API says the Opus 4.7 tokenizer, which Opus 5.5 and the 4.8/5.x models share, uses about 1.0-1.35x the tokens of the older one **[vendor]**. The exact way is `POST /v1/messages/count_tokens`, which is free but needs an API key. Part B estimates instead.
- Prompt caching (Anthropic docs, "Prompt caching") **[vendor]**:
  - a cache write costs 1.25x the input price with the 5-minute TTL, or 2x with the 1-hour TTL;
  - a read costs 0.1x, except Opus 5.5 and Sonnet 5.5 at **0.05x**;
  - the minimum cacheable prefix is 512 tokens on Opus 5.5, Sonnet 5.5 and Haiku 5.5;
  - each use refreshes the cache for free;
  - the order is tools, then system, then messages, and a change in the system prompt invalidates it and all messages after it.

  [docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- So the decision in `src/vocabulary.ts` to keep the text independent of the active scheme is right. Any text that changes per reply or per scheme belongs in messages (the tool result, the `/highlight` context), as it already is.

### A5. Alternatives to inline tagging

| Approach | Quality evidence | Latency | Cost per reply (estimate) |
|---|---|---|---|
| Inline tags by the main model (now) | Knows what it meant. HoT: inline tags did not hurt and slightly helped accuracy [preprint]. Rule compliance is poor (Part B). | None; tags stream with the reply. | ~10-50 output tokens of the main model (Part B) |
| Post-hoc tagging by Haiku, given the reply | Must guess intent. After-the-fact attribution: more coverage, less precision, "post-rationalization" [preprint/peer-reviewed]. Zero-shot LLM keyphrase extraction is competitive with fine-tuned models on scientific text and weaker on news, and LLMs over-generate keyphrases (Mohan et al., NAACL Findings 2025) [peer-reviewed]. | An extra call after the reply ends. Colors appear late, not while streaming. Roughly 0.5-2 s (not measured). | Haiku 5.5 at $0.10/$0.50 per MTok: ~1.2k input + ~100 output ≈ $0.0002 |
| Extractive saliency or key-phrase model (no LLM) | Finds salient words, not roles: it cannot say "risk" vs "caveat" vs "your turn". Code-completion study: a purpose-trained predictor beat raw probabilities [peer-reviewed]. | Fast, local, but the mod has no runtime for a model (no Node, no DOM). | ~0 |
| Annotation list at the end of the reply (`answer: "restart the service"`) | Clean prose while writing (Tam et al.'s "write, then format" advice). Costs the phrase twice, and the renderer must find the phrase (fails on paraphrase or repetition). Can't color while streaming. | The colors appear when the list arrives. | Phrase repeated: ~2x the span tokens. Similar to or more than inline. |
| Hybrid: main model marks only `answer` and `risk` (and maybe slots), the rest derived or dropped | Keeps the two roles with the clearest reader benefit and intent the model owns. Far fewer rules. | None | Fewer tags: about half the output overhead. Vocabulary roughly halved. |

Notes:

- Haiku as post-tagger: whether a hooks module can call the API at all, with which credentials (a Claude Code subscription uses OAuth), and from which event is not checked. DESIGN.md rejected option B on meaning, and the citation literature supports that: a second model tags what *looks* important.
- An extra model at the end also loses streaming colors, which `src/stream.ts` was built for.

## Part B: measurement

No `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` or `ant` profile was available, so Anthropic's token counting API was not used. Estimates instead:

- **legacy Claude tokenizer**: `@anthropic-ai/tokenizer` (npm), the public tokenizer of Claude 2;
- **o200k_base** (OpenAI) as a cross-check;
- **characters / 4**.

All three agree within about 5%. The current Claude tokenizer is said to use 1.0-1.35x the tokens of the older ones, so the ranges below multiply the legacy counts by that.

The vocabulary was built by calling `buildVocabulary` from `src/vocabulary.ts` with the built-in config (scripts in `/tmp`, not in the repository).

### B1. The vocabulary, per density

| Density | colorBlindSafe | Characters | Legacy Claude | o200k | Current tokenizer (est.) |
|---|---|---|---|---|---|
| sparse | on | 5,363 | 1,327 | 1,270 | 1.3k-1.8k |
| sparse | off | 5,199 | 1,288 | 1,232 | 1.3k-1.7k |
| normal | on | 6,042 | 1,495 | 1,429 | 1.5k-2.0k |
| normal | off | 5,878 | 1,456 | 1,391 | 1.5k-2.0k |
| rich | on | 6,048 | 1,499 | 1,433 | 1.5k-2.0k |
| rich | off | 5,884 | 1,460 | 1,395 | 1.5k-2.0k |

By section (normal, legacy tokenizer, 1,495 in all):

| Section | Tokens | Share | Needed in every reply? |
|---|---|---|---|
| Schemes (4 schemes, 20 roles) | 309 | 21% | One scheme at a time |
| Config (JSON shape, paths, rules for changes) | 227 | 15% | Rarely |
| Rules | 208 | 14% | Yes, but overlaps the rest |
| Span length (normal/rich only) | 169 | 11% | Yes |
| Compared things (slots, legend) | 122 | 8% | Only when comparing |
| Syntax | 103 | 7% | Yes |
| How much (density) | 89 | 6% | Yes |
| Switching | 71 | 5% | Rarely |
| When to tag (minimum) | 62 | 4% | Yes |
| Intro | 60 | 4% | Yes |
| Fixed roles | 49 | 3% | Yes |

### B2. Tag overhead in real replies

Source: assistant text blocks with at least two tags in `~/.claude/projects/*/*.jsonl` from 2026-11-22 and 23. Sessions in this repository were left out (they discuss the tags). That leaves 56 replies for the compliance check and 69 for the token count.

The sample mixes vocabulary versions: most Sonnet 5.5 replies are from the color-name era (`{yellow|…}`), most Opus 5.5 replies from the role era. So the model comparison is confounded and only indicative.

- **Output overhead**: tags and section lines were 1,471 of 29,890 output tokens, **5.2%** of the reply (o200k: 5.6%). Per tag or section that is **3.9 tokens** on average, median 4.
  - Sonnet 5.5: 8.9 tags per reply, about 36 tokens of overhead per reply (average reply about 630 tokens).
  - Opus 5.5: 3.3 tags per reply, about 13 tokens per reply (average reply about 280 tokens).
- **Cost of the syntax** (marker tokens around "restart the service", legacy tokenizer; o200k in brackets where different):

| Form | Extra tokens |
|---|---|
| `{answer|x}`, `{risk|x}`, `{skip|x}`, `{a|x}`, `{A|x}`, `{yellow|x}` | 4 |
| `{caveat|x}`, `{simplification|x}` | 5 (o200k 5-6) |
| `[answer: x]`, `[x]{.answer}` | 4 (o200k 4-5) |
| `<answer>x</answer>`, `<ans>x</ans>` | 6 |
| `==x==`, `[[x]]`, `«x»` (no role possible) | 2 |
| `::: risk` … `:::` section | 7 (o200k 4) |
| Slot legend line `Legend: {a|Reno} · {b|CUBIC}` | 16-17 |

  Common English role names are one token, so a one-letter name saves nothing. Only removing the name altogether saves anything (2 tokens per tag), and that drops the role. XML-style tags cost 50% more than the current braces.

### B3. Compliance in the same replies

Checked with `limitsBroken(text, 'normal', …)` from `src/measure.ts`. For each reply the scheme with the fewest invalid tags was picked.

| | Opus 5.5 | Sonnet 5.5 |
|---|---|---|
| Replies | 39 | 17 |
| Clean (no rule broken) | 12 (31%) | 7 (41%) |
| A span other than answer/skip over 6 words | 15 | 5 |
| A whole sentence in a role or slot tag | 23 | 4 |
| An answer over 20 words | 0 | 5 |
| An answer of more than 1 sentence | 2 | 2 |
| More than 5 tags (colors) | 0 | 4 |
| Tagged headings | 0 | 0 |
| Share of words colored | 10.2% | 10.3% |
| Replies with an answer tag | 22 of 43 | 17 of 17 |
| Replies with slots | 3 of 43 | 3 of 17 |

What the spans that hold whole sentences are tagged with (both models, all versions): `you` 10, `orange`/`caveat` 16, `yellow` 7, `green` 5, `changed` 5, `verified` 4.

Observations:

- The roles that describe a *statement* (a caveat, "the person's turn: a step only they can take", what changed, what is verified) produce clause- or sentence-length spans. The roles that describe a *name* (`term`, `source`, slots) don't. The meaning invites the length, so a rule that fights the meaning loses.
- `risk` is a fixed role, and the span-length rule in the vocabulary covers only "A scheme's roles and the slots". But `src/measure.ts` checks `risk` against the 6-word limit. A risk with its word cue ("Risk: this deletes the branch") easily exceeds 6 words. The prompt and the check disagree.
- Headings: no tagged heading in this sample after the rule was added.
- Slots: rare (6 of 60), even though several replies compared things. This fits "too few slots when comparing" and the conditional form of the slot rule ("when a reply deals with 2-4 things…").

### B4. Cost per reply and per session

Prices from Anthropic's model table and caching docs: Opus 5.5 $4/$20 per MTok, cache read 0.05x ($0.20), 5-minute write 1.25x ($5); Sonnet 5.5 $2/$10, read $0.10, write $2.50. The vocabulary is taken as 2,000 tokens (the upper estimate for normal), and tag output as the measured overhead times 1.35.

| Per item | Opus 5.5 | Sonnet 5.5 |
|---|---|---|
| Vocabulary, cache read, per API request | $0.0004 | $0.0002 |
| Vocabulary, uncached, per request | $0.0080 | $0.0040 |
| Vocabulary, cache write (5 min), once | $0.0100 | $0.0050 |
| Tag output per reply (~17 Opus / ~48 Sonnet tokens) | $0.0003 | $0.0005 |

Session model (an assumption): 50 replies with text, 200 API requests including tool loops, the cache written twice (start, one expiry).

| Per session | Opus 5.5 | Sonnet 5.5 |
|---|---|---|
| With caching | ~$0.12 (reads $0.08 + writes $0.02 + output $0.02) | ~$0.07 |
| Without caching | ~$1.62 | ~$0.83 |

Claude Code caches its system prompt, so the cached row applies. In money the mod is cheap; trimming 700 tokens saves about $0.03 per Opus session. The stronger reason to trim is reliability (fewer rules, fewer distractors, see A1). On a subscription the cost shows as context and usage quota, not dollars.

A Haiku 5.5 post-tagger would add about $0.0002 per reply, about $0.01 per session: cheap, but it adds latency and loses intent (A5).

## Proposals, ranked

Each with its support and expected effect. "Reliability" means fewer broken rules per reply and less variation between runs.

1. **Move the hard limits to the renderer.** *Well supported* (A1: counted and "at most" limits are weak, many rules decay exponentially; the renderer is deterministic).
   - Tags in a heading: drawn plain.
   - An `answer` span over one sentence: color its first sentence only.
   - A role or slot span over N words: color only the first N words, or the label up to a colon (`Rule of thumb:`).
   - More than the density's distinct tags: draw the extras plain.

   Then delete those rules from the vocabulary, or keep a single soft sentence ("short phrases; the terminal trims long ones"). Effect: those failures disappear from the screen whatever the model does; about 150-250 tokens fewer.
   - Risk: trimming can cut a phrase oddly. Coloring up to the first colon or comma first is safer than a fixed word count.
   - Keep `src/measure.ts` reporting the raw behavior, so drift stays visible.

2. **Replace most rules with 3-4 short whole-reply examples, with good/bad pairs from real failures.** *Well supported* (Anthropic: examples are "one of the most reliable ways to steer format", 3-5, diverse; Gao & Das AAAI 2024: contrastive pairs beat plain few-shot, and natural negatives work; HoT taught tagging with examples only).
   - The examples: one coding reply (answer, risk, `you`), one comparison with slots and the legend, one explanation, one short reply with no tags.
   - Each 3-6 lines, on different topics (not all TCP), in `<example>` tags, with one bad line rewritten next to each.

   Effect: likely the biggest gain in span length and slot use, and less run-to-run variation. Token cost about flat (examples of ~400-500 tokens replacing ~400-500 tokens of rules).
   - Speculative part: no study tests this for self-tagging. Check with `tools/usage.mts` over about 20 replies before and after.

3. **Trim the vocabulary to what every reply needs.** *Well supported for reliability* (KCIF: inapplicable instructions cost 5-30%; ManyIFEval: fewer rules, higher all-rule success). *Speculative for the size of the gain.*
   - Config paragraph (227 tokens): replace with one line ("If the person wants different highlighting, offer to edit ~/.claude/semantic-highlight.json; see `/highlight config` for the format") and give the JSON shape in the `/highlight` output or the tool's result when needed.
   - Schemes (309 tokens): keep a one-line description per scheme for switching, and send the full role list of the *active* scheme in the `set_scheme` result and `/highlight` context. These already reach the model through messages, so the cache stays intact. The default scheme's roles could stay in the system prompt.
   - Fold "Rules" into the examples, and drop the sentences that repeat others.

   Effect: about 1,500 down to about 700-900 tokens; fewer distractor rules.
   - Risk: after `/compact` the active scheme's roles may be lost. That is already an open question in DESIGN.md, and a short reminder would fix it.

4. **Fit the length rule to each role's meaning instead of fighting it.** *Supported by the data here* (B3: statement-like roles produce sentence spans). *Speculative as a fix.*
   - Either let `caveat`, `you`, `changed` and `verified` cover one clause (like `answer`), or rename and redefine them as labels ("the cue word or the 2-4 word core of a caveat").
   - Give `risk` an explicit rule ("the cue and the danger, one clause") and make `src/measure.ts` check `risk` the same way. Today the vocabulary leaves `risk` unbounded while measure.ts holds it to 6 words.

   Effect: fewer "broken" spans, partly because the rule becomes one the model can keep. No change in tokens.

5. **Phrase the remaining rules positively, with their reason, and without capitals or "binding".** *Well supported* (Anthropic: "what to do instead of what not to do", give the reason, soften aggressive language because newer models overreact; the zero-tag incident).
   - Example: "Span length (binding): … never a whole sentence" becomes "Tag the label or the name, so the eye finds it: {rule|Rule of thumb:} duplicate ACKs mean …".

   Effect: less risk of over- and undercorrection, and of zero-tag replies. About flat on tokens.

6. **Put the most-violated rules early, and the reference material (schemes, config) late.** *Moderately supported* (IFScale: primacy bias in long instruction lists; Anthropic places reference data first, but that advice is about long documents, not rules). Effect: small, uncertain. No token change.

7. **Make slots the default for any comparison, shown by example, not by a conditional rule.** *Moderately supported* (ComplexBench: conditional constraints are the weak spot; B3: slots in 6 of 60 replies).
   - Use the comparison example from proposal 2.
   - Consider letting the renderer draw the legend from the first mention of each slot, which saves the 16-17 tokens of the legend line and one rule. The model would still have to tag the first mention with the full name.

   Effect: more slots where they help; a few tokens saved per comparison.

8. **Keep the tag syntax; don't shorten the names.** *Well supported by the measurement* (B2: `{answer|x}` = `{a|x}` = 4 tokens; XML costs 6). Renaming `simplification` or `caveat` saves at most one token per use. Effect: none. Listed so it isn't tried.

9. **Consider a hybrid: the main model tags `answer`, `risk` and slots only. The scheme roles become optional, or derived by the renderer where they are lexical** ("Risk:", "Note:", "Example:" cues; a definition pattern for `term`). *Speculative.*
   - The vocabulary would roughly halve, and so would the output overhead.
   - The two roles with the clearest reader benefit stay with the model that knows its intent.
   - It gives up much of the color Markus asked for (DESIGN.md, "Density"), so it fits the `sparse` density best: make it what `sparse` means.

10. **Don't delegate the secondary tags to Haiku, for now.** *Moderately supported against* (A5: after-the-fact tagging post-rationalizes and over-generates; no coloring while streaming; extra latency; whether the mod can call the API at all is unchecked). Cost would be negligible (about $0.01 per session). Revisit only if proposals 1-3 still leave the scheme roles unreliable, and then for `skip` (dimming), where intent matters least and GP-TSM-style post-hoc dimming already has user evidence (docs/RESEARCH.md).

How to check any of these: run `tools/usage.mts` over about 20 replies per model before and after a change. Compare the share of clean replies, sentence spans, slot use and tags per reply. Since format changes move behavior a lot (Sclar et al.), judge a change by many replies, never by one.

## Sources

- Anthropic, Prompting best practices: https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices [vendor]
- Anthropic, Prompt caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching [vendor]
- Zhou et al. 2023, IFEval: https://arxiv.org/abs/2311.07911 [preprint]
- Jiang et al. 2024, FollowBench (ACL): https://aclanthology.org/2024.acl-long.257.pdf [peer-reviewed]
- Wen et al. 2024, ComplexBench (NeurIPS D&B): https://arxiv.org/pdf/2407.03978 [peer-reviewed]
- Harada et al. 2024, Curse of Instructions / ManyIFEval: https://maxpool.dev/research-papers/curse_of_instructions_report.html [preprint]
- Jaroslawicz et al. 2025, IFScale: https://arxiv.org/abs/2507.11538 [preprint]
- KCIF 2024: https://arxiv.org/abs/2410.12972 [preprint]
- LIFEBench 2025 (NeurIPS D&B): https://arxiv.org/abs/2505.16234 [peer-reviewed]
- Castricato et al. 2024, Suppressing Pink Elephants: https://arxiv.org/abs/2402.07896 [preprint]
- Negation Neglect 2026: https://arxiv.org/abs/2605.13829 [preprint]
- Tam et al. 2024, Let Me Speak Freely? (EMNLP Industry): https://aclanthology.org/2024.emnlp-industry.91/ [peer-reviewed]
- Nguyen et al. 2025, HoT: https://arxiv.org/abs/2503.02003 [preprint]
- Vasconcelos et al., Uncertainty Highlighting in AI Code Completions (TOCHI): https://doi.org/10.1145/3702320 [peer-reviewed]
- Kim et al. 2024, "I'm Not Sure, But…" (FAccT) [peer-reviewed]
- Behavioral Indicators of Overreliance (CHI 2026): https://dl.acm.org/doi/10.1145/3772318.3790332 [peer-reviewed]
- Saxena et al. 2025, Generation-Time vs. Post-hoc Citation: https://arxiv.org/abs/2509.21557 [preprint]
- Slobodkin et al. 2024, Attribute First, then Generate (ACL): https://aclanthology.org/2024.acl-long.182.pdf [peer-reviewed]
- Sclar et al. 2024, prompt format sensitivity (ICLR): https://arxiv.org/abs/2310.11324 [peer-reviewed]
- Gao & Das 2024, Contrastive In-Context Learning (AAAI): https://arxiv.org/abs/2401.17390 [peer-reviewed]
- Mohan et al. 2025, Zero-Shot Keyphrase Generation (NAACL Findings): https://aclanthology.org/2025.findings-naacl.439/ [peer-reviewed]
