/**
 * Egyptian Arabic counting, the same rule as the server's domain/arabicCount.js: 1 «ساعة», 2 «ساعتين», 3-10 «3 ساعات»,
 * 0 and 11+ «11 ساعة» (`many`, defaults to `one`). `digits` writes the number (Arabic digits where the caller uses them).
 */
export function arCount(n: number, one: string, two: string, few: string, many: string = one, digits: (n: number) => string = String): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${digits(n)} ${n >= 3 && n <= 10 ? few : many}`;
}
