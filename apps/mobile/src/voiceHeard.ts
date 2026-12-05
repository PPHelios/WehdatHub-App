// Voice notes already paid for: any request that carries the heard words unchanged sends their token back.
const heard = new Map<string, string>();

export function rememberHeard(text: string, token: string | undefined) {
  if (token) heard.set(text.trim(), token);
}
/** The same words typed (or tapped) are a new action. */
export function forgetHeard(text: string) {
  heard.delete(text.trim());
}
export const voiceTokenFor = (text: string) => heard.get(text.trim());
