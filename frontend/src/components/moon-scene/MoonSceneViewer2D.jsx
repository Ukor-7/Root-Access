/**
 * Moon Scene Engine · MoonSceneViewer2D
 * Proyecto Moon Root — equipo Root Access
 *
 * Plano 2D en SVG generado a partir del mismo JSON de escena que el visor 3D.
 * Zoom con rueda, desplazamiento arrastrando, selección con clic o teclado.
 *
 * Es independiente de Three.js: puede usarse solo o junto a MoonSceneViewer3D
 * compartiendo `selectedId` / `onSelect`.
 *
 * NOTA: las construcciones son propuestas conceptuales, no planos estructurales certificados.
 *
 * Coordenadas: metros, origen en la esquina superior izquierda del terreno,
 * x → derecha, y → abajo, position = centro del objeto, rotación en grados (horario).
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import './MoonSceneViewer.css';

/* ------------------------------------------------------------------ */
/* Esquema y utilidades deterministas (idénticas al visor 3D)          */
/* ------------------------------------------------------------------ */

const TYPES = ['house', 'building', 'garage', 'pool', 'garden', 'path', 'crop', 'greenhouse', 'corral',
  'site_fence', 'site_wall', 'site_tree', 'site_vegetation', 'site_access', 'site_building', 'site_obstacle'];

const LABELS = {
  house: 'Casa',
  building: 'Edificio',
  garage: 'Cochera',
  pool: 'Piscina',
  garden: 'Jardín',
  path: 'Camino',
  crop: 'Sembradío',
  greenhouse: 'Invernadero',
  corral: 'Corral',
  site_fence: 'Cerca existente',
  site_wall: 'Muro existente',
  site_tree: 'Árbol existente',
  site_vegetation: 'Vegetación existente',
  site_access: 'Acceso existente',
  site_building: 'Construcción existente',
  site_obstacle: 'Obstáculo existente',
  unknown: 'Objeto',
};

