"""
Moon Material Engine: lista preliminar de materiales y recursos.

Determinista, sin IA y sin precios. Solo calcula cantidades geometricas
(superficies, longitudes, conteos por separacion confirmada). Todo lo que
requiera espesores, rendimientos, dosificaciones o diseno estructural se
incluye con cantidad null y el dato requerido.
"""

import math
import re

from backend.app.services.material_calculator import (
    calculate_fence_materials,
)

AGENT_BY_OBJECT = {
    "house": "pat",
    "building": "pat",
    "garage": "pat",
    "pool": "pat",
    "garden": "pat",
    "path": "pat",
    "crop": "yuta",
    "greenhouse": "yuta",
    "corral": "yuta",
}

SOURCE_USER = "user_provided"
SOURCE_AI = "ai_conceptual"

_NUMBER = r"(\d+(?:[.,]\d+)?)"


def _to_float(text):
    return float(text.replace(",", "."))


def _pairs(description: str) -> set[tuple[float, float]]:
    """Pares 'A x B' / 'A por B' escritos por el usuario."""
    pattern = (
        rf"{_NUMBER}\s*(?:m|metros)?\s*(?:x|×|por)\s*{_NUMBER}"
    )
    pairs = set()
    for a, b in re.findall(pattern, description or "", re.IGNORECASE):
        a, b = round(_to_float(a), 3), round(_to_float(b), 3)
        pairs.update({(a, b), (b, a)})
    return pairs


def _confirmed_length(description: str, keywords: str):
    """Busca un valor confirmado por el usuario: '<keyword> de 10 cm'."""
    pattern = (
        rf"(?:{keywords})\D{{0,25}}?{_NUMBER}\s*(cm|centimetros|"
        rf"centímetros|m|metros)\b"
    )
    match = re.search(pattern, description or "", re.IGNORECASE)

    if not match:
        return None

    value = _to_float(match.group(1))
    unit = match.group(2).lower()

    if unit.startswith("c"):
        value /= 100

    return value if value > 0 else None


def _r(value, digits=2):
    return round(value, digits)


class MaterialList:

    def __init__(self):
        self.items: dict[str, dict] = {}

    def add(
        self,
        key,
        agent,
        category,
        name,
        unit,
        quantity,
        source,
        element,
        basis,
        required_input=None,
    ):
        item = self.items.get(key)

        part = {
            "element": element,
            "quantity": quantity,
            "source": source,
            "basis": basis,
        }

        if item is None:
            self.items[key] = {
                "id": key,
                "agent": agent,
                "category": category,
                "name": name,
                "unit": unit,
                "quantity": quantity,
                "status": "calculated" if quantity is not None else "pending",
                "source": source,
                "required_input": required_input,
                "elements": [element],
                "breakdown": [part],
            }
            return

        # Material repetido: se consolida en una sola partida.
        item["breakdown"].append(part)

        if element not in item["elements"]:
            item["elements"].append(element)

        if item["quantity"] is not None and quantity is not None:
            item["quantity"] = _r(item["quantity"] + quantity)
        else:
            item["quantity"] = None
            item["status"] = "pending"
            item["required_input"] = item["required_input"] or required_input

        if source == SOURCE_AI:
            item["source"] = SOURCE_AI


