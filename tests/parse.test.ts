import { describe, expect, test } from 'claude-code/testing'

import { codeSpanAt, parse, parseInline, stripInlineTags } from '../src/parse'

describe('parse', () => {
  test('text without tags stays one markdown block', async () => {
    const text = '# Title\n\nSome **bold** text.\n\n- a\n- b'
    expect(parse(text)).toEqual([{ kind: 'markdown', text }])
  })

  test('a paragraph with an inline tag is split out', async () => {
    const blocks = parse('Intro.\n\nThe fix is {yellow|restart it}.\n\nOutro.')
    expect(blocks.map(b => b.kind)).toEqual(['markdown', 'paragraph', 'markdown'])
  })

  test('an unknown color name is not a tag', async () => {
    expect(parse('A {foo|bar} and {a|b}.')).toEqual([{ kind: 'markdown', text: 'A {foo|bar} and {a|b}.' }])
  })

  test('tags in fences and inline code are left alone', async () => {
    const text = '```\n{red|x}\n::: red\n```\n\nUse `{red|x}` literally.'
    expect(parse(text)).toEqual([{ kind: 'markdown', text }])
  })

  test('a section holds its parsed content', async () => {
    const blocks = parse('::: red\nDanger {yellow|here}.\n:::\n\nAfter.')
    expect(blocks).toEqual([
      {
        kind: 'section',
        color: 'red',
        blocks: [{ kind: 'paragraph', lines: [{ prefix: '', isHeading: false, spans: [
          { text: 'Danger ' },
          { color: 'yellow', text: 'here' },
          { text: '.' },
        ] }] }],
      },
      { kind: 'markdown', text: 'After.' },
    ])
  })

  test('an unclosed section runs to the end (streaming)', async () => {
    const blocks = parse('::: teal\nstill coming')
    expect(blocks).toEqual([{ kind: 'section', color: 'teal', blocks: [{ kind: 'markdown', text: 'still coming' }] }])
  })

  test('list items keep their marker', async () => {
    const blocks = parse('- one {green|done}\n- two')
    expect(blocks[0]).toEqual({
      kind: 'paragraph',
      lines: [
        { prefix: '- ', isHeading: false, spans: [{ text: 'one ' }, { color: 'green', text: 'done' }] },
        { prefix: '- ', isHeading: false, spans: [{ text: 'two' }] },
      ],
    })
  })
})

describe('tables', () => {
  const TABLE = '| Lib | Speed |\n| --- | --- |\n| {teal|Redis} | fast |'

  test('a table keeps its tags removed and stays markdown', async () => {
    expect(parse(`Compare {yellow|these}:\n${TABLE}`)).toEqual([
      { kind: 'paragraph', lines: [{ prefix: '', isHeading: false, spans: [{ text: 'Compare ' }, { color: 'yellow', text: 'these' }, { text: ':' }] }] },
      { kind: 'markdown', text: '| Lib | Speed |\n| --- | --- |\n| Redis | fast |' },
    ])
  })

  test('for measuring, table rows keep their tags', async () => {
    expect(parse(TABLE, { keepTableTags: true })[0]!.kind).toBe('paragraph')
  })
})

describe('parseInline', () => {
  test('markdown inside a tag keeps the color', async () => {
    expect(parseInline('{red|**do not** run `rm`}')).toEqual([
      { color: 'red', bold: true, text: 'do not' },
      { color: 'red', text: ' run ' },
      { color: 'red', code: true, text: 'rm' },
    ])
  })

  test('snake_case is not italic', async () => {
    expect(parseInline('my_var_name')).toEqual([{ text: 'my_var_name' }])
  })

  test('links keep their address', async () => {
    expect(parseInline('see [docs](https://x.y)')).toEqual([
      { text: 'see ' },
      { href: 'https://x.y', text: 'docs' },
    ])
  })

  test('an unclosed tag stays literal', async () => {
    expect(parseInline('{blue|half')).toEqual([{ text: '{blue|half' }])
  })
})

describe('code spans with several backticks', () => {
  test('a double-backtick span holds a single backtick', async () => {
    expect(parseInline('``a`b``')).toEqual([{ code: true, text: 'a`b' }])
  })

  test('one space on each side is stripped, so a span can show a fence', async () => {
    expect(parseInline('Open with ```` ```shell ```` here.')).toEqual([
      { text: 'Open with ' },
      { code: true, text: '```shell' },
      { text: ' here.' },
    ])
    expect(codeSpanAt('`` ` ``', 0)).toEqual({ end: 7, content: '`' })
    expect(codeSpanAt('`  `', 0)).toEqual({ end: 4, content: '  ' })
  })

  test('a run closes only at a run of the same length', async () => {
    expect(parseInline('``a```b``')).toEqual([{ code: true, text: 'a```b' }])
  })

  test('an unmatched run is literal text, and tags after it still work', async () => {
    expect(parseInline('``` {red|x}')).toEqual([{ text: '``` ' }, { color: 'red', text: 'x' }])
    expect(parseInline('```x`` {red|y}')).toEqual([{ text: '```x`` ' }, { color: 'red', text: 'y' }])
  })

  test('a tag right after a multi-backtick span is drawn', async () => {
    const line = 'Use ```` ``` ```` to {answer|close} it.'
    expect(parse(line, { resolve: name => (name === 'answer' ? 'yellow' : undefined) })).toEqual([
      { kind: 'paragraph', lines: [{ prefix: '', isHeading: false, spans: [
        { text: 'Use ' },
        { code: true, text: '```' },
        { text: ' to ' },
        { color: 'yellow', text: 'close' },
        { text: ' it.' },
      ] }] },
    ])
    expect(stripInlineTags('Use ```` ``` ```` to {red|close} it.')).toBe('Use ```` ``` ```` to close it.')
  })

  test('tags inside a multi-backtick span stay literal', async () => {
    const text = 'Write ``{red|x}`` with ` inside.'
    expect(parse(text)).toEqual([{ kind: 'markdown', text }])
    expect(stripInlineTags('``a`{red|x}`` {red|y}')).toBe('``a`{red|x}`` y')
  })

  test('a closing brace inside a span does not close the tag', async () => {
    expect(parseInline('{red|see ``a}`b``}')).toEqual([
      { color: 'red', text: 'see ' },
      { color: 'red', code: true, text: 'a}`b' },
    ])
  })
})
