


https://github.com/user-attachments/assets/d68aea8a-3336-49ae-a00c-f2dbc673a1e6

<!-- =============================== -->
<!--          ROOT ACCESS             -->
<!-- =============================== -->

<!-- BANNER -->


<br/>

<!-- PROFILE -->
<h1 align="center">
  <img
    src="https://github.com/user-attachments/assets/4aef230b-bf18-434c-b8b8-a5b9a70dcddd"
    alt="ROOT ACCESS Logo"
    width="90"
    align="center"
  />
  ⚔️ ROOT ACCESS
</h1>

<p align="center">
  <strong>CYBERSECURITY · RESEARCH · DEVELOPMENT</strong>
</p>

<p align="center">
  <sub> Aprender es lo importante.</sub>
</p>

<br/>

<hr/>


### Forjados por el conocimiento. Unidos por la disciplina. Imparables ante el desafío.

**ROOT ACCESS** es un equipo de desarrollo tecnológico enfocado en la innovación, la inteligencia artificial, la ciberseguridad y la creación de soluciones de software.

Somos autodidactas por convicción, disciplinados por carácter y apasionados por la tecnología. Nos impulsa el aprendizaje constante, la resolución de problemas y el desafío de transformar ideas en soluciones funcionales.

---

## 🎯 Nuestra misión

Diseñar y desarrollar soluciones tecnológicas que respondan a problemas reales mediante el uso estratégico de inteligencia artificial, programación y pensamiento innovador.

## 🛡️ Áreas de interés

- **Inteligencia Artificial:** integración de modelos, automatización y asistentes inteligentes.
- **Desarrollo de software:** aplicaciones web, APIs y soluciones digitales.
- **Ciberseguridad:** protección de información, análisis y buenas prácticas de seguridad.
- **Automatización:** optimización de procesos y tareas.
- **Innovación tecnológica:** experimentación y desarrollo de nuevas ideas.

## 🌙 Moon Root

**Moon Root** es el proyecto de ROOT ACCESS para el Deskathon: un asistente local que convierte una solicitud en lenguaje natural (y, opcionalmente, una fotografía del terreno) en un **anteproyecto conceptual** con plano 2D, modelo 3D, lista preliminar de materiales y PDF.

> ⚠️ Moon Root genera **propuestas conceptuales**. No sustituye planos ejecutivos, cálculos estructurales, presupuestos ni la revisión de un profesional. Las cantidades se calculan solo con medidas proporcionadas o confirmadas por el usuario; no incluye precios.

### 🎬 Video oficial del Deskathon

> _Enlace pendiente:_ `[Ver video de Moon Root](URL_DEL_VIDEO)`

### Funcionalidades

- **Orquestación con herramientas deterministas:** la IA solo interpreta y planifica; geometría, escena, lotificación, cercado y materiales se calculan con motores de Python validados con Pydantic.
- **Moon Smart Layout:** acomoda los objetos dentro del terreno sin superponerlos y respetando los obstáculos existentes confirmados.
- **Formulario de aclaraciones** cuando faltan datos, con varias rondas y sin perder la solicitud original.
- **Moon Prompt Assistant** ("Mejorar solicitud"): ordena la solicitud y señala datos faltantes sin inventar medidas.
- **Moon Vision:** analiza una fotografía (JPG/PNG/WEBP, máx. 10 MB) como **contexto**. Nunca deduce dimensiones reales de una foto; los elementos detectados son estimaciones hasta que el usuario los confirma.
- **Moon Material Engine:** lista preliminar de materiales por agente; si falta una medida, la cantidad queda vacía e indica el dato requerido.
- **Moon Root Studio:** visor 2D/3D, edición de propiedades con recálculo determinista (sin IA), indicadores por tipo de proyecto, estilos visuales y exportación a PDF conceptual, CSV y JSON.
- **Módulo agrícola:** carga de imágenes y GeoTIFF, delimitación de parcelas y cálculo de área.
- **Catálogo de materiales** con importación desde Excel (.xlsx).

### Agentes y funcionamiento

| Agente | Rol |
|---|---|
| **Ques Root** | Coordinador: clasifica la solicitud, detecta datos faltantes y planifica qué herramientas usar. |
<img width="1902" height="897" alt="image" src="https://github.com/user-attachments/assets/31195850-0666-4ac9-be9e-1be2c68b41ac" />

