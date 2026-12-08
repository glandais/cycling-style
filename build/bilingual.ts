type Expression = unknown[];

/**
 * Languages published as ready-made styles. `bilingual()` accepts any other language of the tiles.
 * @internal
 */
export const LANGUAGES = ['en', 'fr', 'de', 'es', 'it', 'nl', 'pt', 'pl'];

/** Style metadata key holding the language given to `bilingual()`. */
const LANGUAGE_KEY = 'cycling-style:language';

const NAME = ['to-string', ['get', 'name']];

/** Whether the local name starts with a Latin letter (or a digit): those ranges end at U+024F and U+1EFF. */
const IS_LATIN = ['any', ['<', NAME, 'ɐ'], ['all', ['>=', NAME, 'Ḁ'], ['<', NAME, 'ἀ']]];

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
		// Many local names are already bilingual, such as "Bruxelles - Brussel".
		['case', ['in', ['var', 'translation'], NAME], '', ['var', 'translation']],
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