const DEFAULTS = {
  house: { width: 10, depth: 8, levels: 1, height: (l) => l * 3, color: '#e9dfcc' },
  building: { width: 16, depth: 12, levels: 4, height: (l) => l * 3.2, color: '#5d7f99' },
  garage: { width: 6, depth: 6, levels: 1, height: () => 2.8, color: '#cfc8bb' },
  pool: { width: 8, depth: 4, levels: 1, height: () => 1.5, color: '#3fa7d6' },
  garden: { width: 10, depth: 10, levels: 1, height: () => 5, color: '#5f9e4a' },
  path: { width: 2, depth: 12, levels: 1, height: () => 0.05, color: '#bdb19b' },
  crop: { width: 20, depth: 12, levels: 1, height: () => 0.6, color: '#6b4a2f' },
  greenhouse: { width: 8, depth: 20, levels: 1, height: () => 3.5, color: '#e6f2f0' },
  corral: { width: 14, depth: 10, levels: 1, height: () => 1.5, color: '#a5825a' },
  unknown: { width: 4, depth: 4, levels: 1, height: () => 2, color: '#888888' },
  site_fence: { width: 0.15, depth: 10, levels: 1, height: () => 1.8, color: '#8d8d92' },
  site_wall: { width: 0.25, depth: 10, levels: 1, height: () => 2.2, color: '#914533' },
  site_tree: { width: 3, depth: 3, levels: 1, height: () => 5, color: '#31682e' },
  site_vegetation: { width: 2, depth: 2, levels: 1, height: () => 1.2, color: '#477d32' },
  site_access: { width: 3, depth: 1.5, levels: 1, height: () => 0.05, color: '#babbb5' },
  site_building: { width: 5, depth: 5, levels: 1, height: () => 3, color: '#b9b3a8' },
  site_obstacle: { width: 1.5, depth: 1.5, levels: 1, height: () => 1, color: '#7a7a7a' },
};

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeScene(raw) {
  const t = raw?.terrain ?? {};
  const terrain = {
    name: t.name ?? 'Terreno',
    width: Math.max(1, num(t.width, 50)),
    depth: Math.max(1, num(t.depth ?? t.length, 50)),
    groundColor: t.groundColor ?? '#6e7b4e',
    units: t.units ?? 'm',
  };
  const list = Array.isArray(raw?.objects) ? raw.objects : [];
  const objects = list.map((o, i) => {
    const type = TYPES.includes(o?.type) ? o.type : 'unknown';
    const d = DEFAULTS[type];
    const props = o?.props && typeof o.props === 'object' ? o.props : {};
    const levels = Math.max(1, Math.round(num(o?.levels ?? props.levels, d.levels)));
    return {
      id: String(o?.id ?? `${type}-${i + 1}`),
      type,
      name: o?.name ?? `${LABELS[type]} ${i + 1}`,
      x: num(o?.position?.x ?? o?.x, terrain.width / 2),
      y: num(o?.position?.y ?? o?.y, terrain.depth / 2),
      width: Math.max(0.2, num(o?.size?.width ?? o?.width, d.width)),
      depth: Math.max(0.2, num(o?.size?.depth ?? o?.size?.length ?? o?.depth, d.depth)),
      height: Math.max(0.01, num(o?.height, d.height(levels))),
      rotation: num(o?.rotation, 0),
      levels,
      color: o?.color ?? d.color,
      props,
    };
  });
  return { terrain, objects };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getGardenTrees(o) {
  const rng = mulberry32(hashString(o.id));
  const area = o.width * o.depth;
  const count = Math.max(0, Math.min(60, Math.round(num(o.props.trees, area / 30))));
  const margin = Math.min(1.2, Math.min(o.width, o.depth) / 4);
  const maxR = Math.min(o.width, o.depth) / 3;
  const trees = [];
  for (let i = 0; i < count; i++) {
    trees.push({
      x: (rng() - 0.5) * (o.width - 2 * margin),
      z: (rng() - 0.5) * (o.depth - 2 * margin),
      r: Math.min(0.7 + rng() * 0.9, maxR),
    });
  }
  return trees;
}

function getCropRows(o) {
  const along = o.props.direction === 'x' || o.props.direction === 'y'
    ? o.props.direction
    : o.width >= o.depth ? 'x' : 'y';
  const across = along === 'x' ? o.depth : o.width;
  const length = along === 'x' ? o.width : o.depth;
  const spacing = Math.max(0.3, num(o.props.rowSpacing, 0.9));
  const rows = Math.max(1, Math.min(400, Math.round(num(o.props.rows, Math.floor(across / spacing)))));
  const step = across / rows;
  const offsets = Array.from({ length: rows }, (_, i) => -across / 2 + step * (i + 0.5));
  return { along, across, length, step, offsets };
}

function getCorralSegments(o) {
  const w = o.width / 2;
  const d = o.depth / 2;
  const gate = ['north', 'south', 'east', 'west', 'none'].includes(o.props.gate) ? o.props.gate : 'south';
  const sides = {
    north: [-w, -d, w, -d],
    east: [w, -d, w, d],
    south: [w, d, -w, d],
    west: [-w, d, -w, -d],
  };
  const segments = [];
  Object.entries(sides).forEach(([name, s]) => {
    if (name !== gate) {
      segments.push(s);
      return;
    }
    const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
    const gw = Math.min(num(o.props.gateWidth, 3), len * 0.8);
    const t1 = (len - gw) / 2 / len;
    const t2 = 1 - t1;
    const lerp = (t) => [s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t];
    segments.push([s[0], s[1], ...lerp(t1)]);
    segments.push([...lerp(t2), s[2], s[3]]);
  });
  return segments;
}

function niceLength(target) {
  const pow = 10 ** Math.floor(Math.log10(target));
  const n = target / pow;
  const nice = n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10;
  return nice * pow;
}

const fmt = (v) => `${Number(v.toFixed(2))}`;

/** Gira 180° el texto si quedaría de cabeza con el ángulo total dado. */
function flip(angle) {
  const a = ((angle % 360) + 360) % 360;
  return a > 90 && a <= 270 ? 180 : 0;
}

/* ------------------------------------------------------------------ */
/* Dibujo de cada tipo (coordenadas locales centradas en el objeto)    */
/* ------------------------------------------------------------------ */

const NS = { vectorEffect: 'non-scaling-stroke' };

function ObjectShape({ o, pid }) {
  const w = o.width;
  const d = o.depth;
  const hw = w / 2;
  const hd = d / 2;
  const base = (
    <rect x={-hw} y={-hd} width={w} height={d} fill={o.color} className="msv-plan__body" {...NS} />
  );

  switch (o.type) {
    case 'house': {
      const roof = o.props.roof ?? 'gable';
      const alongX = w >= d;
      let roofLines = null;
      if (roof === 'flat') {
        const m = Math.min(0.4, Math.min(w, d) * 0.08);
        roofLines = <rect x={-hw + m} y={-hd + m} width={w - 2 * m} height={d - 2 * m} className="msv-plan__line msv-plan__line--dash" {...NS} />;
      } else if (roof === 'hip') {
        const r = alongX ? Math.max(0, hw - hd) : Math.max(0, hd - hw);
        const [a, b] = alongX ? [[-r, 0], [r, 0]] : [[0, -r], [0, r]];
        roofLines = (
          <g className="msv-plan__line">
            <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} {...NS} />
            <line x1={-hw} y1={-hd} x2={a[0]} y2={a[1]} {...NS} />
            <line x1={-hw} y1={hd} x2={a[0]} y2={a[1]} {...NS} />
            <line x1={hw} y1={-hd} x2={b[0]} y2={b[1]} {...NS} />
            <line x1={hw} y1={hd} x2={b[0]} y2={b[1]} {...NS} />
          </g>
        );
      } else {
        roofLines = alongX
          ? <line x1={-hw} y1={0} x2={hw} y2={0} className="msv-plan__line" {...NS} />
          : <line x1={0} y1={-hd} x2={0} y2={hd} className="msv-plan__line" {...NS} />;
      }
      return (
        <>
          {base}
          {roofLines}
          <line x1={-0.5} y1={hd} x2={0.5} y2={hd} className="msv-plan__door" {...NS} />
        </>
      );
    }

    case 'building': {
      const m = Math.min(0.6, Math.min(w, d) * 0.06);
      return (
        <>
          {base}
          <rect x={-hw} y={-hd} width={w} height={d} fill={`url(#${pid}-hatch)`} />
          <rect x={-hw + m} y={-hd + m} width={w - 2 * m} height={d - 2 * m} className="msv-plan__line" {...NS} />
        </>
      );
    }

    case 'garage': {
      const doors = Math.max(1, Math.round(num(o.props.doors, Math.floor(w / 3.2))));
      const slot = w / doors;
      const doorW = Math.min(2.8, slot - 0.5);
      const carW = Math.min(1.9, slot - 0.7);
      const carL = Math.min(4.4, d - 0.8);
      return (
        <>
          {base}
          {Array.from({ length: doors }, (_, i) => {
            const cx = -hw + slot * (i + 0.5);
            return (
              <g key={i}>
                <line x1={cx - doorW / 2} y1={hd} x2={cx + doorW / 2} y2={hd} className="msv-plan__door" {...NS} />
                {carW > 0.8 && carL > 2 && (
                  <rect x={cx - carW / 2} y={-carL / 2} width={carW} height={carL} rx={0.5} className="msv-plan__line msv-plan__line--dash" {...NS} />
                )}
              </g>
            );
          })}
        </>
      );
    }

    case 'pool': {
      const c = Math.min(0.45, Math.min(w, d) / 6);
      const iw = w - 2 * c;
      const id = d - 2 * c;
      const waves = Math.max(1, Math.floor(id / 1.2));
      return (
        <>
          <rect x={-hw} y={-hd} width={w} height={d} fill={o.props.copingColor ?? '#e7e1d4'} className="msv-plan__body" {...NS} />
          <rect x={-hw + c} y={-hd + c} width={iw} height={id} fill={o.color} className="msv-plan__water" {...NS} />
          {Array.from({ length: waves }, (_, i) => {
            const y = -hd + c + (id / (waves + 1)) * (i + 1);
            const x0 = -hw + c + iw * 0.15;
            const x1 = -hw + c + iw * 0.85;
            const amp = Math.min(0.12, id * 0.03);
            const seg = (x1 - x0) / 4;
            return (
              <path
                key={i}
                d={`M${x0},${y} q${seg / 2},${-amp} ${seg},0 t${seg},0 t${seg},0 t${seg},0`}
                className="msv-plan__wave"
                {...NS}
              />
            );
          })}
        </>
      );
    }

    case 'garden': {
      const trees = getGardenTrees(o);
      return (
        <>
          {base}
          {o.props.hedge !== false && (
            <rect x={-hw + 0.2} y={-hd + 0.2} width={w - 0.4} height={d - 0.4} className="msv-plan__hedge" {...NS} />
          )}
          {trees.map((t, i) => (
            <g key={i}>
              <circle cx={t.x} cy={t.z} r={t.r} className="msv-plan__tree" {...NS} />
              <circle cx={t.x} cy={t.z} r={Math.min(0.12, t.r * 0.2)} className="msv-plan__trunk" />
            </g>
          ))}
        </>
      );
    }

    case 'path': {
      const alongX = w >= d;
      const length = alongX ? w : d;
      const n = Math.floor(length / 1.2);
      return (
        <>
          {base}
          {Array.from({ length: Math.max(0, n - 1) }, (_, i) => {
            const t = -length / 2 + (length / n) * (i + 1);
            return alongX
              ? <line key={i} x1={t} y1={-hd} x2={t} y2={hd} className="msv-plan__joint" {...NS} />
              : <line key={i} x1={-hw} y1={t} x2={hw} y2={t} className="msv-plan__joint" {...NS} />;
          })}
        </>
      );
    }

    case 'crop': {
      const rows = getCropRows(o);
      return (
        <>
          {base}
          {rows.offsets.map((off, i) => (rows.along === 'x'
            ? <line key={i} x1={-hw + 0.2} y1={off} x2={hw - 0.2} y2={off} className="msv-plan__furrow" {...NS} />
            : <line key={i} x1={off} y1={-hd + 0.2} x2={off} y2={hd - 0.2} className="msv-plan__furrow" {...NS} />))}
        </>
      );
    }

    case 'greenhouse': {
      const alongX = w >= d;
      const length = alongX ? w : d;
      const ribs = Math.max(2, Math.round(length / 2));
      return (
        <>
          <rect x={-hw} y={-hd} width={w} height={d} fill={o.color} className="msv-plan__body msv-plan__body--glass" {...NS} />
          {Array.from({ length: ribs - 1 }, (_, i) => {
            const t = -length / 2 + (length / ribs) * (i + 1);
            return alongX
              ? <line key={i} x1={t} y1={-hd} x2={t} y2={hd} className="msv-plan__rib" {...NS} />
              : <line key={i} x1={-hw} y1={t} x2={hw} y2={t} className="msv-plan__rib" {...NS} />;
          })}
          {alongX
            ? <line x1={-hw} y1={0} x2={hw} y2={0} className="msv-plan__line msv-plan__line--dash" {...NS} />
            : <line x1={0} y1={-hd} x2={0} y2={hd} className="msv-plan__line msv-plan__line--dash" {...NS} />}
        </>
      );
    }

    case 'corral': {
      const segments = getCorralSegments(o);
      const spacing = Math.max(0.8, num(o.props.postSpacing, 2.5));
      const posts = [];
      segments.forEach(([x1, y1, x2, y2]) => {
        const len = Math.hypot(x2 - x1, y2 - y1);
        const n = Math.max(1, Math.round(len / spacing));
        for (let i = 0; i <= n; i++) posts.push([x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]);
      });
      return (
        <>
          <rect x={-hw} y={-hd} width={w} height={d} fill={o.props.groundColor ?? '#a98a62'} className="msv-plan__body msv-plan__body--soft" />
          {segments.map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={o.color} className="msv-plan__fence" {...NS} />
          ))}
          {posts.map(([x, y], i) => (
            <rect key={i} x={x - 0.12} y={y - 0.12} width={0.24} height={0.24} fill={o.color} />
          ))}
        </>
      );
    }

    case 'site_fence':
    case 'site_wall':
      return <rect x={-hw} y={-hd} width={w} height={d} fill={o.color} className="msv-plan__existing" {...NS} />;

    case 'site_tree':
      return (
        <>
          <circle r={Math.max(0.6, Math.min(hw, hd))} fill={o.color} fillOpacity={0.85} className="msv-plan__existing" {...NS} />
          <circle r={0.2} fill="#6b4c34" />
        </>
      );

    case 'site_vegetation':
    case 'site_access':
    case 'site_building':
    case 'site_obstacle':
      return <rect x={-hw} y={-hd} width={w} height={d} fill={o.color} fillOpacity={o.type === 'site_access' ? 0.6 : 0.8} className="msv-plan__existing" {...NS} />;

    default:
      return (
        <>
          {base}
          <line x1={-hw} y1={-hd} x2={hw} y2={hd} className="msv-plan__line" {...NS} />
          <line x1={hw} y1={-hd} x2={-hw} y2={hd} className="msv-plan__line" {...NS} />
        </>
      );
  }
}