| **Pat Root** | Arquitectura: vivienda, cochera, construcciones y su distribución en el terreno. |
<img width="1910" height="895" alt="image" src="https://github.com/user-attachments/assets/fa181a13-e95a-4133-8d17-e458da0f2e9d" />

| **Rocu Root** | Urbanización: lotificación, vialidades y servicios por lote. |
<img width="1917" height="912" alt="image" src="https://github.com/user-attachments/assets/78ad2263-b2e6-4389-bcc2-5db3faef8b27" />


| **Yuta Root** | Agricultura: parcelas, invernaderos, riego y cercados. |
<img width="1907" height="907" alt="image" src="https://github.com/user-attachments/assets/37567ba3-1347-42ec-a757-d76026b68e8a" />

1. La portada **Event Horizon** envía la solicitud (y la foto, si existe) a la aplicación React mediante `postMessage`.
2. Ques Root hace **una sola** consulta al modelo de IA, que devuelve un plan validado: especialista responsable, herramientas y parámetros.
3. El `ToolRegistry` ejecuta solo las herramientas autorizadas para ese especialista, con parámetros validados.
4. `ProjectBuilder` reúne la escena 2D/3D, los materiales, las advertencias y los datos pendientes, y Moon Root Studio los muestra.
5. Las ediciones en el Studio se recalculan con los motores deterministas, sin volver a consultar a la IA.

### Arquitectura

```
frontend/ (React 19 + Vite + Three.js, localhost:5173)      backend/ (FastAPI, 127.0.0.1:8001)
 ├─ public/moon-event-horizon.html ─postMessage─► MoonWorkspace.jsx ─HTTP─► /api/ai/*         Ques Root y orquestador
 ├─ src/components/MoonStudio.jsx                                          /api/vision/*     Moon Vision
 ├─ src/components/moon-scene/  (visores 2D/3D)                             /api/scene/*      validación de escena
 └─ src/components/ProjectDashboard.jsx                                     /api/projects/*   materiales y PDF
                                                                            /api/agricultural/*, /api/materials/*
backend/app/
 ├─ ai/        proveedores (Ollama, OpenAI, Gemini, Codex experimental), orquestador, ToolRegistry
 ├─ services/  motores deterministas: escena, layout, lotificación, cercado, materiales, PDF, visión
 ├─ schemas/   contratos Pydantic
 └─ core/      base de datos SQLite local, permisos y validación de entradas
```

### Requisitos

| | Mínimo | Recomendado |
|---|---|---|
| Sistema | Windows 10/11, Linux o macOS de 64 bits | Windows 11 |
| Python | 3.12 (lo exigen numpy, rasterio y pyproj) | 3.13 o superior |
| Node.js | 20.19 o 22.12 (lo exige Vite 8) | LTS más reciente |
| Ollama | Cualquier versión actual | Última versión |
| Memoria RAM | 8 GB (aprox.) | 16 GB para `qwen3.5:latest` |
| Disco libre | ~3 GB sin modelo | ~10 GB (el modelo ocupa ~6.6 GB) |

Los valores de RAM y disco son aproximados y dependen del modelo de Ollama elegido.

### Instalación automática (Windows)

```powershell
git clone https://github.com/Ukor-7/Root-Access.git
cd Root-Access
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

`install.ps1` no requiere permisos de administrador. Hace lo siguiente:

1. Verifica Python, Node.js, npm y Ollama, y muestra los enlaces oficiales si falta alguno.
2. Crea `.venv` si no existe e instala `requirements.txt`.
3. Instala el frontend con `npm ci`.
4. Crea `.env` desde `.env.example` solo si no existe, con Ollama como proveedor.
5. Ofrece descargar `qwen3.5:latest` (~6.6 GB) y pide confirmación.

Nunca solicita claves de API. Opciones: `-PullModel` descarga el modelo sin preguntar; `-SkipModel` omite la descarga.

### Iniciar y detener (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1     # inicia y abre http://localhost:5173
powershell -ExecutionPolicy Bypass -File .\stop.ps1      # detiene solo lo que inició start.ps1
```

