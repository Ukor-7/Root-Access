# Política de seguridad — Moon Root

## Alcance y modelo de uso

Moon Root es un prototipo del Deskathon diseñado para **uso local de un solo usuario**. El backend debe ejecutarse en `127.0.0.1` y no incluye autenticación de usuarios. No lo despliegues en un servidor público sin añadir autenticación, HTTPS y límites de uso.

## Reportar una vulnerabilidad

No abras un *issue* público con detalles explotables. Usa la opción **Security → Report a vulnerability** (avisos privados de GitHub) de este repositorio e incluye:

- descripción y componente afectado;
- pasos para reproducirlo;
- impacto estimado.

Intentaremos responder en un plazo de 7 días. No incluyas credenciales reales ni datos personales en el reporte.

## Credenciales

- Las claves se leen solo desde `.env`, que está excluido en `.gitignore`. `.env.example` contiene únicamente valores vacíos.
- Nunca subas claves, tokens, cookies ni archivos de sesión. Si una clave se publica por error, **revócala de inmediato** en el proveedor; borrarla del repositorio no basta.
- El proveedor Codex usa la sesión local de la CLI de Codex del desarrollador; Moon Root no lee ni almacena esas credenciales.

## Controles implementados

| Área | Control |
|---|---|
| Red | Backend recomendado en `127.0.0.1:8001`; CORS limitado a `http://localhost:5173`. |
| Proveedor Codex | Desactivado por defecto (`CODEX_DEMO_ENABLED=false`). Con él activo, `/api/ai/*` y `/api/vision/analyze` responden 403 a clientes que no sean localhost. |
| Ejecución de Codex | `subprocess` sin shell, binario nativo resuelto, prompt por stdin, directorio temporal aislado, sandbox de solo lectura, sin búsqueda web ni MCP, sin configuración de usuario, variables sensibles eliminadas del entorno, tiempo máximo, ejecución serializada y rechazo de cualquier evento que no sea texto/razonamiento. |
| Cargas | Tamaño máximo global de 30 MB por solicitud (GeoTIFF se procesa por partes con su propio límite). Fotos de Moon Vision: JPG/PNG/WEBP ≤ 10 MB. Imágenes agrícolas: JPEG/PNG verificados con Pillow, ≤ 20 MB, nombre por hash. Excel: `.xlsx` ≤ 5 MB. Nombres de archivo validados contra *path traversal*. |
| Respuestas HTTP | Los errores internos se registran en el servidor y se devuelven mensajes genéricos, sin trazas ni rutas. |
| IA | La IA solo planifica; las herramientas se ejecutan con parámetros validados con Pydantic y una lista de herramientas autorizadas por especialista. |
| Datos locales | Base de datos SQLite, fotos subidas, logs y respaldos en rutas excluidas del repositorio. |

## Privacidad

- Las fotografías se procesan localmente (Ollama o Codex local) y no se publican.
- Antes de compartir fotos de terrenos, elimina los metadatos EXIF/GPS si no quieres revelar la ubicación.
- No subas archivos GeoTIFF, fotos de clientes ni documentos internos al repositorio.

## Dependencias

Mantén actualizadas las dependencias de `requirements.txt` y `frontend/package.json`, y revisa los avisos con `pip-audit` y `npm audit` antes de cada publicación.
