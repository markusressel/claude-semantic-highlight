# Research: semantic color highlighting for Claude Code replies

Status: literature review, November 2026. Scope: what the evidence says about colored inline spans
(`{yellow|text}`) and colored framed sections (`::: color` ... `:::`) in long terminal replies, read on a dark
background by a user who finds stark white-on-black tiring.

How to read this document: the **Design implications** come first. The evidence they rest on follows, grouped by
topic. Each finding gives the claim, the strength of the evidence, the source and what it means for the plugin.
Strength labels:

- **Meta-analysis**: pooled result over many experiments.
- **Systematic review**: structured review without pooled effect sizes.
- **Experiment**: one controlled study, or a small group of them (sample size given where known).
- **Standard / guideline**: an accessibility or human-factors standard, usually built on older research plus
  consensus.
- **Expert opinion**: practitioner writing, vendor research or a theoretical argument.

The palette numbers in this document were computed for this report (method in
[Appendix A](#appendix-a-how-the-palette-numbers-were-computed)). They are design proposals, not results from a
study.

Citation notes:

- DOIs are given only where they were checked. These sources are cited by author, year and journal, with a
  landing-page URL instead: Ponce, Mayer & Méndez (2022), Chapanis (1994), Duggan & Payne (2009), and the issue
  numbers of Piepenbrock, Mayr & Buchner (2014) and Buchner & Baumgartner (2007).
- The sample size of Hannebauer, Hesenius & Gruhn (2018) was not checked and is not stated.

---

## Design implications

### The short version

1. **Color helps when it marks what matters, and hurts when it marks the wrong thing or too much.** Provided
   ("instructor") highlighting has a reliable, moderate benefit (d ≈ 0.4). Highlighting the wrong content
   measurably lowers comprehension. Wrong highlighting is worse than no highlighting. So the model's rules for
   *what* to color matter more than the hex values.
2. **Keep it sparse.** Aim for about 1–3 inline spans per screen of text, and no more than about 10% of the words.
   Use at most 3 colors in one reply by default, 4 at the very most.
3. **Keep meanings fixed across the session.** Use one default meaning per color, aligned with common color
   associations. Add a legend only when a color is used outside its default meaning, or when a reply uses more than
   two colors. Changing meanings from reply to reply is the weakest part of the current design.
4. **Color is never the only cue.** About 8% of men have a red-green color vision deficiency. Anything critical
   (risk, destructive action, error) also needs a word cue ("Warning:", "Breaks:") and bold. Under simulated color
   vision deficiency, several pairs in the 8-color palette become nearly the same color (blue/purple,
   yellow/green, orange/green, red/gray). Those pairs must not carry a contrast in the same reply.
5. **Soften the base contrast, but not by much.** Pure white on pure black is about APCA Lc 108 (21:1). Reading
   speed hardly changes when contrast drops well below that. Off-white body text around Lc 75–85 (for example
   `#D4D4D4` on `#1E1E1E`, Lc 79, 11.3:1) is a safe target. The claim that softer contrast *reduces fatigue* is
   plausible but not proven.
6. **Text inside a framed section stays in the body color.** Long text needs Lc ≥ 75. Most of the light pastel
   hues land at Lc 60–80, so they suit short spans, not paragraphs. Show a section's color in the frame, the gutter
   bar and the label, not in its body text.
7. **Do not expect large comprehension gains.** The closest analogue, syntax highlighting, shows mixed and mostly
   null effects on comprehension, small speed gains that shrink with expertise, and a clear subjective preference.
   For chat answers, length affects user preference far more than formatting does. The main lever stays: short,
   well-structured replies with the answer first. Color is a second-order aid on top of that.

### 1. Proposed palette and theme values

These are the soft pastel values, designed in OKLCH with lightness about 0.80–0.90 and low chroma about
0.085–0.11. APCA Lc values are reported as magnitudes (APCA gives negative numbers for light text on a dark
background).

| Role      | Hex       | APCA Lc on `#1E1E1E` | APCA Lc on `#000000` | WCAG 2 on `#1E1E1E` | Use for                  |
|-----------|-----------|---------------------:|---------------------:|--------------------:|--------------------------|
| Body text | `#D4D4D4` |                 78.7 |                 80.5 |              11.3:1 | All prose                |
| red       | `#FDA19E` |                 63.3 |                 65.2 |               8.5:1 | Short spans only, + bold |
| orange    | `#FDBA83` |                 71.5 |                 73.3 |               9.9:1 | Short spans              |
| yellow    | `#F0DF8C` |                 85.0 |                 86.8 |              12.4:1 | Spans, longest allowed   |
| green     | `#A7E4A0` |                 79.1 |                 80.9 |              11.3:1 | Spans                    |
| teal      | `#88E0DC` |                 76.9 |                 78.8 |              10.9:1 | Spans                    |
| blue      | `#59C8E8` |                 63.8 |                 65.6 |               8.6:1 | Short spans (see note)   |
| purple    | `#D7B3F3` |                 67.3 |                 69.1 |               9.2:1 | Short spans              |
| gray      | `#ABABAB` |                 54.9 |                 56.8 |               7.3:1 | De-emphasized asides     |

Note on blue (changed 2026-11-23, after this report): the report proposed `#9AC9FA` (OKLCH 0.82 0.085 250).
In the live test it looked nearly the same as Claude Code's inline code color (theme key `permission`, `#B1B9F9` in
the dark theme, measured in a screenshot): ΔE_OK 4.7 under normal vision. It was replaced by `#59C8E8` (OKLCH
0.78 0.11 220), ΔE_OK 10.2 from inline code. Its worst-case separation from the other colors also improved
(blue/purple 1.4 to 2.7, teal/blue 4.4 to 6.6, green/blue 5.7 to 10.6); blue/gray dropped from 11.0 to 8.4. Under
simulated tritanopia every light blue stays close to `#B1B9F9` (worst case 2.6), so blue should not sit next to
inline code to mark a difference. The numbers come from `tools/palette-check.py`; the pairwise list in Appendix A
is for the original blue.

A second palette for normal color vision (2026-11-23, after this report) is used when the person turns `colorBlindSafe`
off: teal `#5BF8FD`, blue `#04C4F0` and purple `#F598EF`, the rest as above. It spreads the cool hues apart for
normal vision (ΔE_OK blue/teal 15.0, blue/inline code 12.5, purple/inline code 12.0), at the cost of the CVD
separation: under simulation, purple then collapses with red (3.3) and orange (4.2). Contrast stays at Lc 60 or more
on `#1E1E1E` (blue 60.8, purple 62.6, teal 88.0). See `src/palette.ts` and `tools/palette-check.py --palette
PALETTE_NORMAL_VISION`.

Notes:

- Every color passes WCAG 2 AA (4.5:1) and AAA (7:1) for normal text on `#1E1E1E`. WCAG 2 overstates contrast
  for dark pairs, so APCA is the more useful design check here.
- APCA guidance: Lc 75 is the minimum for body text, Lc 60 for "content text that is not body text", and Lc 45 for
  large or bold text. Red, blue, purple and gray sit below 75, so keep them to short spans of a few words. Gray is
  for de-emphasis, and Lc 55 is enough for that role. The GP-TSM study (section 7) found that readers cope well
  with lighter-gray, still-legible text for less important detail.
- All hues except gray differ from the body color by ΔE_OK ≈ 9–13. That is clearly visible for normal color
  vision, but the difference comes from hue and saturation, not lightness. For a reader with color vision
  deficiency (CVD), some spans will look almost like body text. That is one more reason for rule 4.
- Red is the hardest hue. A light, readable red drifts toward pink, and its APCA contrast stays near Lc 63 because
  APCA weights green light most. Red must not be the only marker of danger.
- **Section tints (optional).** A background tint of 10% of the hue over `#1E1E1E` keeps body text at Lc 75–76
  (for example `#342B2B` for red, `#2A2F34` for blue). At 16% it drops to about Lc 72–74, below the body-text
  minimum. Cap tints at about 10%, or leave the background alone and color only the gutter bar.
- **The background is the user's choice.** The renderer cannot know the terminal background. The numbers above
  assume a dark background between `#000000` and about `#282C34`. On `#282C34` everything loses about 2–4 Lc
  (red is about 61, gray about 51). If the terminal background is light, these colors fail badly. In that case,
  detect it if possible (for example OSC 11 or `COLORFGBG`) and switch to a darker variant, or fall back to bold
  and underline only.
- Avoid saturated, dark blue (for example `#0000FF`, or Klein blue `#002FA7`) and saturated red as text on dark
  backgrounds. Their luminance is very low (Klein blue on near-black is about Lc 12 according to the klein-void
  article). Pastel, light hues are the evidence-backed choice (sections 3 and 5).

### 2. Rules for the model (the prompt side)

**What to color.**

- Color only content a reader scanning the reply should not miss: the direct answer or decision, a risk or
  irreversible step, a verified versus unverified claim, the one changed value. Wrong highlighting is worse than
  none (section 1.6).
- Do not color for decoration, for emphasis already carried by a heading, or for every technical term. The
  syntax-highlighting literature suggests that marking token types does little for comprehension (section 6).
- Prefer coloring a short phrase (2–8 words) over a whole sentence, and a whole sentence over a paragraph.

**How much.**

- Aim for about 1–3 inline spans per screen of text (about 40 lines) and at most about 10% of the words. This
  number is a judgment call. No study gives a threshold. It is based on the consistent finding that the more
  readers mark, the less the marking helps (Fowler & Barker 1974; Ponce et al. 2022), and on "if everything is
  highlighted, nothing is".
- Use at most 3 colors per reply by default and 4 as a hard limit. The capacity to identify a color by its meaning
  is about 5–7 colors under good conditions (human-factors standards). Reading a reply in passing, sometimes with
  CVD, is not a good condition.
- A reply that is short (under about 15 lines) usually needs no color at all.

**Fixed meanings.** Use one default per color for the whole session, chosen to match common associations so that
no legend is needed in most replies (Schloss et al. on semantic discriminability; Chapanis on hazard colors):

| Color  | Default meaning (proposal)                                   | Basis                                                 |
|--------|--------------------------------------------------------------|-------------------------------------------------------|
| red    | Danger: destructive, irreversible, security risk, hard error | Strong red–danger association                         |
| orange | Caution: caveat, side effect, needs attention                | Warning-label conventions (ANSI Z535)                 |
| yellow | The key point, answer or decision (the "highlighter" color)  | Highlighter convention; highest Lc                    |
| green  | Verified, done, succeeds, recommended option                 | Traffic-light convention                              |
| blue   | Reference: names, paths, values or terms the reader must find | Weak association; needs a legend if used differently |
| teal   | Changed or new compared with before                          | No strong association; legend advised                 |
| purple | Uncertain: assumption, hypothesis, unverified                | No strong association; legend advised                 |
| gray   | Aside, low-priority detail, can be skipped                   | De-emphasis by lower contrast (GP-TSM)                |

- Keep these meanings stable. Consistent encoding ("the same data encoded the same way, different data encoded
  differently") is a core visualization principle (Qu & Hullman 2018). Remapping colors per reply forces the
  reader to relearn the code, and learned color associations cause interference when they are violated (Stroop
  research).
- Add a one-line legend at the top when (a) a color is used outside its default, (b) teal, blue or purple is used,
  or (c) a reply uses 3 or more colors. Keep the legend short, for example:
  `Legend: {yellow|answer} · {purple|unverified}`.

**CVD-safe combinations.** The worst-case separation between colors was checked across normal vision and
simulated protanopia, deuteranopia and tritanopia (Appendix A):

- Safe triples (worst-case ΔE_OK ≥ 11): **red + yellow + blue**, **orange + teal + gray**,
  **yellow + blue + gray**, **orange + blue + gray**, **yellow + teal + gray**.
- Pairs that collapse under CVD and must not carry a distinction in the same reply: **blue/purple** (ΔE 1.4 for
  deuteranopia), **yellow/green** (2.9, protanopia), **orange/green** (3.6, deuteranopia), **red/gray** (4.2 or
  less, protanopia), **teal/blue** (4.4, tritanopia), red/orange (5.0), green/teal (5.4), red/green (5.6).
- For a good-versus-bad contrast, use green + red only together with words and bold ("Works:" / "Breaks:"). As a
  color pair alone, prefer blue versus orange.
- Red always comes with bold and a word cue. The renderer can enforce the bold (see below).

**Sections versus inline spans.**

- Use a framed section for a block the reader must find or must not miss: a risk block before a destructive
  command, a summary or "answer" block, an "unverified" block. Skim readers spend most time on early text and top
  positions (Duggan & Payne 2009), so put the answer section first.
- Use at most 1–2 framed sections per reply. A reply that is mostly framed sections has the same problem as a page
  that is mostly highlighted.
- Use inline spans for single phrases within prose.
- Do not nest spans in sections of the same color. Do not color headings: headings already signal structure.

**Structure and length still dominate.** Short paragraphs, informative headings, the answer first and lists for
parallel items are the well-supported way to make text scannable (NN/g eye tracking, signaling research). Color
works on top of that structure, not instead of it.

### 3. Rules for the renderer

- Draw section color in the frame or a left gutter bar (for example `▌`) plus a label word. Keep the body text in
  the body color. Optional background tint at 10% or less.
- Enforce **bold** for red spans, and offer an optional setting to underline or bold all spans. This gives a
  non-color cue, the same idea as WCAG 1.4.1, where underlined links pass on their own.
- Honor `NO_COLOR` and non-TTY output: drop the markup and keep the text, optionally with a plain marker for red
  sections (for example `[!]`).
- Never let a span change the font weight of a whole paragraph. Bold in long runs reduces the contrast between
  emphasis and body.
- Strip malformed or nested markup gracefully. A broken `{yellow|` showing up in the output costs more than a
  missing highlight.
- If the terminal theme is unknown, do not assume black. Test the palette on `#000000`, `#1E1E1E` and `#282C34`.

### 4. Advice for the user's eye comfort (outside the plugin, but relevant)

- Softer contrast: an off-white foreground (Lc 75–90) on a dark gray, not pure black, background. Reading speed is
  very tolerant of lower contrast at normal letter sizes (Legge et al. 1987).
- In dark rooms, dark mode has a measurable *legibility* cost for small text (Dobres et al. 2017). Use a larger
  font, and some ambient or bias lighting. Some fatigue studies favor dark mode at night, but the results are
  mixed.
- Blue-light filters do not reduce eye strain (Cochrane review 2023, cited by klein-void). Warm-tinted text is a
  matter of taste, not proven to be therapeutic.
- Line length: if the terminal is very wide, a narrower window (about 80–100 columns) is likely to help
  comprehension, though the evidence is mixed (section 7.5).

### 5. What we cannot claim, and how to check

- There is no study of colored semantic highlighting in LLM answers in a terminal. Every implication here
  transfers from learning research, display ergonomics, visualization or code-reading research.
- **Suggested self-check:** ask 5–10 realistic questions. Render each answer with and without highlighting, and
  note the time to find the answer and the risks, and whether anything wrong was highlighted. A useful automatic
  metric for the prompt: the share of highlighted words and the number of colors per reply. Keep the reply
  without highlighting as the baseline.

---

## Article summary: "A terminal theme tuned for prose, not syntax highlighting"

Source: dev.to article by palo_alto_ai,
<https://dev.to/palo_alto_ai/a-terminal-theme-tuned-for-prose-not-syntax-highlighting-3782>, with details from its
repository <https://github.com/robertnowell/klein-void>.

**Claims.**

- Claude Code output is mostly prose, but terminal themes are tuned for syntax highlighting, which is the wrong
  goal for reading dense English text.
- The theme "klein-blue" / Klein Void comes in four variants built around Yves Klein's International Klein Blue
  (IKB, `#002FA7`), all checked against APCA contrast targets for prose.
- Pure IKB fails as text on a dark background (Lc about 12), so the theme splits blue across two ANSI slots:
  `ansi:blue` uses pure IKB for borders and decoration only, and `ansi:blueBright` uses a lifted blue (`#A8BEF0`,
  Lc 70) for text that must be read.
- Claude Code's brand orange is routed through `ansi:redBright`, and the variants differ in how much it is used.
- Prerequisite: Claude Code's `/theme` must be set to `dark-ansi`, otherwise it ignores the terminal's ANSI palette
  and uses its own hard-coded RGB colors.

**Colors and contrast (from the repository).**

| Hex       | Role                          | Stated APCA       |
|-----------|-------------------------------|-------------------|
| `#0B0D14` | Background (near-black, cool) | —                 |
| `#EDE6D3` | Body text (warm cream)        | Lc 93 (gate ≥ 90) |
| `#CDC7B8` | Secondary text                | gate ≥ 75         |
| `#92907A` | User echo                     | gate ≥ 45         |
| `#F09890` | Errors (red)                  | gate ≥ 60         |
| `#E8BC75` | Warnings (yellow)             | gate ≥ 60         |
| `#A6C080` | Success (green)               | gate ≥ 60         |
| `#A8BEF0` | Readable blue text            | Lc 70             |
| `#D97757` | Brand accent                  | gate ≥ 45         |
| `#002FA7` | Selection background / decor  | Lc ≈ 12 as text   |

The "Prot" variant claims all accents pass strict gates: body ≥ 90, subtle ≥ 75, muted ≥ 45, accent ≥ 60. These
gates match the official APCA levels.

**Rationale and sources cited:** APCA as the contrast model (APCA in a Nutshell; "Why APCA", which says WCAG 2
overstates contrast for dark pairs). Halation (Wikipedia) as the reason for cream instead of pure white. A 2024
study on warm text and fatigue (Fan et al. 2024, *Sensors*, discussed in section 3.7). The 2023 Cochrane review on
blue-light filtering lenses (no benefit for eye strain).

**Assessment.** The palette logic is sound and matches what we found: light, desaturated accents; a separate
decorative-only slot for low-luminance colors; contrast gates by role. Three caveats:

- The body text is still very bright (Lc 91–93; our computation gives about Lc 91 for `#EDE6D3` on black). That is
  a softening from Lc 108, but a modest one.
- The halation argument rests on a Wikipedia page, not on studies of reading (section 3.6).
- The Fan et al. study does not isolate color from contrast. Its yellow and white texts had far higher luminance
  contrast than its red and blue texts.

There is no user testing of the theme.

**Implications for us.** We follow the same pattern: role-based Lc gates, pastel accents, and no low-luminance
color as text. Our body text is softer (Lc 79 rather than 93). The `dark-ansi` interaction is worth checking: if
the renderer emits truecolor escape codes, it is independent of the ANSI palette. That is good for consistency but
ignores the user's theme.

---

## Evidence by topic

### 1. Signaling, highlighting and comprehension

**1.1 Signaling improves learning, by a moderate amount.**

- *Claim:* Cues that highlight the organization or the relevant parts of material improve retention
  (g = 0.53, 95% CI 0.42–0.64) and transfer (g = 0.33, 95% CI 0.22–0.43). They also reduce cognitive load and
  learning time, and increase fixations on relevant content. In this meta-analysis prior knowledge was not a
  moderator.
- *Strength:* Meta-analysis, 103 studies, N = 12,201.
- *Source:* Schneider, Beege, Nebel & Rey (2018). A meta-analysis of how signaling affects learning with media.
  *Educational Research Review* 23, 1–24. <https://doi.org/10.1016/j.edurev.2017.11.001>
- *Implication:* Signaling is one of the better-supported design principles. Expect a moderate, not dramatic,
  benefit, and expect it mostly for finding and remembering key content.

**1.2 A second meta-analysis gives a smaller but consistent effect.**

- *Claim:* d = 0.38 across 29 experiments (N ≈ 2,726). Shorter interventions show larger effects. One secondary
  summary reports that text-only cues (bold, underline) had somewhat smaller effects than pictorial cues.
- *Strength:* Meta-analysis.
- *Source:* Alpizar, Adesope & Wong (2020). A meta-analysis of signaling principle in multimedia learning
  environments. *Educational Technology Research and Development* 68, 2095–2119.
  <https://doi.org/10.1007/s11423-020-09748-7>
- *Implication:* Same direction. The point about text-only cues is from a secondary summary; treat it as weak.

**1.3 Signals help novices more, and can hurt experts.**

- *Claim:* Signaling text–picture relations (for example color coding) helps learners with low prior knowledge. In
  a field study with a digital chemistry textbook, the extra integration signals *hurt* learners with high prior
  knowledge, who reported more extraneous load.
- *Strength:* Meta-analysis, 27 studies, N = 2,464 (2016). Quasi-experiment with 8th graders (2018). This conflicts
  with Schneider et al. (2018), which found no prior-knowledge moderation.
- *Sources:* Richter, Scheiter & Eitel (2016). Signaling text-picture relations in multimedia learning: A
  comprehensive meta-analysis. *Educational Research Review* 17, 19–36.
  <https://doi.org/10.1016/j.edurev.2015.12.003> · Richter, Scheiter & Eitel (2018). Signaling text–picture
  relations in multimedia learning: The influence of prior knowledge. *Journal of Educational Psychology* 110(4),
  544–560. <https://doi.org/10.1037/edu0000220>
- *Implication:* The user is usually an expert in their own code. Redundant signals that repeat what the expert
  already knows add load. This argues for highlighting *decisions, risks and surprises*, not standard
  terminology, and for fewer highlights in replies to experts.

**1.4 Provided highlighting helps. Learner-made highlighting helps less.**

- *Claim:* Highlighting provided by an instructor improved memory and comprehension (both d ≈ 0.44), for college
  (0.41) and school students (0.48). Learner-generated highlighting improved memory (0.36) but not comprehension
  (0.20, not significant). The authors stress that too much highlighting reduces the benefit.
- *Strength:* Meta-analysis, 36 articles from 1938–2019, 85 effect sizes. Nearly all of the studies used paper.
- *Source:* Ponce, Mayer & Méndez (2022). Effects of learner-generated highlighting and instructor-provided
  highlighting on learning from text: a meta-analysis. *Educational Psychology Review* 34(2), 989–1024. (DOI not
  checked.)
  <https://www.researchgate.net/publication/357668403_Effects_of_Learner-Generated_Highlighting_and_Instructor-Provided_Highlighting_on_Learning_from_Text_A_Meta-Analysis>
- *Implication:* The plugin is the "instructor-provided" case: the writer highlights for the reader. This is the
  better-supported case, but only if the highlights are well chosen.

**1.5 Highlighting as a study habit is low utility.**

- *Claim:* Highlighting and underlining, as students usually do it, have "low utility". They do not consistently
  improve performance.
- *Strength:* Expert systematic review across many studies, not a meta-analysis.
- *Source:* Dunlosky, Rawson, Marsh, Nathan & Willingham (2013). Improving students' learning with effective
  learning techniques. *Psychological Science in the Public Interest* 14(1), 4–58.
  <https://doi.org/10.1177/1529100612453266>
- *Implication:* This is about learners marking text for later study, which is different from our case. It is
  often misquoted as "highlighting doesn't work". It does not argue against a writer's well-placed highlights. It
  does show that highlighting a lot is not useful.

**1.6 Wrong highlighting is worse than none.**

- *Claim:* Pre-existing inappropriate highlighting lowered reading comprehension. Warning readers about it did not
  remove the effect. A replication with 180 students found that inappropriate highlighting also impaired
  metacognitive accuracy (how well readers judge their own understanding). Appropriate highlighting beat
  inappropriate highlighting (82.6% vs 75.4% accuracy in a later study).
- *Strength:* Experiments: Silvers & Kreiner (1997), two experiments; Gier, Kreiner & Natz-Gonzalez (2009),
  N = 180. One later study by the same group found no effect, so the effect is not perfectly robust.
- *Sources:* Silvers & Kreiner (1997). The effects of pre-existing inappropriate highlighting on reading
  comprehension. *Reading Research and Instruction* 36(3), 217–223. <https://doi.org/10.1080/19388079709558240> ·
  Gier, Kreiner & Natz-Gonzalez (2009). *Journal of General Psychology* 136(3), 287–300.
  <https://www.proquest.com/openview/1f9cbafd183d14d781bdd4a0358b9e46/1> · Gier et al. (accuracy figures):
  <https://files.eric.ed.gov/fulltext/EJ926361.pdf>
- *Implication:* Readers attend to and trust what is marked. An LLM that highlights a wrong or minor claim
  directs attention away from what matters, and makes the reader *more confident*. So: do not color uncertain
  claims as key points. Use purple ("unverified") for them, or no color.

**1.7 More marking, less benefit.**

- *Claim:* Highlighted material is remembered better, but overall test scores did not improve, and (according to
  secondary summaries) readers who highlighted more scored worse.
- *Strength:* Experiments (N = 76 and 24); old (1974); the dose-response part comes from secondary sources.
- *Source:* Fowler & Barker (1974). Effectiveness of highlighting for retention of text material. *Journal of
  Applied Psychology* 59(3), 358–364. <https://doi.org/10.1037/h0036750>
- *Implication:* There is a trade-off: highlights boost what is marked, possibly at the cost of the rest. The
  "≤ 10% of words" budget is a judgment call based on this.

**1.8 Color draws the eye to what is colored.**

- *Claim:* Color coding increased retention and transfer, by making it faster to find corresponding information,
  and drew attention to salient information. Words highlighted in red received more fixation time.
- *Strength:* Experiments with eye tracking (Ozcelik et al. N = 52; Ponce & Mayer 2014).
- *Sources:* Ozcelik, Karakus, Kursun & Cagiltay (2009). An eye-tracking study of how color coding affects
  multimedia learning. *Computers & Education* 53(2), 445–453. <https://doi.org/10.1016/j.compedu.2009.03.002> ·
  Ponce & Mayer (2014). An eye movement analysis of highlighting and graphic organizer study aids for learning
  from expository text. *Computers in Human Behavior* 41, 21–32.
  <https://www.researchgate.net/publication/266149144>
- *Implication:* The mechanism (selection of attention) is real. This is exactly why wrong or excessive
  highlights are costly.

**1.9 "Too many signals" harm: weaker evidence than often claimed.**

- *Claim:* Several studies found that the *amount* of signaling made little difference. The "over-signaling" harm
  is mostly a theoretical argument (competing cues, extra load). The best-measured harm is the expertise reversal
  in 1.3.
- *Strength:* Mixed experiments plus expert opinion.
- *Sources:* Mayer & Fiorella, "Principles for reducing extraneous processing", in *The Cambridge Handbook of
  Multimedia Learning* (one experiment d = −0.03, another d = 0.45; the advice is "use signaling in moderation"):
  <https://edtechuvic.ca/wp-content/uploads/sites/11/2022/09/principles-for-reducing-extraneous-processing-in-multimedia-learning-coherence-signaling-redundancy-spatial-contiguity-and-temporal-contiguity-principles.pdf>
  · Learning Design Wiki summary: <https://wiki.learningdesignalliance.org/claims/signaling-improves-learning/>
- *Implication:* The budget is a sensible precaution, not a measured threshold. State this honestly in the plugin
  documentation.

**1.10 Theory: what signals do.**

- *Claim:* The SARA theory says signals work when the signaled information is *available, relevant and
  accessible*. Signals serve functions such as demarcating boundaries, showing hierarchy and sequence, labeling,
  emphasis and topic identification. Headings improve memory for text organization.
- *Strength:* Theory backed by experiments.
- *Sources:* Lemarié, Lorch, Eyrolle & Virbel (2008). SARA: A text-based and reader-based theory of signaling.
  *Educational Psychologist* 43(1), 27–48.
  <https://www.semanticscholar.org/paper/de1a3c70234e16312e0d68811b6e39e4fe334992> · Lorch (1989).
  Text-signaling devices and their effects on reading and memory processes. *Educational Psychology Review* 1(3),
  209–234 (citation from memory, not checked).
- *Implication:* Each color should have *one* function. Framed sections serve demarcation and labeling, so they
  need a label word, not just a color. Inline spans serve emphasis.

### 2. Color coding: how many colors, what they mean, consistency

**2.1 About six colors can be identified by meaning.**

- *Claim:* People can reliably *identify* (name the meaning of) only about 5–7 colors. More colors can be
  *discriminated* side by side. Standards cap identification codes at about six: NASA Ames allows no more than six
  for labeling, the FAA ATC guidelines set six, NRC NUREG-0700 says six, and the ISS HCI guide allows five for
  identification and eleven for discrimination. Beyond about 6–7 colors, color coding offers no advantage over
  achromatic cues.
- *Strength:* Standards / guidelines built on older experiments.
- *Sources:* NASA Color Usage, "Discrimination and identification":
  <https://colorusage.arc.nasa.gov/guidelines_discrim_id.php> · FAA DOT/FAA/AR-99/52, Guidelines for the use of
  color in ATC displays: <https://apps.dtic.mil/sti/tr/pdf/ADA367984.pdf> · FAA DOT/FAA/AM-07/10:
  <https://www.faa.gov/sites/faa.gov/files/data_research/research/med_humanfacs/oamtechreports/200710.pdf>
- *Implication:* 8 named colors is already above the identification limit, and gray is barely a hue. That is fine
  as a palette, but a *single reply* should use 3, at most 4. A fixed mapping (rather than per-reply mapping) is
  what lets a user eventually identify colors without the legend.

**2.2 Too many colors slow search.**

- *Claim:* Well-separated color sets segregate items well in visual search (up to nine groups in Smallman &
  Boynton). In other studies search times first fell, then rose, as more colors were added, even with constant
  items per color, because many color boundaries camouflage the target.
- *Strength:* Experiments.
- *Sources:* Smallman & Boynton (1990). Segregation of basic colors in an information display. *JOSA A* 7(10),
  1985–1994. <https://pubmed.ncbi.nlm.nih.gov/2231108> · Color similarity in visual search:
  <https://www.researchgate.net/publication/232477374_Color_Similarity_in_Visual_Search>
- *Implication:* A few distinct colors help scanning. Many colors reduce the benefit, which is another reason for
  the per-reply color limit.

**2.3 Meaning without a legend depends on semantic contrast.**

- *Claim:* People infer which color stands for which concept from color–concept associations. Accuracy depends on
  how *distinct* the associations are within the palette (semantic discriminability), more than on perceptual
  distance. Any concept can be encoded if its color has enough semantic contrast with the others.
- *Strength:* Experiments (IEEE VIS 2020 and 2021).
- *Sources:* Schloss, Leggon & Lessard (2021). Semantic discriminability for visual communication. *IEEE TVCG*
  27(2), 1022–1031. <https://doi.org/10.1109/TVCG.2020.3030434> · Mukherjee et al. (2022). Context matters: a
  theory of semantic discriminability for perceptual encoding systems. *IEEE TVCG*.
  <https://arxiv.org/abs/2108.03685> · Schloss (2024). Color semantics in human cognition. *Current Directions in
  Psychological Science*. <https://doi.org/10.1177/09637214231208189>
- *Implication:* Red = danger, green = OK and yellow = highlight need no legend. Teal, blue and purple have no
  strong association with "changed", "reference" or "uncertain", so they need a legend.

**2.4 Hazard color associations.**

- *Claim:* White, yellow, orange and red are associated with increasing hazard. Red is clearly highest, but people
  do not reliably distinguish orange from yellow in hazard level. Implicit tests confirm a red–danger association.
  Associations differ somewhat across cultures (US vs China studies exist).
- *Strength:* Experiments; standard (ANSI Z535).
- *Sources:* Chapanis (1994). Hazards associated with three signal words and four colours on warning signs.
  *Ergonomics* 37, 265–275 (DOI not checked). · Pravossoudovitch et al. (2014). Is red the colour of danger?
  Testing an implicit red–danger association. *Ergonomics*.
  <https://www.semanticscholar.org/paper/f1990c1a9bb3fb120f88b674ff9ad5206b577330> · Cross-cultural comparison,
  US vs China: <https://www.sciencedirect.com/science/article/abs/pii/S0003687009000301>
- *Implication:* Red for danger is safe to use without a legend. Do not rely on orange versus yellow to show two
  levels of severity: make yellow mean "key point", not "lesser warning".

**2.5 Consistency across views.**

- *Claim:* Encode the same data the same way and different data differently. Avoid multiple meanings for the same
  color across views.
- *Strength:* Expert study and formal guidance (InfoVis).
- *Source:* Qu & Hullman (2018). Keeping multiple views consistent: constraints, validations, and exceptions in
  visualization authoring. *IEEE TVCG* 24(1), 468–477.
  <https://idl.cs.washington.edu/files/2018-Consistency-InfoVis.pdf>
- *Implication:* Successive replies in a session are "multiple views". Fixed meanings across the session are the
  direct application of this.

**2.6 Violated color associations cause interference.**

- *Claim:* Learned color associations produce Stroop-like interference when violated, for example when
  packaging color conflicts with a flavor label. Interference is larger when the association is stronger.
- *Strength:* Experiments, but none test color codes in reading.
- *Sources:* MacLeod's Stroop review:
  <https://sites.socsci.uci.edu/~kjameson/ECST/MacLeod_TheStroopEffect.pdf> · Flavor–color congruence study:
  <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4375922/>
- *Implication:* Never use red for something good, or green for something risky, even with a legend.

### 3. Dark mode, polarity, contrast and visual fatigue

**3.1 Dark text on a light background is read better, at all ages.**

- *Claim:* Positive polarity (dark on light) improved visual acuity and proofreading for both younger (18–33) and
  older (60–85) adults. The advantage is larger for small characters. The mechanism is display luminance: a
  brighter screen gives smaller pupils and fewer optical aberrations, and pupil size was indeed smaller with
  positive polarity.
- *Strength:* Experiments, a consistent series from one lab.
- *Sources:* Piepenbrock, Mayr, Mund & Buchner (2013). Positive display polarity is advantageous for both younger
  and older adults. *Ergonomics* 56(7), 1116–1124. <https://doi.org/10.1080/00140139.2013.790485> · Piepenbrock,
  Mayr & Buchner (2014). Positive display polarity is particularly advantageous for small character sizes.
  *Human Factors*. <https://doi.org/10.1177/0018720813515509> · Buchner & Baumgartner (2007). *Ergonomics* (issue
  not checked).
- *Implication:* Dark mode has a small legibility cost. The user's preference for dark is still legitimate
  (comfort and habit matter), but it argues for a slightly larger font and against small or thin text in colored
  spans.

**3.2 In dark rooms, dark mode loses more.**

- *Claim:* In simulated night lighting, legibility thresholds rose significantly for negative polarity (light on
  dark) text, but not for positive polarity. In daylight the difference was nominal.
- *Strength:* Experiment (lexical decision, glance-like reading).
- *Source:* Dobres, Chahine & Reimer (2017). Effects of ambient illumination, contrast polarity, and letter size
  on text legibility under glance-like reading. *Applied Ergonomics* 60, 68–73.
  <https://doi.org/10.1016/j.apergo.2016.11.001>
- *Implication:* For the user: use a dark theme with some room light rather than in a fully dark room. For the
  plugin: do not lower the luminance of spans further at night.

**3.3 Dark mode and fatigue: mixed results.**

- *Claims:* Dark mode reduced objective fatigue markers (blink rate, pupil accommodation), while participants
  *subjectively* preferred light mode and rated it as less fatiguing (Xie et al. 2021). In a VR headset, dark mode
  gave lower fatigue scores (Erickson et al. 2020). A 2025 tablet crossover study found no significant difference
  in fatigue (p > 0.05), though the authors lean toward dark mode. Other studies found that both polarities
  produce fatigue after 30 minutes. A systematic review (about 2024) concludes that light mode is better for
  readability and well-lit tasks, and dark mode for comfort in low light.
- *Strength:* Small experiments and a systematic review; heterogeneous; no meta-analysis.
- *Sources:* Xie et al. (2021), *IEEE Access*:
  <https://www.researchgate.net/publication/349602864_Study_on_the_Effects_of_Display_Color_Mode_and_Luminance_Contrast_on_Visual_Fatigue>
  · Erickson, Kim, Bruder & Welch (2020), IEEE VR:
  <https://sreal.ucf.edu/wp-content/uploads/2020/02/VR2020_DarkMode2_0.pdf> · Tablet study (2025), *IJERPH*
  22(4), 609: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12027292/> · Systematic review:
  <https://www.researchgate.net/publication/377088244_The_Research_into_Dark_Mode_A_Systematic_Review_Using_Two-Stage_Approach_and_S-O-R_Framework>
  · NN/g literature review: <https://www.nngroup.com/articles/dark-mode/>
- *Implication:* There is no strong case either way on fatigue. The plugin should not claim to reduce eye strain;
  "easier to scan, and gentler contrast" is defensible.

**3.4 Reading tolerates a large drop in contrast.**

- *Claim:* For letters of 0.25°–2° (normal reading sizes), reading speed fell by less than a factor of two for a
  *tenfold* reduction in contrast. The results were very similar for white-on-black and black-on-white.
- *Strength:* Psychophysics experiments, classic and well replicated.
- *Source:* Legge, Rubin & Luebker (1987). Psychophysics of reading—V. The role of contrast in normal vision.
  *Vision Research* 27(7), 1165–1177.
  <https://legge.psych.umn.edu/sites/legge.psych.umn.edu/files/2020-08/psychophysics_of_reading-v._the_role_of_contrast_in_normal_vision_legge_rubin_luebker_1987.pdf>
- *Implication:* Going from Lc 108 to about Lc 80 for body text costs essentially nothing in reading speed for
  normal vision. That makes softening a low-risk choice. Low-vision users need more contrast, so a setting to
  restore full contrast is sensible.

**3.5 Mid-range contrast can beat maximum contrast.**

- *Claim:* In Hill & Scharff (1997), black on white was not the fastest condition. Some mid-range contrasts gave
  faster responses. Readability depends on brightness difference more than on hue.
- *Strength:* Small experiments; old; secondary sources.
- *Sources:* Summary: <https://blog.codinghorror.com/code-colorizing-and-readability/> · Richardson, review of
  color and contrast in e-learning: <https://jolt.merlot.org/vol10no4/Richardson_1214.pdf>
- *Implication:* This is weak support for not maximizing contrast.

**3.6 Halation and astigmatism: plausible, untested.**

- *Claim:* It is widely claimed that light text on dark backgrounds "glows" or bleeds for people with astigmatism,
  because the pupil dilates on dark screens and more of the irregular optics come into play. We found no
  peer-reviewed study that directly tests halation, astigmatism and polarity in reading. The pupil mechanism
  itself is well supported (3.1). Simulated astigmatism reduces reading speed, but that study did not vary
  polarity.
- *Strength:* Expert opinion plus a plausible mechanism.
- *Sources:* ColorContrast.org explainer: <https://www.colorcontrast.org/blog/why-dark-mode-text-hard-to-read/>
  · BOIA: <https://www.boia.org/blog/dark-mode-can-improve-text-readability-but-not-for-everyone> · Pupil size
  and brightness: <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6925951/> · Simulated astigmatism (2025):
  <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12737380/>
- *Implication:* Softer, not maximal, light text on dark is a reasonable precaution. Do not cite halation as an
  established fact.

**3.7 Colored text on black: yellow best, red worst.**

- *Claim:* On a pure black background, text color affected fatigue markers and task performance. Red caused the
  most fatigue and yellow the least. Red and green gave the worst cognitive performance. Ambient light (0–10 lux)
  had no subjective effect.
- *Strength:* Experiment (N = 50, between-subjects). Weak in practice: the paper has internal inconsistencies, and
  color is confounded with luminance contrast (white 19.6, yellow and green about 6.1, red and blue about 3.0).
- *Source:* Fan, Xie, Dong & Wang (2024). The effect of ambient illumination and text color on visual fatigue
  under negative polarity. *Sensors* 24(11), 3516. <https://pmc.ncbi.nlm.nih.gov/articles/PMC11175232/>
- *Implication:* This supports avoiding low-luminance red and blue text, which our pastel palette already does. It
  is not evidence that yellow or warm text is intrinsically restful.

**3.8 Blue-light filters do not help.**

- *Claim:* Blue-light filtering spectacles probably make no difference to eye strain from computer use in the
  short term.
- *Strength:* Systematic review (Cochrane).
- *Source:* Singh et al. (2023). Cochrane review CD013244 on blue-light filtering spectacles. *Cochrane Database of
  Systematic Reviews*. <https://www.cochranelibrary.com/cdsr/doi/10.1002/14651858.CD013244.pub2/full>
- *Implication:* Do not justify warm or cream text with "less blue light". Justify it by taste and lower
  luminance, if at all.

### 4. Contrast standards: WCAG 2 and APCA

**4.1 WCAG 2.x ratios.**

- *Claim:* WCAG 2.x requires 4.5:1 for normal text and 3:1 for large text (AA), and 7:1 for normal text at AAA
  (SC 1.4.3, 1.4.6). SC 1.4.1 forbids color as the only visual means of conveying information. Inline links are
  OK if underlined, or if their color differs from the surrounding text by at least 3:1 (technique G183).
- *Strength:* Standard.
- *Sources:* WCAG 2.2: <https://www.w3.org/TR/WCAG22/> · G183:
  <https://www.w3.org/WAI/WCAG22/Techniques/general/G183>
- *Implication:* Every palette color clears AAA on dark gray. Colored spans differ from the body text mainly in
  hue, not by 3:1 in luminance, so by WCAG logic they are "color alone". For important spans, add a non-color cue
  (bold, underline or a word) to meet the spirit of 1.4.1.

**4.2 APCA levels.**

- *Claim:* APCA (Accessible Perceptual Contrast Algorithm) is a perceptual contrast model with polarity awareness.
  Its levels: Lc 90 is preferred for body text; Lc 75 is the minimum for body text (at 18px/400 or 16px/500);
  Lc 60 is the minimum for other content text; Lc 45 for large or bold text such as headlines; Lc 30 for any
  "spot-readable" text; Lc 15 for non-text that must be discernible. Lc 90 is a suggested maximum only for very
  large, bold text and large color areas. Small text has no maximum. WCAG 2 "far overstates contrast for dark
  colors" and cannot guide dark mode design.
- *Strength:* Expert guidance from the APCA author, based on psychophysics research. Not a ratified standard.
- *Sources:* APCA in a Nutshell: <https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell.html> · Why APCA:
  <https://github.com/Myndex/SAPC-APCA/blob/master/documentation/WhyAPCA.md>
- *Implication:* These are the gates used in our palette. Note one tension: APCA puts no upper limit on small
  text, so it does *not* say pure white on black is too much. The softening is based on user comfort and Legge's
  tolerance data, not on APCA. Terminal fonts are usually 12–16px and weight 400. For body text Lc 75 is a firm
  floor and Lc 80–90 is better, which our body color (Lc 79–80) meets at the lower end. If the user's font is
  small (under about 14px), choose a brighter body color, about `#DDDDDD` (Lc ≈ 85).

**4.3 APCA is not part of WCAG 3 (yet).**

- *Claim:* APCA was removed from the WCAG 3 Working Draft in July 2023. The drafts through September 2026 say the
  contrast algorithm is "yet to be determined". WCAG 2.2 AA remains the standard in force.
- *Strength:* Standard status (W3C drafts) and expert commentary.
- *Sources:* <https://yatil.net/blog/wcag-3-is-not-ready-yet> ·
  <https://colourwise.app/accessibility/apca-and-wcag-3-draft> · WCAG 3 draft:
  <https://www.w3.org/TR/wcag-3.0/>
- *Implication:* Use APCA as a design tool, and report WCAG 2 ratios as well, as the palette table does. Do not
  call the plugin "WCAG 3 compliant".

### 5. Color vision deficiency

**5.1 Prevalence.**

- *Claim:* About 8% of men and 0.5% of women of Northern European ancestry have a red-green CVD. Deuteranomaly is
  the most common type (about 5% of men). Tritan defects are rare (under 0.01%). Prevalence varies by population
  (for example 3.5% of male students in southern Taiwan).
- *Strength:* Population studies.
- *Sources:* <https://www.color-blindness.com/types-of-color-blindness/> · Taiwan study:
  <https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10607166/>
- *Implication:* Any shared plugin will have CVD users. Even for a single user, CVD safety costs little.

**5.2 Which pairs collapse.**

- *Claim:* Red-green deficiencies confuse red, orange, yellow and green along one axis, and blue with purple. In
  Bloomberg's Terminal user study, CVD users had more difficulty distinguishing darker colors on dark backgrounds,
  and preferred higher-contrast color sets. The Okabe–Ito palette (orange `#E69F00`, sky blue `#56B4E9`, bluish
  green `#009E73`, yellow `#F0E442`, blue `#0072B2`, vermilion `#D55E00`, reddish purple `#CC79A7`) is the
  standard CVD-safe categorical set, and it relies partly on lightness differences.
- *Strength:* Simulation models; industry user study; expert-designed palette.
- *Sources:* Machado, Oliveira & Fernandes (2009). A physiologically-based model for simulation of color vision
  deficiency. *IEEE TVCG* 15(6). <https://doi.org/10.1109/TVCG.2009.113> · Bloomberg UX (2021):
  <https://www.bloomberg.com/ux/2021/10/14/designing-the-terminal-for-color-accessibility/> · Wong (2011). Points
  of view: Color blindness. *Nature Methods* 8, 441. <https://doi.org/10.1038/nmeth.1618> · Okabe & Ito, Color
  Universal Design: <https://jfly.uni-koeln.de/color/>
- *Implication:* Our pastel palette keeps lightness similar across hues (for readability), so it loses the
  lightness cue that makes Okabe–Ito robust. Our own simulation (Appendix A) confirms the collapsing pairs listed
  in the design section. A palette cannot have both 8 equally readable pastels and full CVD safety. The usage
  rules (safe triples, word cues, bold for red) carry the safety instead.

**5.3 Redundant cues.**

- *Claim:* WCAG 1.4.1 requires a non-color cue whenever color carries meaning. Underline is the standard
  sufficient cue for links. Bold works as a cue and as emphasis.
- *Strength:* Standard.
- *Source:* <https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html>
- *Implication:* Red spans get bold from the renderer. Sections get a label word. The model writes the meaning
  into the words ("Risk:", "Unverified:"), so the text works with no color at all, and under `NO_COLOR`.

### 6. Syntax highlighting and code comprehension

**6.1 Small speed gain that shrinks with experience.**

- *Claim:* Syntax highlighting significantly reduced task completion time when people mentally executed code. The
  benefit fell as programming experience rose. Eye-tracking measures (fixations) showed no significant
  difference.
- *Strength:* Experiment, N = 10, within-subjects.
- *Source:* Sarkar (2015). The impact of syntax colouring on program comprehension. PPIG 2015.
  <https://ppig.org/files/2015-PPIG-26th-Sarkar1.pdf>
- *Implication:* Any benefit of coloring is likely to be small, and smallest for experts.

**6.2 No comprehension benefit for novices.**

- *Claim:* There was no evidence that Eclipse-style syntax highlighting helps novices understand code.
- *Strength:* Experiment (novices in a Java course, within-subjects; sample size not checked).
- *Source:* Hannebauer, Hesenius & Gruhn (2018). Does syntax highlighting help programming novices? *Empirical
  Software Engineering* 23(5), 2795–2828. <https://doi.org/10.1007/s10664-017-9579-0>
- *Implication:* Coloring by *category* (keyword, string, type) does not help understanding. Our plugin colors
  by *importance or meaning*, which is the signaling case (section 1). The rule follows: color what matters, not
  what kind of token it is.

**6.3 Preferred, but no measurable change in reading.**

- *Claim:* Fixation counts, durations and regressions were slightly higher without highlighting, but not
  significantly so. Students rated highlighted code as easier to read and more pleasant. The scan-then-read
  phases of code reading were the same with or without color.
- *Strength:* Experiments with eye tracking (Tobii TX-300).
- *Sources:* Beelders & du Plessis (2016). Syntax highlighting as an influencing factor when reading and
  comprehending source code. *Journal of Eye Movement Research* 9(1). <https://doi.org/10.16910/jemr.9.1.1> ·
  Beelders & du Plessis (2016), SAICSIT: <https://dl.acm.org/doi/10.1145/2987491.2987536>
- *Implication:* Expect users to *like* color more than it measurably helps. Subjective comfort is a legitimate
  goal for this user, but evaluate it honestly, and treat "it feels better" as a separate claim from "I
  understand faster".

### 7. Structure, line length, skimming and scanning

**7.1 Without structure, readers fall into the F-pattern.**

- *Claim:* The F-pattern (fixations concentrated at the top and left, with the right side and lower content
  skipped) appears mainly on undifferentiated text. With headings, bolded keywords and front-loaded sentences,
  readers switch to better patterns such as the "layer-cake" pattern (reading headings and first lines). NN/g
  ranks the F-pattern as the least effective scan pattern.
- *Strength:* Large eye-tracking studies by a practitioner group, not peer-reviewed.
- *Sources:* Pernice (2017), NN/g:
  <https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/> · NN/g, Text scanning patterns:
  <https://www.nngroup.com/articles/text-scanning-patterns-eyetracking/>
- *Implication:* Put the key point at the *start* of lines and paragraphs. A highlighted phrase at the end of a
  long line is likely to be missed. Headings and front-loading do most of the work; color helps the layer-cake
  scan by marking anchors.

**7.2 Skim readers satisfice.**

- *Claim:* Under time pressure, readers skim by reading until the information gain drops, then skip to the next
  section. They spend more time on text early in paragraphs and near the top of the page. Skimming improved memory
  for important ideas but not for details.
- *Strength:* Experiments with eye tracking.
- *Sources:* Duggan & Payne (2009). Text skimming: the process and effectiveness of foraging through text under
  time pressure. *Journal of Experimental Psychology: Applied* 15, 228–242 (DOI not checked). · Duggan & Payne
  (2011). Skim reading by satisficing: evidence from eye tracking. CHI '11.
  <https://purehost.bath.ac.uk/ws/files/260193/Duggan_&_Payne,_11.pdf>
- *Implication:* Answer first, risks early. Details that the reader may skip can be gray, which tells skimmers it
  is safe to skip them.

**7.3 Speed reading does not work. Skimming is real but loses detail.**

- *Claim:* There is a firm speed-accuracy trade-off in reading. Skimming is a useful strategy for main ideas, but
  details are lost.
- *Strength:* Expert systematic review.
- *Source:* Rayner, Schotter, Masson, Potter & Treiman (2016). So much to read, so little time.
  *Psychological Science in the Public Interest* 17(1), 4–34. <https://doi.org/10.1177/1529100615623267>
- *Implication:* Highlights support skimming toward main ideas. A highlighted reply will be skimmed, so never put
  a critical caveat only in uncolored detail text.

**7.4 Lowlighting less important text speeds reading.**

- *Claim:* GP-TSM renders less important text in progressively lighter, still legible gray, using an LLM to
  decide importance. Readers answered GRE reading-comprehension questions faster and strongly preferred it over
  word-frequency-based fading. A pilot showed 7.9 vs 9.3 minutes (p = 0.029). Lawyers worried about missing
  critical information when reading this way for the first time.
- *Strength:* Experiment, N = 18 within-subjects (CHI 2024), plus follow-up studies.
- *Sources:* Gu, Arawjo, Li, Kummerfeld & Glassman (2024). An AI-resilient text rendering technique for reading
  and skimming documents. CHI '24. <https://doi.org/10.1145/3613904.3642699> ·
  <https://arxiv.org/abs/2401.10873> · Legal-expert interviews (2025): <https://arxiv.org/abs/2509.24854>
- *Implication:* This is the closest existing evidence for LLM-decided visual emphasis. It supports gray as a
  "can skip" color. It also shows that the opposite approach, dimming the unimportant rather than coloring the
  important, works well and keeps the page calmer. Gray must never hide a risk.

**7.5 Line length.**

- *Claim:* About 55 characters per line gave better comprehension than 100 characters per line. Longer lines were
  often read *faster*. The evidence for the optimum is mixed (other studies favor 75–100 cpl for speed).
- *Strength:* Experiments (Dyson & Haselgrove, N = 36) plus a review.
- *Sources:* Dyson & Haselgrove (2001). The influence of reading speed and line length on the effectiveness of
  reading from screen. *International Journal of Human-Computer Studies* 54, 585–612.
  <https://doi.org/10.1006/ijhc.2001.0458> · Dyson's review:
  <https://designregression.com/article/line-length-revisited-following-the-research>
- *Implication:* Terminal width is outside the plugin's control. If the renderer can wrap prose, cap it at about
  80–100 columns. Otherwise, the model keeps paragraphs short.

**7.6 Bold text: mixed results.**

- *Claim:* Bolding key ideas improved comprehension for readers with dyslexia (Rello et al. 2014, N = 62).
  Bolding parts of each word ("Bionic Reading") had no reliable effect on skilled adult readers (registered
  report, 2025). Bolding the first word of each line reduced eye-movement errors but did not change reading time.
- *Strength:* Experiments.
- *Sources:* Rello et al. (2014), ACL workshop: <https://aclanthology.org/W14-1204.pdf> · Registered report
  (2025): <https://doi.org/10.1098/rsos.250177> · *Attention, Perception & Psychophysics* (2025):
  <https://link.springer.com/article/10.3758/s13414-025-03067-w>
- *Implication:* Bold of *meaningful* phrases helps some readers. Mechanical bolding does nothing. This is the same
  lesson as for color.

### 8. LLM answers, chat UIs and formatting

**8.1 Length matters far more than formatting.**

- *Claim:* In Chatbot Arena votes, answer length was by far the strongest style factor (coefficient 0.249 when
  controlling everything). Markdown lists, headers and bold had much smaller effects (0.031, 0.024, 0.019).
- *Strength:* Large observational dataset of preference votes, not comprehension. Observational, so style and
  substance are partly confounded.
- *Source:* LMSYS (2024). Does style matter? Disentangling style and substance in Chatbot Arena.
  <https://www.lmsys.org/blog/2024-08-28-style-control/>
- *Implication:* Formatting nudges preference only a little. Users notice and like it, but it does not make an
  answer better. A plugin that leads the model to add color must not lead it to write more. Keep the length
  guidance.

**8.2 Users with attention difficulties want shorter, structured answers.**

- *Claim:* Seven of ten participants with self-reported attention difficulties named excessive length, dense
  blocks and unrequested information as the main problems. Bold text served as an anchor while scanning.
  Restructuring answers (not changing the model) was experienced as an accessibility feature.
- *Strength:* Qualitative interviews, N = 10 (poster paper).
- *Source:* Lee, Lee, Jung & Ames (2026). Too long to read? Restructuring LLM responses for users with
  attention-related challenges. Creativity & Cognition '26. <https://doi.org/10.1145/3803784.3816862> ·
  <https://arxiv.org/abs/2603.06878>
- *Implication:* Supports anchors (sparse highlights) and structure. Weak evidence, but well aligned with the
  rest.

**8.3 Formatting is a model habit.**

- *Claim:* LLMs differ in their markdown habits. Models default to headers, bullets and bold even when not asked.
- *Strength:* Descriptive analyses.
- *Sources:* Idiosyncrasies in large language models (2025): <https://arxiv.org/abs/2502.12150> · The last
  fingerprint: how markdown training shapes LLM prose (2026): <https://arxiv.org/abs/2603.27006>
- *Implication:* Expect the model to over-apply color the way it over-applies bold. The prompt needs explicit
  limits and negative examples, and it is worth measuring the highlight density in real replies.

---

## Where the evidence is weak or does not transfer

- **Learning versus scanning.** Most signaling and highlighting studies measure *learning* (later recall and
  transfer) from instructional material, often on paper, by students. Our users are experts scanning a technical
  answer once to act on it. Locating information faster is the part that transfers best (the eye-tracking
  findings). Effects on recall are less relevant.
- **Expertise.** The expertise reversal (1.3) and the shrinking syntax-highlighting benefit (6.1) both suggest
  that experienced users gain less and may lose from redundant cues. Our users are mostly experts.
- **Polarity research is about performance; the user's complaint is comfort.** Light mode wins on legibility
  measures. Fatigue findings are mixed, small-sample and often subjective. There is no good evidence that a
  specific foreground tint reduces fatigue.
- **APCA is not a standard**, and it does not set a maximum for small text. Our softening of body contrast rests
  on comfort reports and Legge's tolerance data, not on a rule.
- **Halation and astigmatism** are widely repeated, but we found no direct study.
- **The highlight budget** (1–3 spans per screen, ≤ 10% of words, ≤ 3 colors) is a judgment derived from
  consistent findings, not a measured optimum.
- **CVD simulation** is a model (Machado et al. 2009, full severity). Real anomalous trichromats (the majority)
  see more difference than the simulation shows. Dichromats see the collapse as computed.
- **No study tests semantic color in LLM replies in a terminal.** GP-TSM (7.4) is the nearest, and it was tested
  in a browser with GRE passages.

---

## Appendix A: how the palette numbers were computed

- **APCA:** version 0.0.98G-4g constants (exponents 0.56, 0.57, 0.62 and 0.65; scale 1.14; black clamp at
  Y = 0.022 with exponent 1.414; offset 0.027; low clip 0.1). Lc is reported as a magnitude. Our implementation
  gives Lc 91 for klein-void's `#EDE6D3` on black. The article states Lc 93 on `#0B0D14`; the small difference is
  likely due to the background and possibly the APCA version.
- **WCAG 2:** the standard relative-luminance ratio (L1 + 0.05) / (L2 + 0.05).
- **Palette generation:** OKLCH with L 0.80–0.90 and C 0.085–0.11, hues 22° (red), 60° (orange), 98° (yellow),
  142° (green), 192° (teal), 250° (blue) and 310° (purple). All values are inside the sRGB gamut. Gray is
  achromatic; it was first tested at `#A4A4A4` (OKLCH L 0.72) and then raised to `#ABABAB` (L 0.74) for more
  contrast.
- **CVD separation:** colors were converted to linear sRGB, then the Machado, Oliveira & Fernandes (2009)
  severity-1.0 matrices for protanopia, deuteranopia and tritanopia were applied. The distance is Euclidean in
  OKLab ×100 (ΔE_OK). For each pair, we took the worst case across normal vision and the three simulations. As a
  rough guide, ΔE_OK below about 5 is hard to tell apart for small text, and above about 10 is clear.
- **Pairwise worst-case ΔE_OK** (lowest first, gray at `#A4A4A4`): blue/purple 1.4 · yellow/green 2.9 ·
  orange/green 3.6 · red/gray 4.2 · teal/blue 4.4 · red/orange 5.0 · green/teal 5.4 · teal/purple 5.5 ·
  red/green 5.6 · green/blue 5.7 · orange/yellow 5.9 · orange/purple 7.4 · red/teal 8.3 · yellow/purple 9.3 ·
  red/purple 10.4 · purple/gray 10.5 · green/purple 10.7 · red/yellow 11.2 · yellow/teal 11.4 · orange/gray 12.0 ·
  orange/teal 12.0 · blue/gray 12.6 · teal/gray 13.0 · red/blue 13.3 · green/gray 15.6 · yellow/blue 16.2 ·
  orange/blue 16.3 · yellow/gray 19.1. With gray at `#ABABAB`, red/gray drops to 2.7 under protanopia, which is
  one more reason for bold red.
- **Variant tried and rejected:** increasing lightness differences (yellow lighter, blue and green darker)
  improved blue/purple but made red/green collapse (1.8 under deuteranopia). Equal-lightness pastels plus usage
  rules worked out better overall.

---

## Round 2 (2026-11-23): AI-generated highlighting and newer work

Scope: what the first round did not cover. The main question is what happens when a *model* chooses the
emphasis, and what happens when it gets that choice wrong. Also covered: newer work on dimming, reading LLM answers,
uncertainty marking, colors for categories in running text, and developer tools. The first round's sources are
not repeated here. The strength labels are the same, plus one more:

- **Preprint**: not peer-reviewed (arXiv or similar) at the time of writing. Weigh it lower than an experiment
  with the same design.

Numbers were checked against the paper's full text where that was available. Where only the abstract or a
secondary summary could be read, the finding says so.

### R2.1 AI-chosen highlights: speed, reliance and wrong highlights

**R2.1.1 Highlights in LLM answers speed up checking, and make readers accept wrong answers more often.**

- *Claim:* An LLM answered with colored highlights that link the facts in its answer to the facts in the question
  (HoT). Users who checked these answers under time pressure needed about 25% less time than with plain chain of
  thought. Their accuracy rose on correct answers (84.48% vs 78.82%) and fell on wrong ones (54.83% vs 72.21%):
  the highlights made wrong answers look checked.
- *Strength:* Preprint. Experiment, N = 63 students, each judged 10 answers, with a 2-minute limit per answer.
- *Source:* Nguyen, Bolton, Taesiri, Bui & Nguyen (2025, revised 2026). HoT: Highlighted chain of thought for
  referencing supporting facts from inputs. <https://arxiv.org/abs/2503.02003>
- *Implication:* This is the closest test of our case: the model emphasizes its own answer. It extends the
  "wrong highlighting is worse than none" finding (1.6) to LLM output. Emphasis reads as a sign that the answer
  was checked, so `answer` must only go on claims the model has grounds for.

**R2.1.2 Machine highlights save effort but not accuracy. Bad ones lower accuracy.**

- *Claim:* In crowdsourced text classification, highlighting the relevant parts cut decision time by about 44%.
  It did not raise accuracy, and low-quality highlighting lowered it. This held across several datasets and task
  designs.
- *Strength:* Series of crowdsourcing experiments (HCOMP 2019). It is older than this round's focus, but it was
  missing from the first round.
- *Source:* Ramírez, Baez, Casati & Benatallah (2019). Understanding the impact of text highlighting in
  crowdsourcing tasks. HCOMP 2019. <https://doi.org/10.1609/hcomp.v7i1.5268> · <https://arxiv.org/abs/1909.02780>
- *Implication:* Expect speed and less effort, not more correct decisions. Highlight quality is what decides
  whether the net effect is positive.

**R2.1.3 Readers scrutinize unhighlighted text less. Highlights cannot mark what is missing.**

- *Claim:* Programmers fixed AI code completions in three conditions: no highlights, highlights on tokens with low
  generation probability, and highlights on tokens that a second model predicted would be edited. The
  edit-prediction highlights gave the fastest completion (8.59 min vs 9.27 none and 9.61 generation probability;
  vs generation probability p = 0.003, vs none p = 0.066) and fewer added characters. Accuracy did not differ
  significantly (50.0% vs 38.3% vs 30.0%). Generation-probability highlights gave no benefit. One participant
  ignored them as noise because they were so frequent. Of the highlighted tokens, 35.3% survived the edits. Of
  the unhighlighted ones, 87.1% survived, against 79.3% of all tokens with no highlights. So unhighlighted text
  was changed *less* than text in the no-highlight condition. Highlights could not flag errors of omission (a
  missing edge case). Participants wanted highlights that are "granular, informative, interpretable, and not
  overwhelming", not "a sea of color", and preferred a few categorical levels to numbers.
- *Strength:* Experiment, N = 30, within-subjects, preregistered (TOCHI).
- *Source:* Vasconcelos, Bansal, Fourney, Liao & Wortman Vaughan (2025). Generation probabilities are not
  enough: Uncertainty highlighting in AI code completions. *ACM TOCHI* 32(1). <https://doi.org/10.1145/3702320> ·
  <https://arxiv.org/abs/2302.07248>
- *Implication:* Two effects matter for us. First, the *signal* behind a highlight matters more than its look:
  a highlight based on a noisy measure is ignored. Second, once some text is marked, the rest gets less scrutiny.
  Unmarked text reads as "fine", and nothing marks what the reply left out.

**R2.1.4 Flagging low confidence in color cuts overreliance a lot. One or two colors worked best.**

- *Claim:* Participants used an LLM search tool to compare cars. In the task where the LLM tended to be wrong,
  accuracy was 26% without highlights. It rose to 58% when numbers were highlighted green (high confidence) and
  red (low confidence) (p < 0.01), and to 53% with red on low-confidence numbers only (p = 0.02). The gain came
  from follow-up queries on flagged numbers. Accuracy on the easy tasks stayed the same, and so did the rated
  reliability of the tool (4.1 vs 4.0 and 3.8, not significant). A footnote reports that pilots with more than
  two colors were "less effective than using just one or two colors" (no data given).
- *Strength:* Experiment, N = 120, between-subjects, Mechanical Turk (CHI 2025). Experiment 1 (N = 90) showed
  the overreliance problem without highlights.
- *Source:* Spatharioti, Rothschild, Goldstein & Hofman (2025). Effects of LLM-based search on decision making:
  speed, accuracy, and overreliance. CHI '25.
  <https://dangoldstein.com/papers/spatharioti_rothschild_goldstein_hofman_LLM_Search_CHI25.pdf>
- *Implication:* This is the strongest evidence for a `guess` role: marking *which* specific claim is shaky
  makes people check it. It also bounds the number of colors: the uncertainty signal worked with one or two.

**R2.1.5 Uncertainty highlighting also lowers reliance on good advice, and people like it least.**

- *Claim:* The study compared three interventions with a control: a static reliance disclaimer, uncertainty
  highlighting (tokens with log probability under −1 in red and under −0.5 in pink), and an "implicit answer".
  Every intervention reduced overreliance, but none reliably improved *appropriate* reliance. Uncertainty
  highlighting also reduced reliance when the advice was right, increased the time spent, and was the only
  intervention rated significantly lower than control on all perception scales. The simple disclaimer was the
  only intervention that improved appropriate reliance, and only on the LSAT task. The authors note that users
  must know that the highlights mark token uncertainty, not semantic uncertainty, and suggest adding green for
  certain tokens.
- *Strength:* Experiment, N = 400, between-subjects, two tasks (CHI 2025).
- *Source:* Bo, Wan & Anderson (2025). To rely or not to rely? Evaluating interventions for appropriate reliance
  on large language models. CHI '25. <https://doi.org/10.1145/3706598.3714097> ·
  <https://arxiv.org/abs/2412.15584>
- *Implication:* Uncertainty marks have a cost. If they are scattered or poorly calibrated, they lower trust
  overall, not just in the wrong parts. Use `guess` rarely and on the specific claim, not on every hedge.

**R2.1.6 Fine-grained (word-level) uncertainty can increase agreement with the AI.**

- *Claim:* In medical question answering, uncertainty shown at the word level *increased* agreement with the AI
  (73.0% vs 67.4% baseline, OR = 1.62). Uncertainty per reasoning step and per whole answer did not. Per-step
  uncertainty lowered users' confidence in their own answers (d = −0.40) and *reduced* external checking, such as
  opening URLs (31.8% vs 55.7%, OR = 0.42).
- *Strength:* Preprint. Experiment, N = 192, between-subjects.
- *Source:* "Not all uncertainty is equal: How uncertainty granularity shapes human verification in LLM-assisted
  decision making" (2026). <https://arxiv.org/abs/2605.28571>
- *Implication:* Weak evidence, but it points the same way as R2.1.3 and R2.1.5. A sprinkling of small uncertainty
  marks can read as "the rest is checked". Mark a whole claim or step as `guess`, and name in words what was not
  checked.

**R2.1.7 Readers prefer color on every phrase over color only on doubtful phrases, but confidence displays can
lower trust overall.**

- *Claim:* (a) Participants compared ways to show factuality scores in an answer. They preferred and trusted
  "highlight-all" at the phrase level (every phrase colored by its score) most, and found it easier for checking
  than no indicator. It beat marking only the phrases below a threshold, and beat a numeric score. This rests on
  ratings and rankings, not on a measured detection task. (b) In a large online experiment, showing the model's
  confidence made people less willing to trust and share AI search results, *whether the confidence was high or
  low*. Reference links raised trust even when they were wrong.
- *Strength:* (a) Two scenario-based experiments, N = 208 in total, IBM employees (AIES 2025). (b) Preprint,
  preregistered, about 12,000 queries in seven countries. Only the abstract was checked.
- *Sources:* Do, Ostrand, Geyer, Murugesan, Wei & Weisz (2025). Highlight all the phrases: Enhancing LLM
  transparency through visual factuality indicators. AIES 2025. <https://doi.org/10.1609/aies.v8i1.36588> · Li &
  Aral (2025). Human trust in AI search: A large-scale experiment. <https://arxiv.org/abs/2504.06435>
- *Implication:* What people prefer and what helps them catch errors can differ. For us, the useful rule is the
  one under (b): marks of confidence change trust in the *whole* reply, so `verified` should carry evidence
  (what was run or read), not just a feeling.

**R2.1.8 Words carry uncertainty well. Longer explanations inflate confidence.**

- *Claim:* (a) First-person hedges ("I'm not sure, but...") made participants less likely to agree with wrong
  answers and more accurate. Impersonal hedges ("It's not clear, but...") had weaker, non-significant effects.
  (b) People overestimate how accurate LLM answers are. With the default explanations, they told right from wrong
  answers only slightly better than chance (AUC 0.59–0.60; the model's own confidence: 0.75–0.78). Uncertainty
  wording at the start of the explanation moved human confidence strongly (BF > 100). Long explanations raised
  confidence more than short ones (BF 25), without helping people tell right from wrong (AUC 0.54 vs 0.57).
  (c) When prompted, models were overconfident: 47% of their confident answers were wrong. Users relied on model
  statements whether or not they were marked as certain.
- *Strength:* (a) Experiment, N = 404 (FAccT 2024). (b) Experiments, N = 301 (*Nature Machine Intelligence*
  2025). (c) Model analysis plus user experiments (ACL 2024); only the abstract was checked.
- *Sources:* Kim, Liao, Vorvoreanu, Ballard & Wortman Vaughan (2024). "I'm not sure, but...": Examining the
  impact of large language models' uncertainty expression on user reliance and trust. FAccT '24.
  <https://doi.org/10.1145/3630106.3658941> · Steyvers, Tejeda, Kumar, Belém, Karny, Hu, Mayer & Smyth (2025).
  What large language models know and what people think they know. *Nature Machine Intelligence* 7, 221–231.
  <https://doi.org/10.1038/s42256-024-00976-7> · Zhou, Hwang, Ren & Sap (2024). Relying on the unreliable: The
  impact of language models' reluctance to express uncertainty. ACL 2024.
  <https://doi.org/10.18653/v1/2024.acl-long.198>
- *Implication:* A color alone is a weak carrier of doubt. A `guess` span should contain the hedge in words, in
  the first person ("I haven't checked whether..."), so the doubt survives without color, in a copy and for a
  reader with CVD. And the length rule from 8.1 gains a second reason: longer replies make readers more confident,
  not more correct.

**R2.1.9 Learning-science follow-ups: provided highlighting is no sure win on screen.**

- *Claim:* (a) In digital reading, neither learner-made nor experimenter-provided highlighting had a main effect
  on literal or inferential comprehension, transfer or calibration. Provided highlighting helped literal
  comprehension only for readers high in cognitive reflection. (b) Learners who could highlight at most 150 words
  scored higher on a comprehension test 24 hours later than learners who could highlight without limit and than
  learners who could not highlight (χ²(2) = 15.7, p < .001, η² = .11). Reading time did not differ.
- *Strength:* (a) Experiment, N = 170 (*Journal of Computer Assisted Learning*, online 2023). (b) Experiment,
  N = 127, between-subjects (CHI 2024, best paper). Both concern *learner* or experimenter highlighting, not AI.
- *Sources:* Mason, Ronconi, Carretti, Nardin & Tarchi (2024). Highlighting and highlighted information in text
  comprehension and learning from digital reading. *JCAL*. <https://doi.org/10.1111/jcal.12903> · Joshi & Vogel
  (2024). Constrained highlighting in a document reader can improve reading comprehension. CHI '24.
  <https://doi.org/10.1145/3613904.3642314>
- *Implication:* The provided-highlighting benefit from Ponce et al. (1.4) is smaller and less certain on screen.
  A hard budget forces selection, and selection is where the value lies. This supports the hard limits per
  density level.

### R2.2 Dimming and saliency modulation after GP-TSM

**R2.2.1 Readers do skip dimmed words, in proportion to how dim they are, and come back when needed.**

- *Claim:* In an eye-tracking follow-up of GP-TSM, the probability of skipping a word rose gradually with its
  lightness across the five levels. In plain text, the same words were skipped equally often at every level.
  Readers first followed the cues, then went back to dimmed detail once they had enough context.
- *Strength:* Experiment with eye tracking, N = 24, within-subjects; data of three participants partly lost
  (CHI 2024 late-breaking work). The full text was not available, so this rests on the abstract and secondary
  summaries.
- *Source:* Gu, Raymond, Al Madi & Glassman (2024). Why do skimmers perform better with grammar-preserving text
  saliency modulation (GP-TSM)? Evidence from an eye tracking study. CHI EA '24.
  <https://doi.org/10.1145/3613905.3650956>
- *Implication:* `skip` works as intended: gray text gets skipped. That is exactly why gray must never hold a
  risk, a precondition or the only statement of a caveat.

**R2.2.2 How dim GP-TSM's gray was, and why it was not bolder.**

- *Claim:* The CHI paper says the lightest level was kept legible within WCAG contrast guidelines. It chose
  opacity over font weight or bold because bold "demands attention" and can tire readers over long passages. Hue
  and font width were less clear to pilot participants. One participant found the lightest gray hard to read.
  Others had trouble telling the levels apart, which the authors explain with Stevens's power law (perceived
  difference in gray is about the square root of the physical one). The public code uses five grays on white:
  `#000000`, `#767676`, `#A0A0A0`, `#B9B9B9`, `#D0D0D0`. Computed here, that is APCA Lc 106, 72, 51, 38 and 25
  (WCAG 21, 4.54, 2.61, 1.96 and 1.54:1). Only the first two meet WCAG 4.5:1, which conflicts with the paper's
  statement. So it is unclear whether the study used these values. For comparison, our `skip` gray `#ABABAB` on
  `#1E1E1E` is Lc 55 (7.3:1), close to GP-TSM's middle level, while body text is Lc 79.
- *Strength:* Design rationale and qualitative feedback from the CHI 2024 study (N = 18). The hex values come
  from the code (`app.py` in the repository), not from the paper.
- *Sources:* Gu et al. (2024), CHI '24 (first round, 7.4), sections 3.2.1, 4.2.4 and the discussion.
  <https://arxiv.org/abs/2401.10873> · Code: <https://github.com/ZiweiGu/GP-TSM>
- *Implication:* One dim level, at about Lc 45–55 on a dark background, is in line with the tested design. Going
  much dimmer (Lc 25–40) is where the complaints began. More than two or three levels of gray are hard to tell
  apart, so `skip` should stay a single level.

**R2.2.3 Dimming can feel chaotic when it covers too much or breaks phrases.**

- *Claim:* (a) In a dictation interface, a simplified two-level GP-TSM was compared with bold keywords from an
  extraction algorithm (RAKE). The bolded words drew more fixations than the GP-TSM-emphasized words (fixation
  count +57%, total time +60%). Nine of 20 participants said the GP-TSM highlighting was too extensive or lacked
  logical coherence. Some found it chaotic. (b) In the formative work for Scim, lowlighting unimportant text
  "tended to distract readers, requiring additional effort to read lowlighted content". Underlines were too subtle.
  Light background highlights with low contrast between colors were chosen to avoid "pop-out".
- *Strength:* (a) Experiment with eye tracking, N = 20 (CHI 2026). The text was spoken and
  grammatically rough, which the authors name as a reason GP-TSM did worse. (b) Informal pilots, reported as design
  rationale (IUI 2023).
- *Sources:* "Desirable unfamiliarity: Insights from eye movements on engagement and readability of dictation
  interfaces" (2026). CHI '26. <https://doi.org/10.1145/3772318.3791209> · <https://arxiv.org/abs/2503.08539> ·
  Fok et al. (2023). Scim: Intelligent skimming support for scientific papers. IUI '23, design goal D4.
  <https://doi.org/10.1145/3581641.3584034>
- *Implication:* Dimming is not a free win. It works on well-formed prose when it follows grammatical units and
  covers a clear minority of the text. `skip` should cover whole sentences or clauses, never fragments, and stay
  rare in short replies.

### R2.3 How people read LLM answers

**R2.3.1 Users scan chatbot answers, and long answers overwhelm them.**

- *Claim:* In NN/g usability studies of AI chatbots and Google's AI Mode, users treated chatbots like a search box
  and wanted answers they could scan. Long, dense answers caused overload and sometimes made people give up.
  Streaming a long answer made this worse. Recommendations: inverted pyramid (answer first), lists, bold, headers
  and white space when an answer has to be long.
- *Strength:* Qualitative usability studies by a practitioner group, not peer-reviewed (2024–2025).
- *Sources:* NN/g, "Less chat, more answer: site AI chatbots need to get to the point":
  <https://www.nngroup.com/articles/less-chat-more-answer/> · "Product-specific GenAI needs to write for the web":
  <https://www.nngroup.com/articles/genai-write-for-the-web/> · "Google AI Mode: powerful search, poor usability":
  <https://www.nngroup.com/articles/google-ai-mode/>
- *Implication:* This agrees with 7.1, 7.2 and 8.2. We found no controlled study that tests answer-first order or
  bold in LLM answers against comprehension. The answer-first rule rests on skimming research (7.2) and practice.

**R2.3.2 People prefer formatted answers whether or not they are better.**

- *Claim:* Human annotators, GPT-4 and reward models all prefer answers with lists, bold text, links and emojis,
  apart from their content. GPT-4's bias is stronger than the humans'. A small share of biased training data
  (0.7%) raised a reward model's preference for lists from 51% to 77.5%.
- *Strength:* Analysis of preference data and training experiments (ACL 2025).
- *Source:* Zhang, Xiong, Chen, Zhou, Huang & Zhang (2025). From lists to emojis: How format bias affects model
  alignment. ACL 2025. <https://aclanthology.org/2025.acl-long.1308/>
- *Implication:* Liking the colored replies is not evidence that they help. Any evaluation of the mod should use
  a task (find the answer, spot the risk, catch the planted error), not a preference rating. It also explains why
  models over-format (8.3).

**R2.3.3 Eye tracking on LLM answers: data exists, but nothing on formatting yet.**

- *Claim:* A public eye-tracking corpus (24 participants reading OASST1 answers) shows different reading patterns
  for preferred and non-preferred answers. It does not vary formatting.
- *Strength:* Dataset paper (ETRA 2025).
- *Source:* Lopez-Cardona, Idesis, Barreda-Ángeles, Abadal & Arapakis (2025). OASST-ETC dataset: Alignment
  signals from eye-tracking analysis of LLM responses. <https://arxiv.org/abs/2503.10927>
- *Implication:* There is still no direct evidence on how people read *colored* or *bolded* LLM answers. Our own
  measurement (`src/measure.ts`, live tests) remains the main source for this mod.

### R2.4 Colors for categories and entities in running text

**R2.4.1 Faceted highlights: about one per paragraph, four colors, later three.**

- *Claim:* Scim highlights sentences in scientific papers in four colors (objective, novelty, method, result),
  with a legend. Its rule of thumb was about one highlight per paragraph, spread across the paper, with density
  adjustable by the reader. In the lab, people found information faster (94.3 s vs 117.7 s, p < .05). Accuracy
  did not differ (0.80 vs 0.76). A highlight in the wrong category (results labeled as method) clashed with
  readers' expectations and lowered their trust. The production version on about 521,000 papers uses three
  facets.
- *Strength:* Lab experiment, N = 19; diary study, N = 12 (IUI 2023). Journal extension with the deployment
  (*ACM TiiS* 2024).
- *Sources:* Fok et al. (2023). Scim. IUI '23. <https://doi.org/10.1145/3581641.3584034> · Fok et al. (2024).
  Accelerating scientific paper skimming with augmented intelligence through customizable faceted highlights.
  *ACM TiiS*. <https://doi.org/10.1145/3665648>
- *Implication:* A deployed system settled on three or four categories plus a legend, at about one mark per
  paragraph. That is close to our `normal` level. Speed improved, accuracy did not. A mark in the wrong role
  (say, `example` on a rule) costs trust, as in R2.1.

**R2.4.2 Which color combinations help finding: mixed warm and cool, with yellow.**

- *Claim:* LLM-labeled paper abstracts were fully color-coded by sentence role (background, purpose, method,
  finding, other: five labels). The study compared 10 schemes built from red, yellow, green and blue at equal
  contrast (about 5.55:1). Schemes that mix warm and cool hues gave better performance than analogous ones.
  Two-hue schemes were faster than one-hue schemes. Schemes with yellow were faster and preferred, schemes with
  red slower and least liked. Accuracy was high in all of them (about 97%).
- *Strength:* Experiment, N = 32, within-subjects, 8-second search tasks (IEEE VIS 2024 short paper).
- *Source:* Ng, He & Huang (2024). What color scheme is more effective in assisting readers to locate information
  in a color-coded article? IEEE VIS 2024. <https://arxiv.org/abs/2408.06494>
- *Implication:* With five categories in full coding, readers found the target quickly when neighboring colors
  differed in temperature. For slots `a`–`d`, assign colors so that consecutive slots alternate warm and cool.
  The result on red fits our use of red for risk only.

**R2.4.3 Consistent entity colors are what readers ask for. How many they can use is untested.**

- *Claim:* (a) In interviews about word-scale visualizations, 8 of 12 participants found highlighted entities
  and numbers helpful. Two asked for consistent colors: new colors for already-seen entities confused them.
  (b) Authors of math explanations use color more than any other augmentation, mostly to link a symbol in a
  formula with the same thing in prose, code or diagrams.
- *Strength:* (a) Preprint, qualitative. (b) Qualitative interview and corpus study, N = 12 authors (CHI 2022,
  best paper). It covers what authors do, not what readers gain.
- *Sources:* GistVis: Automatic generation of word-scale visualizations from data-rich documents (2025).
  <https://arxiv.org/abs/2502.03784> · Head, Xie & Hearst (2022). Math augmentation: How authors enhance the
  readability of formulas using novel visual design practices. CHI '22. <https://doi.org/10.1145/3491102.3501932>
- *Implication:* Slots that keep one color for every mention of a compared thing match what both readers and
  expert authors do. We found **no study that measures how many color categories readers can use at once in
  running text.** The tested numbers are one or two for uncertainty (R2.1.4), three or four for skimming facets
  (R2.4.1), and five for full sentence coding in a search task (R2.4.2). The NASA limit of about six (2.1) is for
  displays, not prose.

### R2.5 Developer tools and terminals

**R2.5.1 Developers do not review agent output closely.**

- *Claim:* Over 100 developers worked for about five hours with coding agents that had secretly been told to
  sabotage the task. Without a monitor, 83 of 88 (94%) did not notice. With a monitor that raised a correct
  alert, the sabotage still succeeded in 9 of 16 sessions. Participants named minimal review, a plausible cover
  story and overtrust in the agent.
- *Strength:* Preprint, accepted at NeurIPS 2026; only the abstract was checked.
- *Source:* Ye, Zou, Yu & Shi (2026). Coding with the enemy: Can human developers detect AI agent sabotage?
  <https://arxiv.org/abs/2606.05647>
- *Implication:* Even explicit alerts get overlooked. `risk` must stay rare enough to keep its force, appear early,
  and carry a word cue. A risk that is only colored, or that comes after a long reply, will be missed.

**R2.5.2 Terminal color: requests, not experiments.**

- *Claim:* (a) An analysis of issue reports about AI developer tools found requests for theme-aware colors that
  respect the terminal palette, and complaints that prompt, answer, tool output and status lines look alike.
  (b) In an eye-tracking poster, monospaced fonts caused more but shorter fixations, with total reading time
  unchanged (N = 32, sentence reading).
- *Strength:* (a) Preprint, analysis of issue reports (2026). (b) Conference poster (ECEM 2019), not
  peer-reviewed as a paper.
- *Sources:* Characterizing visual accessibility issues in AI developer tools: An empirical study (2026).
  <https://arxiv.org/abs/2608.05116> · Jarosch, Schlesewsky, Füssel & Kretzschmar (2019). Font matters: efficient
  adaptation to monospaced vs. proportional fonts. ECEM 2019 poster. <https://zenodo.org/records/18912320>
- *Implication:* Nothing here changes the first round's terminal advice. Monospace does not seem to slow reading
  much. The issue reports support a fixed palette with good contrast that stays apart from the tool's other
  styles, as with blue against inline code.

### R2.6 What this round did not find

- No study of model-chosen color *roles* (beyond confidence) in chat or terminal replies.
- No controlled study of answer-first order, or of bold in LLM answers, against comprehension.
- No measured optimum for dimming strength. The only anchors are GP-TSM's design (one legible gray, problems at
  the faintest levels) and Scim's pilots (lowlighting distracts).
