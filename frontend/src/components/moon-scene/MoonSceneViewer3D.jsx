/**
 * Moon Scene Engine · MoonSceneViewer3D
 * Proyecto Moon Root — equipo Root Access
 *
 * Visualizador 3D procedural (React 19 + Three.js) que recibe un JSON de escena
 * (terreno + objetos) y genera un modelo interactivo: órbita, zoom y selección.
 *
 * Todas las geometrías se generan por código: no hay modelos externos,
 * texturas descargadas ni servicios de pago.
 *
 * NOTA: las construcciones son propuestas conceptuales, no planos estructurales certificados.
 *
 * Convenciones de coordenadas (compartidas con MoonSceneViewer2D):
 *  - Unidades: metros.
 *  - Origen (0,0) en la esquina superior izquierda del terreno visto en planta.
 *  - position.x crece hacia la derecha (este), position.y hacia abajo (sur).
 *  - position es el CENTRO del objeto.
 *  - size.width = medida en X local, size.depth = medida en Y local (fondo).
 *  - rotation en grados, sentido horario visto en planta.
 *  - El "frente" de cada objeto (puerta, portón) mira hacia +Y local (sur).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './MoonSceneViewer.css';
import MoonSceneViewer2D from './MoonSceneViewer2D.jsx';

// Estilos de presentación del visor: solo contornos de color, no alteran datos.
const STYLE_COLORS = { cyan: '#22e4ff', magenta: '#ff2bd6', lime: '#b6ff1f', amber: '#ffb21f', blue: '#2f7bff' };

/* ------------------------------------------------------------------ */
/* Esquema, normalización y utilidades deterministas                   */
/* (misma lógica que en MoonSceneViewer2D para que 2D y 3D coincidan)  */
/* ------------------------------------------------------------------ */

export const MOON_OBJECT_TYPES = [
  'house', 'building', 'garage', 'pool', 'garden', 'path', 'crop', 'greenhouse', 'corral',
  // Elementos EXISTENTES del terreno (Moon Vision), no construcciones nuevas.
  'site_fence', 'site_wall', 'site_tree', 'site_vegetation', 'site_access', 'site_building', 'site_obstacle',
];