/* ------------------------------------------------------------------ */
/* Componente                                                          */
/* ------------------------------------------------------------------ */

/**
 * @param {object}   props
 * @param {object}   props.scene        JSON de escena ({ terrain, objects }).
 * @param {string=}  props.selectedId   Selección controlada (opcional).
 * @param {function=} props.onSelect    (id | null, objeto | null) => void
 * @param {number|string=} props.height Alto del visor (por defecto 520).
 * @param {boolean=} props.showLabels   Etiquetas iniciales (se pueden alternar).
 * @param {boolean=} props.showLegend   Muestra la leyenda de tipos.
 * @param {string=}  props.className    Clase extra para el contenedor.
 */
export default function MoonSceneViewer2D({
  scene,
  selectedId,
  onSelect,
  height = 520,
  showLabels: showLabelsInitial = true,
  showLegend = true,
  className = '',
  backgroundImage = null,
}) {
  const data = useMemo(() => normalizeScene(scene), [scene]);
  const { terrain, objects } = data;
  const pid = `msv${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [internalSel, setInternalSel] = useState(null);
  const isControlled = selectedId !== undefined;
  const sel = isControlled ? selectedId : internalSel;
  const [showLabels, setShowLabels] = useState(showLabelsInitial);

  const svgRef = useRef(null);
  const wrapRef = useRef(null);
  const dragRef = useRef(null);
  const [size, setSize] = useState({ w: 800, h: 520 });

  const pad = Math.max(3, Math.max(terrain.width, terrain.depth) * 0.08);
  const fitBox = useCallback(
    () => ({ x: -pad, y: -pad, w: terrain.width + pad * 2, h: terrain.depth + pad * 2 }),
    [terrain.width, terrain.depth, pad],
  );
  const [vb, setVb] = useState(fitBox);
  useEffect(() => { setVb(fitBox()); }, [fitBox]);

  const select = useCallback((id) => {
    if (!isControlled) setInternalSel(id);
    onSelect?.(id, objects.find((o) => o.id === id) ?? null);
  }, [isControlled, onSelect, objects]);

  // tamaño del contenedor (para la barra de escala)
  useEffect(() => {
    const el = wrapRef.current;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth || 1, h: el.clientHeight || 1 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toSvg = (clientX, clientY, inverse) => {
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    return pt.matrixTransform(inverse ?? svg.getScreenCTM().inverse());
  };

  const zoomAt = useCallback((factor, cx, cy) => {
    setVb((v) => {
      const maxW = (terrain.width + pad * 2) * 4;
      const nw = Math.min(maxW, Math.max(2, v.w * factor));
      const k = nw / v.w;
      const px = cx ?? v.x + v.w / 2;
      const py = cy ?? v.y + v.h / 2;
      return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, w: v.w * k, h: v.h * k };
    });
  }, [terrain.width, pad]);

  // rueda: listener no pasivo para poder evitar el scroll de la página
  useEffect(() => {
    const svg = svgRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      const p = toSvg(e.clientX, e.clientY);
      zoomAt(e.deltaY > 0 ? 1.12 : 1 / 1.12, p.x, p.y);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const target = e.target.closest?.('[data-obj-id]');
    const inverse = svgRef.current.getScreenCTM().inverse();
    dragRef.current = {
      id: target ? target.getAttribute('data-obj-id') : null,
      sx: e.clientX,
      sy: e.clientY,
      start: toSvg(e.clientX, e.clientY, inverse),
      inverse,
      vb0: vb,
      moved: false,
    };
    svgRef.current.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) d.moved = true;
    if (!d.moved) return;
    const p = toSvg(e.clientX, e.clientY, d.inverse);
    setVb({ ...d.vb0, x: d.vb0.x - (p.x - d.start.x), y: d.vb0.y - (p.y - d.start.y) });
  };

  const onPointerUp = (e) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (svgRef.current.hasPointerCapture?.(e.pointerId)) svgRef.current.releasePointerCapture(e.pointerId);
    if (d && !d.moved) select(d.id);
  };

  // escala visual
  const pxPerM = Math.min(size.w / vb.w, size.h / vb.h);
  const scaleM = niceLength(100 / pxPerM);
  const gridStep = (() => {
    const R = Math.max(terrain.width, terrain.depth);
    return R > 80 ? 10 : R > 30 ? 5 : R > 12 ? 2 : 1;
  })();
  const fontM = (v) => Math.max(11 / pxPerM, Math.min(v, 16 / pxPerM));

  const selected = objects.find((o) => o.id === sel) ?? null;
  const presentTypes = [...new Set(objects.map((o) => o.type))];
  const dimOff = pad * 0.45;
  const dimFont = 12 / pxPerM;

  return (
    <div
      ref={wrapRef}
      className={`msv-root msv-viewer msv-viewer--2d ${className}`.trim()}
      style={{ height }}
    >
      <svg
        ref={svgRef}
        className="msv-plan"
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
        role="img"
        aria-label={`Plano de ${terrain.name}, ${terrain.width} por ${terrain.depth} metros`}
      >
        <defs>
          <pattern id={`${pid}-grid`} width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
            <path d={`M${gridStep},0 L0,0 0,${gridStep}`} className="msv-plan__grid" {...NS} />
          </pattern>
          <pattern id={`${pid}-hatch`} width={0.9} height={0.9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={0.9} className="msv-plan__hatch" {...NS} />
          </pattern>
        </defs>

        {/* terreno */}
        <rect x={0} y={0} width={terrain.width} height={terrain.depth} fill={terrain.groundColor} className="msv-plan__terrain" />
        {backgroundImage?.src && (() => {
          // Foto aérea como referencia del plano (alineación manual, no exacta).
          const sc = num(backgroundImage.scale, 1);
          const iw = terrain.width * sc;
          const ih = terrain.depth * sc;
          const ox = num(backgroundImage.offsetX, 0) * terrain.width;
          const oy = num(backgroundImage.offsetY, 0) * terrain.depth;
          const rot = num(backgroundImage.rotation, 0);
          return (
            <image href={backgroundImage.src} x={(terrain.width - iw) / 2 + ox} y={(terrain.depth - ih) / 2 + oy}
              width={iw} height={ih} preserveAspectRatio="none" opacity={num(backgroundImage.opacity, 0.6)}
              transform={`rotate(${rot} ${terrain.width / 2} ${terrain.depth / 2})`} pointerEvents="none" />
          );
        })()}
        <rect x={0} y={0} width={terrain.width} height={terrain.depth} fill={`url(#${pid}-grid)`} />
        <rect x={0} y={0} width={terrain.width} height={terrain.depth} className="msv-plan__boundary" {...NS} />

        {/* cotas del terreno */}
        <g className="msv-plan__dim">
          <line x1={0} y1={-dimOff} x2={terrain.width} y2={-dimOff} {...NS} />
          <line x1={0} y1={-dimOff - 0.4} x2={0} y2={-dimOff + 0.4} {...NS} />
          <line x1={terrain.width} y1={-dimOff - 0.4} x2={terrain.width} y2={-dimOff + 0.4} {...NS} />
          <text x={terrain.width / 2} y={-dimOff - dimFont * 0.5} fontSize={dimFont} textAnchor="middle">
            {fmt(terrain.width)} {terrain.units}
          </text>
          <line x1={-dimOff} y1={0} x2={-dimOff} y2={terrain.depth} {...NS} />
          <line x1={-dimOff - 0.4} y1={0} x2={-dimOff + 0.4} y2={0} {...NS} />
          <line x1={-dimOff - 0.4} y1={terrain.depth} x2={-dimOff + 0.4} y2={terrain.depth} {...NS} />
          <text
            x={-dimOff - dimFont * 0.5}
            y={terrain.depth / 2}
            fontSize={dimFont}
            textAnchor="middle"
            transform={`rotate(-90 ${-dimOff - dimFont * 0.5} ${terrain.depth / 2})`}
          >
            {fmt(terrain.depth)} {terrain.units}
          </text>
        </g>

        {/* objetos */}
        {objects.map((o) => {
          const isSel = o.id === sel;
          return (
            <g
              key={o.id}
              data-obj-id={o.id}
              className={`msv-plan__obj msv-plan__obj--${o.type} ${isSel ? 'is-selected' : ''}`}
              transform={`translate(${o.x} ${o.y}) rotate(${o.rotation})`}
              tabIndex={0}
              role="button"
              aria-pressed={isSel}
              aria-label={`${LABELS[o.type]}: ${o.name}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(o.id); }
                if (e.key === 'Escape') select(null);
              }}
            >
              <title>{`${o.name} · ${fmt(o.width)} × ${fmt(o.depth)} m`}</title>
              <ObjectShape o={o} pid={pid} />
              <rect
                x={-o.width / 2}
                y={-o.depth / 2}
                width={o.width}
                height={o.depth}
                className="msv-plan__outline"
                {...NS}
              />
            </g>
          );
        })}

        {/* etiquetas (sin rotar, legibles) */}
        {showLabels && objects.map((o) => {
          const fs = fontM(Math.min(o.width, o.depth) * 0.16);
          const extra = o.type === 'house' || o.type === 'building' ? ` · N${o.levels}` : '';
          return (
            <text
              key={`l-${o.id}`}
              x={o.x}
              y={o.y}
              fontSize={fs}
              className={`msv-plan__label ${o.id === sel ? 'is-selected' : ''}`}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {o.name}{extra}
            </text>
          );
        })}

        {/* cotas del objeto seleccionado */}
        {selected && (
          <g transform={`translate(${selected.x} ${selected.y}) rotate(${selected.rotation})`} className="msv-plan__seldim">
            <line x1={-selected.width / 2} y1={-selected.depth / 2 - 0.8} x2={selected.width / 2} y2={-selected.depth / 2 - 0.8} {...NS} />
            <text
              x={0}
              y={-selected.depth / 2 - 0.8 - dimFont * 0.4}
              fontSize={dimFont}
              textAnchor="middle"
              transform={`rotate(${flip(selected.rotation)} 0 ${-selected.depth / 2 - 0.8 - dimFont * 0.4})`}
            >
              {fmt(selected.width)} m
            </text>
            <line x1={selected.width / 2 + 0.8} y1={-selected.depth / 2} x2={selected.width / 2 + 0.8} y2={selected.depth / 2} {...NS} />
            <text
              x={selected.width / 2 + 0.8 + dimFont * 0.5}
              y={0}
              fontSize={dimFont}
              textAnchor="middle"
              transform={`rotate(${90 + flip(selected.rotation + 90)} ${selected.width / 2 + 0.8 + dimFont * 0.5} 0)`}
            >
              {fmt(selected.depth)} m
            </text>
          </g>
        )}
      </svg>

      <div className="msv-toolbar" role="toolbar" aria-label="Controles del plano">
        <button type="button" className="msv-btn" onClick={() => zoomAt(1 / 1.3)} title="Acercar">+</button>
        <button type="button" className="msv-btn" onClick={() => zoomAt(1.3)} title="Alejar">−</button>
        <button type="button" className="msv-btn" onClick={() => setVb(fitBox())} title="Encuadrar terreno">Encuadrar</button>
        <button
          type="button"
          className={`msv-btn ${showLabels ? 'is-active' : ''}`}
          onClick={() => setShowLabels((v) => !v)}
          title="Mostrar u ocultar etiquetas"
        >
          Etiquetas
        </button>
      </div>

      <div className="msv-north" aria-hidden="true"><span>N</span>▲</div>

      <div className="msv-scale" aria-hidden="true">
        <div className="msv-scale__bar" style={{ width: scaleM * pxPerM }} />
        <span>{fmt(scaleM)} m</span>
      </div>

      {showLegend && presentTypes.length > 0 && (
        <ul className="msv-legend">
          {presentTypes.map((t) => {
            const sample = objects.find((o) => o.type === t);
            return (
              <li key={t}>
                <i style={{ background: t === 'pool' ? sample.color : t === 'corral' ? sample.props.groundColor ?? '#a98a62' : sample.color }} />
                {LABELS[t]}
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <div className="msv-info msv-info--compact" aria-live="polite">
          <div className="msv-info__type">{LABELS[selected.type]}</div>
          <div className="msv-info__name">{selected.name}</div>
          <div className="msv-info__meta">
            {fmt(selected.width)} × {fmt(selected.depth)} m · h {fmt(selected.height)} m · {fmt(selected.rotation)}°
          </div>
        </div>
      )}
    </div>
  );
}