- No measurement of how many color categories readers can track in running text.
- Most uncertainty studies use generation probabilities, which are poorly calibrated. Our `guess` is chosen by
  the model in words, which is closer to verbal hedges (R2.1.8) than to token highlighting. That makes the
  verbal-hedge findings the better guide.

### R2.7 Design implications from round 2

Ranked by expected value. "Well supported" means several studies agree. "Speculative" means one weak study or an
extrapolation.

1. **`answer` only on what the model has grounds for** (vocabulary). If the key point is a guess, tag it
   `guess` and say so, or leave it uncolored. Never put yellow on an unchecked claim. *Why:* emphasis makes wrong
   answers look checked (R2.1.1, R2.1.2, first round 1.6). Models are often overconfident (R2.1.8).
   Well supported.
2. **Flag the specific doubtful claim, with words** (vocabulary, `guess` / `caveat` / `question` / `opinion`).
   One claim or step per span, with a first-person hedge inside or next to it ("I haven't run this"), not a
   scatter of single words. *Why:* flagging specific low-confidence items more than doubled accuracy (R2.1.4).
   First-person hedges work without color (R2.1.8). Scattered or word-level marks lower trust overall or raise
   agreement (R2.1.5, R2.1.6). Well supported for flagging claims. Speculative on the exact granularity.
