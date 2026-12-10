// Node built-ins are not in the mobile tsconfig; the test runs under Jest on Node.
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require('fs');
const { join, relative } = require('path');

// Components and screens take every colour from useTheme(), so dark mode and light mode stay in step.
// A hard-coded hex value would stay the same in both modes (and can fail contrast in one of them).
const SRC = join(__dirname, '..', 'src');
const ROOTS = ['components', 'screens'].map((d: string) => join(SRC, d));
const HEX = /['"`]#[0-9A-Fa-f]{3,8}['"`]/;

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name: string) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return name.endsWith('.tsx') ? [path] : [];
  });
}

test('components and screens use theme tokens, not hex colours', () => {
  const offenders = ROOTS.flatMap(tsxFiles).filter((file: string) => readFileSync(file, 'utf8').split('\n').some((line: string) => HEX.test(line)));
  expect(offenders.map((f: string) => relative(SRC, f))).toEqual([]);
});
