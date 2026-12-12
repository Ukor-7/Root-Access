
import { useRef, useState } from "react";
import api from "../services/api";
import "./AgriculturalEditor.css";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

function AgriculturalEditor() {
  const [imageUrl, setImageUrl] = useState("");
  const [imageInfo, setImageInfo] = useState(null);

  const [parcels, setParcels] = useState([]);
  const [currentPoints, setCurrentPoints] = useState([]);

  const [parcelName, setParcelName] = useState("");
  const [selectedParcelId, setSelectedParcelId] = useState(null);
  const [editingPoints, setEditingPoints] = useState([]);
  const [draggingPointIndex, setDraggingPointIndex] = useState(null);
  const [isAddingVertex, setIsAddingVertex] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [imageDimensions, setImageDimensions] = useState({
    width: 0,
    height: 0,
  });

  const svgRef = useRef(null);

  // Convertir posición del mouse a coordenadas de la imagen
  function getImageCoordinates(event) {
    if (!svgRef.current) return null;

    const bounds = svgRef.current.getBoundingClientRect();

    const x =
      ((event.clientX - bounds.left) / bounds.width) *
      imageDimensions.width;

    const y =
      ((event.clientY - bounds.top) / bounds.height) *
      imageDimensions.height;

    return {
      x: Math.max(
        0,
        Math.min(imageDimensions.width, Math.round(x * 100) / 100)
      ),
      y: Math.max(
        0,
        Math.min(imageDimensions.height, Math.round(y * 100) / 100)
      ),
    };
  }

  // Cargar fotografía y recuperar sus parcelas
  async function handleImageUpload(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");
    setLoading(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post(
        "/api/agricultural/images/upload",
        formData
      );

      const data = response.data;

      setImageUrl(`${API_BASE_URL}${data.image_path}`);
      setImageInfo(data);

      setParcels([]);
      setCurrentPoints([]);
      setSelectedParcelId(null);
      setEditingPoints([]);

      const savedParcels = await api.get(
        "/api/agricultural/parcels/",
        {
          params: {
            image_filename: data.filename,
          },
        }
      );

      setParcels(savedParcels.data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "No se pudo cargar la fotografía."
      );
    } finally {
      setLoading(false);
    }
  }

  // Agregar vértices a una parcela nueva
 
function handleMapClick(event) {
  if (!imageUrl || !svgRef.current) return;

  const point = getImageCoordinates(event);
  if (!point) return;

  // Si estamos editando una parcela, insertar un vértice
  if (selectedParcelId !== null) {
    if (!isAddingVertex) return;

    if (editingPoints.length < 3) return;

    let closestIndex = 0;
    let minimumDistance = Infinity;

    // Encontrar el lado más cercano al clic
    editingPoints.forEach((start, index) => {
      const end = editingPoints[
        (index + 1) % editingPoints.length
      ];

      const dx = end.x - start.x;
      const dy = end.y - start.y;

      const lengthSquared = dx * dx + dy * dy;

      let t = 0;

      if (lengthSquared > 0) {
        t = (
          (point.x - start.x) * dx +
          (point.y - start.y) * dy
        ) / lengthSquared;
      }

      t = Math.max(0, Math.min(1, t));

      const projectedX = start.x + t * dx;
      const projectedY = start.y + t * dy;

      const distance = Math.hypot(
        point.x - projectedX,
        point.y - projectedY
      );

      if (distance < minimumDistance) {
        minimumDistance = distance;
        closestIndex = index;
      }
    });

    const start = editingPoints[closestIndex];
    const end = editingPoints[
      (closestIndex + 1) % editingPoints.length
    ];

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;

    let t = lengthSquared > 0
      ? (
          (point.x - start.x) * dx +
          (point.y - start.y) * dy
        ) / lengthSquared
      : 0;

    t = Math.max(0, Math.min(1, t));

    const newVertex = {
      x: Math.round((start.x + t * dx) * 100) / 100,
      y: Math.round((start.y + t * dy) * 100) / 100,
    };

    setEditingPoints((previous) => {
      const updated = [...previous];
      updated.splice(closestIndex + 1, 0, newVertex);
      return updated;
    });

    setIsAddingVertex(false);
    setError("");
    return;
  }

  // Crear puntos para una parcela nueva
  setCurrentPoints((previous) => [...previous, point]);
}


  // Deshacer punto de una parcela nueva
  function undoPoint() {
    setCurrentPoints((previous) => previous.slice(0, -1));
  }

  // Crear parcela nueva
  async function finishParcel() {
    if (currentPoints.length < 3) {
      setError("Necesitas al menos 3 puntos.");
      return;
    }

    if (!parcelName.trim()) {
      setError("Escribe un nombre para la parcela.");
      return;
    }

    if (!imageInfo?.filename) {
      setError("Primero debes cargar una fotografía.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await api.post(
        "/api/agricultural/parcels/",
        {
          image_filename: imageInfo.filename,
          name: parcelName.trim(),
          points: currentPoints,
        }
      );

      setParcels((previous) => [
        ...previous,
        response.data,
      ]);

      setCurrentPoints([]);
      setParcelName("");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "No se pudo guardar la parcela."
      );
    } finally {
      setLoading(false);
    }
  }

  // Seleccionar parcela para editar
  function startEditing(parcel) {
    setSelectedParcelId(parcel.id);
    setEditingPoints(
      parcel.points.map((point) => ({ ...point }))
    );
    setIsAddingVertex(false);
    setParcelName(parcel.name);
    setCurrentPoints([]);
    setDraggingPointIndex(null);
    setError("");
  }

  // Cancelar edición
  function cancelEditing() {
    setSelectedParcelId(null);
    setEditingPoints([]);
    setDraggingPointIndex(null);
    setParcelName("");
    setError("");
    setIsAddingVertex(false);
  }

  // Comenzar a arrastrar un vértice
  function startDragging(event, index) {
    event.preventDefault();
    event.stopPropagation();

    setDraggingPointIndex(index);

    if (event.currentTarget.setPointerCapture) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  // Mover vértice mientras se arrastra
  function handleVertexMove(event) {
    if (draggingPointIndex === null) return;

    const point = getImageCoordinates(event);

    if (!point) return;

    setEditingPoints((previous) =>
      previous.map((existingPoint, index) =>
        index === draggingPointIndex ? point : existingPoint
      )
    );
  }

  function stopDragging() {
    setDraggingPointIndex(null);
  }

function removeVertex(index) {
  if (editingPoints.length <= 3) {
    setError("Una parcela necesita conservar al menos 3 vértices.");
    return;
  }

  setEditingPoints((previous) =>
    previous.filter((_, pointIndex) => pointIndex !== index)
  );

  setError("");
}

  // Guardar cambios de parcela mediante PUT
  async function saveParcelChanges() {
    if (editingPoints.length < 3) {
      setError("La parcela necesita al menos tres vértices.");
      return;
    }

    if (!parcelName.trim()) {
      setError("Escribe un nombre para la parcela.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await api.put(
        `/api/agricultural/parcels/${selectedParcelId}`,
        {
          name: parcelName.trim(),
          points: editingPoints,
        }
      );

      setParcels((previous) =>
        previous.map((parcel) =>
          parcel.id === selectedParcelId
            ? response.data
            : parcel
        )
      );

      cancelEditing();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "No se pudieron guardar los cambios."
      );
    } finally {
      setLoading(false);
    }
  }

  // Eliminar localmente (pendiente de conectar con DELETE)