`start.ps1` hace lo siguiente:

- Verifica la instalación y que Ollama responda con el modelo configurado.
- Detecta si los puertos 8001 o 5173 están ocupados; si lo están, avisa sin detener esos procesos.
- Inicia ambos servicios en segundo plano, espera a que respondan y abre el navegador.

Los registros quedan en `.moonroot\logs\`. Opción: `-NoBrowser` no abre el navegador.

`stop.ps1` comprueba el PID, la fecha de creación y el comando de cada proceso registrado, así que nunca detiene otros procesos de Python, Node.js u Ollama.

### Instalación manual (Windows, Linux y macOS)

```bash
git clone https://github.com/Ukor-7/Root-Access.git
cd Root-Access
cp .env.example .env                  # Windows: copy .env.example .env

python3 -m venv .venv                 # Windows: py -3 -m venv .venv
source .venv/bin/activate             # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cd frontend && npm ci && cd ..
ollama pull qwen3.5:latest
```

Ejecución manual, en dos terminales:

```bash
python -m uvicorn main:app --host 127.0.0.1 --port 8001
cd frontend && npm run dev            # http://localhost:5173
```

Para detenerlo, pulsa `Ctrl+C` en cada terminal. Los scripts `.ps1` son solo para Windows; en Linux y macOS usa los comandos manuales.

### Configuración de Ollama (sin claves de API)

1. Instala Ollama desde <https://ollama.com/download> y ábrelo.
2. Descarga el modelo: `ollama pull qwen3.5:latest`.
3. Configura `.env`; `install.ps1` ya lo deja así:

```env
AI_PROVIDER=ollama
OLLAMA_MODEL=qwen3.5:latest
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

Puedes usar otro modelo de Ollama cambiando `OLLAMA_MODEL`. Moon Vision necesita un modelo con soporte de imágenes.

### Otros proveedores (opcional)

| Variable | Uso |
|---|---|
| `AI_PROVIDER` | `ollama` (por defecto), `openai`, `gemini` o `codex` |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Clave y modelo propios de OpenAI |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Clave y modelo propios de Gemini |
| `CODEX_DEMO_ENABLED`, `CODEX_TIMEOUT_SECONDS` | Proveedor experimental Codex (ver abajo) |

Escribe las claves solo en tu `.env` local, que está excluido de Git. Nunca las subas al repositorio.

#### Proveedor experimental Codex (solo demostración local)

