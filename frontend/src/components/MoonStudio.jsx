import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../services/api';
import ScenePanel from './ScenePanel';
import ProjectDashboard from './ProjectDashboard';
import TerrainViewer from './TerrainViewer';
import MoonMaterialsPanel from './MoonMaterialsPanel';
import MoonClarificationForm from './MoonClarificationForm';
import MoonSitePanel from './MoonSitePanel';
import './MoonStudio.css';

// Identidades visuales (los identificadores internos del backend no cambian).
export const AGENTS = {
  ques: { name: 'Ques Root', role: 'Coordinador', theme: 'ques' },
  ruco: { name: 'Rocu Root', role: 'Urbanización y desarrollo territorial', theme: 'rocu' },
  yuta: { name: 'Yuta Root', role: 'Agricultura y ganadería', theme: 'yuta' },
  pat: { name: 'Pat Root', role: 'Arquitectura y construcción', theme: 'pat' },
};

const VIEWER_STYLES = [
  ['original', 'Original', '#d5a04b'], ['cyan', 'Cian neón', '#22e4ff'], ['magenta', 'Magenta', '#ff2bd6'],
  ['lime', 'Lima ácido', '#b6ff1f'], ['amber', 'Ámbar', '#ffb21f'], ['blue', 'Azul eléctrico', '#2f7bff'],
];
const SCENE_FIELDS = ['id', 'type', 'name', 'position', 'size', 'height', 'levels', 'rotation'];
const MULTILEVEL = new Set(['house', 'building']);
const AGRO = new Set(['crop', 'greenhouse', 'corral']);
const TYPE_LABELS = { house: 'Casa', building: 'Edificio', garage: 'Cochera', pool: 'Piscina', garden: 'Jardín', path: 'Camino', crop: 'Sembradío', greenhouse: 'Invernadero', corral: 'Corral' };
const fmt = (v, d = 2) => (v === null || v === undefined || Number.isNaN(Number(v)) ? '—' : Number(v).toLocaleString('es-MX', { maximumFractionDigits: d }));
const detail = (e, f) => (typeof e?.response?.data?.detail === 'string' ? e.response.data.detail : f);

export function primaryAgent(result) {
  const p = result?.project;
  if (p?.lotification) return 'ruco';
  const agents = result?.classification?.agents || p?.agents || [];
  return agents.find((a) => AGENTS[a] && a !== 'ques') || 'ques';
}

/* ------------------------------ controles ------------------------------ */
function Stepper({ label, value, onChange, step = 0.5, min = 0, max = 500, unit = 'm', integer = false }) {
  const clamp = (v) => Math.min(max, Math.max(min, integer ? Math.round(v) : Math.round(v * 100) / 100));
  const n = Number(value);
  return (
    <label className="ms-stepper">
      <span>{label}</span>
      <div>
        <button type="button" aria-label={`Disminuir ${label}`} onClick={() => onChange(clamp((Number.isFinite(n) ? n : min) - step))}>−</button>
        <input type="number" value={value} step={step} min={min} max={max} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
        <button type="button" aria-label={`Aumentar ${label}`} onClick={() => onChange(clamp((Number.isFinite(n) ? n : min) + step))}>+</button>
        {unit && <em>{unit}</em>}
      </div>
    </label>
  );
}

function aabb(o) {
  const r = ((o.rotation || 0) * Math.PI) / 180;
  const w = Math.abs(o.size.width * Math.cos(r)) + Math.abs(o.size.depth * Math.sin(r));
  const d = Math.abs(o.size.width * Math.sin(r)) + Math.abs(o.size.depth * Math.cos(r));
  return [o.position.x - w / 2, o.position.y - d / 2, o.position.x + w / 2, o.position.y + d / 2];
}
const overlaps = (a, b) => a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;

async function recalcMaterials(project, description) {
  const { data } = await api.post('/api/projects/materials', { description: description.slice(0, 12000), project }, { timeout: 30000 });
  return { ...project, ...data };
}

