import { readFile, writeFile } from 'node:fs/promises';
import { bilingual, LANGUAGES } from './bilingual.ts';

const VARIANTS = ['style', 'style-dark', 'style-road', 'style-road-dark'];

/** Writes the variants of `dir` in each language, next to the originals: `style.fr.json` for `style.json`. */
export async function writeLanguages(dir: string): Promise<void> {
	for (const variant of VARIANTS) {
		const style = JSON.parse(await readFile(`${dir}/${variant}.json`, 'utf8'));
		for (const language of LANGUAGES) {
			await writeFile(`${dir}/${variant}.${language}.json`, JSON.stringify(bilingual(style, language)));
		}
	}
}

if (import.meta.main) {
	const dir = process.argv[2];
	if (!dir) throw new Error('Usage: tsx build/languages.ts <directory of the styles>');
	await writeLanguages(dir);
	console.log(`Wrote the styles in ${LANGUAGES.length} languages to ${dir}/`);
}