export const MOON_TYPE_LABELS = {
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

const TYPE_DEFAULTS = {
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

/** Valida y completa la escena con valores por defecto. Nunca lanza errores. */
export function normalizeScene(raw) {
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
    const type = MOON_OBJECT_TYPES.includes(o?.type) ? o.type : 'unknown';
    const d = TYPE_DEFAULTS[type];
    const props = o?.props && typeof o.props === 'object' ? o.props : {};
    const levels = Math.max(1, Math.round(num(o?.levels ?? props.levels, d.levels)));
    return {
      id: String(o?.id ?? `${type}-${i + 1}`),
      type,
      rawType: o?.type,
      name: o?.name ?? `${MOON_TYPE_LABELS[type]} ${i + 1}`,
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

/** Árboles del jardín (posiciones locales deterministas a partir del id). */
export function getGardenTrees(o) {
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
  return { trees, rng };
}

/** Surcos del sembradío: dirección, separación y desplazamientos locales. */
export function getCropRows(o) {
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

/** Segmentos de cerca del corral [x1, z1, x2, z2] con hueco para el portón. */
export function getCorralSegments(o) {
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

/* ------------------------------------------------------------------ */
/* Primitivas                                                          */
/* ------------------------------------------------------------------ */

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, ...opts });
}

/** Caja con base apoyada en y (no centrada verticalmente). */
function addBox(group, w, h, d, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y + h / 2, z);
  group.add(mesh);
  return mesh;
}

function noRaycast(obj) {
  obj.raycast = () => {};
  return obj;
}

/** Ventanas en las cuatro fachadas de un volumen rectangular. */
function addWindows(group, w, d, baseY, levelH, glass, skipFrontCenter) {
  const winH = Math.min(1.3, levelH * 0.45);
  const sill = Math.min(0.9, levelH * 0.3);
  const winW = 1.1;
  const faces = [
    { len: w, along: 'x', pos: d / 2 },
    { len: w, along: 'x', pos: -d / 2 },
    { len: d, along: 'z', pos: w / 2 },
    { len: d, along: 'z', pos: -w / 2 },
  ];
  faces.forEach((f, fi) => {
    const n = Math.floor((f.len - 0.8) / 2.4);
    if (n < 1) return;
    const step = f.len / n;
    for (let i = 0; i < n; i++) {
      const t = -f.len / 2 + step * (i + 0.5);
      if (skipFrontCenter && fi === 0 && Math.abs(t) < 1.0) continue;
      const out = f.pos + Math.sign(f.pos) * 0.03;
      const m = f.along === 'x'
        ? addBox(group, winW, winH, 0.06, t, baseY + sill, out, glass)
        : addBox(group, 0.06, winH, winW, out, baseY + sill, t, glass);
      noRaycast(m);
    }
  });
}

function buildRoof(group, o, topY) {
  const style = o.props.roof ?? 'gable';
  const oh = 0.4;
  const roofMat = mat(o.props.roofColor ?? '#8c3d2e', { roughness: 0.7 });
  if (style === 'flat') {
    addBox(group, o.width + 0.3, 0.25, o.depth + 0.3, 0, topY, 0, mat('#4a4d57'));
    return;
  }
  const rh = num(o.props.roofHeight, Math.min(o.width, o.depth) * 0.35);
  if (style === 'hip') {
    const geo = new THREE.ConeGeometry(Math.SQRT1_2, rh, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.scale(o.width + oh * 2, 1, o.depth + oh * 2);
    const roof = new THREE.Mesh(geo, roofMat);
    roof.position.y = topY + rh / 2;
    group.add(roof);
    return;
  }
  // gable (dos aguas): cumbrera paralela al lado más largo
  const alongX = o.width >= o.depth;
  const across = (alongX ? o.depth : o.width) + oh * 2;
  const length = (alongX ? o.width : o.depth) + oh * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-across / 2, 0);
  shape.lineTo(across / 2, 0);
  shape.lineTo(0, rh);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  if (alongX) geo.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(geo, roofMat);
  roof.position.y = topY;
  group.add(roof);
}

/* ------------------------------------------------------------------ */
/* Constructores por tipo                                              */
/* ------------------------------------------------------------------ */

const builders = {
  // ---- Elementos existentes (alturas visuales conceptuales) ----
  site_fence(o) {
    const g = new THREE.Group();
    const alongX = o.width >= o.depth;
    const len = alongX ? o.width : o.depth;
    const color = mat(o.color, { roughness: 0.9 });
    const posts = Math.max(2, Math.round(len / 2.5) + 1);
    for (let i = 0; i < posts; i++) {
      const t = -len / 2 + (len * i) / (posts - 1);
      addBox(g, 0.12, o.height, 0.12, alongX ? t : 0, 0, alongX ? 0 : t, color);
    }
    const wood = /madera|wood/i.test(o.props.material || '') || o.props.kind === 'wood';
    if (wood) {
      [0.3, 0.75, 1.2, 1.6].filter((h) => h < o.height).forEach((h) =>
        addBox(g, alongX ? len : 0.05, 0.18, alongX ? 0.05 : len, 0, h, 0, color));
    } else {
      addBox(g, alongX ? len : 0.03, o.height * 0.95, alongX ? 0.03 : len, 0, 0, 0,
        mat(o.color, { transparent: true, opacity: 0.55, roughness: 0.6 }));
    }
    return g;
  },

  site_wall(o) {
    const g = new THREE.Group();
    const alongX = o.width >= o.depth;
    const len = alongX ? o.width : o.depth;
    const t = 0.25;
    addBox(g, alongX ? len : t, o.height, alongX ? t : len, 0, 0, 0, mat(o.color, { roughness: 1 }));
    const mortar = mat('#d8cfc2', { roughness: 1 });
    for (let h = 0.3; h < o.height; h += 0.3) {
      noRaycast(addBox(g, alongX ? len + 0.01 : t + 0.01, 0.02, alongX ? t + 0.01 : len + 0.01, 0, h, 0, mortar));
    }
    return g;
  },

  site_tree(o) {
    const g = new THREE.Group();
    const r = Math.max(0.8, Math.min(o.width, o.depth) / 2);
    const trunkH = o.height * 0.4;
    const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, trunkH, 7), mat('#6b4c34'));
    tk.position.y = trunkH / 2;
    g.add(tk);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(o.color, { roughness: 0.9 }));
    crown.scale.y = Math.max(0.8, (o.height - trunkH) / (r * 2));
    crown.position.y = trunkH + r * crown.scale.y * 0.85;
    g.add(crown);
    return g;
  },

  site_vegetation(o) {
    const g = new THREE.Group();
    const rng = mulberry32(hashString(o.id));
    const n = Math.max(3, Math.min(14, Math.round(o.width * o.depth)));
    const m = mat(o.color, { roughness: 1 });
    for (let i = 0; i < n; i++) {
      const r = 0.35 + rng() * 0.45;
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m);
      b.position.set((rng() - 0.5) * o.width * 0.8, r * 0.8, (rng() - 0.5) * o.depth * 0.8);
      g.add(b);
    }
    return g;
  },

  site_access(o) {
    const g = new THREE.Group();
    addBox(g, o.width, 0.05, o.depth, 0, 0, 0, mat(o.color, { roughness: 1 }));
    return g;
  },

  site_building(o) {
    const g = new THREE.Group();
    addBox(g, o.width, o.height, o.depth, 0, 0, 0, mat(o.color, { roughness: 0.8 }));
    addBox(g, o.width + 0.2, 0.15, o.depth + 0.2, 0, o.height, 0, mat('#5a5651'));
    return g;
  },

  site_obstacle(o) {
    const g = new THREE.Group();
    addBox(g, o.width, o.height, o.depth, 0, 0, 0, mat(o.color, { roughness: 1 }));
    return g;
  },

  house(o) {
    const g = new THREE.Group();
    const levelH = o.height / o.levels;
    const wall = mat(o.color);
    const band = mat('#43464f');
    const glass = mat('#9cc4dc', { roughness: 0.15, metalness: 0.4, emissive: '#16232d' });
    for (let i = 0; i < o.levels; i++) {
      const base = i * levelH;
      addBox(g, o.width, levelH - 0.15, o.depth, 0, base, 0, wall);
      addBox(g, o.width + 0.15, 0.15, o.depth + 0.15, 0, base + levelH - 0.15, 0, band);
      addWindows(g, o.width, o.depth, base, levelH, glass, i === 0);
    }
    noRaycast(addBox(g, 1.0, Math.min(2.1, levelH * 0.8), 0.08, 0, 0, o.depth / 2 + 0.04, mat('#6b4a32')));
    buildRoof(g, o, o.height);
    return g;
  },

  building(o) {
    const g = new THREE.Group();
    const floorH = o.height / o.levels;
    addBox(g, o.width, o.height, o.depth, 0, 0, 0,
      mat(o.color, { roughness: 0.2, metalness: 0.5, emissive: '#0c1622' }));
    const concrete = mat(o.props.frameColor ?? '#d9d6cf');
    for (let i = 1; i <= o.levels; i++) {
      addBox(g, o.width + 0.3, 0.3, o.depth + 0.3, 0, i * floorH - 0.3, 0, concrete);
    }
    // pilastras verticales
    const faces = [
      { len: o.width, along: 'x', pos: o.depth / 2 },
      { len: o.width, along: 'x', pos: -o.depth / 2 },
      { len: o.depth, along: 'z', pos: o.width / 2 },
      { len: o.depth, along: 'z', pos: -o.width / 2 },
    ];
    faces.forEach((f) => {
      const n = Math.max(1, Math.round(f.len / 3.5));
      for (let i = 0; i <= n; i++) {
        const t = -f.len / 2 + (f.len / n) * i;
        const p = f.pos + Math.sign(f.pos) * 0.1;
        noRaycast(f.along === 'x'
          ? addBox(g, 0.3, o.height, 0.3, t, 0, p, concrete)
          : addBox(g, 0.3, o.height, 0.3, p, 0, t, concrete));
      }
    });
    // azotea: pretil + equipo
    const par = mat('#9a978f');
    addBox(g, o.width + 0.3, 0.9, 0.2, 0, o.height, o.depth / 2, par);
    addBox(g, o.width + 0.3, 0.9, 0.2, 0, o.height, -o.depth / 2, par);
    addBox(g, 0.2, 0.9, o.depth, o.width / 2, o.height, 0, par);
    addBox(g, 0.2, 0.9, o.depth, -o.width / 2, o.height, 0, par);
    addBox(g, Math.min(3, o.width * 0.3), 1.4, Math.min(2, o.depth * 0.3), o.width * 0.15, o.height, -o.depth * 0.1, mat('#7b7f88'));
    // marquesina de acceso
    addBox(g, Math.min(6, o.width * 0.4), 0.2, 2, 0, Math.min(3.2, floorH), o.depth / 2 + 1, concrete);
    return g;
  },

  garage(o) {
    const g = new THREE.Group();
    addBox(g, o.width, o.height, o.depth, 0, 0, 0, mat(o.color));
    addBox(g, o.width + 0.5, 0.2, o.depth + 0.5, 0, o.height, 0, mat('#4a4d57'));
    const doors = Math.max(1, Math.round(num(o.props.doors, Math.floor(o.width / 3.2))));
    const slot = o.width / doors;
    const doorW = Math.min(2.8, slot - 0.5);
    const doorH = Math.min(2.3, o.height - 0.3);
    const doorMat = mat('#8b9099', { metalness: 0.4, roughness: 0.5 });
    const lineMat = mat('#5d626b');
    for (let i = 0; i < doors; i++) {
      const cx = -o.width / 2 + slot * (i + 0.5);
      noRaycast(addBox(g, doorW, doorH, 0.08, cx, 0, o.depth / 2 + 0.04, doorMat));
      for (let k = 1; k < 5; k++) {
        noRaycast(addBox(g, doorW, 0.04, 0.1, cx, (doorH / 5) * k, o.depth / 2 + 0.05, lineMat));
      }
    }
    return g;
  },

  pool(o) {
    const g = new THREE.Group();
    const c = Math.min(0.45, Math.min(o.width, o.depth) / 6);
    const coping = mat(o.props.copingColor ?? '#e7e1d4');
    addBox(g, o.width, 0.15, c, 0, 0, o.depth / 2 - c / 2, coping);
    addBox(g, o.width, 0.15, c, 0, 0, -o.depth / 2 + c / 2, coping);
    addBox(g, c, 0.15, o.depth - 2 * c, o.width / 2 - c / 2, 0, 0, coping);
    addBox(g, c, 0.15, o.depth - 2 * c, -o.width / 2 + c / 2, 0, 0, coping);
    addBox(g, o.width - 2 * c, 0.1, o.depth - 2 * c, 0, 0, 0,
      mat(o.color, { roughness: 0.05, metalness: 0.1, emissive: '#0b3a52', transparent: true, opacity: 0.9 }));
    // escalerilla
    const steel = mat('#c9ced6', { metalness: 0.9, roughness: 0.25 });
    [-0.3, 0.3].forEach((dx) => {
      const rail = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 12, Math.PI), steel);
      rail.position.set(o.width / 2 - c - 0.6 + dx, 0.15, -o.depth / 2 + c);
      rail.rotation.y = Math.PI / 2;
      g.add(noRaycast(rail));
    });
    return g;
  },

  garden(o) {
    const g = new THREE.Group();
    addBox(g, o.width, 0.04, o.depth, 0, 0, 0, mat(o.color));
    if (o.props.hedge !== false) {
      const hedge = mat('#2f5e2c');
      const t = 0.4;
      addBox(g, o.width, 0.6, t, 0, 0, o.depth / 2 - t / 2, hedge);
      addBox(g, o.width, 0.6, t, 0, 0, -o.depth / 2 + t / 2, hedge);
      addBox(g, t, 0.6, o.depth - 2 * t, o.width / 2 - t / 2, 0, 0, hedge);
      addBox(g, t, 0.6, o.depth - 2 * t, -o.width / 2 + t / 2, 0, 0, hedge);
    }
    const { trees, rng } = getGardenTrees(o);
    const trunk = mat('#6b4c34');
    const leaves = [mat('#3f7d3a'), mat('#4f8f3f'), mat('#2f6b3a')];
    trees.forEach((tr) => {
      const h = o.height * (0.7 + rng() * 0.3);
      const trunkH = h * 0.4;
      const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, trunkH, 6), trunk);
      tk.position.set(tr.x, trunkH / 2, tr.z);
      g.add(tk);
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(tr.r, 1), leaves[Math.floor(rng() * 3)]);
      crown.scale.y = Math.max(1, (h - trunkH) / (tr.r * 2));
      crown.position.set(tr.x, trunkH + tr.r * crown.scale.y * 0.8, tr.z);
      g.add(crown);
    });
    // arbustos
    const bush = mat('#3d7a35');
    const bushes = Math.round(Math.min(30, (o.width * o.depth) / 20));
    for (let i = 0; i < bushes; i++) {
      const r = 0.25 + rng() * 0.3;
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), bush);
      b.position.set((rng() - 0.5) * (o.width - 1.5), r * 0.7, (rng() - 0.5) * (o.depth - 1.5));
      g.add(noRaycast(b));
    }
    return g;
  },

  path(o) {
    const g = new THREE.Group();
    const h = Math.min(o.height, 0.3);
    addBox(g, o.width, h, o.depth, 0, 0, 0, mat(o.color, { roughness: 0.95 }));
    const joint = mat('#8d8270');
    const alongX = o.width >= o.depth;
    const length = alongX ? o.width : o.depth;
    const across = alongX ? o.depth : o.width;
    const n = Math.floor(length / 1.2);
    for (let i = 1; i < n; i++) {
      const t = -length / 2 + (length / n) * i;
      noRaycast(alongX
        ? addBox(g, 0.04, 0.005, across, t, h, 0, joint)
        : addBox(g, across, 0.005, 0.04, 0, h, t, joint));
    }
    return g;
  },

  crop(o) {
    const g = new THREE.Group();
    addBox(g, o.width, 0.05, o.depth, 0, 0, 0, mat(o.color, { roughness: 1 }));
    const rows = getCropRows(o);
    const ridgeMat = mat(o.props.ridgeColor ?? '#7e5a39', { roughness: 1 });
    const ridgeW = rows.step * 0.55;
    rows.offsets.forEach((off) => {
      noRaycast(rows.along === 'x'
        ? addBox(g, rows.length, 0.18, ridgeW, 0, 0.05, off, ridgeMat)
        : addBox(g, ridgeW, 0.18, rows.length, off, 0.05, 0, ridgeMat));
    });

    // plantas instanciadas (rendimiento)
    let spacing = Math.max(0.2, num(o.props.plantSpacing, 0.5));
    const perRow = () => Math.max(1, Math.floor(rows.length / spacing));
    while (perRow() * rows.offsets.length > 8000) spacing *= 1.3;
    const cropType = o.props.cropType ?? 'hortaliza';
    const H = Math.max(0.1, o.height);
    let geo;
    if (cropType === 'maiz') geo = new THREE.ConeGeometry(0.14, H, 5);
    else if (cropType === 'trigo') geo = new THREE.CylinderGeometry(0.05, 0.08, H, 4);
    else geo = new THREE.IcosahedronGeometry(Math.min(0.25, rows.step * 0.3), 0);
    const count = perRow() * rows.offsets.length;
    const plants = new THREE.InstancedMesh(geo, mat(o.props.cropColor ?? '#62ad3c'), count);
    const rng = mulberry32(hashString(`${o.id}-plants`));
    const dummy = new THREE.Object3D();
    const baseY = 0.23 + (cropType === 'hortaliza' ? 0.1 : H / 2);
    let k = 0;
    rows.offsets.forEach((off) => {
      const n = perRow();
      for (let j = 0; j < n; j++) {
        const t = -rows.length / 2 + (rows.length / n) * (j + 0.5);
        const s = 0.75 + rng() * 0.5;
        dummy.position.set(rows.along === 'x' ? t : off, baseY * (cropType === 'hortaliza' ? 1 : s), rows.along === 'x' ? off : t);
        dummy.scale.set(s, s, s);
        dummy.rotation.y = rng() * Math.PI;
        dummy.updateMatrix();
        plants.setMatrixAt(k++, dummy.matrix);
      }
    });
    plants.instanceMatrix.needsUpdate = true;
    g.add(noRaycast(plants));
    return g;
  },

  greenhouse(o) {
    const g = new THREE.Group();
    const style = o.props.style === 'gable' ? 'gable' : 'arched';
    const alongX = o.width >= o.depth;
    const length = alongX ? o.width : o.depth;
    const across = alongX ? o.depth : o.width;
    const film = mat(o.color, {
      transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false,
    });
    const frame = mat('#b9c2c9', { metalness: 0.7, roughness: 0.35 });

    // Se modela con el eje largo en X y luego se rota si hace falta.
    const unit = new THREE.Group();
    const baseH = 0.4;
    addBox(unit, length, baseH, 0.15, 0, 0, across / 2 - 0.075, mat('#9a948a'));
    addBox(unit, length, baseH, 0.15, 0, 0, -across / 2 + 0.075, mat('#9a948a'));

    if (style === 'arched') {
      const r = across / 2;
      const shell = new THREE.Group();
      shell.position.y = baseH;
      shell.scale.y = Math.max(0.3, (o.height - baseH) / r);
      const coverGeo = new THREE.CylinderGeometry(r, r, length, 28, 1, true, 0, Math.PI);
      coverGeo.rotateZ(Math.PI / 2);
      shell.add(new THREE.Mesh(coverGeo, film));
      [-length / 2, length / 2].forEach((x) => {
        const capGeo = new THREE.CircleGeometry(r, 28, 0, Math.PI);
        capGeo.rotateY(Math.PI / 2);
        const cap = new THREE.Mesh(capGeo, film);
        cap.position.x = x;
        shell.add(cap);
      });
      const ribs = Math.max(2, Math.round(length / 2));
      for (let i = 0; i <= ribs; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 4, 28, Math.PI), frame);
        rib.rotation.y = Math.PI / 2;
        rib.position.x = -length / 2 + (length / ribs) * i;
        shell.add(noRaycast(rib));
      }
      unit.add(shell);
    } else {
      const wallH = Math.max(1.8, o.height * 0.6);
      addBox(unit, length, wallH - baseH, across, 0, baseH, 0, film);
      const rh = o.height - wallH;
      const shape = new THREE.Shape();
      shape.moveTo(-across / 2, 0);
      shape.lineTo(across / 2, 0);
      shape.lineTo(0, Math.max(0.3, rh));
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
      geo.translate(0, 0, -length / 2);
      geo.rotateY(Math.PI / 2);
      const roof = new THREE.Mesh(geo, film);
      roof.position.y = wallH;
      unit.add(roof);
      const posts = Math.max(2, Math.round(length / 2.5));
      for (let i = 0; i <= posts; i++) {
        const x = -length / 2 + (length / posts) * i;
        noRaycast(addBox(unit, 0.08, wallH, 0.08, x, 0, across / 2, frame));
        noRaycast(addBox(unit, 0.08, wallH, 0.08, x, 0, -across / 2, frame));
      }
    }

    // camas de cultivo interiores
    const beds = Math.max(1, Math.floor(across / 1.6));
    const bedMat = mat('#4f8f3f');
    for (let i = 0; i < beds; i++) {
      const z = -across / 2 + (across / beds) * (i + 0.5);
      noRaycast(addBox(unit, length * 0.85, 0.35, Math.min(0.9, across / beds - 0.5), 0, 0, z, bedMat));
    }
    if (!alongX) unit.rotation.y = Math.PI / 2;
    g.add(unit);
    return g;
  },

  corral(o) {
    const g = new THREE.Group();
    addBox(g, o.width, 0.03, o.depth, 0, 0, 0, mat(o.props.groundColor ?? '#a98a62', { roughness: 1 }));
    const wood = mat(o.color, { roughness: 0.9 });
    const H = o.height;
    const spacing = Math.max(0.8, num(o.props.postSpacing, 2.5));
    const segments = getCorralSegments(o);
    segments.forEach(([x1, z1, x2, z2]) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) return;
      const n = Math.max(1, Math.round(len / spacing));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, H + 0.15, 6), wood);
        post.position.set(x1 + (x2 - x1) * t, (H + 0.15) / 2, z1 + (z2 - z1) * t);
        g.add(post);
      }
      [0.35, 0.65, 0.95].forEach((f) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.05), wood);
        rail.position.set((x1 + x2) / 2, H * f, (z1 + z2) / 2);
        rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
        g.add(rail);
      });
    });
    // bebedero
    addBox(g, Math.min(2, o.width * 0.25), 0.5, 0.6, -o.width / 2 + Math.min(1.6, o.width * 0.2), 0, -o.depth / 2 + 0.8, mat('#8a9097', { metalness: 0.5 }));
    // techumbre opcional
    if (o.props.shelter) {
      const sw = Math.min(o.width * 0.4, 6);
      const sd = Math.min(o.depth * 0.35, 4);
      const sx = o.width / 2 - sw / 2 - 0.3;
      const sz = -o.depth / 2 + sd / 2 + 0.3;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
        addBox(g, 0.15, H + 1.2, 0.15, sx + a * (sw / 2 - 0.1), 0, sz + b * (sd / 2 - 0.1), wood);
      });
      const roof = addBox(g, sw + 0.4, 0.08, sd + 0.4, sx, H + 1.2, sz, mat('#7e8389', { metalness: 0.5 }));
      roof.rotation.x = 0.08;
    }
    return g;
  },

  unknown(o) {
    const g = new THREE.Group();
    addBox(g, o.width, o.height, o.depth, 0, 0, 0, mat(o.color, { transparent: true, opacity: 0.7 }));
    return g;
  },
};