/* ------------------------------ editores ------------------------------ */
function SceneEditor({ project, description, selectedId, onSelect, onProjectChange }) {
  const scene = project.scene.data;
  const [draft, setDraft] = useState(() => structuredClone({ terrain: scene.terrain, objects: scene.objects }));
  const [edited, setEdited] = useState(() => new Set());
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDraft(structuredClone({ terrain: scene.terrain, objects: scene.objects })); }, [scene]);

  const sel = draft.objects.find((o) => o.id === selectedId) || null;
  const setTerrain = (k, v) => { setDraft((d) => ({ ...d, terrain: { ...d.terrain, [k]: v } })); setEdited((s) => new Set(s).add('__terrain')); };
  const setObj = (path, v) => {
    setDraft((d) => ({ ...d, objects: d.objects.map((o) => {
      if (o.id !== selectedId) return o;
      const c = structuredClone(o);
      const [a, b] = path.split('.');
      if (b) c[a][b] = v; else c[a] = v;
      return c;
    }) }));
    if (path.startsWith('size')) setEdited((s) => new Set(s).add(selectedId));
  };

  async function apply() {
    const nums = [draft.terrain.width, draft.terrain.depth, ...draft.objects.flatMap((o) => [o.size.width, o.size.depth, o.position.x, o.position.y, o.height, o.rotation])];
    if (nums.some((v) => v === '' || !Number.isFinite(Number(v)))) { setStatus({ error: 'Hay campos vacíos o no numéricos. Se conserva el último modelo válido.' }); return; }
    const payload = {
      terrain: { name: String(draft.terrain.name || 'Terreno').slice(0, 100), width: Number(draft.terrain.width), depth: Number(draft.terrain.depth), units: 'm' },
      objects: draft.objects.map((o) => Object.fromEntries(SCENE_FIELDS.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]))),
    };
    // Elementos existentes confirmados: nunca se cubren con construcciones nuevas.
    for (const ob of scene.existing_obstacles || []) {
      const box = [ob.x - ob.width / 2, ob.y - ob.depth / 2, ob.x + ob.width / 2, ob.y + ob.depth / 2];
      const hit = payload.objects.find((o) => overlaps(aabb(o), box));
      if (hit) { setStatus({ error: `${hit.name} se superpone con el elemento existente «${ob.name}». Se conserva el último modelo válido.` }); return; }
    }
    setBusy(true); setStatus({ info: 'Validando con Moon Scene Engine…' });
    try {
      const { data } = await api.post('/api/scene/validate', payload, { timeout: 20000 });
      const newScene = {
        ...data.scene,
        existing_obstacles: scene.existing_obstacles || [],
        layout_optimized: false,
        layout_adjustments: [],
        warnings: [...new Set([...(data.scene.warnings || []), 'Parámetros ajustados por el usuario en Moon Root Studio.'])],
      };
      let next = { ...project, scene: { parameters: payload, data: newScene } };
      const notes = payload.objects.filter((o) => edited.has(o.id)).map((o) => `${o.name} ${o.size.width} x ${o.size.depth} m`);
      if (edited.has('__terrain')) notes.push(`terreno ${payload.terrain.width} x ${payload.terrain.depth} metros`);
      const desc = description + (notes.length ? `\nAjustes del usuario en Moon Root Studio: ${notes.join('; ')}.` : '');
      try { next = await recalcMaterials(next, desc); setStatus({ ok: 'Modelo y materiales actualizados con los motores deterministas.' }); }
      catch { setStatus({ ok: 'Modelo actualizado. No fue posible recalcular los materiales.' }); }
      onProjectChange(next);
    } catch (e) {
      setStatus({ error: `${detail(e, 'Cambio no válido.')} Se conserva el último modelo válido.` });
    } finally { setBusy(false); }
  }

  return (
    <div className="ms-editor">
      <h4>Terreno</h4>
      <div className="ms-grid2">
        <Stepper label="Ancho" value={draft.terrain.width} min={2} onChange={(v) => setTerrain('width', v)} />
        <Stepper label="Largo" value={draft.terrain.depth} min={2} onChange={(v) => setTerrain('depth', v)} />
      </div>
      <h4>Elementos propuestos</h4>
      <div className="ms-chips">
        {draft.objects.map((o) => (
          <button key={o.id} type="button" className={o.id === selectedId ? 'is-on' : ''} onClick={() => onSelect(o.id)}>{o.name}</button>
        ))}
      </div>
      {sel ? (
        <div className="ms-obj">
          <p className="ms-obj-name">{sel.name} <small>{TYPE_LABELS[sel.type] || sel.type}</small></p>
          <div className="ms-grid2">
            <Stepper label="Ancho" value={sel.size.width} min={0.5} onChange={(v) => setObj('size.width', v)} />
            <Stepper label="Fondo" value={sel.size.depth} min={0.5} onChange={(v) => setObj('size.depth', v)} />
            <Stepper label="Posición X" value={sel.position.x} onChange={(v) => setObj('position.x', v)} />
            <Stepper label="Posición Y" value={sel.position.y} onChange={(v) => setObj('position.y', v)} />
            <Stepper label="Altura" value={sel.height} min={0.1} max={60} step={0.1} onChange={(v) => setObj('height', v)} />
            <Stepper label="Rotación" value={sel.rotation} min={0} max={359} step={15} unit="°" onChange={(v) => setObj('rotation', v)} />
            {MULTILEVEL.has(sel.type) && <Stepper label="Niveles" value={sel.levels} min={1} max={20} step={1} unit="" integer onChange={(v) => setObj('levels', v)} />}
          </div>
        </div>
      ) : <p className="ms-hint">Selecciona un elemento en el visor o en la lista para editarlo.</p>}
      <div className="ms-actions">
        <button type="button" className="ms-primary" disabled={busy} onClick={apply}>{busy ? 'Validando…' : 'Aplicar cambios'}</button>
        <button type="button" disabled={busy} onClick={() => { setDraft(structuredClone({ terrain: scene.terrain, objects: scene.objects })); setEdited(new Set()); setStatus(null); }}>Descartar</button>
      </div>
      {status && <p className={`ms-status ${status.error ? 'is-err' : status.ok ? 'is-ok' : ''}`} role="status">{status.error || status.ok || status.info}</p>}
    </div>
  );
}

