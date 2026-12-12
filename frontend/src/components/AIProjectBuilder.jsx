import { useState } from "react";
import api from "../services/api";
import "./AIProjectBuilder.css";
import ProjectDashboard from "./ProjectDashboard";

const AGENT_NAMES = {
  yuta: "Yuta Root",
  pat: "Pat Root",
  ruco: "Ruco Root",
};

export default function AIProjectBuilder({ online, onApplyProject }) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState(null);

  const executeProject = async (event) => {
    event.preventDefault();

    if (message.trim().length < 5 || loading) return;

    setLoading(true);
    setError("");
    setResponse(null);

    try {
      const { data } = await api.post(
        "/api/ai/execute-project",
        { message: message.trim() },
        { timeout: 300000 }
      );

      setResponse(data);

      if (!data.success) {
        setError("No se pudo completar el proyecto.");
      }
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "No fue posible ejecutar el proyecto."
      );
    } finally {
      setLoading(false);
    }
  };

  const agents = response?.execution?.results ?? [];

  const toolResults = agents
    .flatMap((agent) => agent.tool_results ?? [])
    .filter((item) => item.execution?.success === true);

  const geometry = toolResults.find(
    (item) =>
      item.tool === "calculate_geometry" &&
      item.arguments?.shape_type === "rectangle"
  );

  const fence = toolResults.find(
    (item) =>
      item.tool === "calculate_fence_materials" &&
      item.arguments?.length === geometry?.arguments?.length &&
      item.arguments?.width === geometry?.arguments?.width
  );

  const applyProject = () => {
    if (!geometry || !fence) return;

    onApplyProject({
      geometry: geometry.execution.result,
      dimensions: geometry.arguments,
      fence: fence.arguments,
      materials: fence.execution.result,
    });
  };

  return (
    <section className="moon-ai">
      <div className="moon-ai-header">
        <span>ROOT ACCESS</span>
        <h2>MOON ROOT</h2>
        <p>AI Project Builder</p>
      </div>

      <form onSubmit={executeProject}>
        <label htmlFor="moon-project">
          Describe tu proyecto
        </label>

        <textarea
          id="moon-project"
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            setResponse(null);
          }}
          placeholder="Describe el terreno, sus dimensiones y lo que deseas construir..."
          rows={5}
          maxLength={12000}
          disabled={loading}
          required
        />

        <button
          type="submit"
          disabled={!online || loading || message.trim().length < 5}
        >
          {loading
            ? "Los especialistas estan trabajando..."
            : "Generar proyecto con IA"}
        </button>
      </form>

      {error && <p className="error-message">{error}</p>}

      {loading && (
        <div className="moon-ai-loading">
          Ques Root esta analizando tu proyecto.
          Espera mientras los especialistas procesan la solicitud.
        </div>
      )}

      {response && (
  <div className="moon-ai-results">

    {response.project?.lotification &&
      !response.classification?.needs_clarification &&
      response.project.status !== "pending_input" && (
        <ProjectDashboard
          key={response.project.id}
          project={response.project}
        />
      )}

    <h3>Ques Root</h3>

          <p>{response.classification?.summary}</p>

          {response.classification?.clarification_question && (
            <p>
              {response.classification.clarification_question}
            </p>
          )}

          <div className="moon-agent-grid">
            {agents.map((agent) => (
              <article
                className="moon-agent-card"
                key={agent.agent}
              >
                <h4>
                  {AGENT_NAMES[agent.agent] ?? agent.agent}
                </h4>

                <p>Estado: {agent.status}</p>

                <p>
                  Herramientas ejecutadas:{" "}
                  {agent.successful_tools ?? 0}
                </p>

                <details>
                  <summary>Consultar analisis</summary>
                  <div className="moon-agent-analysis">
                    {agent.result}
                  </div>
                </details>
              </article>
            ))}
          </div>

          {(response.execution?.errors ?? []).map(
            (item, index) => (
              <p className="error-message" key={index}>
                {AGENT_NAMES[item.agent] ?? item.agent}:
                No pudo completar su analisis.
              </p>
            )
          )}

          {geometry && fence && (
            <div className="moon-project-summary">
              <h3>Proyecto calculado</h3>

              <p>
                Largo: {geometry.arguments.length} m
              </p>
              <p>
                Ancho: {geometry.arguments.width} m
              </p>
              <p>
                Superficie: {geometry.execution.result.area_m2} m2
              </p>
              <p>
                Perimetro: {geometry.execution.result.perimeter_m} m
              </p>
              <p>
                Altura: {fence.arguments.fence_height} m
              </p>
              <p>
                Separacion: {fence.arguments.post_spacing} m
              </p>
              <p>
                Material: {fence.arguments.material_type}
              </p>
              <p>
                Postes: {fence.execution.result.post_count}
              </p>

              <small>
                Confirma los parametros extraidos por la IA
                antes de aplicar el proyecto.
              </small>

              <button type="button" onClick={applyProject}>
                Confirmar y aplicar al visualizador 3D
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
