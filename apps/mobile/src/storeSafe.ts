/** A website page opened from the app carries app=1, so the server leaves out everything about prices (store payment rules). */
export function storeSafeUrl(url: string): string {
  const [before, ...hash] = url.split('#');
  if (/[?&]app=1(&|$)/.test(before)) return url;
  const marked = `${before}${before.includes('?') ? '&' : '?'}app=1`;
  return hash.length ? `${marked}#${hash.join('#')}` : marked;
}