function FenceEditor({ project, description, onProjectChange }) {
  const fence = project.fence;
  const [draft, setDraft] = useState(() => ({ ...fence.parameters }));
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  async function apply() {
    setBusy(true); setStatus({ info: 'Calculando con el motor de cercado…' });
    try {
      const params = { length: Number(draft.length), width: Number(draft.width), fence_height: Number(draft.fence_height), post_spacing: Number(draft.post_spacing), material_type: draft.material_type };
      const { data } = await api.post('/api/materials/calculate', params, { timeout: 20000 });
      let next = { ...project, fence: { parameters: params, data } };
      const desc = `${description}\nAjustes del usuario en Moon Root Studio: cercado ${params.length} x ${params.width} metros.`;
      try { next = await recalcMaterials(next, desc); } catch { /* conserva materiales previos */ }
      onProjectChange(next); setStatus({ ok: 'Cercado y cantidades actualizados.' });
    } catch (e) {
      setStatus({ error: `${detail(e, 'Parámetros no válidos.')} Se conserva el último cálculo válido.` });
    } finally { setBusy(false); }
  }
  return (
    <div className="ms-editor">
      <h4>Cercado perimetral</h4>
      <div className="ms-grid2">
        <Stepper label="Largo" value={draft.length} min={0.5} onChange={(v) => set('length', v)} />
        <Stepper label="Ancho" value={draft.width} min={0.5} onChange={(v) => set('width', v)} />
        <Stepper label="Altura" value={draft.fence_height} min={0.1} max={100} step={0.1} onChange={(v) => set('fence_height', v)} />
        <Stepper label="Separación" value={draft.post_spacing} min={0.1} max={100} step={0.1} onChange={(v) => set('post_spacing', v)} />
      </div>
      <h4>Material</h4>
      <div className="ms-chips">
        {[['mesh', 'Malla'], ['wood', 'Madera'], ['stone', 'Piedra']].map(([k, l]) => (
          <button key={k} type="button" className={draft.material_type === k ? 'is-on' : ''} onClick={() => set('material_type', k)}>{l}</button>
        ))}
      </div>
      <div className="ms-actions"><button type="button" className="ms-primary" disabled={busy} onClick={apply}>{busy ? 'Calculando…' : 'Aplicar cambios'}</button></div>
      {status && <p className={`ms-status ${status.error ? 'is-err' : status.ok ? 'is-ok' : ''}`}>{status.error || status.ok || status.info}</p>}
    </div>
  );
}

