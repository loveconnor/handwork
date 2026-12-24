const TAGS = 'a|abbr|b|blockquote|br|center|code|dd|del|details|div|dl|dt|em|font|h[1-6]|hr|i|img|ins|kbd|li|ol|p|picture|pre|s|samp|small|source|span|strike|strong|sub|summary|sup|table|tbody|td|th|thead|tr|tt|u|ul|var|video';
const ANY = new RegExp(`</?(?:${TAGS})(?:\\s[^<>]*)?/?>`, 'gi');
const bare = (text: string) => text.replace(ANY, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/**
 * GitHub allows HTML in its Markdown, and bots lean on it. This keeps what the tags say as Markdown
 * and drops the rest, so nothing is ever rendered as HTML. Code is left exactly as written.
 */
export function githubMarkdown(source: string): string {
  const parts = source.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?(?:-->|$)/g, '').split(/(^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\2[^\n]*$|$(?![\s\S])))/m);
  let result = '';
  // The split gives prose, a whole code fence, and the fence's own marks, in turn.
  for (let index = 0; index < parts.length; index += 3) {
    result += parts[index].split(/(`+[^`\n]+`+)/).map((piece, at) => at % 2 ? piece : piece
      .replace(/<(summary|h[1-6])(?:\s[^<>]*)?>([\s\S]*?)<\/\1>/gi, (_match, _tag, text) => bare(text) ? `\n\n**${bare(text)}**\n\n` : '')
      .replace(/<a\s[^<>]*?href="(https?:[^"<>\s]+)"[^<>]*>([\s\S]*?)<\/a>/gi, (_match, url, text) => bare(text) ? `[${bare(text)}](${url})` : '')
      .replace(/<(strong|b)(?:\s[^<>]*)?>([^<>]+)<\/\1>/gi, '**$2**').replace(/<(em|i)(?:\s[^<>]*)?>([^<>]+)<\/\1>/gi, '*$2*')
      .replace(/<(code|kbd|samp|tt)(?:\s[^<>]*)?>([^<>`]+)<\/\1>/gi, '`$2`')
      .replace(/<li(?:\s[^<>]*)?>/gi, '\n- ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:p|div|dl|dd|dt|details|blockquote|tr|table|ul|ol|center)(?:\s[^<>]*)?>/gi, '\n\n')
      .replace(ANY, '')).join('');
    result += parts[index + 1] ?? '';
  }
  return result.replace(/^[ \t]+$/gm, '').replace(/^- *\n+(?=\S)/gm, '- ').replace(/\n{3,}/g, '\n\n').trim();
}
