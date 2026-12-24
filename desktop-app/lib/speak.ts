/** A reply as words to say: no code, links as their text, and no Markdown marks. */
export function spokenText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?(?:```|$)/g, '\n(Code.)\n')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*\|?[\s:|-]+\|\s*$/gm, '')
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/[*_~`|]+/g, ' ')
    .replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
}

let owner = 0;
/** Reads text with the system's voice, on this computer. Starting another stops this one. */
export function speak(text: string, onEnd: () => void): () => void {
  const synth = window.speechSynthesis, id = ++owner;
  synth.cancel();
  // Long utterances can stall, so it is read a few sentences at a time.
  const parts = spokenText(text).match(/[^\n.!?]{1,220}(?:[.!?]+|\n|$)|[^\n]{1,220}/g)?.map(part => part.trim()).filter(Boolean) ?? [];
  let ended = false;
  const end = () => { if (!ended) { ended = true; onEnd(); } };
  const next = () => {
    if (ended || id !== owner) { end(); return; }
    const part = parts.shift();
    if (!part) { end(); return; }
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.onend = next; utterance.onerror = end;
    synth.speak(utterance);
  };
  next();
  return () => { if (id === owner) synth.cancel(); end(); };
}