/* ------------------------------ métricas ------------------------------ */
function metricsFor(project, agent) {
  if (!project) return [];
  const mats = project.material_summary;
  const matCard = mats ? [['Materiales preliminares', `${mats.total_materials}`, `${mats.calculated} con cantidad`]] : [];
  const lot = project.lotification?.data;
  if (lot) {
    const t = lot.terrain || {};
    const s = lot.summary || {};
    return [
      ['Superficie total', `${fmt(t.length * t.width)} m²`],
      ['Lotes', fmt(s.total_lots, 0), `${fmt(s.lot_area_m2)} m² c/u`],
      ['Superficie aprovechable', `${fmt(s.residential_area_m2)} m²`, `${fmt(s.residential_percentage)} %`],
      ['Vialidades', `${fmt(s.road_area_m2)} m²`],
      ['Perímetro', `${fmt(2 * (t.length + t.width))} m`],
      ...matCard,
    ];
  }
  const scene = project.scene?.data;
  if (scene) {
    const objs = scene.objects || [];
    const sum = scene.summary || {};
    if (agent === 'yuta' || objs.some((o) => AGRO.has(o.type))) {
      const crops = objs.filter((o) => o.type === 'crop');
      const zones = objs.filter((o) => AGRO.has(o.type));
      const dist = Object.entries(zones.reduce((a, o) => ({ ...a, [TYPE_LABELS[o.type]]: (a[TYPE_LABELS[o.type]] || 0) + 1 }), {})).map(([k, v]) => `${v} ${k}`).join(' · ');
      return [
        ['Superficie cultivable', `${fmt(crops.reduce((a, o) => a + o.size.width * o.size.depth, 0))} m²`, 'sembradíos propuestos'],
        ['Zonas productivas', fmt(zones.length, 0), dist || '—'],
        ['Superficie del terreno', `${fmt(sum.terrain_area_m2)} m²`],
        ['Recursos calculados', mats ? `${mats.calculated}` : '—', mats ? `${mats.pending} requieren datos` : ''],
      ];
    }
    return [
      ['Superficie del terreno', `${fmt(sum.terrain_area_m2)} m²`],
      ['Superficie de construcción', `${fmt(sum.construction_footprint_m2)} m²`],
      ['Elementos', fmt(sum.total_objects ?? objs.length, 0)],
      ['Ocupación', `${fmt(sum.construction_percentage)} %`],
      ...matCard,
    ];
  }
  const fence = project.fence;
  if (fence?.data) {
    const d = fence.data;
    const qty = d.mesh_length_m ? `${fmt(d.mesh_length_m)} m de malla` : d.wood_length_m ? `${fmt(d.wood_length_m)} m de madera` : d.stone_volume_m3 ? `${fmt(d.stone_volume_m3)} m³ de piedra` : '—';
    return [
      ['Perímetro', `${fmt(d.perimeter_m)} m`], ['Altura', `${fmt(fence.parameters.fence_height)} m`],
      ['Postes', fmt(d.post_count, 0)], ['Separación', `${fmt(fence.parameters.post_spacing)} m`],
      ['Material', { mesh: 'Malla', wood: 'Madera', stone: 'Piedra' }[fence.parameters.material_type] || '—'], ['Cantidad calculada', qty],
    ];
  }
  return [];
}

/* ------------------------------ exportaciones ------------------------------ */
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Exports({ project, description }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  async function pdf() {
    setBusy(true); setStatus('Generando PDF conceptual…');
    try {
      const res = await api.post('/api/projects/export/pdf', { description: description.slice(0, 12000), project }, { responseType: 'blob', timeout: 60000 });
      download(res.data, 'MoonRoot-Proyecto.pdf'); setStatus('PDF generado.');
    } catch { setStatus('No fue posible generar el PDF.'); } finally { setBusy(false); }
  }
  function csv() {
    const rows = [['Material', 'Cantidad', 'Unidad', 'Elementos', 'Base', 'Dato pendiente', 'Origen de medidas']]
      .concat((project.materials || []).map((m) => [m.name, m.quantity ?? '', m.unit, m.elements.join(' / '), m.breakdown.map((b) => b.basis).join(' / '), m.required_input || '', m.source]));
    const text = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    download(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }), 'MoonRoot-Materiales.csv');
  }
  return (
    <div className="ms-exports">
      <button type="button" className="ms-primary" disabled={busy} onClick={pdf}>PDF conceptual</button>
      {project.materials?.length > 0 && <button type="button" onClick={csv}>Materiales (CSV)</button>}
      <button type="button" onClick={() => download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), 'MoonRoot-Proyecto.json')}>Datos del proyecto (JSON)</button>
      {project.lotification && <p className="ms-hint">La exportación PDF de lotificación con plano detallado está en el panel de lotificación.</p>}
      {status && <p className="ms-status">{status}</p>}
      <p className="ms-hint">Documentos conceptuales: sin precios ni certificaciones profesionales.</p>
    </div>
  );
}