/** Crea el grupo 3D de un objeto normalizado (posicionado sobre el terreno). */
export function buildObject3D(o, terrain) {
  const builder = builders[o.type] ?? builders.unknown;
  const g = builder(o);
  g.traverse((child) => {
    if (child.isMesh) {
      const transparent = Array.isArray(child.material)
        ? child.material.some((m) => m.transparent)
        : child.material?.transparent;
      child.castShadow = !transparent;
      child.receiveShadow = true;
    }
  });
  // caja local (antes de transformar) para el resaltado de selección
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  g.userData.localBox = box;
  g.userData.objectId = o.id;
  g.name = o.id;
  g.position.set(o.x - terrain.width / 2, 0, o.y - terrain.depth / 2);
  g.rotation.y = THREE.MathUtils.degToRad(-o.rotation);
  return g;
}

function disposeObject(root) {
  root.traverse((child) => {
    child.geometry?.dispose?.();
    const m = child.material;
    if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
    else m?.dispose?.();
  });
}

function buildTerrain(terrain, accent) {
  const g = new THREE.Group();
  const { width: W, depth: D } = terrain;
  const R = Math.max(W, D);

  const surround = new THREE.Mesh(
    new THREE.PlaneGeometry(R * 4, R * 4),
    mat('#262a2a', { roughness: 1 }),
  );
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.03;
  surround.receiveShadow = true;
  g.add(noRaycast(surround));

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(terrain.groundColor, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.isGround = true;
  g.add(ground);

  const border = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-W / 2, 0.02, -D / 2),
      new THREE.Vector3(W / 2, 0.02, -D / 2),
      new THREE.Vector3(W / 2, 0.02, D / 2),
      new THREE.Vector3(-W / 2, 0.02, D / 2),
    ]),
    new THREE.LineBasicMaterial({ color: accent }),
  );
  g.add(noRaycast(border));

  const step = R > 80 ? 10 : R > 30 ? 5 : R > 12 ? 2 : 1;
  const pts = [];
  for (let x = -W / 2 + step; x < W / 2 - 1e-6; x += step) pts.push(x, 0.01, -D / 2, x, 0.01, D / 2);
  for (let z = -D / 2 + step; z < D / 2 - 1e-6; z += step) pts.push(-W / 2, 0.01, z, W / 2, 0.01, z);
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const grid = new THREE.LineSegments(
    gridGeo,
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.12 }),
  );
  grid.name = 'msv-grid';
  g.add(noRaycast(grid));
  return g;
}

