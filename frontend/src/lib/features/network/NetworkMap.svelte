<script lang="ts">
  import 'maplibre-gl/dist/maplibre-gl.css';
  import { onMount, untrack } from 'svelte';
  import type {
    ExpressionSpecification,
    GeoJSONSource,
    LayerSpecification,
    Map as MapLibreMap,
    Marker
  } from 'maplibre-gl';
  import type { Stop } from '$lib/api/generated';
  import { fade } from 'svelte/transition';
  import { motionMs, prefersReducedMotion } from '$lib/motion';
  import {
    LINES,
    LINE_IDS,
    POSITIONS,
    isTransfer,
    linesOf,
    primaryLine,
    lineCoordinates,
    type LineId
  } from './lines.svelte';
  import { BOUNDS, MAX_BOUNDS, STYLE_URL, type LngLat } from './campus';
  import { boundsOf, type MapPath } from './map-geometry';
  import LineBadge from './LineBadge.svelte';
  import { streetLabels } from './streets';

  let {
    stops,
    selected = null,
    highlighted = null,
    dimmed = [],
    onselect,
    focus = false,
    interactive = true,
    line = null,
    inset = 0,
    focusLines = null,
    focusStops = null,
    paths = [],
    marks = {},
    bus = null,
    fit = null,
    onhover,
    pin = null,
    onplace,
    cooperative = false,
    legend = true,
    insetLeft = 0
  }: {
    stops: Stop[];
    selected?: number | null;
    highlighted?: number | null;
    /** Stops filtered out of the current result set (search, amenities) are hidden. */
    dimmed?: number[];
    onselect?: (stop: Stop) => void;
    /** Fly the camera to the selected stop. */
    focus?: boolean;
    /** false = decorative live preview: no input, hidden from AT, slow bearing drift. */
    interactive?: boolean;
    /** Line filter: only this line's route and stops are drawn. */
    line?: LineId | null;
    /** Pixels at the bottom covered by an overlay (a mobile sheet); the camera centres above it. */
    inset?: number;
    /** Lines drawn at full strength; the others fade into the background. */
    focusLines?: LineId[] | null;
    /** Stop ids drawn at full strength; the other pins fade but stay clickable. */
    focusStops?: number[] | null;
    /** Coloured paths with direction arrows (a direction, a trip, planner legs). */
    paths?: MapPath[];
    /** Boarding and alighting stops, by stop id. */
    marks?: Record<number, 'board' | 'alight'>;
    /** A bus under way, drawn at its current position. */
    bus?: { at: LngLat; color: string; label: string } | null;
    /** The camera frames these points (and refits when they change). */
    fit?: LngLat[] | null;
    onhover?: (stop: Stop | null) => void;
    /** A place being chosen: its marker can be dragged, a click on the map moves it there. */
    pin?: LngLat | null;
    onplace?: (at: LngLat) => void;
    /** Small embedded map: scroll and one-finger drag scroll the page, not the map. */
    cooperative?: boolean;
    legend?: boolean;
    /** Pixels on the left covered by an overlay panel; framing keeps clear of it. */
    insetLeft?: number;
  } = $props();
  const fitPadding = () => ({
    ...FIT_PADDING,
    left: FIT_PADDING.left + insetLeft,
    bottom: FIT_PADDING.bottom + inset
  });

  const padding = () => ({ ...PADDING, bottom: PADDING.bottom + inset });

  /** Not on the chosen line, or filtered out: hidden from the map. */
  const offLine = (stop: Stop) =>
    (line !== null && !LINES[line]?.serves.includes(stop.name)) || dimmed.includes(stop.id);

  /** Reads every line and position so an effect re-runs when the network (re)loads. */
  const trackNetwork = () => [LINE_IDS.map((id) => LINES[id]), Object.values(POSITIONS)];

  type MapLib = typeof import('maplibre-gl');

  const PITCH = 45;
  const BEARING = -18;
  /**
   * Tilt for framing a route or the campus. A tall, narrow map (a phone) at full tilt shows half a
   * screen of empty sky above the route, so it tilts less there.
   */
  function pitchFor() {
    return typeof window !== 'undefined' && matchMedia('(max-width: 767px)').matches ? 28 : PITCH;
  }
  const PADDING = { top: 56, bottom: 48, left: 40, right: 40 };
  const DRIFT_DEG_PER_S = 2;
  // Wide enough at the sides for an end stop's name label, which is centred on its pin.
  const FIT_PADDING = { top: 64, bottom: 36, left: 100, right: 100 };
  const COOPERATIVE_TEXT = {
    'CooperativeGesturesHandler.WindowsHelpText': 'Mapu přiblížíte kolečkem se stisknutým Ctrl',
    'CooperativeGesturesHandler.MacHelpText': 'Mapu přiblížíte kolečkem se stisknutým ⌘',
    'CooperativeGesturesHandler.MobileHelpText': 'Mapou posunete dvěma prsty'
  };

  /** Base-map layers that only add clutter around a transit map. */
  const HIDDEN =
    /^(natural_earth|poi_|road_one_way|highway-shield|road_shield|airport|label_|boundary_|aeroway)/;

  /** Dark repaint of the OpenFreeMap "liberty" style (it has 3D buildings; "dark" does not). */
  const DARK = {
    background: '#1b1d21',
    green: '#1f2922',
    greenLine: '#26332a',
    landuse: '#202226',
    water: '#1b2b39',
    casing: '#131518',
    minor: '#2c2f35',
    major: '#383c43',
    path: '#3a3f38',
    rail: '#3a3d44',
    building: '#26292e',
    building3d: '#2f3238',
    text: '#a3a8b0',
    halo: '#1b1d21'
  };
  const LIGHT_BUILDING = '#e4e0d9';

  function darkPaint(layer: LayerSpecification): Record<string, unknown> | null {
    const id = layer.id;
    switch (layer.type) {
      case 'background':
        return { 'background-color': DARK.background };
      case 'fill':
        if (/park|wood|grass|pitch|track|wetland/.test(id)) return { 'fill-color': DARK.green };
        if (/water/.test(id)) return { 'fill-color': DARK.water };
        if (id === 'building')
          return { 'fill-color': DARK.building, 'fill-outline-color': DARK.casing };
        return { 'fill-color': DARK.landuse };
      case 'fill-extrusion':
        return { 'fill-extrusion-color': DARK.building3d };
      case 'line':
        if (/water/.test(id)) return { 'line-color': DARK.water };
        if (/outline/.test(id)) return { 'line-color': DARK.greenLine };
        if (/casing/.test(id)) return { 'line-color': DARK.casing };
        if (/rail/.test(id)) return { 'line-color': DARK.rail };
        if (/path|pedestrian/.test(id)) return { 'line-color': DARK.path };
        if (/motorway|trunk|primary|secondary|tertiary/.test(id))
          return { 'line-color': DARK.major };
        return { 'line-color': DARK.minor };
      case 'symbol':
        return { 'text-color': DARK.text, 'text-halo-color': DARK.halo };
      default:
        return null;
    }
  }

  let container: HTMLDivElement;
  let probe: HTMLSpanElement;
  let map = $state.raw<MapLibreMap | null>(null);
  let ready = $state(false);
  let failed = $state(false);
  /** False until the first complete frame; a placeholder covers the empty canvas until then. */
  let painted = $state(false);
  let lib: MapLib | null = null;

  type Entry = { stop: Stop; marker: Marker; el: HTMLButtonElement };
  let entries: Entry[] = [];
  let cursor: number | null = null;

  const isDark = () => document.documentElement.classList.contains('dark');

  /** Resolves any CSS colour (oklch, var()) to rgb() so MapLibre can use it. */
  function resolveColor(value: string) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '#888888';
    probe.style.color = value;
    ctx.fillStyle = '#888888';
    ctx.fillStyle = getComputedStyle(probe).color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgb(${r}, ${g}, ${b})`;
  }

  function routesData() {
    const current = stops.find((stop) => stop.id === selected);
    return {
      type: 'FeatureCollection' as const,
      features: LINE_IDS.filter((id) => lineCoordinates(id).length).map((id) => ({
        type: 'Feature' as const,
        properties: {
          id,
          color: resolveColor(LINES[id].color),
          offset: LINES[id].offset,
          opacity:
            line !== null && id !== line
              ? 0
              : paths.length
                ? 0.14
                : focusLines
                  ? focusLines.includes(id)
                    ? 1
                    : 0.14
                  : current && !LINES[id].serves.includes(current.name)
                    ? 0.25
                    : 1
        },
        geometry: { type: 'MultiLineString' as const, coordinates: lineCoordinates(id) }
      }))
    };
  }

  function pathsData() {
    return {
      type: 'FeatureCollection' as const,
      features: paths
        .filter((path) => path.coords.length > 1)
        .map((path) => ({
          type: 'Feature' as const,
          properties: { color: resolveColor(path.color), opacity: path.opacity ?? 1 },
          geometry: { type: 'LineString' as const, coordinates: path.coords }
        }))
    };
  }

  /** White chevron pointing along the line, tinted per theme (SDF). */
  function arrowImage() {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(11, 8);
    ctx.lineTo(21, 16);
    ctx.lineTo(11, 24);
    ctx.stroke();
    return ctx.getImageData(0, 0, size, size);
  }

  const zoomRamp = (values: [number, number, number]): ExpressionSpecification => [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    14,
    values[0],
    16,
    values[1],
    18,
    values[2]
  ];
  const routeOffset: ExpressionSpecification = [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    14,
    ['*', ['get', 'offset'], 2],
    16,
    ['*', ['get', 'offset'], 4],
    18,
    ['*', ['get', 'offset'], 8]
  ];

  /** Original paint values, so the light theme can be restored after a dark repaint. */
  const original: Record<string, Record<string, unknown>> = {};

  function customizeStyle(m: MapLibreMap) {
    const layers = m.getStyle().layers ?? [];
    // Reuse the base style's font stack so the fictional street names load the same glyphs.
    const font = layers
      .map((layer) => (layer.type === 'symbol' ? layer.layout?.['text-font'] : undefined))
      .find(Array.isArray) as string[] | undefined;
    for (const layer of layers) {
      // Every base label is a real place name; the campus is fictional, so none of them show.
      if (HIDDEN.test(layer.id) || layer.type === 'symbol')
        m.setLayoutProperty(layer.id, 'visibility', 'none');
      const dark = darkPaint(layer);
      if (dark) {
        original[layer.id] = Object.fromEntries(
          Object.keys(dark).map((key) => [key, m.getPaintProperty(layer.id, key)])
        );
      }
    }
    if (m.getLayer('building-3d')) {
      m.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.9);
      original['building-3d'] = { 'fill-extrusion-color': LIGHT_BUILDING };
    }

    m.addSource('routes', { type: 'geojson', data: routesData() });
    const before = m.getLayer('building-3d')
      ? 'building-3d'
      : layers.find((layer) => layer.type === 'symbol')?.id;
    m.addLayer(
      {
        id: 'route-casing',
        type: 'line',
        source: 'routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': zoomRamp([4.5, 7.5, 12.5]),
          'line-offset': routeOffset,
          'line-opacity': ['get', 'opacity']
        }
      },
      before
    );
    m.addLayer(
      {
        id: 'route',
        type: 'line',
        source: 'routes',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': zoomRamp([2.6, 5, 9]),
          'line-offset': routeOffset,
          'line-opacity': ['get', 'opacity']
        }
      },
      before
    );
    m.addSource('paths', { type: 'geojson', data: pathsData() });
    m.addLayer(
      {
        id: 'path-casing',
        type: 'line',
        source: 'paths',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': zoomRamp([7, 11, 17]),
          'line-opacity': ['get', 'opacity']
        }
      },
      before
    );
    m.addLayer(
      {
        id: 'path',
        type: 'line',
        source: 'paths',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': zoomRamp([4.5, 7.5, 12.5]),
          'line-opacity': ['get', 'opacity']
        }
      },
      before
    );
    m.addImage('path-arrow', arrowImage(), { sdf: true, pixelRatio: 2 });
    m.addLayer({
      id: 'path-arrows',
      type: 'symbol',
      source: 'paths',
      filter: ['>=', ['get', 'opacity'], 1],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 110,
        'icon-image': 'path-arrow',
        'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 1, 18, 1.8],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true
      },
      paint: { 'icon-color': '#ffffff' }
    });
    m.addSource('street-names', { type: 'geojson', data: streetLabels() });
    m.addLayer({
      id: 'street-names',
      type: 'symbol',
      source: 'street-names',
      minzoom: 15,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['get', 'name'],
        'text-font': font ?? ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 18, 13],
        'text-letter-spacing': 0.02,
        'symbol-spacing': 320
      },
      paint: streetNamePaint(isDark())
    });
  }

  function streetNamePaint(dark: boolean) {
    return {
      'text-color': dark ? '#c9ccd2' : '#5b5e66',
      'text-halo-color': dark ? DARK.background : '#ffffff',
      'text-halo-width': 1.4
    };
  }

  function applyTheme() {
    const m = map;
    if (!m || !ready) return;
    const dark = isDark();
    for (const layer of m.getStyle().layers ?? []) {
      const values = dark ? darkPaint(layer) : original[layer.id];
      if (!values || /^(route|path)/.test(layer.id)) continue;
      for (const [name, value] of Object.entries(values)) m.setPaintProperty(layer.id, name, value);
    }
    m.setPaintProperty('route-casing', 'line-color', dark ? DARK.background : '#ffffff');
    m.setPaintProperty('path-casing', 'line-color', dark ? DARK.background : '#ffffff');
    m.setPaintProperty('path-arrows', 'icon-color', dark ? DARK.background : '#ffffff');
    for (const [name, value] of Object.entries(streetNamePaint(dark)))
      m.setPaintProperty('street-names', name, value);
    refreshRoutes();
  }

  function refreshRoutes() {
    (map?.getSource('routes') as GeoJSONSource | undefined)?.setData(routesData());
    (map?.getSource('paths') as GeoJSONSource | undefined)?.setData(pathsData());
  }

  function refreshStreetNames() {
    (map?.getSource('street-names') as GeoJSONSource | undefined)?.setData(streetLabels());
  }

  const BUS_GLYPH =
    '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="3" y="2" width="10" height="10.5" rx="2" fill="currentColor"/><rect x="4.5" y="3.5" width="7" height="3.5" rx="0.8" fill="var(--pin)"/><circle cx="5.6" cy="13.6" r="1.2" fill="currentColor"/><circle cx="10.4" cy="13.6" r="1.2" fill="currentColor"/></svg>';

  function createMarker(m: MapLibreMap, stop: Stop): Entry {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'stop-pin';
    el.setAttribute('aria-label', `Vybrat zastávku ${stop.name}`);
    const line = primaryLine(stop.name);
    const transfer = isTransfer(stop.name);
    el.classList.toggle('transfer', transfer);
    el.style.setProperty('--pin', (line && LINES[line]?.color) || 'var(--muted-foreground)');
    el.style.setProperty('--pin-ink', (line && LINES[line]?.ink) || 'var(--background)');

    const plate = document.createElement('span');
    plate.className = 'plate';
    plate.innerHTML = BUS_GLYPH;
    if (transfer) {
      const stripes = document.createElement('span');
      stripes.className = 'stripes';
      for (const id of linesOf(stop.name)) {
        const stripe = document.createElement('i');
        stripe.style.background = LINES[id]?.color ?? 'var(--muted-foreground)';
        stripes.append(stripe);
      }
      plate.append(stripes);
    }
    const callout = document.createElement('span');
    callout.className = 'callout';
    callout.setAttribute('aria-hidden', 'true');
    callout.textContent = stop.name;
    el.append(plate, callout);

    el.addEventListener('click', (event) => {
      event.stopPropagation();
      onselect?.(stop);
    });
    el.addEventListener('focus', () => (cursor = stop.id));
    el.addEventListener('pointerenter', () => onhover?.(stop));
    el.addEventListener('pointerleave', () => onhover?.(null));
    el.addEventListener('keydown', (event) => onkey(event, stop));

    const marker = new lib!.Marker({ element: el, anchor: 'bottom', subpixelPositioning: true })
      .setLngLat(POSITIONS[stop.name])
      .addTo(m);
    return { stop, marker, el };
  }

  function updateMarkers() {
    const tabbable = entries.some((entry) => entry.stop.id === cursor)
      ? cursor
      : (entries.find((entry) => entry.stop.id === selected)?.stop.id ??
        entries[0]?.stop.id ??
        null);
    for (const { stop, el } of entries) {
      const active = stop.id === selected;
      el.setAttribute('aria-pressed', String(active));
      const hidden = offLine(stop) && !active;
      el.tabIndex = interactive && onselect && !hidden && stop.id === tabbable ? 0 : -1;
      el.toggleAttribute('aria-hidden', !interactive);
      el.classList.toggle('active', active);
      el.classList.toggle('hot', stop.id === highlighted);
      el.classList.toggle('off-line', hidden);
      el.classList.toggle('faint', !!focusStops && !focusStops.includes(stop.id) && !active);
      el.classList.toggle('board', marks[stop.id] === 'board');
      el.classList.toggle('alight', marks[stop.id] === 'alight');
      el.style.zIndex = active || marks[stop.id] ? '3' : stop.id === highlighted ? '2' : '';
    }
  }

  const DIRECTIONS: Record<string, [number, number]> = {
    ArrowRight: [1, 0],
    ArrowLeft: [-1, 0],
    ArrowDown: [0, 1],
    ArrowUp: [0, -1]
  };

  function onkey(event: KeyboardEvent, from: Stop) {
    const direction = DIRECTIONS[event.key];
    const m = map;
    if (!direction || !m) return;
    event.preventDefault();
    const origin = m.project(POSITIONS[from.name]);
    let best: Entry | null = null;
    let score = Infinity;
    for (const entry of entries) {
      if (entry.stop.id === from.id || offLine(entry.stop)) continue;
      const point = m.project(POSITIONS[entry.stop.name]);
      const vx = point.x - origin.x;
      const vy = point.y - origin.y;
      const along = vx * direction[0] + vy * direction[1];
      if (along <= 0) continue;
      const value = along + Math.abs(vx * direction[1] - vy * direction[0]) * 2;
      if (value < score) {
        score = value;
        best = entry;
      }
    }
    if (!best) return;
    cursor = best.stop.id;
    updateMarkers();
    best.el.focus();
  }

  onMount(() => {
    let disposed = false;
    let cleanup = () => {};
    const live = untrack(() => interactive);

    import('maplibre-gl')
      .then((module) => {
        if (disposed) return;
        lib = ('default' in module ? (module as { default: MapLib }).default : module) as MapLib;
        let m: MapLibreMap;
        const framed = untrack(() => (fit ? boundsOf(fit) : null));
        lastFit = untrack(() => JSON.stringify(fit));
        try {
          m = new lib.Map({
            container,
            style: STYLE_URL,
            bounds: framed ?? BOUNDS,
            fitBoundsOptions: { padding: framed ? FIT_PADDING : 24, maxZoom: 16.5 },
            cooperativeGestures: untrack(() => cooperative),
            locale: COOPERATIVE_TEXT,
            maxBounds: MAX_BOUNDS,
            pitch: pitchFor(),
            bearing: BEARING,
            // Small embedded maps need one more level out to fit a whole route with its end labels.
            minZoom: untrack(() => cooperative) ? 13 : 14,
            maxZoom: 19,
            maxPitch: 65,
            interactive: live,
            keyboard: live,
            // Resizing is handled below so the redraw happens in the same frame.
            trackResize: false,
            // 3x screens would render 2.25x the pixels of 2x for no visible gain, and camera
            // flights then stall slower phones.
            pixelRatio: Math.min(window.devicePixelRatio, 2),
            attributionControl: { compact: untrack(() => cooperative) }
          });
        } catch {
          failed = true;
          return;
        }
        if (live && !untrack(() => cooperative)) {
          m.addControl(new lib.NavigationControl({ visualizePitch: true }), 'bottom-right');
        }

        m.on('style.load', () => {
          customizeStyle(m);
          ready = true;
          applyTheme();
        });

        m.once('load', () => {
          painted = true;
          reframe();
          // Small maps keep the attribution behind its (i) button; the footer credits OSM too.
          container
            .querySelector('.maplibregl-compact-show')
            ?.classList.remove('maplibregl-compact-show');
        });

        // Resize and repaint synchronously: a resize clears the canvas, and waiting a frame for
        // the next render shows it blank while the window is being resized.
        const resize = new ResizeObserver(() => {
          m.resize();
          if (m.isStyleLoaded()) m.redraw();
        });
        resize.observe(container);
        const theme = new MutationObserver(() => applyTheme());
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        // Decorative preview: slow bearing drift while on screen. With `focus` the camera is
        // centred on the selected stop, so the drift circles around it.
        let frame = 0;
        let visible = true;
        let last = 0;
        const drift = (time: number) => {
          if (last) m.setBearing(m.getBearing() + ((time - last) / 1000) * DRIFT_DEG_PER_S);
          last = time;
          frame = requestAnimationFrame(drift);
        };
        const startDrift = () => {
          if (live || frame || !visible || document.hidden || prefersReducedMotion()) return;
          last = 0;
          frame = requestAnimationFrame(drift);
        };
        const stopDrift = () => {
          cancelAnimationFrame(frame);
          frame = 0;
        };
        const onVisibility = () => (document.hidden ? stopDrift() : startDrift());
        const seen = new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          if (visible) startDrift();
          else stopDrift();
        });
        if (!live) {
          seen.observe(container);
          document.addEventListener('visibilitychange', onVisibility);
          m.once('load', startDrift);
        }

        map = m;
        cleanup = () => {
          stopDrift();
          seen.disconnect();
          document.removeEventListener('visibilitychange', onVisibility);
          resize.disconnect();
          theme.disconnect();
          m.remove();
        };
      })
      .catch(() => {
        failed = true;
      });

    return () => {
      disposed = true;
      cleanup();
      entries = [];
      map = null;
      ready = false;
      painted = false;
    };
  });

  // Stop markers.
  $effect(() => {
    const m = map;
    const list = stops;
    // Pin colours and transfer stripes come from the lines, so rebuild when they arrive.
    trackNetwork();
    if (!m) return;
    const created = untrack(() =>
      list.filter((stop) => POSITIONS[stop.name]).map((stop) => createMarker(m, stop))
    );
    entries = created;
    untrack(() => {
      updateMarkers();
      refreshRoutes();
    });
    return () => created.forEach((entry) => entry.marker.remove());
  });

  // Routes and street names are drawn from the lines: redraw once the network arrives.
  $effect(() => {
    trackNetwork();
    if (!ready) return;
    untrack(() => {
      refreshRoutes();
      refreshStreetNames();
    });
  });

  // Marker state and route emphasis.
  $effect(() => {
    void [selected, highlighted, dimmed, onselect, interactive, line];
    updateMarkers();
    untrack(() => {
      if (ready) refreshRoutes();
    });
  });

  // Camera: fly to the selected stop, back to the whole campus when cleared.
  let lastCamera: number | null | undefined = undefined;
  /** Whether the previous camera state was a detail page's framing. */
  let wasFramed = false;
  $effect(() => {
    const m = map;
    const id = selected;
    const framed = !!fit;
    if (!m || !focus) return;
    untrack(() => {
      const leaving = wasFramed && !framed;
      wasFramed = framed;
      if (id === lastCamera) return;
      const first = lastCamera === undefined;
      lastCamera = id;
      // A detail page frames its own points (the fit effect below); two moves would fight.
      if (framed && !first) return;
      // Leaving a detail: stay where the camera is instead of diving to a stop nobody picked.
      if (leaving) return;
      const stop = stops.find((item) => item.id === id);
      const instant = prefersReducedMotion();
      if (stop && POSITIONS[stop.name]) {
        // Open at campus scale around the stop; later selections fly in closer.
        const options = {
          center: POSITIONS[stop.name],
          zoom: first ? 15.4 : 16.2,
          pitch: 50,
          padding: padding()
        };
        if (first || instant) m.jumpTo(options);
        else m.flyTo({ ...options, duration: 1200, curve: 1.3 });
      } else if (!first) {
        m.fitBounds(BOUNDS, {
          padding: 24,
          pitch: pitchFor(),
          bearing: BEARING,
          duration: instant ? 0 : 1000
        });
      }
    });
  });

  // Overlay height changed (sheet dragged or snapped): keep the stop centred in what is visible.
  let lastInset: number | undefined;
  $effect(() => {
    const m = map;
    const value = inset;
    if (!m) return;
    untrack(() => {
      if (lastInset === undefined || lastInset === value) return void (lastInset = value);
      lastInset = value;
      m.easeTo({ padding: padding(), duration: prefersReducedMotion() ? 0 : 350 });
    });
  });

  // Paths, focus and marks.
  $effect(() => {
    void [paths, focusLines, focusStops, marks];
    updateMarkers();
    untrack(() => {
      if (ready) refreshRoutes();
    });
  });

  // Embedded maps let the page scroll; the expanded map takes every gesture.
  $effect(() => {
    const m = map;
    const on = cooperative;
    if (!m) return;
    if (on) m.cooperativeGestures.enable();
    else m.cooperativeGestures.disable();
  });

  // Camera framing for detail pages: refit when the framed points change.
  let lastFit: string | undefined;
  $effect(() => {
    const m = map;
    const key = JSON.stringify(fit);
    if (!fit) lastFit = undefined;
    if (!m || !fit) return;
    untrack(() => {
      if (key === lastFit) return;
      lastFit = key;
      const bounds = boundsOf(fit!);
      if (bounds)
        m.fitBounds(bounds, {
          padding: fitPadding(),
          maxZoom: 16.5,
          pitch: pitchFor(),
          bearing: BEARING,
          duration: prefersReducedMotion() ? 0 : 800
        });
    });
  });

  // Size changes (expand / collapse) keep the framed points, or else the whole campus, in view.
  export function reframe() {
    const bounds = fit ? boundsOf(fit) : focus ? null : BOUNDS;
    // The observer reports the new size only after this frame; the camera needs it now.
    map?.resize();
    if (map && bounds)
      map.fitBounds(bounds, {
        padding: fit ? fitPadding() : 24,
        maxZoom: 16.5,
        pitch: pitchFor(),
        bearing: BEARING,
        duration: 0
      });
  }

  // The running bus.
  $effect(() => {
    const m = map;
    const value = bus;
    if (!m || !lib || !value) return;
    const el = document.createElement('span');
    el.className = 'bus-pin';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', value.label);
    el.style.setProperty('--pin', value.color);
    el.innerHTML = BUS_GLYPH;
    const marker = new lib.Marker({ element: el, subpixelPositioning: true })
      .setLngLat(value.at)
      .addTo(m);
    return () => marker.remove();
  });

  // The place being chosen.
  $effect(() => {
    const m = map;
    if (!m || !onplace) return;
    const place = onplace;
    const pick = (event: { lngLat: { lng: number; lat: number } }) =>
      place([event.lngLat.lng, event.lngLat.lat]);
    m.on('click', pick);
    m.getCanvas().style.cursor = 'crosshair';
    return () => {
      m.off('click', pick);
      m.getCanvas().style.cursor = '';
    };
  });
  $effect(() => {
    const m = map;
    const at = pin;
    if (!m || !lib || !at) return;
    const el = document.createElement('span');
    el.className = 'stop-pin active placing';
    // Its own colour: the black pins are transfer stops, the others belong to a line.
    el.style.setProperty('--pin', 'var(--kind-stop)');
    el.style.setProperty('--pin-ink', 'var(--background)');
    el.innerHTML = `<span class="plate">${BUS_GLYPH}</span>`;
    const marker = new lib.Marker({
      element: el,
      anchor: 'bottom',
      subpixelPositioning: true,
      draggable: !!onplace
    })
      .setLngLat(at)
      .addTo(m);
    marker.on('dragend', () => {
      const { lng, lat } = marker.getLngLat();
      onplace?.([lng, lat]);
    });
    // Coordinates typed by hand can lie outside the part of the map that is on screen.
    if (!m.getBounds().contains(at))
      m.easeTo({ center: at, duration: prefersReducedMotion() ? 0 : 500 });
    return () => marker.remove();
  });

  const current = $derived(stops.find((stop) => stop.id === selected));
  const unplaced = $derived(stops.filter((stop) => !POSITIONS[stop.name]));
</script>

<figure
  class="network-map"
  class:preview={!interactive}
  class:picking={!!onplace}
  aria-hidden={interactive ? undefined : 'true'}
  aria-label={current ? `Mapa kampusu, vybraná zastávka ${current.name}` : 'Mapa kampusu'}
>
  <div class="canvas" class:painted bind:this={container}></div>
  {#if !painted && !failed}
    <div class="loading" out:fade={{ duration: motionMs(300) }}>
      <span class="loading-grid" aria-hidden="true"></span>
      {#if interactive}<span class="loading-label">Načítáme mapu…</span>{/if}
    </div>
  {/if}
  <span class="probe" bind:this={probe} hidden></span>
  {#if failed && interactive}
    <ul class="fallback" aria-label="Zastávky">
      {#each stops.filter((stop) => POSITIONS[stop.name]) as stop (stop.id)}
        <li>
          <button type="button" aria-pressed={stop.id === selected} onclick={() => onselect?.(stop)}
            >Vybrat zastávku {stop.name}</button
          >
        </li>
      {/each}
    </ul>
  {/if}
  {#if interactive && unplaced.length}
    <!-- Stops added through the API after the map data was drawn have no position yet. -->
    <div class="unplaced">
      <span>Bez polohy na mapě:</span>
      {#each unplaced as stop (stop.id)}
        <button type="button" aria-pressed={stop.id === selected} onclick={() => onselect?.(stop)}
          >{stop.name}</button
        >
      {/each}
    </div>
  {/if}
  {#if legend}
    <figcaption class="legend">
      {#each focusLines ?? LINE_IDS as id (id)}
        <LineBadge {id} />
      {/each}
    </figcaption>
  {/if}
</figure>

<style>
  .unplaced {
    position: absolute;
    left: 0.75rem;
    right: 0.75rem;
    top: 0.75rem;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--radius);
    background: var(--card);
    box-shadow: var(--shadow-pop);
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
  }
  .unplaced button {
    min-height: 2.25rem;
    padding-inline: 0.625rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  .unplaced button[aria-pressed='true'] {
    background: var(--sign-marker);
    color: var(--sign-marker-foreground);
  }
  .network-map {
    position: relative;
    margin: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: #f4f2ee;
    overflow: hidden;
    aspect-ratio: var(--map-ratio, 600 / 440);
    isolation: isolate;
  }
  :global(.dark) .network-map {
    background: #1b1d21;
  }
  .preview :global(.stop-pin) {
    pointer-events: none;
  }
  .network-map :global(.maplibregl-ctrl-attrib) {
    font-size: var(--fs-2xs);
    background: color-mix(in oklch, var(--background) 80%, transparent);
    color: var(--muted-foreground);
  }
  .network-map :global(.maplibregl-ctrl-attrib a) {
    color: inherit;
  }
  .canvas {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity var(--motion-slow) var(--ease-out);
  }
  .canvas.painted {
    opacity: 1;
  }
  /* Placeholder in the map's own colours: a faint street grid that drifts while tiles load. */
  .loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .loading-grid {
    position: absolute;
    inset: -40px;
    opacity: 0.5;
    background:
      repeating-linear-gradient(
        28deg,
        transparent 0 46px,
        color-mix(in oklch, var(--muted-foreground) 22%, transparent) 46px 48px
      ),
      repeating-linear-gradient(
        -62deg,
        transparent 0 70px,
        color-mix(in oklch, var(--muted-foreground) 16%, transparent) 70px 72px
      );
    animation: loading-pan 6s linear infinite;
  }
  @keyframes loading-pan {
    to {
      transform: translate(40px, 20px);
    }
  }
  .loading-label {
    position: relative;
    padding: 0.375rem 0.75rem;
    border-radius: var(--radius);
    background: color-mix(in oklch, var(--background) 85%, transparent);
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
  }
  @media (prefers-reduced-motion: reduce) {
    .loading-grid {
      animation: none;
    }
    .canvas {
      transition: none;
    }
  }
  .legend {
    position: absolute;
    top: 0.75rem;
    left: 0.875rem;
    display: flex;
    gap: 0.375rem;
    pointer-events: none;
  }
  .fallback {
    position: absolute;
    inset: 3rem 1rem 1rem;
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 0.375rem;
  }
  .fallback button {
    min-height: 2.75rem;
    padding: 0 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--background);
    font-size: var(--fs-sm);
  }
  .fallback button[aria-pressed='true'] {
    background: var(--foreground);
    color: var(--background);
  }

  /* Stop pins (created imperatively as MapLibre markers). */
  .network-map :global(.stop-pin) {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2.25rem;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    transition: opacity var(--motion-fast) var(--ease-out);
  }
  .network-map :global(.stop-pin .plate) {
    position: relative;
    display: grid;
    place-items: center;
    width: 1.375rem;
    height: 1.375rem;
    border-radius: var(--radius);
    background: var(--pin);
    color: var(--pin-ink);
    box-shadow: var(--shadow-pop);
    transform-origin: 50% 100%;
    transition: transform var(--motion-fast) var(--ease-out);
  }
  .network-map :global(.stop-pin .plate::after) {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -4px;
    width: 6px;
    height: 6px;
    margin-left: -3px;
    background: inherit;
    transform: rotate(45deg);
    z-index: -1;
  }
  .network-map :global(.stop-pin.transfer .plate),
  .network-map :global(.stop-pin.active .plate) {
    background: var(--foreground);
    color: var(--background);
  }
  .network-map :global(.stop-pin.transfer .plate rect + rect),
  .network-map :global(.stop-pin.active .plate rect + rect) {
    fill: var(--foreground);
  }
  /* The ground under the other pins can be picked too. */
  .picking :global(.stop-pin:not(.placing)) {
    pointer-events: none;
  }
  .network-map :global(.stop-pin.placing) {
    cursor: grab;
  }
  .network-map :global(.stop-pin.placing .plate) {
    background: var(--pin);
    color: var(--pin-ink);
  }
  .network-map :global(.stop-pin.placing .plate rect + rect) {
    fill: var(--pin);
  }
  .network-map :global(.stop-pin .stripes) {
    position: absolute;
    left: 3px;
    right: 3px;
    bottom: 2px;
    display: flex;
    height: 2px;
  }
  .network-map :global(.stop-pin .stripes i) {
    flex: 1;
  }
  .network-map :global(.stop-pin.hot .plate) {
    transform: scale(1.15);
  }
  .network-map :global(.stop-pin.active .plate) {
    transform: scale(1.3);
  }
  /* On the plate, because MapLibre sets the opacity of the marker itself. */
  .network-map :global(.stop-pin.faint .plate) {
    opacity: 0.45;
  }
  .network-map :global(.stop-pin.faint:hover .plate),
  .network-map :global(.stop-pin.faint:focus-visible .plate) {
    opacity: 1;
  }
  .network-map :global(.stop-pin.board .plate),
  .network-map :global(.stop-pin.alight .plate) {
    background: var(--foreground);
    color: var(--background);
    transform: scale(1.25);
  }
  .network-map :global(.stop-pin.board .plate rect + rect),
  .network-map :global(.stop-pin.alight .plate rect + rect) {
    fill: var(--foreground);
  }
  .network-map :global(.stop-pin.board .callout),
  .network-map :global(.stop-pin.alight .callout) {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  .network-map :global(.bus-pin) {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border: 2px solid var(--background);
    border-radius: 50%;
    background: var(--pin);
    color: var(--background);
    box-shadow:
      var(--shadow-pop),
      0 0 0 0 color-mix(in oklch, var(--pin) 60%, transparent);
    animation: bus-pulse 2s var(--ease-out) infinite;
  }
  .network-map :global(.bus-pin svg rect + rect) {
    fill: var(--pin);
  }
  @keyframes bus-pulse {
    70% {
      box-shadow:
        var(--shadow-pop),
        0 0 0 10px color-mix(in oklch, var(--pin) 0%, transparent);
    }
  }
  .network-map :global(.stop-pin.off-line) {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity var(--motion-normal) var(--ease-out),
      visibility 0s linear var(--motion-normal);
  }
  .network-map :global(.stop-pin:focus-visible) {
    outline: none;
  }
  .network-map :global(.stop-pin:focus-visible .plate) {
    box-shadow:
      0 0 0 2px var(--background),
      0 0 0 4px var(--ring);
  }
  .network-map :global(.stop-pin .callout) {
    position: absolute;
    bottom: calc(100% + 0.5rem);
    left: 50%;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--background);
    color: var(--foreground);
    font-size: var(--fs-sm);
    font-weight: var(--weight-strong);
    white-space: nowrap;
    box-shadow: var(--shadow-pop);
    opacity: 0;
    transform: translate(-50%, 4px);
    pointer-events: none;
    transition:
      opacity var(--motion-fast) var(--ease-out),
      transform var(--motion-fast) var(--ease-out);
  }
  .network-map :global(.stop-pin.active .callout),
  .network-map :global(.stop-pin.hot .callout),
  .network-map :global(.stop-pin:focus-visible .callout) {
    opacity: 1;
    transform: translate(-50%, 0);
  }

  /* Navigation control in the app's look. */
  .network-map :global(.maplibregl-ctrl-group) {
    border-radius: var(--radius);
    background: var(--background);
    box-shadow: 0 0 0 1px var(--border);
  }
  .network-map :global(.maplibregl-ctrl-group button + button) {
    border-top-color: var(--border);
  }
  :global(.dark) .network-map :global(.maplibregl-ctrl-icon) {
    filter: invert(1);
  }
  /* Phones: pinch zooms and two fingers tilt; the buttons would only sit under the sheet. */
  @media (max-width: 767px) {
    .network-map :global(.maplibregl-ctrl-group) {
      display: none;
    }
  }
  @media (pointer: coarse) {
    .network-map :global(.stop-pin) {
      width: 2.75rem;
      height: 2.75rem;
    }
    .network-map :global(.maplibregl-ctrl-group button) {
      width: 2.75rem;
      height: 2.75rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .network-map :global(.stop-pin),
    .network-map :global(.stop-pin .plate),
    .network-map :global(.stop-pin .callout) {
      transition: none;
    }
    .network-map :global(.bus-pin) {
      animation: none;
    }
  }
</style>
