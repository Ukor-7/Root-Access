import { useState } from "react";
import "./LotificationViewer.css";

export default function LotificationViewer2D({ data }) {
  const [selectedLot, setSelectedLot] = useState(null);

  const { terrain, road, lots } = data;

  const padding = Math.max(
    terrain.length,
    terrain.width
  ) * 0.08;

  const fontSize = Math.min(
    lots[0]?.width ?? 10,
    lots[0]?.depth ?? 10
  ) * 0.25;

  return (
    <div className="lotification-viewer">

      <div className="lotification-toolbar">
        <span>PLANO DE DISTRIBUCIÓN</span>
        <span>Vista superior · Metros</span>
      </div>

      <svg
        className="lotification-svg"
        viewBox={`
          ${-padding}
          ${-padding}
          ${terrain.length + padding * 2}
          ${terrain.width + padding * 2}
        `}
        aria-label="Plano de lotificación residencial"
      >

        <rect
          x={0}
          y={0}
          width={terrain.length}
          height={terrain.width}
          fill="#42654a"
          stroke="#a6bba8"
          strokeWidth={0.25}
        />

        <rect
          x={road.x}
          y={road.y}
          width={road.length}
          height={road.width}
          fill="#424954"
        />

        <line
          x1={road.x}
          y1={road.y + road.width / 2}
          x2={road.x + road.length}
          y2={road.y + road.width / 2}
          stroke="#e5cb70"
          strokeWidth={0.15}
          strokeDasharray="2 1.5"
        />

        {lots.map((lot) => (
          <g
            key={lot.id}
            role="button"
            tabIndex={0}
            aria-label={`Lote ${lot.id}`}
            onClick={() => setSelectedLot(lot)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setSelectedLot(lot);
              }
            }}
            style={{ cursor: "pointer" }}
          >
            <polygon
              points={lot.coordinates
                .map((point) => `${point.x},${point.y}`)
                .join(" ")}
              fill={
                selectedLot?.id === lot.id
                  ? "#38bdf8"
                  : "#c2d6b1"
              }
              stroke="#526d4c"
              strokeWidth={0.15}
            />

            <text
              x={lot.x + lot.width / 2}
              y={lot.y + lot.depth / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={fontSize}
              fill="#172b20"
              pointerEvents="none"
            >
              {lot.id}
            </text>
          </g>
        ))}

        <text
          x={terrain.length / 2}
          y={-padding / 3}
          textAnchor="middle"
          fontSize={padding * 0.4}
          fill="#cbd5e1"
        >
          {terrain.length} m
        </text>

        <text
          x={-padding / 2}
          y={terrain.width / 2}
          textAnchor="middle"
          fontSize={padding * 0.4}
          fill="#cbd5e1"
          transform={`rotate(
            -90,
            ${-padding / 2},
            ${terrain.width / 2}
          )`}
        >
          {terrain.width} m
        </text>

      </svg>

      <div className="lotification-legend">
        <span>
          <i style={{ background: "#c2d6b1" }} />
          Lotes residenciales
        </span>

        <span>
          <i style={{ background: "#424954" }} />
          Vialidad
        </span>

        <span>
          <i style={{ background: "#42654a" }} />
          Área disponible
        </span>
      </div>

      {selectedLot && (
        <div className="lotification-selection">
          <h4>Lote {selectedLot.id}</h4>

          <p>Frente: {selectedLot.width} m</p>
          <p>Profundidad: {selectedLot.depth} m</p>
          <p>Superficie: {selectedLot.area_m2} m²</p>

          <button
            type="button"
            onClick={() => setSelectedLot(null)}
          >
            Cerrar selección
          </button>
        </div>
      )}

    </div>
  );
}