function cssVar(el, name, fallback) {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

function formatM(v) {
  return `${Number(v.toFixed(2))} m`;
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
 * @param {boolean=} props.showToolbar  Muestra la barra de vistas.
 * @param {boolean=} props.showInfo     Muestra la ficha del objeto seleccionado.
 * @param {string=}  props.className    Clase extra para el contenedor.
 */
export default function MoonSceneViewer3D({
  scene,
  selectedId,
  onSelect,
  height = 520,
  showToolbar = true,
  showInfo = true,
  className = '',
  stylePreset = 'original',
}) {
  const data = useMemo(() => normalizeScene(scene), [scene]);
  const [internalSel, setInternalSel] = useState(null);
  const [showGrid, setShowGrid] = useState(true);
  const [webglError, setWebglError] = useState(null);
  const isControlled = selectedId !== undefined;
  const sel = isControlled ? selectedId : internalSel;

  const containerRef = useRef(null);
  const canvasHostRef = useRef(null);
  const engineRef = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const selectRef = useRef(null);
  selectRef.current = (id) => {
    if (!isControlled) setInternalSel(id);
    const obj = dataRef.current.objects.find((o) => o.id === id) ?? null;
    onSelect?.(id, obj);
  };

  /* --- Inicialización de Three.js (una vez) --- */
  useEffect(() => {
    const host = canvasHostRef.current;
    const container = containerRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch (err) {
      setWebglError('WebGL no está disponible en este navegador.');
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const bg = cssVar(container, '--msv-scene-bg', '#0b0e17');
    const accent = cssVar(container, '--msv-accent', '#f2a541');
    const scene3 = new THREE.Scene();
    scene3.background = new THREE.Color(bg);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.screenSpacePanning = false;

    const hemi = new THREE.HemisphereLight('#dfe8ff', '#3a3326', 0.8);
    const sun = new THREE.DirectionalLight('#fff1d8', 1.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene3.add(hemi, sun, sun.target);

    const terrainRoot = new THREE.Group();
    const objectsRoot = new THREE.Group();
    scene3.add(terrainRoot, objectsRoot);

    const engine = {
      renderer, scene3, camera, controls, sun, terrainRoot, objectsRoot, accent,
      tween: null, highlight: null, tinted: [], terrainKey: null, hoverId: null,
    };
    engineRef.current = engine;

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    // No renderizar cuando el visor no está en pantalla o la pestaña está oculta.
    let visible = true;
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; })
      : null;
    io?.observe(container);
    resize();

    // selección por raycasting (distingue clic de arrastre)
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let down = null;
    const pick = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(objectsRoot.children, true);
      for (const hit of hits) {
        let n = hit.object;
        while (n && !n.userData.objectId) n = n.parent;
        if (n) return n.userData.objectId;
      }
      return null;
    };
    const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 5) return;
      selectRef.current(pick(e));
    };
    let hoverPending = false;
    const onMove = (e) => {
      if (down || hoverPending) return;
      hoverPending = true;
      requestAnimationFrame(() => {
        hoverPending = false;
        const id = pick(e);
        renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      });
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointermove', onMove);

    renderer.setAnimationLoop(() => {
      if (!visible || document.hidden) return;
      const tw = engine.tween;
      if (tw) {
        tw.t = Math.min(1, tw.t + 0.045);
        const k = 1 - Math.pow(1 - tw.t, 3);
        camera.position.lerpVectors(tw.fromPos, tw.toPos, k);
        controls.target.lerpVectors(tw.fromTarget, tw.toTarget, k);
        if (tw.t >= 1) engine.tween = null;
      }
      controls.update();
      renderer.render(scene3, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      controls.dispose();
      disposeObject(scene3);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      engineRef.current = null;
    };
  }, []);

  /* --- Vistas de cámara --- */
  const goTo = (pos, target, instant = false) => {
    const e = engineRef.current;
    if (!e) return;
    if (instant) {
      e.camera.position.copy(pos);
      e.controls.target.copy(target);
      e.tween = null;
      return;
    }
    e.tween = {
      t: 0,
      fromPos: e.camera.position.clone(),
      toPos: pos,
      fromTarget: e.controls.target.clone(),
      toTarget: target,
    };
  };

  const viewIso = (instant = false) => {
    const { width: W, depth: D } = dataRef.current.terrain;
    const R = Math.max(W, D);
    goTo(new THREE.Vector3(R * 0.7, R * 0.62, R * 0.85), new THREE.Vector3(0, 0, 0), instant);
  };
  const viewTop = () => {
    const { width: W, depth: D } = dataRef.current.terrain;
    const R = Math.max(W, D);
    goTo(new THREE.Vector3(0, R * 1.35, 0.01), new THREE.Vector3(0, 0, 0));
  };
  const viewSelected = () => {
    const e = engineRef.current;
    if (!e || !sel) return;
    const g = e.objectsRoot.children.find((c) => c.userData.objectId === sel);
    if (!g) return;
    const box = new THREE.Box3().setFromObject(g);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    const dist = Math.max(8, size * 1.4);
    goTo(new THREE.Vector3(center.x + dist * 0.6, center.y + dist * 0.55, center.z + dist * 0.75), center);
  };

  /* --- Construcción de la escena cuando cambia el JSON --- */
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    const { terrain, objects } = data;
    const R = Math.max(terrain.width, terrain.depth);

    e.highlight = null;
    e.tinted = [];
    [e.terrainRoot, e.objectsRoot].forEach((root) => {
      root.children.slice().forEach((c) => { root.remove(c); disposeObject(c); });
    });

    e.terrainRoot.add(buildTerrain(terrain, e.accent));
    objects.forEach((o) => e.objectsRoot.add(buildObject3D(o, terrain)));

    // luz y sombras dimensionadas al terreno
    e.sun.position.set(R * 0.6, R * 1.1, R * 0.45);
    e.sun.target.position.set(0, 0, 0);
    const cam = e.sun.shadow.camera;
    cam.left = -R * 0.85; cam.right = R * 0.85; cam.top = R * 0.85; cam.bottom = -R * 0.85;
    cam.near = 1; cam.far = R * 4;
    cam.updateProjectionMatrix();
    e.scene3.fog = new THREE.Fog(e.scene3.background, R * 2.2, R * 5);
    e.controls.minDistance = 2;
    e.controls.maxDistance = R * 3.5;

    // reencuadra solo si cambian las dimensiones del terreno
    const key = `${terrain.width}x${terrain.depth}`;
    if (e.terrainKey !== key) {
      e.terrainKey = key;
      viewIso(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  /* --- Cuadrícula --- */
  useEffect(() => {
    const grid = engineRef.current?.terrainRoot.getObjectByName('msv-grid');
    if (grid) grid.visible = showGrid;
  }, [showGrid, data]);

  /* --- Resaltado de selección --- */
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    if (e.highlight) {
      e.highlight.parent?.remove(e.highlight);
      e.highlight.geometry.dispose();
      e.highlight.material.dispose();
      e.highlight = null;
    }
    e.tinted.forEach(({ m, base }) => m.emissive.copy(base));
    e.tinted = [];
    if (!sel) return;
    const g = e.objectsRoot.children.find((c) => c.userData.objectId === sel);
    if (!g) return;

    const box = g.userData.localBox;
    const size = box.getSize(new THREE.Vector3()).addScalar(0.3);
    const center = box.getCenter(new THREE.Vector3());
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z)),
      new THREE.LineBasicMaterial({ color: e.accent, depthTest: false, transparent: true }),
    );
    edges.position.copy(center);
    edges.renderOrder = 999;
    noRaycast(edges);
    g.add(edges);
    e.highlight = edges;

    const accent = new THREE.Color(e.accent);
    const seen = new Set();
    g.traverse((child) => {
      const m = child.material;
      if (!child.isMesh || !m?.emissive || seen.has(m)) return;
      seen.add(m);
      e.tinted.push({ m, base: m.emissive.clone() });
      m.emissive.lerp(accent, 0.28);
    });
  }, [sel, data]);

  const selected = data.objects.find((o) => o.id === sel) ?? null;

  /* --- Estilo visual (contornos de color); se aplica tras construir la escena --- */
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return undefined;
    const lines = [];
    const color = STYLE_COLORS[stylePreset];
    if (color) {
      e.objectsRoot.traverse((obj) => {
        if (!obj.isMesh || obj.isInstancedMesh || !obj.geometry) return;
        const line = new THREE.LineSegments(
          new THREE.EdgesGeometry(obj.geometry, 25),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }),
        );
        line.raycast = () => {};
        obj.add(line);
        lines.push(line);
      });
    }
    return () => {
      lines.forEach((l) => { l.parent?.remove(l); l.geometry.dispose(); l.material.dispose(); });
    };
  }, [data, stylePreset]);

  return (
    <div
      ref={containerRef}
      className={`msv-root msv-viewer msv-viewer--3d ${className}`.trim()}
      style={{ height }}
    >
      <div ref={canvasHostRef} className="msv-canvas-host" />

      {webglError && (
        <div className="msv-fallback">
          <p className="msv-fallback-note">{webglError} Se muestra el plano 2D como alternativa.</p>
          <MoonSceneViewer2D scene={scene} selectedId={sel} onSelect={(id) => selectRef.current(id)} height="calc(100% - 34px)" showLegend={false} />
        </div>
      )}

      {showToolbar && !webglError && (
        <div className="msv-toolbar" role="toolbar" aria-label="Vistas 3D">
          <button type="button" className="msv-btn" onClick={() => viewIso()} title="Vista isométrica">3D</button>
          <button type="button" className="msv-btn" onClick={viewTop} title="Vista cenital">Planta</button>
          <button type="button" className="msv-btn" onClick={viewSelected} disabled={!sel} title="Encuadrar selección">Enfocar</button>
          <button
            type="button"
            className={`msv-btn ${showGrid ? 'is-active' : ''}`}
            onClick={() => setShowGrid((v) => !v)}
            title="Mostrar u ocultar cuadrícula"
          >
            Cuadrícula
          </button>
        </div>
      )}

      {showInfo && (
        <div className="msv-info" aria-live="polite">
          {selected ? (
            <>
              <div className="msv-info__type">{MOON_TYPE_LABELS[selected.type]}</div>
              <div className="msv-info__name">{selected.name}</div>
              <dl className="msv-info__grid">
                <dt>Medidas</dt><dd>{formatM(selected.width)} × {formatM(selected.depth)}</dd>
                <dt>Altura</dt><dd>{formatM(selected.height)}</dd>
                {(selected.type === 'house' || selected.type === 'building') && (
                  <><dt>Niveles</dt><dd>{selected.levels}</dd></>
                )}
                <dt>Posición</dt><dd>{selected.x}, {selected.y}</dd>
                <dt>Rotación</dt><dd>{selected.rotation}°</dd>
              </dl>
              <button type="button" className="msv-link" onClick={() => selectRef.current(null)}>Quitar selección</button>
            </>
          ) : (
            <div className="msv-info__hint">
              {data.terrain.name} · {data.terrain.width} × {data.terrain.depth} m
              <span>Arrastra para rotar · rueda para zoom · clic para seleccionar</span>
            </div>
          )}
        </div>
      )}
      <div className="msv-disclaimer">Propuesta conceptual · no es un plano estructural certificado</div>
    </div>
  );
}
