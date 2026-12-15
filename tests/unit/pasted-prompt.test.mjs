import { describe, expect, it } from 'vitest';
import { parsePastedPrompt } from '../../src/model';

describe('pasted prompt variables', () => {
  it('recognizes braces, double braces and brackets, sharing repeated names', () => {
    expect(parsePastedPrompt('Write { format } about [tema] for {{audiencia}}. Again {tema}.')).toEqual({
      body: 'Write {{format}} about {{tema}} for {{audiencia}}. Again {{tema}}.',
      variables: ['format', 'tema', 'audiencia'].map(name => ({ name, value: '' }))
    });
  });

  it('leaves escaped, nested, empty and incomplete braces as text', () => {
    const text = String.raw`\{escaped} {outer {inner}} {} {unfinished`;
    expect(parsePastedPrompt(text)).toEqual({ body: text, variables: [] });
  });
});
