import { useState } from 'react';
import './MoonMaterialsPanel.css';

const AGENTS = {
  yuta: 'Yuta Root · Agricultura y ganadería',
  pat: 'Pat Root · Arquitectura y construcción',
  ruco: 'Rocu Root · Urbanización y desarrollo territorial',
};
const SOURCES = { user_provided: 'Medida del usuario', ai_conceptual: 'Propuesta IA' };

function quantity(item) {
  if (item.quantity === null || item.quantity === undefined) return 'Pendiente';
  return `${Number(item.quantity).toLocaleString('es-MX')} ${item.unit}`;
}

export default function MoonMaterialsPanel({ project, compact = false }) {
  const [filter, setFilter] = useState('all');
  const materials = Array.isArray(project?.materials) ? project.materials : [];
  const summary = project?.material_summary;
  if (!materials.length || !summary) return null;

  const visible = materials.filter((m) => filter === 'all' || m.status === filter);
  const groups = Object.keys(AGENTS)
    .map((agent) => [agent, visible.filter((m) => m.agent === agent)])
    .filter(([, items]) => items.length);

  return (
    <section className={`mm-panel${compact ? ' is-compact' : ''}`} aria-label="Materiales preliminares">
      <header className="mm-head">
        <div>
          <p className="mm-kicker">Moon Material Engine</p>
          <h2>Materiales y cantidades preliminares</h2>
        </div>
        <div className="mm-filters" role="group" aria-label="Filtrar materiales">
          {[['all', 'Todos'], ['calculated', 'Calculados'], ['pending', 'Pendientes']].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
      </header>

      <div className="mm-stats">
        <div><strong>{summary.total_materials}</strong><span>Materiales identificados</span></div>
        <div><strong>{summary.calculated}</strong><span>Con cantidad calculada</span></div>
        <div><strong>{summary.pending}</strong><span>Requieren datos</span></div>
        <div><strong>{summary.ai_conceptual}</strong><span>Usan medidas propuestas por IA</span></div>
      </div>

      {groups.map(([agent, items]) => (
        <div className="mm-group" key={agent}>
          <h3>{AGENTS[agent]}</h3>
          <div className="mm-table" role="table">
            <div className="mm-row mm-row-head" role="row">
              <span role="columnheader">Material</span>
              <span role="columnheader">Cantidad</span>
              <span role="columnheader">Base del cálculo</span>
              <span role="columnheader">Origen de medidas</span>
            </div>
            {items.map((m) => (
              <div className="mm-row" role="row" key={m.id}>
                <span role="cell"><b>{m.name}</b><small>{m.category} · {m.elements.join(', ')}</small></span>
                <span role="cell" className={m.status === 'pending' ? 'mm-pending' : 'mm-qty'}>{quantity(m)}</span>
                <span role="cell">{m.required_input ? <>Falta: {m.required_input}</> : m.breakdown.map((b) => b.basis).join(' · ')}</span>
                <span role="cell"><em className={`mm-badge mm-${m.source}`}>{SOURCES[m.source] || m.source}</em></span>
              </div>
            ))}
          </div>
        </div>
      ))}

      {project.missing_material_inputs?.length > 0 && (
        <div className="mm-missing">
          <h3>Datos necesarios para completar las cantidades</h3>
          <ul>{project.missing_material_inputs.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      {project.material_warnings?.map((w) => <p className="mm-warning" key={w}>{w}</p>)}
    </section>
  );
}