Codex usa la CLI de Codex instalada en el equipo con la **sesión personal** de quien la ejecuta. Está desactivado por defecto y solo se activa de forma explícita:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1 -Codex
```

Si `.env` contiene `AI_PROVIDER=codex`, `start.ps1` se niega a iniciar sin `-Codex`.

Con Codex activo, las rutas de IA y visión rechazan clientes que no sean localhost. Codex se ejecuta así:

- sin shell, con sandbox de solo lectura y en un directorio temporal aislado;
- sin búsqueda web ni MCP;
- con verificación de aislamiento.

**No lo expongas como servicio público.**

### Ejemplos de solicitudes

- **Arquitectura (Pat Root):**
  > En un terreno de 20 x 30 metros quiero una casa de 10 x 8 metros de dos niveles, una cochera de 6 x 5 metros y un jardín de 6 x 6 metros.
  > <img width="1555" height="857" alt="image" src="https://github.com/user-attachments/assets/186612d2-e4c4-4ef0-9478-2a5a1cbdba63" />

- **Agricultura (Yuta Root):**
  > Quiero una parcela de hortalizas de 10 x 4 metros con riego por goteo y un cercado de madera de 1.5 metros de altura con postes cada 2.5 metros.
  ><img width="1551" height="852" alt="image" src="https://github.com/user-attachments/assets/fef46ed0-c41f-4464-a443-dc12021b2aa1" />

- **Urbanización (Rocu Root):**
  > Confirmo la propuesta urbanística de Moon Valley Smart City.
Corrige el espesor del pavimento a 0.20 metros. Los 3 metros corresponden exclusivamente a la altura entre niveles de los edificios.
Apruebo la distribución conceptual de las edificaciones, áreas recreativas, jardines, avenida y caminos peatonales.
Deja pendientes las especificaciones estructurales que requieren estudios especializados.
Procede directamente a generar la escena consolidada en 2D y 3D, sin solicitar más aclaraciones. Prioriza la distribución simétrica, la diferenciación visual de los edificios según su altura y función, las áreas verdes y las vialidades.
Incluye los materiales preliminares, indicadores de superficie y entregables disponibles.
  > 
<img width="1576" height="857" alt="image" src="https://github.com/user-attachments/assets/f8b21f97-90e6-4db0-ac0b-e735d7f7c833" />



Si falta una medida, Moon Root lo pregunta mediante el formulario de aclaraciones en lugar de inventarla.

### Solución de problemas

| Problema | Solución |
|---|---|
| "La ejecución de scripts está deshabilitada" | Ejecuta los scripts con `powershell -ExecutionPolicy Bypass -File .\script.ps1`. |
| No se detecta Python aunque está instalado | Desactiva los alias de Microsoft Store en *Configuración → Aplicaciones → Alias de ejecución* o reinstala Python marcando "Add python.exe to PATH". |
| "El puerto 8001/5173 ya está en uso" | Otro programa usa el puerto. Ciérralo (por ejemplo, un backend o `npm run dev` abierto a mano) y vuelve a ejecutar `start.ps1`. |
| "Ollama no responde" | Abre la aplicación Ollama o ejecuta `ollama serve`. |
| "El modelo no está descargado" | Ejecuta `ollama pull qwen3.5:latest` o ajusta `OLLAMA_MODEL`. |
| La primera respuesta tarda mucho | Ollama carga el modelo en memoria la primera vez; las siguientes respuestas son más rápidas. |
| `npm ci` falla por archivos en uso | Detén Moon Root con `stop.ps1` y cierra editores que usen `frontend\node_modules`. |
| La vista 3D no aparece | El navegador no tiene WebGL disponible; Moon Root muestra el plano 2D como alternativa. Activa la aceleración por hardware del navegador. |
| Error 403 con Codex | Codex solo acepta solicitudes desde el mismo equipo (localhost). |
| Otro error al iniciar | Revisa `.moonroot\logs\backend.err.log` y `frontend.err.log`. |

### Pruebas

```powershell
.venv\Scripts\python.exe -m pytest -q tests     # Linux/macOS: .venv/bin/python -m pytest -q tests
cd frontend; npm run build
```

### Limitaciones actuales

- Resultados conceptuales; sin precios, especificaciones estructurales ni rendimientos.
- La calidad y la velocidad dependen del modelo de IA local y del equipo.
- Las dimensiones a partir de fotografías requieren confirmación del usuario; la reconstrucción 3D es aproximada.
- Los estilos visuales del Studio solo cambian la apariencia.
- Diseñado para uso local de un solo usuario; no incluye autenticación para despliegues públicos.
- Los scripts automáticos son solo para Windows; Codex solo se probó en Windows.

Consulta [SECURITY.md](SECURITY.md) para el modelo de seguridad y cómo reportar vulnerabilidades.

---

## ⚙️ Tecnologías

| Tecnología | Aplicación |
|---|---|
| Python | Desarrollo y lógica |
| FastAPI | Backend y APIs |
| React | Interfaces web |
| SQLite | Bases de datos |
| Three.js | Visualización 3D |
| Ollama | IA local |
| Git / GitHub | Control de versiones |
| AI APIs | Integración de inteligencia artificial |

*Las tecnologías podrán cambiar dependiendo de los requerimientos de cada desafío.*

## 🏗️ Filosofía de desarrollo

1. Comprender el problema antes de desarrollar.
2. Diseñar soluciones prácticas y escalables.
3. Construir prototipos funcionales.
4. Trabajar en equipo y compartir conocimiento.
5. Probar, mejorar y documentar cada solución.

## 👥 Nuestro equipo

**ROOT ACCESS**

Un equipo unido por la disciplina, el conocimiento y la innovación.

## 🚀 Deskathon

Este repositorio funciona como espacio central de preparación, colaboración y desarrollo de nuestros proyectos tecnológicos.

**No buscamos solamente participar. Buscamos construir soluciones que demuestren de lo que somos capaces.**

---

*Disciplina · Conocimiento · Innovación.*
