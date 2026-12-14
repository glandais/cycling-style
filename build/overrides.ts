import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import { palette } from './palette.ts';

type Patch = { paint?: Record<string, unknown>; layout?: Record<string, unknown>; minzoom?: number; filter?: unknown[] };

const kind = ['get', 'kind'];
const kindIn = (...kinds: string[]) => ['in', kind, ['literal', kinds]];

/** [MapLibre zoom, size] pairs: the CyclOSM sizes of placenames.mss and labels.mss, shifted by one zoom. */
const sizes = (...stops: [number, number][]) => ['interpolate', ['linear'], ['zoom'], ...stops.flat()];

const PLACE_HALO = {
	'text-halo-color': 'rgba(255,255,255,0.66)',
	'text-halo-width': 1.5,
	'text-halo-blur': 0,
};
const STREET_HALO = { 'text-halo-color': '#ffffff', 'text-halo-width': 1, 'text-halo-blur': 0 };

const placeLabel = (color: string, ...stops: [number, number][]): Patch => ({
	layout: { 'text-size': sizes(...stops), 'text-transform': 'none' },
	paint: { 'text-color': color, ...PLACE_HALO },
});

const streetLabel = (minzoom: number, ...stops: [number, number][]): Patch => ({
	minzoom,
	layout: { 'text-size': sizes(...stops) },
	paint: { 'text-color': palette.label, ...STREET_HALO },
});

const MAJOR_STREET: [number, number][] = [[12, 8], [13, 9], [14, 10], [16, 11], [18, 12]];
const MIDDLE_STREET: [number, number][] = [[13, 9], [16, 11], [18, 12]];
const MINOR_STREET: [number, number][] = [[15, 9], [16, 11], [18, 12]];

const waterLabel: Patch = { layout: { 'text-font': ['noto_sans_regular_italic'] } };

/** Replaces an SDF icon, slow in @versatiles/png-renderer, with one already coloured. Undefined removes the property. */
const transitIcon = (icon: string): Patch => ({
	layout: { 'icon-image': `cyclo:${icon}` },
	paint: { 'icon-color': undefined },
});

/** Adjustments of layers inherited from VersaTiles, by layer id. */
const PATCHES: Record<string, Patch> = {
	'land-grass': {
		paint: {
			'fill-color': ['match', kind, 'meadow', palette.meadow, palette.grass],
		},
	},
	'land-agriculture': {
		paint: {
			'fill-color': ['match', kind, ['orchard', 'vineyard', 'plant_nursery'], palette.meadow, palette.farmland],
		},
	},
	// Brownfields have no VersaTiles layer; CyclOSM draws them like industrial land.
	'land-industrial': {
		filter: kindIn('industrial', 'quarry', 'railway', 'brownfield'),
		paint: { 'fill-color': ['match', kind, 'quarry', palette.quarry, palette.industrial] },
	},
	// Canal areas have no VersaTiles layer.
	'water-area-small': { filter: kindIn('reservoir', 'basin', 'dock', 'canal') },
	// CyclOSM hatches danger areas instead of filling them: see patterns.ts. The VersaTiles
	// layer is hidden, as its own hatch pattern would be drawn under the CyclOSM one.
	'site-dangerarea': { layout: { visibility: 'none' } },
	'land-park': { paint: { 'fill-color': palette.grass } },
	'land-vegetation': {
		paint: { 'fill-color': ['match', kind, 'heath', palette.heath, palette.scrub] },
	},

	'label-place-neighbourhood': placeLabel('#444444', [15, 12]),
	'label-place-quarter': placeLabel('#444444', [15, 12]),
	'label-place-suburb': placeLabel('#444444', [14, 12], [15, 14]),
	'label-place-hamlet': placeLabel('#444444', [13, 10], [16, 12]),
	'label-place-village': placeLabel('#111111', [9, 10], [12, 11], [13, 13], [14, 14], [15, 15]),
	'label-place-town': placeLabel('#111111', [8, 10], [10, 11], [11, 13], [13, 15]),
	'label-place-city': placeLabel('#111111', [7, 10], [8, 12], [9, 13], [10, 14], [13, 15]),
	'label-place-statecapital': placeLabel('#111111', [7, 13], [9, 14], [10, 15]),
	'label-place-capital': placeLabel('#111111', [7, 13], [9, 14], [10, 15]),

	'label-street-trunk': streetLabel(12, ...MAJOR_STREET),
	'label-street-primary': streetLabel(12, ...MAJOR_STREET),
	'label-street-secondary': streetLabel(13, ...MIDDLE_STREET),
	'label-street-tertiary': streetLabel(13, ...MIDDLE_STREET),
	'label-street-unclassified': streetLabel(15, ...MINOR_STREET),
	'label-street-residential': streetLabel(15, ...MINOR_STREET),
	'label-street-livingstreet': streetLabel(15, ...MINOR_STREET),
	'label-street-pedestrian': streetLabel(15, ...MINOR_STREET),
	'label-street-pedestrian-zone': streetLabel(15, ...MINOR_STREET),
	'label-street-track': streetLabel(15, ...MINOR_STREET),

	'label-water-river': waterLabel,
	'label-water-stream': waterLabel,
	'label-water-area-major': waterLabel,
	'label-water-area-large': waterLabel,
	'label-water-area-medium': waterLabel,
	'label-water-area-small': waterLabel,

	'symbol-transit-airport': transitIcon('airport'),
	'symbol-transit-airfield': transitIcon('airfield'),
	'symbol-transit-station': transitIcon('rail'),
	'symbol-transit-tram': transitIcon('tram'),
	'symbol-transit-bus': transitIcon('bus'),
};

/** The ids this module expects to find, so that a VersaTiles update cannot silently drop a patch. */
export const PATCHED_LAYER_IDS = Object.keys(PATCHES);

const merge = (base: object | undefined, patch: object | undefined) =>
	Object.fromEntries(Object.entries({ ...base, ...patch }).filter(([, value]) => value !== undefined));

export function applyOverrides(layers: LayerSpecification[]): LayerSpecification[] {
	return layers.map((layer) => {
		const patch = PATCHES[layer.id];
		if (!patch) return layer;
		const { paint, layout, minzoom, filter } = patch;
		return {
			...layer,
			...(minzoom === undefined ? {} : { minzoom }),
			...(filter === undefined ? {} : { filter }),
			paint: merge(layer.paint, paint),
			layout: merge(layer.layout, layout),
		} as LayerSpecification;
	});
}
