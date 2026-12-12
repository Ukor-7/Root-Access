import { useState } from 'react';

const KNOWN = {
  fence_height: { label: 'Altura del cercado', unit: 'm', type: 'number' },
  post_spacing: { label: 'Separación entre postes', unit: 'm', type: 'number' },
  material_type: { label: 'Material del cercado', type: 'select', options: [['mesh', 'Malla'], ['wood', 'Madera'], ['stone', 'Piedra']] },
  length: { label: 'Largo del terreno', unit: 'm', type: 'number' },
  width: { label: 'Ancho del terreno', unit: 'm', type: 'number' },
  terrain_length: { label: 'Largo del terreno', unit: 'm', type: 'number' },
  terrain_width: { label: 'Ancho del terreno', unit: 'm', type: 'number' },
  lot_width: { label: 'Frente de cada lote', unit: 'm', type: 'number' },
  lot_depth: { label: 'Fondo de cada lote', unit: 'm', type: 'number' },
  road_width: { label: 'Ancho de vialidad', unit: 'm', type: 'number' },
};
const NUMERIC = /(height|width|length|depth|spacing|area|thickness|size|count|number|levels|altura|ancho|largo|fondo|frente|profundidad|separaci|niveles|n[uú]mero|cantidad|medida|metros|superficie|espesor)/i;
const BOOLEAN = /^(is_|has_|confirm|needs_|¿?confirma)/i;

function fieldFor(key) {
  if (KNOWN[key]) return { key, ...KNOWN[key] };
  const label = key.includes(' ') ? key : key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  if (BOOLEAN.test(key)) return { key, label, type: 'select', options: [['sí', 'Sí'], ['no', 'No']] };
  return { key, label, type: NUMERIC.test(key) ? 'number' : 'text', unit: NUMERIC.test(key) ? 'm' : '' };
}

export default function MoonClarificationForm({ question, requiredInputs = [], busy, onSubmit }) {
  const fields = [...new Set(requiredInputs.filter((x) => typeof x === 'string' && x.trim()))].slice(0, 12).map(fieldFor);
  const [values, setValues] = useState({});
  const [free, setFree] = useState('');
  const set = (k, v) => setValues((s) => ({ ...s, [k]: v }));
  const answered = fields.some((f) => String(values[f.key] ?? '').trim()) || free.trim().length > 0;

  function submit(e) {
    e.preventDefault();
    if (!answered || busy) return;
    const answers = fields
      .filter((f) => String(values[f.key] ?? '').trim())
      .map((f) => {
        const v = String(values[f.key]).trim();
        const shown = f.type === 'select' ? (f.options.find(([k]) => k === v)?.[1] ?? v) : v;
        return { label: f.label, key: f.key, value: f.unit && f.type === 'number' ? `${shown} ${f.unit}` : shown, raw: v };
      });
    if (free.trim()) answers.push({ label: 'Respuesta adicional', key: 'free_text', value: free.trim().slice(0, 2000) });
    onSubmit({ question, answers });
  }

  return (
    <form className="moon-clarify" onSubmit={submit}>
      <p className="moon-clarify-kicker">Ques Root necesita más información</p>
      <h2>{question || 'Completa los datos faltantes para continuar.'}</h2>
      <div className="moon-clarify-grid">
        {fields.map((f) => (
          <label key={f.key}>
            <span>{f.label}{f.unit && f.type === 'number' ? ` (${f.unit})` : ''}</span>
            {f.type === 'select' ? (
              <select value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">Selecciona…</option>
                {f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            ) : (
              <input type={f.type} min={f.type === 'number' ? '0' : undefined} step="any" value={values[f.key] ?? ''}
                onChange={(e) => set(f.key, e.target.value)} />
            )}
          </label>
        ))}
      </div>
      <label className="moon-clarify-free">
        <span>{fields.length ? 'Otros detalles (opcional)' : 'Tu respuesta'}</span>
        <textarea rows={3} maxLength={2000} value={free} onChange={(e) => setFree(e.target.value)}
          placeholder="Escribe aquí cualquier dato adicional, por ejemplo medidas o preferencias." />
      </label>
      <button type="submit" disabled={!answered || busy}>{busy ? 'Procesando…' : 'Continuar proyecto'}</button>
      <p className="moon-clarify-note">Tu solicitud original, la fotografía y las respuestas anteriores se conservan.</p>
    </form>
  );
}
