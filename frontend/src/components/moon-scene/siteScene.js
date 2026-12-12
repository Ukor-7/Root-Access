// Convierte el terreno interpretado por Moon Vision (coordenadas normalizadas)
// en objetos de escena EXISTENTES. Posiciones y alturas son estimaciones
// visuales conceptuales, nunca medidas reales.

export const SITE_KINDS = {
  fence: 'Cerca', wall: 'Muro', tree: 'Árbol', vegetation: 'Vegetación',
  access: 'Acceso', building: 'Construcción existente', obstacle: 'Obstáculo', ground: 'Superficie',
};
export const SITE_SIDES = { left: 'Izquierda', right: 'Derecha', back: 'Fondo', front: 'Frente', center: 'Centro', unknown: 'Sin definir' };

const HEIGHTS = { fence: 1.8, wall: 2.2, tree: 5, vegetation: 1.2, access: 0.05, building: 3, obstacle: 1 };
const MIN_SIZE = { tree: 1.5, vegetation: 1, access: 1, building: 2, obstacle: 0.8 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function siteFromVision(analysis) {
  if (!analysis) return null;
  return {
    photo_type: analysis.photo_type || 'unknown',
    terrain_shape: analysis.terrain_shape || '',
    ground_color: analysis.ground_color || '#8a8a5c',
    terrain_width: null,
    terrain_depth: null,
    dimensions_confirmed: false,
    elements: (analysis.site_elements || []).map((e) => ({ ...e, confirmed: false, include: true })),
  };
}

/** Elementos existentes como objetos del visor (y=0 frente/acceso abajo en planta). */
export function siteToObjects(site, W, D) {
  if (!site) return [];
  return site.elements
    .filter((e) => e.include !== false && e.kind !== 'ground')
    .map((e, i) => {
      const linear = e.kind === 'fence' || e.kind === 'wall';
      const t = e.kind === 'wall' ? 0.25 : 0.15;
      let w = e.width * W;
      let d = e.depth * D;
      if (linear) {
        if (w >= d) { w = Math.max(1, w); d = t; } else { d = Math.max(1, d); w = t; }
      } else {
        w = Math.max(MIN_SIZE[e.kind] ?? 1, w);
        d = Math.max(MIN_SIZE[e.kind] ?? 1, d);
      }
      w = Math.min(w, W);
      d = Math.min(d, D);
      const x = clamp(e.x * W, w / 2, W - w / 2);
      const y = clamp((1 - e.y) * D, d / 2, D - d / 2);
      return {
        id: `site-${i}`,
        type: `site_${e.kind}`,
        name: `${e.label || SITE_KINDS[e.kind]}${e.confirmed ? '' : ' (estimado)'}`,
        position: { x, y },
        size: { width: w, depth: d },
        height: HEIGHTS[e.kind] ?? 1,
        color: e.color,
        props: { existing: true, confirmed: !!e.confirmed, material: e.material || '' },
      };
    });
}

/** Texto de contexto para Ques Root (solo lo que el usuario confirmó o se marca como estimado). */
export function siteContextText(site) {
  if (!site) return '';
  const lines = [];
  if (site.dimensions_confirmed && site.terrain_width && site.terrain_depth) {
    lines.push(`Medidas del terreno confirmadas por el usuario: ${site.terrain_width} x ${site.terrain_depth} metros.`);
  }
  const kept = site.elements.filter((e) => e.include !== false && e.kind !== 'ground');
  if (kept.length) {
    const list = kept.slice(0, 20).map((e) =>
      `${e.label || SITE_KINDS[e.kind]} (${SITE_KINDS[e.kind]}, ${SITE_SIDES[e.side] || 'sin lado'}, ${e.confirmed ? 'ubicación confirmada' : 'ubicación estimada'})`);
    lines.push(`Elementos existentes del terreno que se conservan; no son construcciones nuevas ni requieren materiales; no colocar construcciones encima: ${list.join('; ')}.`);
  }
  return lines.length ? `\n\n${lines.join('\n')}` : '';
}

/** Sitio listo para enviar al backend. */
export function siteForApi(site) {
  if (!site) return null;
  return {
    ...site,
    elements: site.elements.filter((e) => e.include !== false).map(({ include, ...e }) => e),
  };
}