async function deleteParcel(id) {
  const confirmed = window.confirm(
    "¿Estás seguro de eliminar permanentemente esta parcela?"
  );

  if (!confirmed) return;

  setLoading(true);
  setError("");

  try {
    await api.delete(`/api/agricultural/parcels/${id}`);

    setParcels((previous) =>
      previous.filter((parcel) => parcel.id !== id)
    );

    if (selectedParcelId === id) {
      cancelEditing();
    }
  } catch (err) {
    setError(
      err.response?.data?.detail ||
      "No se pudo eliminar la parcela."
    );
  } finally {
    setLoading(false);
  }
}


  // Calcular superficie en píxeles cuadrados
  function calculatePixelArea(points) {
    let area = 0;

    for (let i = 0; i < points.length; i++) {
      const current = points[i];
      const next = points[(i + 1) % points.length];

      area += current.x * next.y - next.x * current.y;
    }

    return Math.abs(area) / 2;
  }

  const activeParcel = parcels.find(
    (parcel) => parcel.id === selectedParcelId
  );

  const displayedPoints =
    selectedParcelId !== null
      ? editingPoints
      : currentPoints;

  return (
    <section className="agricultural-editor">
      <div className="agricultural-header">
        <div>
          <h2>Agricultural 3D</h2>
          <p>Editor de terrenos y parcelas agrícolas</p>
        </div>
      </div>

      <div className="agricultural-upload">
        <label htmlFor="drone-image">
          Fotografía aérea del dron
        </label>

        <input
          id="drone-image"
          type="file"
          accept="image/jpeg,image/png"
          onChange={handleImageUpload}
        />

        {loading && <p>Procesando...</p>}
      </div>

      {error && (
        <div className="agricultural-error">
          {error}
        </div>
      )}

      {imageUrl && (
        <>
          <div className="agricultural-toolbar">
            <input
              type="text"
              placeholder="Nombre de la parcela"
              value={parcelName}
              onChange={(event) =>
                setParcelName(event.target.value)
              }
              disabled={loading}
            />

            
                {selectedParcelId !== null ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsAddingVertex((previous) => !previous)}
                      disabled={loading}
                    >
                      {isAddingVertex ? "Cancelar nuevo vértice" : "Agregar vértice"}
                    </button>

                    <button
                      type="button"
                      onClick={saveParcelChanges}
                      disabled={loading || isAddingVertex}
                    >
                      {loading ? "Guardando..." : "Guardar cambios"}
                    </button>

                    <button
                      type="button"
                      onClick={cancelEditing}
                      disabled={loading}
                    >
                      Cancelar edición
                    </button>
                  </>
                ): (
              <>
                <button
                  type="button"
                  onClick={undoPoint}
                  disabled={currentPoints.length === 0 || loading}
                >
                  Deshacer punto
                </button>

                <button
                  type="button"
                  onClick={finishParcel}
                  disabled={loading}
                >
                  {loading ? "Guardando..." : "Guardar parcela"}
                </button>
              </>
            )}
          </div>

          <div className="agricultural-map">
            <img
              src={imageUrl}
              alt="Fotografía aérea del terreno"
              onLoad={(event) => {
                setImageDimensions({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                });
              }}
            />

            {imageDimensions.width > 0 && (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${imageDimensions.width} ${imageDimensions.height}`}
                preserveAspectRatio="none"
                onClick={handleMapClick}
                onPointerMove={handleVertexMove}
                onPointerUp={stopDragging}
                onPointerCancel={stopDragging}
              >
                {parcels.map((parcel, index) => {
                  const isSelected =
                    parcel.id === selectedParcelId;

                  const points = isSelected
                    ? editingPoints
                    : parcel.points;

                  return (
                    <g key={parcel.id}>
                      <polygon
                        points={points
                          .map((point) => `${point.x},${point.y}`)
                          .join(" ")}
                        className={`parcel-shape parcel-color-${index % 5}`}
                      />

                      {points.map((point, pointIndex) => (
                        <circle
                          key={pointIndex}
                          cx={point.x}
                          cy={point.y}
                          r={
                            imageDimensions.width *
                            (isSelected ? 0.005 : 0.003)
                          }
                          className={
                            isSelected
                              ? "parcel-edit-vertex"
                              : "parcel-vertex"
                          }
                          style={{
                            cursor: isSelected ? "grab" : "default",
                            touchAction: "none",
                          }}
                          onPointerDown={
                            isSelected
                              ? (event) =>
                                  startDragging(event, pointIndex)
                              : undefined
                          }
                        />
                      ))}

                      <text
                        x={
                          points.reduce(
                            (sum, point) => sum + point.x,
                            0
                          ) / points.length
                        }
                        y={
                          points.reduce(
                            (sum, point) => sum + point.y,
                            0
                          ) / points.length
                        }
                        className="parcel-label"
                        textAnchor="middle"
                      >
                        {parcel.name}
                      </text>
                    </g>
                  );
                })}

                {currentPoints.length > 0 && (
                  <g>
                    <polyline
                      points={currentPoints
                        .map((point) => `${point.x},${point.y}`)
                        .join(" ")}
                      className="parcel-drawing-line"
                    />

                    {currentPoints.map((point, index) => (
                      <circle
                        key={index}
                        cx={point.x}
                        cy={point.y}
                        r={imageDimensions.width * 0.003}
                        className="parcel-drawing-point"
                      />
                    ))}
                  </g>
                )}
              </svg>
            )}
          </div>

          <p className="agricultural-hint">
            {selectedParcelId !== null
              ? "Arrastra los vértices resaltados para modificar la parcela. Guarda los cambios cuando termines."
              : "Haz clic sobre la fotografía para marcar los vértices de una parcela nueva."}
          </p>

          
            {selectedParcelId !== null && activeParcel && (
              <div className="agricultural-edit-info">
                <strong>Editando: {parcelName}</strong>

                <p>
                  {editingPoints.length} vértices ·{" "}
                  {calculatePixelArea(editingPoints).toFixed(0)} px²
                </p>

                <small>
                  {isAddingVertex
                    ? "Haz clic cerca del lado donde quieras insertar un vértice."
                    : "Selecciona un vértice de la lista para eliminarlo."}
                </small>

                <div className="agricultural-vertex-list">
                  {editingPoints.map((point, index) => (
                    <div className="agricultural-vertex-item" key={index}>
                      <span>
                        Vértice {index + 1}: {point.x.toFixed(1)}, {point.y.toFixed(1)}
                      </span>

                      <button
                        type="button"
                        onClick={() => removeVertex(index)}
                        disabled={loading || editingPoints.length <= 3}
                      >
                        Eliminar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}


          <div className="agricultural-parcels">
            <h3>Parcelas delimitadas ({parcels.length})</h3>

            {parcels.map((parcel) => (
              <div
                className="agricultural-parcel-item"
                key={parcel.id}
              >
                <div>
                  <strong>{parcel.name}</strong>
                  <small>
                    {parcel.points.length} vértices ·{" "}
                    {calculatePixelArea(parcel.points).toFixed(0)} px²
                  </small>
                </div>

                <div className="agricultural-parcel-actions">
                  <button
                    type="button"
                    onClick={() => startEditing(parcel)}
                    disabled={loading}
                  >
                    Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteParcel(parcel.id)}
                    disabled={loading}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>

          {imageInfo && (
            <small className="agricultural-image-info">
              Imagen: {imageInfo.width_px} × {imageInfo.height_px} px
            </small>
          )}
        </>
      )}
    </section>
  );
}

export default AgriculturalEditor;
