# Moon Scene Engine — guía de integración

Módulo de Moon Root (equipo Root Access). Recibe un JSON con el terreno y sus objetos y genera:

- **MoonSceneViewer2D**: plano en SVG con cotas, escala, norte, leyenda, zoom, desplazamiento y selección.
- **MoonSceneViewer3D**: modelo 3D procedural (Three.js) con órbita, zoom, vistas (3D / planta / enfocar) y selección.

Todo se genera por código: no usa modelos externos, texturas descargadas, APIs de pago ni servicios extra.

> Las construcciones son **propuestas conceptuales**, no planos estructurales certificados.

---

## 1. Instalación

```bash
npm install three
```

React 19 y Vite ya están en el proyecto. No hace falta ninguna otra dependencia.

## 2. Copiar archivos

```
src/
└─ components/
   └─ moon-scene/
      ├─ MoonSceneViewer3D.jsx
      ├─ MoonSceneViewer2D.jsx
      ├─ MoonSceneViewer.css
      └─ scene-example.json
```

Los dos visores importan `MoonSceneViewer.css` por su cuenta. Todos los estilos están acotados bajo `.msv-root`, así que **no tocan el diseño existente** de Moon Root. La tipografía se hereda del contenedor.

## 3. Uso dentro de un componente existente

No hay que modificar `App.jsx`. Coloca los visores en la vista o panel donde se mostrará la escena, por ejemplo `src/components/ScenePanel.jsx`:

```jsx
import { useState } from 'react';
import MoonSceneViewer2D from './moon-scene/MoonSceneViewer2D.jsx';
import MoonSceneViewer3D from './moon-scene/MoonSceneViewer3D.jsx';
import sceneExample from './moon-scene/scene-example.json';

export default function ScenePanel({ scene = sceneExample }) {
  const [selectedId, setSelectedId] = useState(null);

  return (
    <div className="msv-split">
      <MoonSceneViewer2D scene={scene} selectedId={selectedId} onSelect={setSelectedId} height={520} />
      <MoonSceneViewer3D scene={scene} selectedId={selectedId} onSelect={setSelectedId} height={520} />
    </div>
  );
}
```

- Si compartes `selectedId` y `onSelect`, al seleccionar en un visor se selecciona en el otro.
- Si no pasas `selectedId`, cada visor gestiona su propia selección.
- `.msv-split` es opcional: una rejilla que pone los visores lado a lado y los apila en móvil.

### Carga diferida del 3D (recomendado)

Three.js pesa unos 500 kB. Para no cargarlo en la portada:

```jsx
import { lazy, Suspense } from 'react';
const MoonSceneViewer3D = lazy(() => import('./moon-scene/MoonSceneViewer3D.jsx'));

<Suspense fallback={<div style={{ height: 520 }}>Cargando escena 3D…</div>}>
  <MoonSceneViewer3D scene={scene} />
</Suspense>
```

## 4. Conexión con FastAPI

El frontend solo necesita un JSON con el formato de `scene-example.json`. Ejemplo de endpoint:

```python
# backend: routers/scene.py
from typing import Literal, Optional
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

ObjectType = Literal["house", "building", "garage", "pool", "garden",
                     "path", "crop", "greenhouse", "corral"]

class Vec2(BaseModel):
    x: float
    y: float

class Size(BaseModel):
    width: float = Field(gt=0)
    depth: float = Field(gt=0)

class SceneObject(BaseModel):
    id: str
    type: ObjectType
    name: Optional[str] = None
    position: Vec2
    size: Size
    height: Optional[float] = None
    levels: Optional[int] = None
    rotation: float = 0
    color: Optional[str] = None
    props: dict = {}

class Terrain(BaseModel):
    name: str = "Terreno"
    width: float = Field(gt=0)
    depth: float = Field(gt=0)
    units: str = "m"
    groundColor: Optional[str] = None

class Scene(BaseModel):
    version: str = "1.0"
    terrain: Terrain
    objects: list[SceneObject]

@router.post("/api/scene/validate", response_model=Scene)
def validate_scene(scene: Scene):
    return scene
```

En React:

```jsx
const [scene, setScene] = useState(null);

useEffect(() => {
  fetch('/api/scene/123')          // o la ruta que devuelva la IA
    .then((r) => r.json())
    .then(setScene)
    .catch(console.error);
}, []);

return scene ? <MoonSceneViewer3D scene={scene} /> : null;
```

Con el proxy de Vite (`server.proxy` en `vite.config.js`) las rutas `/api` llegan a FastAPI sin problemas de CORS. Si ya tienen ese proxy configurado, no hay que cambiar nada.

Los visores normalizan la entrada: un número inválido o un campo ausente toman un valor por defecto, y un `type` desconocido se dibuja como caja genérica. La escena nunca rompe la interfaz, lo cual conviene cuando el JSON viene de un modelo de IA.

