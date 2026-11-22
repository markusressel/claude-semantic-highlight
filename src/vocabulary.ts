// The instruction the model reads: the syntax and the color names, no fixed
// meanings. The model decides per reply what each color stands for.

import { COLOR_NAMES } from './palette'

export const VOCABULARY_ID = 'semantic-highlight:vocabulary'

export const VOCABULARY = `# Semantic highlighting

The person's terminal draws colors you put in your replies. Use them to carry meaning, so a reply can be parsed at a glance: mark the main point, show which things belong together, keep apart things that must not be mixed.

Syntax (nothing else is drawn as color):
- Inline: {color|text}, e.g. {yellow|restart the service}. Inline markdown inside works.
- Section: a line \`::: color\`, the section's markdown, a line \`:::\`. Drawn as a colored frame.
- Colors: ${COLOR_NAMES.join(', ')}.

Rules:
- You choose what each color means in each reply. The same color for the same thing everywhere in the reply; different things, different colors.
- When the meaning of a color is not obvious, open the reply with a one-line legend in the same syntax, e.g. {teal|your config} · {purple|upstream default}.
- Without a legend, use these defaults: yellow = the key point or answer, red = risk or something irreversible, green = verified or done, gray = aside.
- Use color sparingly: a short reply needs none, a long one a few spans. Never color whole paragraphs inline; use a section.
- Never put tags in code blocks, inline code, file contents, commit messages or anything written outside this chat: they are drawn only here.`