3. **State what was not checked or left out** (vocabulary). Highlights cannot mark omissions, and unmarked text
   gets less scrutiny (R2.1.3). When the reply skips a case, a file or a test, say so in one line ("Not checked:
   ..."), tagged `guess` or `caveat`. Well supported for the problem. The remedy is speculative.
4. **`verified` only with evidence from this session** (vocabulary, coding scheme). Use it when a command ran, a
   test passed or a file was read, and name what it was ("tests pass"). *Why:* confidence marks shift trust in
   the whole reply (R2.1.7). Green-plus-red did slightly better than red alone (R2.1.4, 58% vs 53%, difference
   not tested). Well supported in principle, speculative in detail.
5. **Keep `skip` one level, at about Lc 45–55, never dimmer than about Lc 40** (renderer). The current
   `#ABABAB` (Lc 55 on `#1E1E1E`) is right, and no further dim levels should be added. *Why:* GP-TSM's tested
   design kept text legible, had complaints at its faintest levels, and its levels were hard to tell apart
   (R2.2.2). Lowlighting distracted in Scim's pilots (R2.2.3). Moderately supported.
6. **`skip` covers whole sentences or clauses, and never a risk, precondition or the only statement of a
   caveat** (vocabulary). It stays a minority of the reply: at `rich`, still well under half of the words.
   *Why:* readers really do skip dimmed text (R2.2.1). Grammar-preserving dimming beat dimming that breaks
   phrases (first round 7.4). Too much dimming felt chaotic (R2.2.3). Well supported.
7. **Evaluate with tasks, not preference** (method). Plant an error or a risk in a reply and measure if and how
   fast the reader finds it, with and without color. *Why:* people prefer formatting regardless of content
   (R2.3.2). Preferred designs are not always the ones that catch errors (R2.1.7). Well supported.
8. **Keep color from lengthening replies** (vocabulary). The tag set must not invite extra sentences to have
   something to color. *Why:* longer explanations raise confidence without raising accuracy (R2.1.8). Users scan,
   and long answers overload them (R2.3.1). Well supported.
9. **Fewer colors per reply than `rich` allows** (density levels). Tested systems used one or two colors for
   uncertainty and three to five for facets (R2.1.4, R2.4.1, R2.4.2). `normal` at up to 5 colors is at the edge
   of what was tested. `rich` at up to 7 is beyond it, and should be presented as a user preference, not as
   evidence-backed. About one mark per paragraph (Scim) supports `normal`. Speculative (no direct test of the
   number of categories).
10. **Alternate warm and cool hues across slots** (renderer, slot order). Assign the free colors so that `a` and
    `b` differ in temperature (for example teal, orange, then blue, green, purple), and keep red out of slots.
    *Why:* mixed-temperature schemes beat analogous ones for finding coded text (R2.4.2). Speculative (one short
    paper, sentence roles rather than entities).
11. **Keep the role legend, and give the role's meaning, not just its name** (renderer). Bo et al. reminded
    users of the colors' meaning on every page. GP-TSM users asked why text was gray. Scim used a legend
    (R2.1.5, R2.2.2, R2.4.1). The current one dim line under the reply fits. Moderately supported.
12. **`risk` early, rare and worded** (vocabulary). Developers overlook even correct alerts from monitors
    (R2.5.1). A risk only in color, or at the end, will be missed. This confirms the first round's rules.
    Speculative in how it transfers (sabotage is not a highlighted risk), but in line with everything else.