class MoonMaterialEngine:

    def build(self, project: dict, description: str, fence_agent=None):
        materials = MaterialList()
        warnings = []
        pairs = _pairs(description)
        heights = set()
        height = _confirmed_length(description, r"altura|alto")
        if height:
            heights.add(round(height, 3))

        def source_of(w, d, h=None):
            known = (round(float(w), 3), round(float(d), 3)) in pairs
            if h is not None:
                known = known and round(float(h), 3) in heights
            return SOURCE_USER if known else SOURCE_AI

        thickness = _confirmed_length(description, r"espesor|grosor")
        depth = _confirmed_length(description, r"profundidad|profundo")
        spacing = _confirmed_length(
            description, r"separaci[oó]n|distancia entre plantas"
        )
        post_spacing = _confirmed_length(
            description, r"postes? cada|separaci[oó]n (?:de|entre) postes"
        )

        scene = (project.get("scene") or {}).get("data") or {}
        no_fence = bool(re.search(
            r"sin (?:cercado|cerca|malla|postes)", description or "",
            re.IGNORECASE,
        ))

        for obj in scene.get("objects", []):
            self._scene_object(
                materials, obj, source_of, thickness, depth, spacing,
                post_spacing, no_fence,
            )

        if project.get("lotification"):
            self._lotification(
                materials, project["lotification"], source_of, thickness
            )

        if project.get("fence"):
            self._fence(
                materials, project["fence"], source_of,
                fence_agent or ("ruco" if project.get("lotification")
                                else "yuta"),
            )

        items = list(materials.items.values())

        if any(item["source"] == SOURCE_AI for item in items):
            warnings.append(
                "Algunas cantidades usan dimensiones conceptuales "
                "propuestas por la IA; confirma las medidas reales."
            )

        if items:
            warnings.append(
                "Cantidades preliminares sin precios, rendimientos ni "
                "diseno estructural; requieren revision profesional."
            )

        missing = sorted({
            item["required_input"]
            for item in items
            if item["required_input"]
        })

        by_agent = {}
        for item in items:
            by_agent[item["agent"]] = by_agent.get(item["agent"], 0) + 1

        summary = {
            "total_materials": len(items),
            "calculated": sum(1 for i in items if i["status"] == "calculated"),
            "pending": sum(1 for i in items if i["status"] == "pending"),
            "by_agent": by_agent,
            "user_provided": sum(1 for i in items if i["source"] == SOURCE_USER),
            "ai_conceptual": sum(1 for i in items if i["source"] == SOURCE_AI),
            "prices_included": False,
        }

        return {
            "materials": items,
            "material_summary": summary,
            "material_warnings": warnings,
            "missing_material_inputs": missing,
        }

    # ------------------------------------------------------------------

    def _scene_object(
        self, m, obj, source_of, thickness, depth, spacing, post_spacing,
        no_fence=False,
    ):
        kind = obj.get("type")
        agent = AGENT_BY_OBJECT.get(kind)

        if agent is None:
            return

        name = obj.get("name") or kind
        size = obj.get("size") or {}
        w = float(size.get("width", 0))
        d = float(size.get("depth", 0))
        h = float(obj.get("height", 0))
        levels = int(obj.get("levels", 1))

        if w <= 0 or d <= 0:
            return

        area = w * d
        perimeter = 2 * (w + d)
        src = source_of(w, d)
        dims = f"{_r(w)} x {_r(d)} m"

        if kind in ("house", "building"):
            src_h = source_of(w, d, h)
            m.add("pat_pisos", agent, "Pisos", "Pisos (superficie)", "m²",
                  _r(area * levels), src, name,
                  f"{dims} x {levels} nivel(es)")
            m.add("pat_pintura", agent, "Pintura",
                  "Pintura (superficie de muro exterior)", "m²",
                  _r(perimeter * h), src_h, name,
                  f"perimetro {_r(perimeter)} m x altura {_r(h)} m")
            m.add("pat_bloques", agent, "Muros", "Bloques o ladrillos",
                  "pieza", None, src_h, name,
                  f"muro perimetral de referencia {_r(perimeter * h)} m²",
                  "Tipo y medida de bloque o ladrillo")
            m.add("pat_cemento", agent, "Agregados", "Cemento", "saco",
                  None, src, name, "depende de dosificacion",
                  "Dosificacion y especificacion estructural")
            m.add("pat_arena_grava", agent, "Agregados", "Arena y grava",
                  "m³", None, src, name, "depende de dosificacion",
                  "Dosificacion y especificacion estructural")
            m.add("pat_acero", agent, "Estructura", "Acero de refuerzo",
                  "kg", None, src, name, "requiere calculo estructural",
                  "Diseno estructural certificado")
            self._concrete(m, agent, name, area, src, thickness,
                           "pat_concreto", "Concreto para losa de piso")
            m.add("pat_tuberias", agent, "Instalaciones",
                  "Tuberias hidraulicas y sanitarias", "m", None, src, name,
                  "requiere trazo de instalaciones",
                  "Plano de instalaciones hidrosanitarias")

        elif kind == "garage":
            m.add("pat_pisos", agent, "Pisos", "Pisos (superficie)", "m²",
                  _r(area), src, name, dims)
            self._concrete(m, agent, name, area, src, thickness,
                           "pat_concreto", "Concreto para losa de piso")

        elif kind == "pool":
            m.add("pat_piscina_recubrimiento", agent, "Piscina",
                  "Recubrimiento de fondo de piscina", "m²", _r(area), src,
                  name, dims)
            if depth:
                m.add("pat_piscina_excavacion", agent, "Piscina",
                      "Excavacion de piscina", "m³", _r(area * depth),
                      src, name, f"{dims} x profundidad {_r(depth)} m")
                m.add("pat_piscina_muros", agent, "Piscina",
                      "Recubrimiento de muros de piscina", "m²",
                      _r(perimeter * depth), src, name,
                      f"perimetro {_r(perimeter)} m x {_r(depth)} m")
            else:
                m.add("pat_piscina_excavacion", agent, "Piscina",
                      "Excavacion de piscina", "m³", None, src, name,
                      dims, "Profundidad de la piscina")
            m.add("pat_piscina_equipo", agent, "Piscina",
                  "Equipo de filtracion y tuberias de piscina", "lote",
                  None, src, name, "requiere especificacion",
                  "Especificacion del equipo de filtracion")

        elif kind == "garden":
            m.add("pat_jardin_superficie", agent, "Jardin",
                  "Superficie de jardin (pasto o plantas)", "m²", _r(area),
                  src, name, dims)
            self._substrate(m, agent, name, area, src, thickness,
                            "pat_jardin_tierra", "Tierra para jardin")

        elif kind == "path":
            m.add("pat_andador", agent, "Pisos", "Andador (superficie)",
                  "m²", _r(area), src, name, dims)

        elif kind == "crop":
            m.add("yuta_cultivo", agent, "Cultivo", "Superficie de cultivo",
                  "m²", _r(area), src, name, dims)
            self._substrate(m, agent, name, area, src, thickness,
                            "yuta_sustrato", "Sustrato y tierra")
            if spacing:
                plants = math.floor(w / spacing) * math.floor(d / spacing)
                rows = math.floor(d / spacing)
                m.add("yuta_plantas", agent, "Cultivo", "Semillas o plantas",
                      "pieza", plants, src, name,
                      f"cuadricula con separacion {_r(spacing)} m")
                m.add("yuta_goteo", agent, "Riego",
                      "Cintilla de riego por goteo", "m", _r(rows * w), src,
                      name, f"{rows} hileras x {_r(w)} m")
            else:
                m.add("yuta_plantas", agent, "Cultivo", "Semillas o plantas",
                      "pieza", None, src, name, dims,
                      "Separacion entre plantas")
                m.add("yuta_goteo", agent, "Riego",
                      "Cintilla de riego por goteo", "m", None, src, name,
                      dims, "Separacion entre plantas e hileras")
            m.add("yuta_conduccion", agent, "Riego",
                  "Tuberia o manguera de conduccion", "m", None, src, name,
                  "desde la fuente de agua",
                  "Ubicacion de la fuente de agua")

        elif kind == "greenhouse":
            m.add("yuta_invernadero", agent, "Invernadero",
                  f"Estructura de invernadero ({dims})", "pieza", 1, src,
                  name, f"superficie {_r(area)} m²")
            m.add("yuta_cubierta", agent, "Invernadero",
                  "Cubierta plastica o malla sombra", "m²", None, src, name,
                  f"superficie de planta {_r(area)} m²",
                  "Tipo de techo y altura del invernadero")

        elif kind == "corral" and no_fence:
            m.add("yuta_bebederos", agent, "Corrales", "Bebederos", "pieza",
                  None, src, name, "segun numero de animales",
                  "Tipo y numero de animales")

        elif kind == "corral":
            m.add("yuta_corral_cercado", agent, "Corrales",
                  "Cercado de corral", "m", _r(perimeter), src, name,
                  f"perimetro de {dims}")
            posts = None
            if post_spacing:
                posts = (math.ceil(w / post_spacing) * 2
                         + math.ceil(d / post_spacing) * 2)
            m.add("yuta_corral_postes", agent, "Corrales",
                  "Postes de corral", "pieza", posts, src, name,
                  f"separacion {_r(post_spacing)} m" if post_spacing
                  else "perimetro del corral",
                  None if post_spacing else "Separacion entre postes")
            m.add("yuta_bebederos", agent, "Corrales", "Bebederos", "pieza",
                  None, src, name, "segun numero de animales",
                  "Tipo y numero de animales")

    def _concrete(self, m, agent, name, area, src, thickness, key, label):
        if thickness:
            m.add(key, agent, "Concreto", label, "m³",
                  _r(area * thickness), src, name,
                  f"{_r(area)} m² x espesor {_r(thickness)} m")
        else:
            m.add(key, agent, "Concreto", label, "m³", None, src, name,
                  f"superficie {_r(area)} m²", "Espesor de la losa")

    def _substrate(self, m, agent, name, area, src, thickness, key, label):
        if thickness:
            m.add(key, agent, "Sustratos", label, "m³",
                  _r(area * thickness), src, name,
                  f"{_r(area)} m² x espesor {_r(thickness)} m")
        else:
            m.add(key, agent, "Sustratos", label, "m³", None, src, name,
                  f"superficie {_r(area)} m²", "Espesor de la capa de sustrato")

    def _lotification(self, m, lot, source_of, thickness):
        params = lot.get("parameters") or {}
        data = lot.get("data") or {}
        road = data.get("road") or {}
        length = float(road.get("length") or params.get("length") or 0)
        width = float(road.get("width") or params.get("road_width") or 0)
        src = source_of(params.get("length", 0), params.get("width", 0))
        element = "Vialidad"

        if length > 0 and width > 0:
            area = length * width
            m.add("ruco_pavimento", "ruco", "Vialidades",
                  "Pavimento (superficie)", "m²", _r(area), src, element,
                  f"{_r(length)} x {_r(width)} m")
            if thickness:
                m.add("ruco_pavimento_vol", "ruco", "Vialidades",
                      "Pavimento (volumen)", "m³", _r(area * thickness), src,
                      element, f"espesor {_r(thickness)} m")
            else:
                m.add("ruco_pavimento_vol", "ruco", "Vialidades",
                      "Pavimento (volumen)", "m³", None, src, element,
                      f"superficie {_r(area)} m²", "Espesor del pavimento")
            m.add("ruco_guarniciones", "ruco", "Vialidades", "Guarniciones",
                  "m", _r(2 * length), src, element,
                  "ambos bordes de la vialidad")

        m.add("ruco_banquetas", "ruco", "Vialidades", "Banquetas", "m²",
              None, src, element, "ambos lados de la vialidad",
              "Ancho de banqueta")
        m.add("ruco_drenaje", "ruco", "Infraestructura", "Drenaje sanitario y "
              "pluvial", "m", None, src, element, "requiere proyecto",
              "Proyecto de drenaje")
        m.add("ruco_senalizacion", "ruco", "Infraestructura", "Senalizacion",
              "pieza", None, src, element, "requiere proyecto vial",
              "Proyecto de senalizacion vial")

        lots = (data.get("summary") or {}).get("total_lots")
        m.add("ruco_servicios", "ruco", "Infraestructura",
              "Acometidas de servicios (agua y electricidad)", "lote",
              lots if lots else None, src, "Lotes", "una por lote",
              None if lots else "Numero de lotes")

    def _fence(self, m, fence, source_of, agent):
        params = fence.get("parameters") or {}

        try:
            data = calculate_fence_materials(
                length=float(params["length"]),
                width=float(params["width"]),
                fence_height=float(params["fence_height"]),
                post_spacing=float(params["post_spacing"]),
                material_type=params["material_type"],
            )
        except (KeyError, TypeError, ValueError):
            data = fence.get("data") or {}

        src = source_of(params.get("length", 0), params.get("width", 0))
        element = "Cercado perimetral"
        prefix = f"{agent}_cercado"

        m.add(f"{prefix}_postes", agent, "Cercados", "Postes", "pieza",
              data.get("post_count"), src, element,
              f"separacion {params.get('post_spacing')} m")

        if "mesh_length_m" in data:
            m.add(f"{prefix}_malla", agent, "Cercados", "Malla de cercado",
                  "m", data["mesh_length_m"], src, element, "perimetro")
        if "wood_length_m" in data:
            m.add(f"{prefix}_madera", agent, "Cercados", "Tablas de madera",
                  "m", data["wood_length_m"], src, element,
                  f"{data.get('board_rows')} hileras")
        if "stone_volume_m3" in data:
            m.add(f"{prefix}_piedra", agent, "Cercados", "Piedra para muro",
                  "m³", data["stone_volume_m3"], src, element,
                  "motor de cercado existente")


moon_material_engine = MoonMaterialEngine()