/* ------------------------------ Studio ------------------------------ */
export default function MoonStudio({
  result, demoScene = null, onClose, onProjectChange,
  photoUrl, vision, site, onSiteChange, running, runError, onRetry, onContinue, onRegenerate, session,
}) {
  const demo = !!demoScene;
  const project = demo ? { name: 'Escena de ejemplo', scene: { data: demoScene } } : result?.project;
  const agent = demo ? 'ques' : primaryAgent(result);
  const info = AGENTS[agent];
  const [max, setMax] = useState(false);
  const [tab, setTab] = useState('props');
  const [style, setStyle] = useState('original');
  const [selectedId, setSelectedId] = useState(null);
  const viewerRef = useRef(null);
  const clarification = !demo && result?.classification?.needs_clarification;
  const ready = demo || (!!project && project.status !== 'pending_input' && !clarification);
  const scene = project?.scene?.data;
  const hasSite = !demo && !!(photoUrl || site);
  const description = session?.original || project?.description || '';
  const metrics = useMemo(() => (ready ? metricsFor(project, agent) : []), [project, agent, ready]);
  const accent = VIEWER_STYLES.find(([k]) => k === style)?.[2];

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fullscreen = () => {
    const el = viewerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.(); else el.requestFullscreen?.();
  };

  const rounds = session?.rounds || [];
  let viewer;
  if (clarification) {
    viewer = (
      <>
        <MoonClarificationForm key={`${project?.id}-${rounds.length}`} question={result.classification.clarification_question}
          requiredInputs={result.classification.required_inputs || project?.missing_inputs || []} busy={running} onSubmit={onContinue} />
        {hasSite && <MoonSitePanel photoUrl={photoUrl} vision={vision} site={site} onSiteChange={onSiteChange} proposedScene={null} busy={running} stylePreset={style} />}
      </>
    );
  } else if (ready && scene?.geometry_validated !== false && scene) {
    viewer = hasSite
      ? <MoonSitePanel key={`site-${project.id}`} photoUrl={photoUrl} vision={vision} site={site} onSiteChange={onSiteChange} proposedScene={scene}
          busy={running} onRegenerate={onRegenerate} stylePreset={style} selectedId={selectedId} onSelect={setSelectedId} />
      : <ScenePanel key={project.id || 'demo'} scene={scene} title={demo ? 'Escena de demostración' : 'Moon Scene Engine'}
          subtitle={demo ? 'Datos de ejemplo · no es un resultado real' : 'Propuesta conceptual · no es una reproducción exacta del terreno'}
          stylePreset={style} selectedId={selectedId} onSelect={setSelectedId} />;
  } else if (ready && project?.lotification?.data) {
    viewer = <ProjectDashboard key={project.id} project={project} />;
  } else if (ready && project?.fence?.data) {
    const f = project.fence;
    viewer = <TerrainViewer key={`${f.parameters.length}-${f.parameters.width}-${f.parameters.fence_height}-${f.parameters.post_spacing}-${f.parameters.material_type}`}
      length={f.parameters.length} width={f.parameters.width} fenceHeight={f.parameters.fence_height} postSpacing={f.parameters.post_spacing} materialType={f.parameters.material_type} />;
  } else {
    viewer = <div className="ms-empty"><h3>Revisión del proyecto</h3><p>{result?.classification?.summary || 'No se generó un entregable visual con los datos actuales.'}</p>{project?.missing_inputs?.map((x, i) => <p key={i}>{x}</p>)}</div>;
  }

  return (
    <div className="ms-backdrop" data-theme={info.theme}>
      <section className={`ms-window${max ? ' is-max' : ''}`} role="dialog" aria-label="Moon Root Studio" aria-busy={running}>
        <header className="ms-head">
          <div className="ms-title">
            <span className="ms-dot" />
            <div>
              <strong>{project?.name || 'Proyecto'}</strong>
              <small>{info.name} · {info.role}</small>
            </div>
            <em className={`ms-badge ${demo ? 'is-demo' : 'is-real'}`}>{demo ? 'Demostración' : 'Resultado real'}</em>
          </div>
          <div className="ms-head-actions">
            <button type="button" onClick={() => setMax((m) => !m)} aria-label={max ? 'Restaurar ventana' : 'Maximizar ventana'} title={max ? 'Restaurar' : 'Maximizar'}>{max ? '❐' : '□'}</button>
            <button type="button" onClick={onClose} aria-label="Cerrar y volver a la portada" title="Cerrar">✕</button>
          </div>
        </header>

        {running && <p className="ms-banner" role="status">Procesando el proyecto con {result?.provider || 'el proveedor de IA'}…</p>}
        {runError && <p className="ms-banner is-err" role="alert">{runError} <button type="button" onClick={onRetry} disabled={running}>Reintentar</button></p>}

        <div className="ms-body">
          <div className="ms-viewer" ref={viewerRef}>
            {(scene && ready) && (
              <div className="ms-viewer-bar">
                <div className="ms-styles" role="group" aria-label="Estilo visual del visor 3D">
                  {VIEWER_STYLES.map(([k, l, c]) => (
                    <button key={k} type="button" title={l} aria-label={l} aria-pressed={style === k} onClick={() => setStyle(k)} style={{ '--sw': c }}><i />{l}</button>
                  ))}
                </div>
                <button type="button" className="ms-fs" onClick={fullscreen}>Pantalla completa</button>
              </div>
            )}
            <div className="ms-viewer-content" style={{ '--ms-style': accent }}>{viewer}</div>
          </div>

          <aside className="ms-side">
            <div className="ms-tabs" role="tablist">
              {[['props', 'Propiedades'], ['materials', 'Materiales'], ['exports', 'Entregables']].map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
              ))}
            </div>
            <div className="ms-side-body">
              {tab === 'props' && (
                ready && scene ? <SceneEditor key={project.id || 'demo'} project={project} description={description} selectedId={selectedId} onSelect={setSelectedId}
                  onProjectChange={demo ? () => {} : onProjectChange} />
                  : ready && project?.fence?.data && !project?.lotification ? <FenceEditor project={project} description={description} onProjectChange={onProjectChange} />
                  : ready && project?.lotification ? <p className="ms-hint">Los parámetros de lotificación (lotes, vialidad y terreno) se editan en el panel principal y se recalculan con el motor de lotificación.</p>
                  : <p className="ms-hint">{clarification ? 'Responde las preguntas de Ques Root para continuar el proyecto.' : 'Sin parámetros editables.'}</p>
              )}
              {tab === 'props' && demo && <p className="ms-hint">Demostración: los cambios se validan pero no se guardan como proyecto real.</p>}
              {tab === 'materials' && (project?.materials?.length ? <MoonMaterialsPanel project={project} compact /> : <p className="ms-hint">{demo ? 'La escena de ejemplo no incluye materiales.' : 'Aún no hay materiales calculados para este proyecto.'}</p>)}
              {tab === 'exports' && (demo ? <p className="ms-hint">Las exportaciones están disponibles para resultados reales.</p> : project ? <Exports project={project} description={description} /> : null)}
            </div>
            {!demo && session && (
              <details className="ms-request">
                <summary>Solicitud original{rounds.length ? ` · ${rounds.length} aclaración(es)` : ''}</summary>
                <p>{session.original}</p>
                {rounds.map((r, i) => <p key={i}><strong>Ronda {i + 1}:</strong> {r.answers.map((a) => `${a.label}: ${a.value}`).join(' · ')}</p>)}
              </details>
            )}
          </aside>
        </div>

        {(metrics.length > 0 || project?.warnings?.length > 0) && (
          <footer className="ms-foot">
            <div className="ms-metrics">
              {metrics.map(([label, value, sub]) => (
                <div className="ms-card" key={label}><span>{label}</span><strong>{value}</strong>{sub && <small>{sub}</small>}</div>
              ))}
            </div>
            {project?.warnings?.length > 0 && (
              <details className="ms-warnings"><summary>Advertencias y datos pendientes ({project.warnings.length + (project.missing_material_inputs?.length || 0)})</summary>
                {project.warnings.map((w, i) => <p key={i}>{w}</p>)}
                {project.missing_material_inputs?.map((w) => <p key={w}>Dato pendiente: {w}</p>)}
              </details>
            )}
          </footer>
        )}
      </section>
    </div>
  );
}