## 5. Formato del JSON

### Coordenadas

| Concepto | Convención |
|---|---|
| Unidades | metros |
| Origen | esquina superior izquierda del terreno (vista en planta) |
| `position.x` | hacia la derecha (este) |
| `position.y` | hacia abajo (sur) |
| `position` | **centro** del objeto |
| `size.width` / `size.depth` | medida en X local / medida en Y local |
| `rotation` | grados, sentido horario en planta |
| Frente | lado +Y local (sur): ahí van puertas y portones |

### Campos comunes

`id`, `type`, `name`, `position {x, y}`, `size {width, depth}`, `height`, `levels`, `rotation`, `color`, `props`.

### `props` por tipo (todas opcionales)

| Tipo | `height` significa | `props` |
|---|---|---|
| `house` | altura de muros (por defecto niveles × 3 m) | `roof`: `gable` \| `hip` \| `flat`, `roofHeight`, `roofColor` |
| `building` | altura total (por defecto niveles × 3.2 m) | `frameColor` |
| `garage` | altura | `doors` (número de portones) |
| `pool` | profundidad del agua (informativa) | `copingColor` |
| `garden` | altura máxima de árboles | `trees` (cantidad), `hedge` (`true`/`false`) |
| `path` | espesor | — |
| `crop` | altura de plantas | `cropType`: `maiz` \| `trigo` \| `hortaliza`, `direction`: `x` \| `y`, `rows`, `rowSpacing`, `plantSpacing`, `cropColor`, `ridgeColor` |
| `greenhouse` | altura | `style`: `arched` \| `gable` |
| `corral` | altura de la cerca | `gate`: `north` \| `south` \| `east` \| `west` \| `none`, `gateWidth`, `postSpacing`, `shelter`, `groundColor` |

Los árboles del jardín y la variación de las plantas se generan con una semilla basada en el `id`, así que el plano 2D y el modelo 3D coinciden y la escena se ve igual en cada recarga.

## 6. Props de los componentes

| Prop | 2D | 3D | Descripción |
|---|---|---|---|
| `scene` | ✓ | ✓ | JSON de escena |
| `selectedId` | ✓ | ✓ | selección controlada (opcional) |
| `onSelect(id, obj)` | ✓ | ✓ | se llama al seleccionar (`null` al hacer clic en vacío) |
| `height` | ✓ | ✓ | alto del visor (número en px o cadena CSS). Por defecto 520 |
| `className` | ✓ | ✓ | clase extra |
| `showLabels` | ✓ | | etiquetas visibles al inicio |
| `showLegend` | ✓ | | leyenda de tipos |
| `showToolbar` | | ✓ | barra de vistas |
| `showInfo` | | ✓ | ficha del objeto seleccionado |

`MoonSceneViewer3D.jsx` también exporta utilidades: `normalizeScene`, `buildObject3D`, `MOON_OBJECT_TYPES` y `MOON_TYPE_LABELS`.

## 7. Controles

- **3D**: arrastrar = rotar · clic derecho o dos dedos = desplazar · rueda o pellizco = zoom · clic = seleccionar · botones 3D / Planta / Enfocar / Cuadrícula.
- **2D**: arrastrar = desplazar · rueda = zoom hacia el cursor · clic = seleccionar · Tab + Enter = seleccionar con teclado · Esc = quitar selección.

## 8. Adaptar a la identidad visual de Moon Root

Redefine las variables en un selector propio, sin editar el CSS del módulo:

```css
.mi-panel .msv-root {
  --msv-accent: #f2a541;       /* color de selección y detalles */
  --msv-bg: #07080d;           /* fondo del plano 2D */
  --msv-scene-bg: #07080d;     /* fondo del lienzo 3D (se lee al montar) */
  --msv-panel: rgba(10, 10, 16, 0.85);
  --msv-text: #f1ede4;
}
```

## 9. Agregar un tipo nuevo

1. En `MoonSceneViewer3D.jsx`: añade el tipo a `MOON_OBJECT_TYPES`, `MOON_TYPE_LABELS` y `TYPE_DEFAULTS`, y crea su función en `builders`.
2. En `MoonSceneViewer2D.jsx`: añádelo a `TYPES`, `LABELS` y `DEFAULTS`, y crea su `case` en `ObjectShape`.

## 10. Escena de prueba

`scene-example.json` describe un terreno de 60 × 40 m con: una casa de 2 niveles, una cochera doble, una piscina, un jardín, una bodega de 3 niveles, tres caminos, una milpa, un huerto girado 10°, un invernadero girado 90° y un corral con techumbre.

Para probarla, importa el JSON como en el paso 3. Comprueba que:

1. al seleccionar un objeto en el plano 2D, se resalta en el 3D, y al revés;
2. «Planta» en 3D coincide con el plano 2D;
3. arrastrar para rotar no cambia la selección.
