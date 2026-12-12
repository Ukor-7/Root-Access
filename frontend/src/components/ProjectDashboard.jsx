import { useState } from "react";

import api from "../services/api";

import LotificationViewer2D from "./LotificationViewer2D";
import LotificationViewer3D from "./LotificationViewer3D";

import "./ProjectDashboard.css";


const formatNumber = (value) =>
  Number(value).toLocaleString("es-MX", {
    maximumFractionDigits: 2,
  });


const EDITABLE_FIELDS = [
  ["length", "Largo del terreno"],
  ["width", "Ancho del terreno"],
  ["lot_width", "Frente del lote"],
  ["lot_depth", "Profundidad del lote"],
  ["road_width", "Ancho de vialidad"],
];


export default function ProjectDashboard({ project }) {

  const [view, setView] = useState("2d");

  const [currentProject, setCurrentProject] = useState(
    project?.lotification ?? null
  );

  const [parameters, setParameters] = useState({
    ...project?.lotification?.parameters,
  });

  const [editing, setEditing] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [modified, setModified] = useState(false);
  const [revision, setRevision] = useState(0);


  if (!currentProject?.data) return null;


  const data = currentProject.data;

  const { terrain, summary } = data;

  const busy = recalculating || exporting;

  const hasChanges = EDITABLE_FIELDS.some(
    ([key]) =>
      Number(parameters[key]) !==
      Number(currentProject.parameters[key])
  );


  const metrics = [
    [
      "Superficie total",
      `${formatNumber(terrain.area_m2)} m²`,
    ],
    [
      "Lotes generados",
      summary.total_lots,
    ],
    [
      "Superficie por lote",
      `${formatNumber(summary.lot_area_m2)} m²`,
    ],
    [
      "Área residencial",
      `${formatNumber(summary.residential_area_m2)} m²`,
    ],
    [
      "Vialidades",
      `${formatNumber(summary.road_area_m2)} m²`,
    ],
    [
      "Área disponible",
      `${formatNumber(summary.remaining_area_m2)} m²`,
    ],
  ];


  const updateParameter = (key, value) => {

    setParameters((previous) => ({
      ...previous,
      [key]: value,
    }));

    setError("");
    setSuccess("");

  };


  const recalculateProject = async () => {

    if (busy) return;

    setError("");
    setSuccess("");

    const payload = {};

    for (const [key] of EDITABLE_FIELDS) {

      const value = Number(parameters[key]);

      if (!Number.isFinite(value) || value <= 0) {

        setError(
          "Todas las dimensiones deben ser mayores a cero."
        );

        return;

      }

      payload[key] = value;

    }


    if (payload.lot_width > payload.length) {

      setError(
        "El frente del lote supera el largo del terreno."
      );

      return;

    }


    if (
      payload.lot_depth * 2 + payload.road_width >
      payload.width
    ) {

      setError(
        "No hay espacio suficiente para los lotes y la vialidad."
      );

      return;

    }


    setRecalculating(true);

    try {

      const { data: result } = await api.post(
        "/api/projects/lotification/recalculate",
        payload,
        { timeout: 15000 }
      );

      if (!result.success || !result.data) {

        throw new Error(
          "No fue posible recalcular el proyecto."
        );

      }

      setCurrentProject({
        parameters: result.parameters,
        data: result.data,
      });

      setParameters({
        ...result.parameters,
      });

      setRevision((previous) => previous + 1);

      setModified(true);

      setSuccess(
        "Proyecto actualizado correctamente."
      );

    } catch (err) {

      const detail = err.response?.data?.detail;

      if (Array.isArray(detail)) {

        setError(
          detail
            .map((item) => item.msg)
            .join(". ")
        );

      } else {

        setError(
          typeof detail === "string"
            ? detail
            : "No fue posible recalcular el proyecto."
        );

      }

    } finally {

      setRecalculating(false);

    }

  };


  const resetProject = () => {

    if (busy) return;

    setCurrentProject(project.lotification);

    setParameters({
      ...project.lotification.parameters,
    });

    setModified(false);

    setRevision((previous) => previous + 1);

    setError("");

    setSuccess(
      "Proyecto original restablecido."
    );

  };


  const exportPDF = async () => {

    if (busy || hasChanges) return;

    setExporting(true);
    setError("");
    setSuccess("");

    try {

      const description = modified
        ? `${project.description}\nProyecto modificado por el usuario. Las dimensiones vigentes son las indicadas en el resumen ejecutivo.`
        : project.description;

      const response = await api.post(
        "/api/projects/export/lotification/pdf",
        {
          description,
          parameters: currentProject.parameters,
        },
        {
          responseType: "blob",
          timeout: 60000,
        }
      );

      const blob = new Blob(
        [response.data],
        { type: "application/pdf" }
      );

      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download = "MoonRoot-Residencial.pdf";

      document.body.appendChild(link);

      link.click();
      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);

      setSuccess(
        "Documento generado correctamente."
      );

    } catch {

      setError(
        "No fue posible descargar el proyecto."
      );

    } finally {

      setExporting(false);

    }

  };


  return (

    <section className="project-dashboard">

      <div className="project-dashboard-header">

        <span className="project-eyebrow">
          MOON ROOT / PROJECT WORKSPACE
        </span>

        <h2>{project.name}</h2>

        <p>{project.description}</p>

        <span className="project-status">
          Propuesta preliminar
        </span>

        {modified && (
          <span className="project-modified">
            Modificado por el usuario
          </span>
        )}

      </div>


      <div className="project-actions">

        <button
          type="button"
          className="project-button-secondary"
          disabled={busy}
          onClick={() => setEditing(!editing)}
        >
          {editing
            ? "Ocultar editor"
            : "Editar proyecto"}
        </button>

        <button
          type="button"
          className="project-button-primary"
          disabled={busy || hasChanges}
          onClick={exportPDF}
        >
          {exporting
            ? "Preparando documento..."
            : "Descargar proyecto PDF"}
        </button>

      </div>


      {editing && (

        <div className="project-editor">

          <div className="project-editor-header">

            <h3>Configuración del proyecto</h3>

            <p>
              Personaliza las dimensiones sin volver
              a consultar a la inteligencia artificial.
            </p>

          </div>


          <div className="project-editor-grid">

            {EDITABLE_FIELDS.map(([key, label]) => (

              <label
                className="project-editor-field"
                key={key}
              >

                <span>{label} (m)</span>

                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={parameters[key] ?? ""}
                  disabled={busy}
                  onChange={(event) =>
                    updateParameter(
                      key,
                      event.target.value
                    )
                  }
                />

              </label>

            ))}

          </div>


          <div className="project-actions">

            <button
              type="button"
              className="project-button-primary"
              disabled={busy || !hasChanges}
              onClick={recalculateProject}
            >
              {recalculating
                ? "Recalculando..."
                : "Recalcular proyecto"}
            </button>

            <button
              type="button"
              className="project-button-secondary"
              disabled={busy}
              onClick={resetProject}
            >
              Restablecer original
            </button>

          </div>

        </div>

      )}


      {hasChanges && (

        <div className="project-notice">

          Tienes cambios pendientes.
          Recalcula el proyecto antes de exportarlo.

        </div>

      )}


      {error && (

        <div
          className="project-error"
          role="alert"
        >
          {error}
        </div>

      )}


      {success && (

        <div
          className="project-success"
          role="status"
        >
          {success}
        </div>

      )}


      <div className="project-metrics">

        {metrics.map(([label, value]) => (

          <article
            className="project-metric"
            key={label}
          >

            <span>{label}</span>

            <strong>{value}</strong>

          </article>

        ))}

      </div>


      <div className="project-view-tabs">

        <button
          type="button"
          className={view === "2d" ? "active" : ""}
          onClick={() => setView("2d")}
        >
          Plano 2D
        </button>

        <button
          type="button"
          className={view === "3d" ? "active" : ""}
          onClick={() => setView("3d")}
        >
          Modelo 3D
        </button>

      </div>


      {view === "2d" ? (

        <LotificationViewer2D
          key={`2d-${revision}`}
          data={data}
        />

      ) : (

        <LotificationViewer3D
          key={`3d-${revision}`}
          data={data}
        />

      )}


      <div className="project-warnings">

        <h4>Consideraciones del proyecto</h4>

        <p>
          Revisa las dimensiones del proyecto.
          El diseño utiliza coordenadas locales
          en metros.
        </p>

        {(project.warnings ?? []).map(
          (warning, index) => (
            <p key={index}>{warning}</p>
          )
        )}

      </div>

    </section>

  );

}