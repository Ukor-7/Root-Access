
import { useEffect, useState } from "react";
import api from "./services/api";
import "./App.css";
import TerrainViewer from "./components/TerrainViewer";
import MaterialCatalog from "./components/MaterialCatalog";
import AgriculturalEditor from "./components/AgriculturalEditor";
import AIProjectBuilder from "./components/AIProjectBuilder";

function App() {
  const [status, setStatus] = useState("Comprobando conexión...");
  const [online, setOnline] = useState(false);

  const [length, setLength] = useState("20");
  const [width, setWidth] = useState("15");
  const [materialType, setMaterialType] = useState("mesh");
  const [fenceHeight, setFenceHeight] = useState(2);
  const [postSpacing, setPostSpacing] = useState(2.5);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [materials, setMaterials] = useState(null);
const [materialsLoading, setMaterialsLoading] = useState(false);
const [materialsError, setMaterialsError] = useState("");

  useEffect(() => {
    api.get("/health")
      .then((response) => {
        setStatus(response.data.status);
        setOnline(true);
      })
      .catch(() => {
        setStatus("Backend desconectado");
        setOnline(false);
      });
  }, []);

  const applyAIProject = (project) => {
  setLength(String(project.dimensions.length));
  setWidth(String(project.dimensions.width));

  setFenceHeight(project.fence.fence_height);
  setPostSpacing(project.fence.post_spacing);
  setMaterialType(project.fence.material_type);

  setResult(project.geometry);
  setMaterials(project.materials);

  setError("");
  setMaterialsError("");
};

  const calculateGeometry = async (event) => {
    event.preventDefault();

    setError("");
    setResult(null);

    const numericLength = Number(length);
    const numericWidth = Number(width);
    

    if (
      !Number.isFinite(numericLength) ||
      !Number.isFinite(numericWidth) ||
      numericLength <= 0 ||
      numericWidth <= 0
    ) {
      
      setError("Ingresa un largo y ancho mayores que cero.");
    
      return;
      
    }

    try {
      setLoading(true);

      const response = await api.post("/api/geometry/calculate", {
        shape_type: "rectangle",
        length: numericLength,
        width: numericWidth,
      });

      setResult(response.data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "No fue posible calcular el terreno. Verifica el backend."
      );
    } finally {
      setLoading(false);
    }
  };
const calculateMaterials = async () => {
  setMaterialsError("");
  setMaterials(null);

  try {
    setMaterialsLoading(true);

    const response = await api.post("/api/materials/calculate", {
      length: Number(length),
      width: Number(width),
      fence_height: Number(fenceHeight),
      post_spacing: Number(postSpacing),
      material_type: materialType,
    });

    setMaterials(response.data);
  } catch (err) {
    setMaterialsError(
      err.response?.data?.detail ||
      "No fue posible calcular los materiales."
    );
  } finally {
    setMaterialsLoading(false);
  }
};
  return (
    <main className="app-container">
      <header>
        <h1>ROOT ACCESS</h1>
        <p>Forjados por el conocimiento.</p>

        <div className={`api-status ${online ? "online" : "offline"}`}>
          API: {online ? "ONLINE" : "OFFLINE"} - {status}
        </div>
      </header>
      <AIProjectBuilder
  online={online}
  onApplyProject={applyAIProject}
/>
      <section className="geometry-section">
        <h2>Constructor de proyectos</h2>
        <p>Comienza definiendo las dimensiones de tu terreno.</p>

        <form onSubmit={calculateGeometry}>
          <div className="form-field">
            <label htmlFor="length">Largo del terreno (metros)</label>
            <input
              id="length"
              type="number"
              min="0.01"
              step="any"
              value={length}
              onChange={(event) => setLength(event.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="width">Ancho del terreno (metros)</label>
            <input
              id="width"
              type="number"
              min="0.01"
              step="any"
              value={width}
              onChange={(event) => setWidth(event.target.value)}
              required
            />
          </div>

          <button type="submit" disabled={loading || !online}>
            {loading ? "Calculando..." : "Calcular terreno"}
          </button>
        </form>

        {error && (
          <p className="error-message">{String(error)}</p>
        )}

        {result && (
          <section className="geometry-results">
            <h3>Resultado geométrico</h3>
            <div className="fence-controls">
              <div className="form-field">
  <label htmlFor="materialType">Material del cercado</label>

  <select
    id="materialType"
    value={materialType}
    onChange={(event) => setMaterialType(event.target.value)}
  >
    <option value="mesh">Malla galvanizada</option>
    <option value="wood">Madera</option>
    <option value="stone">Piedra</option>
  </select>
</div>
  <h4>Configuración del cercado</h4>

  <div className="form-field">
    <label htmlFor="fenceHeight">
      Altura del cercado (metros)
    </label>

    <input
      id="fenceHeight"
      type="number"
      min="0.5"
      max="5"
      step="0.1"
      value={fenceHeight}
      onChange={(event) =>
        setFenceHeight(Number(event.target.value))
      }
    />
  </div>

  <div className="form-field">
    <label htmlFor="postSpacing">
      Separación máxima entre postes (metros)
    </label>

    <input
      id="postSpacing"
      type="number"
      min="0.5"
      max="5"
      step="0.1"
      value={postSpacing}
      onChange={(event) =>
        setPostSpacing(Number(event.target.value))
      }
    />
  </div>
  
</div>
<TerrainViewer
  length={Number(length)}
  width={Number(width)}
  fenceHeight={fenceHeight}
  postSpacing={postSpacing}
  materialType={materialType}
/>

      <div className="materials-section">
        <h3>Materiales del proyecto</h3>

        <p>
          Material seleccionado: {materialType}
        </p>

        <button
          type="button"
          onClick={calculateMaterials}
          disabled={materialsLoading}
        >
          {materialsLoading
            ? "Calculando materiales..."
            : "Calcular materiales"}
        </button>

        {materialsError && (
          <p className="error-message">
            {materialsError}
          </p>
        )}

        {materials && (
          <div className="materials-results">
            <h4>Resumen de materiales</h4>

            <p>
              Perímetro: {materials.perimeter_m} m
            </p>

            <p>
              Altura: {materials.fence_height_m} m
            </p>

            <p>
              Postes necesarios: {materials.post_count}
            </p>

            {materials.material_type === "mesh" && (
              <p>
                Malla: {materials.mesh_length_m} metros lineales
              </p>
            )}

            {materials.material_type === "wood" && (
              <>
                <p>Filas de tablas: {materials.board_rows}</p>
                <p>
                  Madera: {materials.wood_length_m} metros lineales
                </p>
              </>
            )}

            {materials.material_type === "stone" && (
              <>
                <p>
                  Grosor del muro: {materials.wall_thickness_m} m
                </p>
                <p>
                  Volumen de piedra: {materials.stone_volume_m3} m³
                </p>
              </>
            )}
          </div>
        )}
        <AgriculturalEditor />
        <MaterialCatalog/>
      </div>
            <div className="result-grid">
              <article className="result-card">
                <span>Perímetro</span>
                <strong>{result.perimeter_m} m</strong>
              </article>

              <article className="result-card">
                <span>Superficie</span>
                <strong>{result.area_m2} m²</strong>
              </article>
            </div>

            <h4>Longitud de los lados</h4>

            <ul>
              {result.side_lengths.map((side, index) => (
                <li key={index}>
                  Lado {index + 1}: {side} m
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
    </main>
    
  );
}

export default App;
