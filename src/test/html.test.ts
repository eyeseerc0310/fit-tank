import { describe, expect, it } from 'vitest';
import { html, raw } from '../lib/html';

describe('html', () => {
  it('escapes interpolated text', () => {
    expect(html`<b>${'<script>"x"</script>'}</b>`.s).toBe('<b>&lt;script&gt;&quot;x&quot;&lt;/script&gt;</b>');
  });
  it('keeps nested templates and raw values', () => {
    expect(html`<ul>${['a', 'b'].map(x => html`<li>${x}</li>`)}</ul>${raw('<hr>')}`.s).toBe('<ul><li>a</li><li>b</li></ul><hr>');
  });
  it('drops null, undefined and booleans', () => {
    expect(html`${null}${undefined}${false}${true}${0}`.s).toBe('0');
  });
});
