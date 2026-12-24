/**
 * `handwork://new?prompt=…&project=…` opens Handwork with a message ready to review.
 * A link can only fill in the composer: it never sends, and it can only name a project
 * the person already added.
 */
export function promptLink(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  if (url.protocol !== 'handwork:' || (url.hostname || url.pathname.replace(/^\/+/, '')) !== 'new') return null;
  const text = (url.searchParams.get('prompt') ?? '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').slice(0, 20000);
  const project = url.searchParams.get('project') ?? '';
  return { text, project: project.length <= 4096 && !/[\x00-\x1f]/.test(project) ? project : '' };
}
