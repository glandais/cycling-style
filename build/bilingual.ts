type Expression = unknown[];

/**
 * Languages published as ready-made styles. `bilingual()` accepts any other language of the tiles.
 * @internal
 */
export const LANGUAGES = ['en', 'fr', 'de', 'es', 'it', 'nl', 'pt', 'pl'];

/** Style metadata key holding the language given to `bilingual()`. */
const LANGUAGE_KEY = 'cycling-style:language';

const NAME = ['to-string', ['get', 'name']];

/** Characters that say nothing about the script of a name, such as those before the letters of "1-я улица" or "«Динамо»". */
const NEUTRAL = ' \u00a00123456789０１２３４５６７８９!"#&\'()*+,-./:;[]_`´°·¡¿«»‹›‘’‚“”„′″ʹʻʼʾʿ‐‑–—…•№「」『』（）【】〈〉《》';

/** How many leading neutral characters are skipped. Expressions have no loops: each one makes the style larger. */
const MAX_NEUTRAL = 8;

/** The local name from its first character that is not neutral. */
const LETTERS = [
	'slice',
	NAME,
	[
		'case',
		...Array.from({ length: MAX_NEUTRAL }, (_, i) => [['!', ['in', ['slice', NAME, i, i + 1], ['var', 'neutral']]], i]).flat(),
		MAX_NEUTRAL,
	],
];

/** Whether the first letter of the local name is Latin: those ranges end at U+024F and U+1EFF. */
const IS_LATIN = [
	'let',
	'neutral',
	NEUTRAL,
	[
		'let',
		'letters',
		LETTERS,
		['any', ['<', ['var', 'letters'], 'ɐ'], ['all', ['>=', ['var', 'letters'], 'Ḁ'], ['<', ['var', 'letters'], 'ἀ']]],
	],
];

/** Whether a character is a letter with a case. Scripts without case often have no spaces, so they always end a word. */
const isCased = (character: Expression): Expression => ['!=', ['upcase', character], ['downcase', character]];

/** Whether the translation found at `index` in the local name is not a part of a longer word. */
const isWholeAt = (index: Expression): Expression => [
	'let',
	'start',
	index,
	[
		'let',
		'end',
		['+', ['var', 'start'], ['length', ['var', 'translation']]],
		[
			'all',
			['>=', ['var', 'start'], 0],
			['!', isCased(['slice', NAME, ['-', ['var', 'start'], 1], ['var', 'start']])],
			['!', isCased(['slice', NAME, ['var', 'end'], ['+', ['var', 'end'], 1]])],
		],
	],
];

const FIRST_INDEX = ['index-of', ['var', 'translation'], NAME];
const SECOND_INDEX = ['index-of', ['var', 'translation'], NAME, ['+', FIRST_INDEX, 1]];

/**
 * Whether the local name already shows the translation, as "Bruxelles - Brussel" does, but not "Milano"
 * for "Milan". The second occurrence matters for names such as "Terlano - Terlan".
 */
const IS_SHOWN = ['all', ['in', ['var', 'translation'], NAME], ['any', isWholeAt(FIRST_INDEX), isWholeAt(SECOND_INDEX)]];

/**
 * The name to show next to the local one, or '' if there is nothing to add. It is the name in
 * `language` or, when the local name is not in Latin script, the English or Serbian Latin one.
 */
function translation(language?: string): Expression {
	const own = ['to-string', ['get', `name_${language}`]];
	return [
		'let',
		'translation',
		[
			'case',
			['==', NAME, ''],
			'',
			...(language ? [['!=', own, ''], own] : []),
			IS_LATIN,
			'',
			['to-string', ['coalesce', ['get', 'name_en'], ['get', 'name_sr-Latn']]],
		],
		['case', ['==', ['var', 'translation'], ''], '', IS_SHOWN, '', ['var', 'translation']],
	];
}

/**
 * Arguments of a `format` expression: the local name, then its smaller translation if there is one.
 * @internal
 */
export function nameSections(separator = '\n'): Expression {
	const second = ['case', ['==', ['var', 'second'], ''], '', ['concat', separator, ['var', 'second']]];
	return [NAME, {}, ['let', 'second', translation(), second], { 'font-scale': 0.8 }];
}

/**
 * Adds translations to the layers that only show the local name.
 * @internal
 */
export function translateLabels<L extends { layout?: object }>(layers: L[]): L[] {
	return layers.map((layer) => {
		const layout = layer.layout as Record<string, unknown> | undefined;
		if (JSON.stringify(layout?.['text-field']) !== '["get","name"]') return layer;
		// Text that follows a line cannot be broken into two lines.
		const alongLine = (layout!['symbol-placement'] ?? 'point') !== 'point';
		return { ...layer, layout: { ...layout, 'text-field': ['format', ...nameSections(alongLine ? '  ' : '\n')] } };
	});
}

/**
 * Returns a copy of a cycling style whose labels show the local name with its translation into
 * `language`, a code of the tiles such as `fr` or `zh-Hans`. Without a translation, names that are
 * not in Latin script keep their English one. Omit `language` to get back to the published labels.
 */
export function bilingual<S extends { layers: unknown[]; metadata?: unknown }>(style: S, language?: string): S {
	const metadata = { ...(style.metadata as Record<string, unknown> | undefined) };
	const from = JSON.stringify(translation(metadata[LANGUAGE_KEY] as string | undefined));
	const to = JSON.stringify(translation(language));
	if (language) metadata[LANGUAGE_KEY] = language;
	else delete metadata[LANGUAGE_KEY];
	return { ...style, metadata, layers: JSON.parse(JSON.stringify(style.layers).split(from).join(to)) };
}
