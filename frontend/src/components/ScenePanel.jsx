import { lazy, Suspense, useState } from "react";

import MoonSceneViewer2D from "./moon-scene/MoonSceneViewer2D.jsx";

import sceneExample from "./moon-scene/scene-example.json";

const MoonSceneViewer3D = lazy(
  () => import("./moon-scene/MoonSceneViewer3D.jsx")
);

export default function ScenePanel({
  scene = sceneExample,
  title = "Moon Scene Engine",
  subtitle = "Propuesta conceptual del proyecto",
  backgroundImage = null,
  defaultView = "both",
  stylePreset = "original",
  selectedId: controlledId,
  onSelect,
}) {
  const [internalId, setInternalId] = useState(null);
  const selectedId = controlledId !== undefined ? controlledId : internalId;
  const setSelectedId = (id) => { if (controlledId === undefined) setInternalId(id); onSelect?.(id); };
  const [view, setView] = useState(defaultView);

  return (
    <section className="moon-scene-panel">

      <h2>{title}</h2>
      <p>{subtitle}</p>

        {scene.summary && (
  <div className="moon-scene-metrics">

    <div>
      <span>Superficie del terreno</span>
      <strong>{scene.summary.terrain_area_m2} m²</strong>
    </div>

    <div>
      <span>Huella constructiva</span>
      <strong>
        {scene.summary.construction_footprint_m2} m²
      </strong>
    </div>

    <div>
      <span>Objetos</span>
      <strong>{scene.summary.total_objects}</strong>
    </div>

    <div>
      <span>Ocupación constructiva</span>
      <strong>
        {scene.summary.construction_percentage}%
      </strong>
    </div>

  </div>
)}

{scene.geometry_validated === true && (
  <p className="moon-scene-validated">
    Geometría validada · Propuesta conceptual
  </p>
)}

{scene.layout_optimized && (
  <p className="moon-scene-validated">
    Moon Smart Layout: {
      scene.layout_adjustments?.length || 0
    } posiciones optimizadas.
  </p>
)}

      <div className="project-view-tabs">

        <button
          className={view === "2d" ? "active" : ""}
          onClick={() => setView("2d")}
        >
          Plano 2D
        </button>

        <button
          className={view === "3d" ? "active" : ""}
          onClick={() => setView("3d")}
        >
          Modelo 3D
        </button>

        <button
          className={view === "both" ? "active" : ""}
          onClick={() => setView("both")}
        >
          Vista combinada
        </button>

      </div>

      <div className={view === "both" ? "msv-split" : ""}>

        {view !== "3d" && (
          <MoonSceneViewer2D
            scene={scene}
            selectedId={selectedId}
            onSelect={setSelectedId}
            height={520}
            backgroundImage={backgroundImage}
          />
        )}

        {view !== "2d" && (
          <Suspense fallback={<p>Cargando modelo 3D...</p>}>

            <MoonSceneViewer3D
              scene={scene}
              stylePreset={stylePreset}
              selectedId={selectedId}
              onSelect={setSelectedId}
              height={520}
            />

          </Suspense>
        )}

      </div>

    </section>
  );
}