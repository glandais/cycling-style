import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { createExpression, featureFilter, latest, validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { osm } from '@versatiles/style';
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { bilingual, LANGUAGES } from '../build/bilingual.ts';
import { PATCHED_LAYER_IDS } from '../build/overrides.ts';
import { toRoadStyle, WAY_OPACITY } from '../build/road.ts';
import { buildDarkStyle, buildStyle } from '../build/style.ts';

let style: StyleSpecification;
const indexOf = (id: string) => style.layers.findIndex((layer) => layer.id === id);

beforeAll(async () => {
	style = await buildStyle();
}, 30_000);

describe('generated style', () => {
	it('is valid', () => {
		expect(validateStyleMin(style)).toEqual([]);
	});

	it('has unique layer ids', () => {
		const ids = style.layers.map((layer) => layer.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('keeps the VersaTiles slots', () => {
		for (const slot of Object.values(osm.slots)) expect(indexOf(slot)).toBeGreaterThanOrEqual(0);
	});

	it('stacks tunnels, surface and bridges with railways in each level', () => {
		const order = [
			'cyclo-tunnel-road-fill',
			'tunnel-transport-rail',
			'cyclo-surface-road-fill',
			'transport-rail',
			'cyclo-bridge-road-fill',
			'bridge-transport-rail',
		].map(indexOf);
		expect(order.every((index) => index >= 0)).toBe(true);
		expect(order).toEqual([...order].sort((a, b) => a - b));
	});

	it('finds every layer it patches', () => {
		for (const id of PATCHED_LAYER_IDS) expect(indexOf(id), id).toBeGreaterThanOrEqual(0);
	});

	it('references exactly the icons of the sprite', () => {
		const sprite = Object.keys(JSON.parse(readFileSync('public/sprites/cyclo.json', 'utf8')));
		const used = new Set(JSON.stringify(style.layers).match(/cyclo:[a-z_]+/g)!.map((id) => id.slice(6)));
		expect([...used].sort()).toEqual([...sprite].sort());
	});

	it('draws icons that are already coloured, which render faster than SDF ones', () => {
		for (const layer of style.layers.filter((layer) => layer.type === 'symbol')) {
			// All the icons of the VersaTiles sprite are SDF, except its fill patterns.
			expect(JSON.stringify(layer), layer.id).not.toContain('"base:');
		}
		for (const name of ['cyclo', 'cyclo@2x', 'cyclo-dark', 'cyclo-dark@2x']) {
			const sprite: Record<string, { sdf?: boolean }> = JSON.parse(readFileSync(`public/sprites/${name}.json`, 'utf8'));
			expect(Object.values(sprite).some(({ sdf }) => sdf), name).toBe(false);
		}
	});

	it('draws every Shortbread area kind that CyclOSM styles', () => {
		const fills = JSON.stringify(style.layers.filter((layer) => layer.type === 'fill'));
		for (const kind of ['canal', 'brownfield', 'swamp', 'marsh', 'bog', 'orchard', 'vineyard', 'quarry', 'scree', 'danger_area']) {
			expect(fills, kind).toContain(`"${kind}"`);
		}
	});

	it('hatches danger areas with a single pattern', () => {
		const visible = style.layers.filter(
			(layer) => layer.type === 'fill' && layer.layout?.visibility !== 'none' && JSON.stringify(layer.filter ?? []).includes('"danger_area"')
		);
		expect(visible.map((layer) => (layer.paint as Record<string, unknown>)['fill-pattern'])).toEqual(['cyclo:pattern_danger']);
	});

	it('keeps area patterns translucent and construction sites unpatterned', () => {
		const find = (id: string) => style.layers.find((layer) => layer.id === id)!;
		for (const kind of ['wetland', 'rock', 'scree', 'danger']) {
			const id = `cyclo-pattern-${kind}`;
			expect((find(id).paint as Record<string, unknown>)['fill-opacity'], id).toBeLessThan(1);
		}
		expect(find('site-construction').paint).not.toHaveProperty('fill-pattern');
		expect(JSON.stringify((find('land-wetland') as { filter: unknown }).filter)).toContain('"wet_meadow"');
	});

	it('draws roads from zoom 5 and their casing from zoom 10', () => {
		expect(style.layers.find((layer) => layer.id === 'cyclo-surface-road-fill')!.minzoom).toBe(5);
		expect(style.layers.find((layer) => layer.id === 'cyclo-surface-road-casing')!.minzoom).toBe(10);
	});

	it('underlays every way kind, whatever its surface except for cycleways', () => {
		const filter = (kind: string) => JSON.stringify((style.layers.find((layer) => layer.id === `cyclo-surface-${kind}-underlay`) as { filter: unknown }).filter);
		for (const kind of ['footway', 'steps', 'track', 'path', 'shared']) expect(filter(kind), kind).not.toContain('tracktype');
		expect(filter('cycleway')).toContain('tracktype');
	});

	it('contains no relief', () => {
		expect(Object.values(style.sources).some((source) => source.type === 'raster-dem')).toBe(false);
		expect(style.layers.some((layer) => layer.type === 'hillshade')).toBe(false);
	});
});

describe('dark style', () => {
	it('is valid and only differs in its colours', () => {
		const dark = buildDarkStyle(style);
		expect(validateStyleMin(dark)).toEqual([]);
		expect(dark.layers.map((layer) => layer.id)).toEqual(style.layers.map((layer) => layer.id));
	});

	it('has a dark background and its own sprite', () => {
		const dark = buildDarkStyle(style);
		expect(JSON.stringify(dark.layers.map((layer) => layer.paint))).not.toMatch(/rgb\(238,229,220\)|#eee5dc/i);
		expect(JSON.stringify(dark.sprite)).toContain('cyclo-dark');
		const light = Object.keys(JSON.parse(readFileSync('public/sprites/cyclo.json', 'utf8')));
		const icons = Object.keys(JSON.parse(readFileSync('public/sprites/cyclo-dark.json', 'utf8')));
		expect(icons.sort()).toEqual(light.sort());
	});

	it('darkens the light colours of ways and areas', () => {
		const light = JSON.stringify(style.layers);
		const dark = JSON.stringify(buildDarkStyle(style).layers);
		for (const colour of ['#b4b4b4', '#a6a6a6', '#8a4f1d']) {
			expect(light, colour).toContain(colour);
			expect(dark, colour).not.toContain(colour);
		}
	});
});

describe('road cycling style', () => {
	it('is valid', () => {
		expect(validateStyleMin(toRoadStyle(style))).toEqual([]);
	});

	it('fades paths and tracks and leaves roads alone', () => {
		const road = toRoadStyle(style);
		const find = (id: string) => road.layers.find((layer) => layer.id === id)!;
		for (const id of ['cyclo-surface-track', 'cyclo-surface-path', 'cyclo-surface-shared', 'cyclo-surface-cycleway', 'cyclo-surface-footway-mtb']) {
			expect((find(id).paint as Record<string, unknown>)['line-opacity'], id).toBe(WAY_OPACITY);
		}
		expect(road.layers.some((layer) => layer.id.endsWith('-underlay'))).toBe(false);
		expect(find('cyclo-surface-road-fill')).toEqual(style.layers.find((layer) => layer.id === 'cyclo-surface-road-fill'));
	});
});

describe('mountain peaks', () => {
	/** Whether the peak layer draws a feature of this kind, and with which icon. */
	function peak(kind: string): { shown: boolean; icon: string } {
		const layer = style.layers.find((layer) => layer.id === 'cyclo-poi-peak')! as { filter: unknown; layout: Record<string, unknown> };
		const feature = { type: 1, properties: { kind, name: 'Col' } } as never;
		const filter = featureFilter(layer.filter as never, 'cyclo-poi-peak.filter');
		const icon = createExpression(layer.layout['icon-image'], latest.layout_symbol['icon-image'] as never);
		if (icon.result === 'error') throw new Error(icon.value.map((error) => error.message).join());
		return { shown: filter.filter({ zoom: 14 }, feature), icon: String(icon.value.evaluateWithoutErrorHandling({ zoom: 14 }, feature)) };
	}

	it('draws peaks, volcanoes and mountain passes, each with its icon', () => {
		expect(peak('peak')).toEqual({ shown: true, icon: 'cyclo:peak' });
		expect(peak('saddle')).toEqual({ shown: true, icon: 'cyclo:saddle' });
		expect(peak('volcano')).toEqual({ shown: true, icon: 'cyclo:volcano' });
		expect(peak('cliff').shown).toBe(false);
	});
});

describe('bilingual labels', () => {
	const tokyo = { name: '東京都', name_fr: 'Tokyo', name_en: 'Tokyo' };
	const hidaka = { name: '日高村', name_en: 'Hidaka' };
	const london = { name: 'London', name_fr: 'Londres' };

	/** The text a layer shows for a feature, at a zoom where every label is visible. */
	function label(from: StyleSpecification, id: string, properties: Record<string, unknown>, zoom = 18): string {
		const layout = from.layers.find((layer) => layer.id === id)!.layout as Record<string, unknown>;
		const expression = createExpression(layout['text-field'], latest.layout_symbol['text-field'] as never);
		if (expression.result === 'error') throw new Error(`${id}: ${expression.value.map((error) => error.message).join()}`);
		return String(expression.value.evaluateWithoutErrorHandling({ zoom }, { type: 1, properties } as never));
	}

	it('translates every label that shows a name', () => {
		const named = style.layers.filter((layer) => JSON.stringify(layer.layout ?? {}).includes('["get","name"]'));
		expect(named.length).toBeGreaterThan(30);
		for (const { id } of named) expect(label(style, id, hidaka), id).toMatch(/^日高村(\n| {2})Hidaka/);
	});

	it.each([
		['a translation', tokyo, '東京都\nTokyo', '東京都\nTokyo'],
		['English only', hidaka, '日高村\nHidaka', '日高村\nHidaka'],
		['Serbian Latin only', { name: 'Отањ', 'name_sr-Latn': 'Otanj' }, 'Отањ\nOtanj', 'Отањ\nOtanj'],
		['no translation', { name: '扇島' }, '扇島', '扇島'],
		['a Latin name', london, 'London', 'London\nLondres'],
		['a Latin name with English only', { name: 'Bretagne', name_en: 'Brittany' }, 'Bretagne', 'Bretagne'],
		['a Vietnamese name', { name: 'Ấp Bắc', name_en: 'Ap Bac' }, 'Ấp Bắc', 'Ấp Bắc'],
		['a name that contains its translation', { name: 'Bruxelles - Brussel', name_fr: 'Bruxelles' }, 'Bruxelles - Brussel', 'Bruxelles - Brussel'],
		['a translation that is only a part of a word', { name: 'Milano', name_fr: 'Milan' }, 'Milano', 'Milano\nMilan'],
		['a translation that ends a longer word', { name: 'Montréal', name_fr: 'réal' }, 'Montréal', 'Montréal\nréal'],
		['a translation after a longer word', { name: 'Terlano - Terlan', name_fr: 'Terlan' }, 'Terlano - Terlan', 'Terlano - Terlan'],
		['names separated by a slash', { name: 'Biel/Bienne', name_fr: 'Bienne' }, 'Biel/Bienne', 'Biel/Bienne'],
		['names separated by a space', { name: '中環 Central', name_en: 'Central' }, '中環 Central', '中環 Central'],
		['names without a separator', { name: '中環Central', name_en: 'Central' }, '中環Central', '中環Central'],
		['a name equal to its translation', { name: 'Paris', name_fr: 'Paris' }, 'Paris', 'Paris'],
		['no local name', { name_fr: 'Londres', name_en: 'London' }, '', ''],
	])('handles %s', (_, properties, published, french) => {
		expect(label(style, 'label-place-village', properties)).toBe(published);
		expect(label(bilingual(style, 'fr'), 'label-place-village', properties)).toBe(french);
	});

	it.each([
		['1-я Тверская-Ямская улица', '1st Tverskaya-Yamskaya Street'],
		['«Динамо»', 'Dinamo'],
		['«1905 года»', '1905 Street'],
		['28ης Οκτωβρίου', '28 October Street'],
		['「東京」', 'Tokyo'],
	])('translates %s, whose first letter is not Latin', (name, name_en) => {
		expect(label(style, 'label-place-village', { name, name_en })).toBe(`${name}\n${name_en}`);
	});

	it.each(['’s-Hertogenbosch', 'ʻEwa Beach', '«Élysée»', '7-Eleven', '1905', '10 000 000 000'])('leaves %s alone', (name) => {
		expect(label(style, 'label-place-village', { name, name_en: 'Other' })).toBe(name);
	});

	it('shows the elevation of peaks only when there is one', () => {
		expect(label(style, 'cyclo-poi-peak', { name: 'Puy' })).toBe('Puy');
		expect(label(style, 'cyclo-poi-peak', { name: 'Puy', ele: 0 })).toBe('Puy\n0 m');
		expect(label(style, 'cyclo-poi-peak', {})).toBe('');
	});

	it('keeps both names on one line along streets, and the elevation of peaks', () => {
		expect(label(style, 'label-street-primary', hidaka)).toBe('日高村  Hidaka');
		expect(label(style, 'cyclo-poi-peak', { name: '富士山', name_en: 'Mount Fuji', ele: 3776 })).toBe('富士山\nMount Fuji\n3776 m');
		expect(label(style, 'cyclo-poi-14', hidaka, 16)).toBe('');
	});

	it('publishes languages that the tiles have', () => {
		const tiles = JSON.stringify(style.sources);
		for (const language of LANGUAGES) expect(tiles, language).toContain(`"name_${language}"`);
	});

	it('switches language on every variant without changing the original', () => {
		const road = toRoadStyle(style);
		for (const variant of [style, buildDarkStyle(style), road, buildDarkStyle(road)]) {
			const before = structuredClone(variant);
			const french = bilingual(variant, 'fr');
			expect(validateStyleMin(french)).toEqual([]);
			expect(label(french, 'label-place-city', london)).toBe('London\nLondres');
			expect(bilingual(french, 'de')).toEqual(bilingual(variant, 'de'));
			expect(bilingual(french).layers).toEqual(variant.layers);
			expect(variant).toEqual(before);
		}
	});
});
