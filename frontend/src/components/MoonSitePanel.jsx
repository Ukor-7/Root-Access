import { useMemo, useState } from 'react';
import ScenePanel from './ScenePanel';
import { SITE_KINDS, SITE_SIDES, siteToObjects } from './moon-scene/siteScene';

const ILLUSTRATIVE = 20; // escala ilustrativa cuando no hay medidas confirmadas

export default function MoonSitePanel({ photoUrl, vision, site, onSiteChange, proposedScene, busy, onRegenerate, stylePreset = 'original', selectedId, onSelect }) {
  const [mode, setMode] = useState(proposedScene ? 'proposed' : 'current');
  const [align, setAlign] = useState({ opacity: 0.6, scale: 1, offsetX: 0, offsetY: 0, rotation: 0 });
  const [dims, setDims] = useState({ w: site?.terrain_width ?? '', d: site?.terrain_depth ?? '' });

  const confirmed = !!(site?.dimensions_confirmed && site.terrain_width && site.terrain_depth);
  const W = confirmed ? site.terrain_width : proposedScene?.terrain?.width ?? ILLUSTRATIVE;
  const D = confirmed ? site.terrain_depth : proposedScene?.terrain?.depth ?? ILLUSTRATIVE;
  const illustrative = !confirmed && !proposedScene;
  const ground = site?.ground_color || '#6e7b4e';

  const currentScene = useMemo(() => ({
    terrain: { name: 'Terreno actual', width: W, depth: D, groundColor: ground, units: 'm' },
    objects: siteToObjects(site, W, D),
  }), [site, W, D, ground]);

  const proposed = useMemo(() => {
    if (!proposedScene) return null;
    const pw = proposedScene.terrain.width;
    const pd = proposedScene.terrain.depth;
    return {
      ...proposedScene,
      terrain: { ...proposedScene.terrain, groundColor: ground },
      objects: [...siteToObjects(site, pw, pd), ...proposedScene.objects],
    };
  }, [proposedScene, site, ground]);

  const aerial = site?.photo_type === 'aerial' && photoUrl;
  const background = aerial ? { src: photoUrl, ...align } : null;

  if (!site && !photoUrl) return null;

  const update = (patch) => onSiteChange({ ...site, ...patch });
  const updateEl = (i, patch) => update({ elements: site.elements.map((e, j) => (j === i ? { ...e, ...patch } : e)) });

  function confirmDims(e) {
    e.preventDefault();
    const w = Number(dims.w), d = Number(dims.d);
    if (!(w > 1 && w <= 500 && d > 1 && d <= 500)) return;
    update({ terrain_width: w, terrain_depth: d, dimensions_confirmed: true });
  }

  const sceneFor = (m) => (m === 'proposed' ? proposed : currentScene);
  const titleFor = (m) => (m === 'proposed' ? 'Proyecto propuesto' : 'Terreno actual');
  const subtitleFor = (m) => (m === 'proposed'
    ? 'Elementos existentes (contorno discontinuo) + construcciones propuestas'
    : illustrative ? 'Escala ilustrativa: confirma las medidas del terreno' : 'Interpretación aproximada de la fotografía');

  return (
    <section className="moon-site" aria-label="Terreno fotografiado">
      <div className="moon-site-top">
        {photoUrl && (
          <figure className="moon-site-photo">
            <img src={photoUrl} alt="Fotografía original del terreno" />
            <figcaption>Fotografía original{site?.photo_type === 'ground' ? ' · vista desde el suelo (referencia visual)' : site?.photo_type === 'aerial' ? ' · vista aérea' : ''}</figcaption>
          </figure>
        )}

        <div className="moon-site-info">
          <h2>Interpretación del terreno</h2>
          <p className="moon-site-note">Estimaciones visuales aproximadas: no es una reconstrucción exacta y la fotografía no aporta medidas reales.</p>
          {vision?.terrain_type && <p><strong>Tipo:</strong> {vision.terrain_type}{site?.terrain_shape ? ` · ${site.terrain_shape}` : ''}</p>}
          {[['Elementos visibles', 'visible_elements'], ['Obstáculos', 'obstacles'], ['Zonas disponibles', 'available_zones'], ['Recomendaciones', 'suggested_objects']]
            .map(([label, key]) => (vision?.[key]?.length ? <p key={key}><strong>{label}:</strong> {vision[key].join(', ')}</p> : null))}

          {site && (
            <form className="moon-site-dims" onSubmit={confirmDims}>
              <strong>{confirmed ? `Medidas confirmadas: ${site.terrain_width} × ${site.terrain_depth} m` : 'Confirma las medidas reales del terreno'}</strong>
              <label>Ancho (m)<input type="number" min="1" max="500" step="any" value={dims.w} onChange={(e) => setDims({ ...dims, w: e.target.value })} /></label>
              <label>Fondo (m)<input type="number" min="1" max="500" step="any" value={dims.d} onChange={(e) => setDims({ ...dims, d: e.target.value })} /></label>
              <button type="submit">{confirmed ? 'Actualizar' : 'Confirmar medidas'}</button>
              <label className="moon-site-type">Tipo de foto
                <select value={site.photo_type} onChange={(e) => update({ photo_type: e.target.value })}>
                  <option value="ground">Desde el suelo</option>
                  <option value="aerial">Aérea / cenital</option>
                  <option value="unknown">Sin definir</option>
                </select>
              </label>
            </form>
          )}
        </div>
      </div>

      {site?.elements?.length > 0 && (
        <details className="moon-site-elements" open>
          <summary>Elementos existentes detectados ({site.elements.filter((e) => e.include !== false).length}) · ajusta y confirma ubicaciones</summary>
          <div className="moon-site-table">
            {site.elements.map((e, i) => (
              <div className={`moon-site-row${e.include === false ? ' is-off' : ''}`} key={i}>
                <label title="Incluir"><input type="checkbox" checked={e.include !== false} onChange={(ev) => updateEl(i, { include: ev.target.checked })} /></label>
                <span className="moon-site-swatch" style={{ background: e.color }} />
                <input className="moon-site-label" value={e.label} maxLength={80} onChange={(ev) => updateEl(i, { label: ev.target.value })} />
                <select value={e.kind} onChange={(ev) => updateEl(i, { kind: ev.target.value })}>
                  {Object.entries(SITE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <label>X<input type="range" min="0" max="1" step="0.01" value={e.x} onChange={(ev) => updateEl(i, { x: Number(ev.target.value), confirmed: false })} /></label>
                <label>Fondo<input type="range" min="0" max="1" step="0.01" value={e.y} onChange={(ev) => updateEl(i, { y: Number(ev.target.value), confirmed: false })} /></label>
                <span className="moon-site-side">{SITE_SIDES[e.side] || ''}</span>
                <label className="moon-site-confirm"><input type="checkbox" checked={!!e.confirmed} onChange={(ev) => updateEl(i, { confirmed: ev.target.checked })} /> {e.confirmed ? 'Confirmado' : 'Estimado'}</label>
              </div>
            ))}
          </div>
          <p className="moon-site-note">Los elementos confirmados se conservan y Moon Smart Layout evita colocar construcciones encima (requiere medidas confirmadas). No se cuentan como materiales nuevos.</p>
          {onRegenerate && <button type="button" className="moon-site-regen" disabled={busy} onClick={onRegenerate}>{busy ? 'Procesando…' : 'Regenerar proyecto con estos datos'}</button>}
        </details>
      )}

      {aerial && (
        <div className="moon-site-align">
          <strong>Alineación de la foto aérea en el plano</strong>
          {[['opacity', 'Opacidad', 0, 1, 0.05], ['scale', 'Escala', 0.3, 3, 0.01], ['offsetX', 'Mover X', -0.5, 0.5, 0.01], ['offsetY', 'Mover Y', -0.5, 0.5, 0.01], ['rotation', 'Rotación', -180, 180, 1]]
            .map(([k, l, min, max, step]) => (
              <label key={k}>{l}<input type="range" min={min} max={max} step={step} value={align[k]} onChange={(e) => setAlign({ ...align, [k]: Number(e.target.value) })} /></label>
            ))}
        </div>
      )}

      <div className="project-view-tabs moon-site-modes">
        <button className={mode === 'current' ? 'active' : ''} onClick={() => setMode('current')}>Terreno actual</button>
        <button className={mode === 'proposed' ? 'active' : ''} disabled={!proposed} onClick={() => setMode('proposed')}>Proyecto propuesto</button>
        <button className={mode === 'compare' ? 'active' : ''} disabled={!proposed} onClick={() => setMode('compare')}>Comparar</button>
      </div>

      {mode === 'compare' && proposed ? (
        <div className="moon-site-compare">
          {['current', 'proposed'].map((m) => (
            <ScenePanel key={m} scene={sceneFor(m)} title={titleFor(m)} subtitle={subtitleFor(m)} backgroundImage={background} defaultView="3d" stylePreset={stylePreset} />
          ))}
        </div>
      ) : (
        <ScenePanel key={mode} scene={sceneFor(mode === 'proposed' && proposed ? 'proposed' : 'current')}
          title={titleFor(mode === 'proposed' && proposed ? 'proposed' : 'current')}
          subtitle={subtitleFor(mode === 'proposed' && proposed ? 'proposed' : 'current')} backgroundImage={background}
          stylePreset={stylePreset} selectedId={mode === 'proposed' ? selectedId : undefined} onSelect={mode === 'proposed' ? onSelect : undefined} />
      )}
    </section>
  );
}
