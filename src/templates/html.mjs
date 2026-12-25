/** Text and code output stay escaped even when data contains punctuation. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
export const esc = escapeHtml;

/** Keep escaped paragraph text; balanced strong tags are legacy input only. */
export function trustedText(text) {
  if (typeof text !== 'string' || text.includes('<') && !/<\/?strong>/.test(text)) throw new TypeError('Unsupported summary markup');
  const stack = [];
  const result = text.replace(/&/g, '&amp;').replace(/<\/?([a-z]+)>/g, (all, tag) => {
    if (tag !== 'strong') return escapeHtml(all);
    if (all[1] === '/') { if (stack.pop() !== tag) throw new Error(`Unbalanced summary markup: ${text}`); return all; }
    stack.push(tag); return all;
  });
  if (stack.length) throw new Error(`Unbalanced summary markup: ${text}`);
  return result;
}

export function inlineJSON(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
