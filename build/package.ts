import { execFileSync } from 'node:child_process';
import { cp, rm } from 'node:fs/promises';
import { writeLanguages } from './languages.ts';
import { writeStyles } from './style.ts';

/**
 * Builds the npm package into dist/: the four styles, their translations, the sprites and `bilingual.js`. The styles point at the
 * sprite published on GitHub Pages; the copy in the package is there for self-hosting.
 */
const spriteUrl = process.env.SPRITE_URL ?? 'https://glandais.github.io/cycling-style/sprites/cyclo';

await rm('dist', { recursive: true, force: true });
await writeStyles('dist', spriteUrl);
await writeLanguages('dist');
await cp('public/sprites', 'dist/sprites', { recursive: true });
execFileSync('npx', ['tsc', '-p', 'tsconfig.package.json'], { stdio: 'inherit' });
console.log(`Wrote the package to dist/ with sprite ${spriteUrl}`);
