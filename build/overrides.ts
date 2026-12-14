import type { LayerSpecification } from '@maplibre/maplibre-gl-style-spec';
import { palette } from './palette.ts';

type Patch = { paint?: Record<string, unknown>; layout?: Record<string, unknown>; minzoom?: number; filter?: unknown[] };

const kind = ['get', 'kind'];
const kindIn = (...kinds: string[]) => ['in', kind, ['literal', kinds]];

/**
 * [MapLibre zoom, size] pairs. Our choice: the sizes of CyclOSM (8 to 10 px for streets and hamlets) are too
 * small to read on a screen, so these are close to those of VersaTiles, and never below 11 px for streets and places.
 */
const sizes = (...stops: [number, number][]) => ['interpolate', ['linear'], ['zoom'], ...stops.flat()];

const PLACE_HALO = {
	'text-halo-color': 'rgba(255,255,255,0.8)',
	'text-halo-width': 2,
	'text-halo-blur': 0,
};
const STREET_HALO = { 'text-halo-color': '#ffffff', 'text-halo-width': 1.5, 'text-halo-blur': 0 };

const placeLabel = (color: string, ...stops: [number, number][]): Patch => ({
	layout: { 'text-size': sizes(...stops), 'text-transform': 'none' },
	paint: { 'text-color': color, ...PLACE_HALO },
});

/**
 * Quarters and neighbourhoods: where every block has a name, as in Japan, they would cover the streets.
 * They are greyer than streets and kept apart from each other.
 */
const districtLabel = (minzoom: number, ...stops: [number, number][]): Patch => {
	const { layout, paint } = placeLabel('#666666', ...stops);
	return { minzoom, layout: { ...layout, 'text-padding': 14 }, paint };
};

const streetLabel = (minzoom: number, ...stops: [number, number][]): Patch => ({
	minzoom,
	layout: { 'text-size': sizes(...stops) },
	paint: { 'text-color': palette.label, ...STREET_HALO },
});

const MAJOR_STREET: [number, number][] = [[12, 11], [14, 12], [16, 13], [18, 14]];
const MIDDLE_STREET: [number, number][] = [[13, 11], [15, 12], [18, 14]];
const MINOR_STREET: [number, number][] = [[14, 11], [16, 12], [18, 13]];
/** Streets named from this zoom: one zoom before CyclOSM, as lanes are how one finds a way in the countryside. */
const MINOR_ZOOM = 14;

const waterLabel: Patch = { layout: { 'text-font': ['noto_sans_regular_italic'] } };

/** Text of the VersaTiles transit symbols: 10 px there. */
const TRANSIT_TEXT_SIZE = 11;

/** Replaces an SDF icon, slow in @versatiles/png-renderer, with one already coloured. Undefined removes the property. */
const transitIcon = (icon: string): Patch => ({
	layout: { 'icon-image': `cyclo:${icon}`, 'text-size': TRANSIT_TEXT_SIZE },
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
	// Wet meadows are textured like wetlands: they get the same tint.
	'land-wetland': { filter: kindIn('bog', 'marsh', 'string_bog', 'swamp', 'wet_meadow') },
	// The black VersaTiles hatch is the darkest area of the map: a plain tint is enough.
	'site-construction': { paint: { 'fill-pattern': undefined } },
	// Ski lifts matter little on a bike: thin lines instead of the heaviest strokes of the map.
	'aerialway:outline': { paint: { 'line-color': '#999999', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 19, 1.5] } },
	aerialway: { paint: { 'line-color': '#999999', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.6, 19, 4] } },
	'land-vegetation': {
		paint: { 'fill-color': ['match', kind, 'heath', palette.heath, palette.scrub] },
	},

	'label-place-neighbourhood': districtLabel(15, [15, 11], [17, 13]),
	'label-place-quarter': districtLabel(13, [13, 11], [16, 13]),
	'label-place-suburb': placeLabel('#444444', [11, 11], [13, 13], [15, 14]),
	'label-place-hamlet': placeLabel('#222222', [13, 12], [15, 14]),
	'label-place-village': placeLabel('#111111', [10, 11], [12, 13], [14, 15]),
	'label-place-town': placeLabel('#111111', [8, 11], [10, 12], [11, 14], [13, 16]),
	'label-place-city': placeLabel('#111111', [7, 12], [9, 14], [11, 16]),
	'label-place-statecapital': placeLabel('#111111', [6, 12], [8, 14], [10, 16]),
	'label-place-capital': placeLabel('#111111', [5, 12], [7, 14], [10, 16]),

	'label-street-trunk': streetLabel(12, ...MAJOR_STREET),
	'label-street-primary': streetLabel(12, ...MAJOR_STREET),
	'label-street-secondary': streetLabel(13, ...MIDDLE_STREET),
	'label-street-tertiary': streetLabel(13, ...MIDDLE_STREET),
	'label-street-unclassified': streetLabel(MINOR_ZOOM, ...MINOR_STREET),
	'label-street-residential': streetLabel(MINOR_ZOOM, ...MINOR_STREET),
	'label-street-livingstreet': streetLabel(MINOR_ZOOM, ...MINOR_STREET),
	'label-street-pedestrian': streetLabel(MINOR_ZOOM, ...MINOR_STREET),
	'label-street-pedestrian-zone': streetLabel(MINOR_ZOOM, ...MINOR_STREET),
	'label-street-track': streetLabel(MINOR_ZOOM, ...MINOR_STREET),

	'label-water-river': waterLabel,
	'label-water-stream': { layout: { ...waterLabel.layout, 'text-size': sizes([14, 10], [17, 12]) } },
	'label-address-housenumber': { layout: { 'text-size': sizes([17, 9], [19, 11]) } },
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
