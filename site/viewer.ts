import { inlineSources, osm } from '@versatiles/style';
import { Map as MapLibreMap, NavigationControl, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { bilingual, LANGUAGES } from '../build/bilingual.ts';
import { loadCyclingStyle } from './cycling-style.ts';

const CYCLING = ['cycling-style', 'cycling-style-dark', 'cycling-style-road', 'cycling-style-road-dark'];

async function loadStyle(name: string, language: string): Promise<StyleSpecification> {
	if (CYCLING.includes(name)) return bilingual(await loadCyclingStyle(name), language || undefined);
	return inlineSources(
		osm({
			theme: name as (typeof osm.palettes)[number],
			projection: 'mercator',
			light: false,
			sky: false,
			// Required in the browser: the default would be this page's own origin.
			urls: { base: 'https://tiles.versatiles.org' },
		})
	) as Promise<StyleSpecification>;
}

const picker = document.querySelector<HTMLSelectElement>('#style')!;
const addGroup = (label: string, names: readonly string[]) => {
	const group = document.createElement('optgroup');
	group.label = label;
	group.append(...names.map((name) => new Option(name, name)));
	picker.append(group);
};
addGroup('Cycling', CYCLING);
addGroup('VersaTiles', osm.palettes);

const languagePicker = document.querySelector<HTMLSelectElement>('#language')!;
const languageNames = new Intl.DisplayNames('en', { type: 'language' });
languagePicker.append(new Option('Default', ''), ...LANGUAGES.map((code) => new Option(languageNames.of(code), code)));

const params = new URLSearchParams(location.search);
const requested = params.get('style');
picker.value = requested && [...CYCLING, ...osm.palettes].includes(requested as never) ? requested : CYCLING[0];
const requestedLanguage = params.get('lang') ?? '';
languagePicker.value = LANGUAGES.includes(requestedLanguage) ? requestedLanguage : '';

/** The VersaTiles styles only show local names. */
const updateLanguagePicker = () => (languagePicker.disabled = !CYCLING.includes(picker.value));
updateLanguagePicker();

const map = new MapLibreMap({
	container: 'map',
	style: await loadStyle(picker.value, languagePicker.value),
	center: [2.3522, 48.8566],
	zoom: 14,
	maxZoom: 20,
	hash: true,
});
map.addControl(new NavigationControl());

async function update(): Promise<void> {
	updateLanguagePicker();
	const name = picker.value;
	const language = languagePicker.value;
	const style = await loadStyle(name, language);
	// A slower, earlier selection must not replace the current one.
	if (name !== picker.value || language !== languagePicker.value) return;
	const url = new URL(location.href);
	url.searchParams.set('style', name);
	if (language) url.searchParams.set('lang', language);
	else url.searchParams.delete('lang');
	history.replaceState(null, '', url);
	// Sprites and layers differ between styles, so MapLibre must rebuild everything.
	map.setStyle(style, { diff: false });
}
picker.addEventListener('change', update);
languagePicker.addEventListener('change', update);

// Exposed for debugging and automated checks.
Object.assign(window, { map });
