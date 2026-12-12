from io import BytesIO
from datetime import datetime
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm

from reportlab.graphics.shapes import (
    Drawing,
    Rect,
    Line,
    String,
)

from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    LongTable,
)


NAVY = colors.HexColor("#101827")
BLUE = colors.HexColor("#2563eb")
GREEN = colors.HexColor("#42654a")
LOT_COLOR = colors.HexColor("#c2d6b1")
ROAD_COLOR = colors.HexColor("#424954")


def format_number(value):
    return f"{value:,.2f}"


def create_lotification_drawing(data):

    terrain = data["terrain"]
    road = data["road"]
    lots = data["lots"]

    length = terrain["length"]
    width = terrain["width"]

    scale = min(440 / length, 290 / width)

    drawing = Drawing(480, 340)

    ox = (480 - length * scale) / 2
    oy = (340 - width * scale) / 2

    def position_y(y, depth):
        return oy + (width - y - depth) * scale

    drawing.add(Rect(
        ox,
        oy,
        length * scale,
        width * scale,
        fillColor=GREEN,
        strokeColor=NAVY,
    ))

    drawing.add(Rect(
        ox + road["x"] * scale,
        position_y(road["y"], road["width"]),
        road["length"] * scale,
        road["width"] * scale,
        fillColor=ROAD_COLOR,
        strokeColor=None,
    ))

    road_center = (
        oy + (
            width - road["y"] - road["width"] / 2
        ) * scale
    )

    drawing.add(Line(
        ox + road["x"] * scale,
        road_center,
        ox + (road["x"] + road["length"]) * scale,
        road_center,
        strokeColor=colors.HexColor("#e5cb70"),
        strokeDashArray=[5, 4],
    ))

    for lot in lots:

        x = ox + lot["x"] * scale

        y = position_y(
            lot["y"],
            lot["depth"],
        )

        w = lot["width"] * scale
        h = lot["depth"] * scale

        drawing.add(Rect(
            x,
            y,
            w,
            h,
            fillColor=LOT_COLOR,
            strokeColor=GREEN,
            strokeWidth=0.5,
        ))

        if w >= 12 and h >= 10:

            drawing.add(String(
                x + w / 2,
                y + h / 2 - 2,
                str(lot["id"]),
                fontSize=min(8, w * 0.35),
                textAnchor="middle",
                fillColor=NAVY,
            ))

    drawing.add(String(
        240,
        oy + width * scale + 10,
        f"{length:g} m",
        textAnchor="middle",
        fontSize=10,
        fillColor=NAVY,
    ))

    drawing.add(String(
        240,
        oy - 14,
        f"Terreno: {length:g} x {width:g} m",
        textAnchor="middle",
        fontSize=9,
        fillColor=NAVY,
    ))

    return drawing


def draw_page(canvas, doc):

    page_width, page_height = A4

    canvas.saveState()

    canvas.setFillColor(NAVY)

    canvas.rect(
        0,
        page_height - 22 * mm,
        page_width,
        22 * mm,
        fill=1,
        stroke=0,
    )

    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 15)

    canvas.drawString(
        18 * mm,
        page_height - 10 * mm,
        "MOON ROOT",
    )

    canvas.setFont("Helvetica", 8)

    canvas.drawString(
        18 * mm,
        page_height - 15 * mm,
        "ROOT ACCESS | AI PROJECT BUILDER",
    )

    canvas.setFillColor(colors.HexColor("#64748b"))
    canvas.setFont("Helvetica", 8)

    canvas.drawString(
        18 * mm,
        12 * mm,
        "Proyecto preliminar - Moon Root",
    )

    canvas.drawRightString(
        page_width - 18 * mm,
        12 * mm,
        f"Pagina {doc.page}",
    )

    canvas.restoreState()


def styled_table(rows, widths):

    table = LongTable(
        rows,
        colWidths=widths,
        repeatRows=1,
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            colors.white,
            colors.HexColor("#f1f5f9"),
        ]),
        ("LINEBELOW", (0, 0), (-1, 0), 1, BLUE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))

    return table


def generate_lotification_pdf(description, data):

    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=30 * mm,
        bottomMargin=22 * mm,
        title="Moon Root - Desarrollo residencial",
        author="Root Access",
    )

    styles = getSampleStyleSheet()

    styles["Title"].textColor = NAVY
    styles["Heading2"].textColor = BLUE

    styles["Normal"].fontSize = 10
    styles["Normal"].leading = 15

    story = []

    terrain = data["terrain"]
    summary = data["summary"]

    # PAGINA 1: INFORMACION DEL PROYECTO

    story.append(Spacer(1, 18 * mm))

    story.append(Paragraph(
        "Desarrollo residencial",
        styles["Title"],
    ))

    story.append(Paragraph(
        "Propuesta preliminar de lotificacion",
        styles["Heading2"],
    ))

    story.append(Paragraph(
        f"Fecha de exportacion: "
        f"{datetime.now().strftime('%d/%m/%Y')}",
        styles["Normal"],
    ))

    story.append(Spacer(1, 12 * mm))

    story.append(Paragraph(
        "Descripcion del proyecto",
        styles["Heading2"],
    ))

    story.append(Paragraph(
        escape(description),
        styles["Normal"],
    ))

    story.append(Spacer(1, 8 * mm))

    story.append(Paragraph(
        "Resumen ejecutivo",
        styles["Heading2"],
    ))

    rows = [
        ["Concepto", "Resultado"],
        ["Largo del terreno",
         f"{format_number(terrain['length'])} m"],
        ["Ancho del terreno",
         f"{format_number(terrain['width'])} m"],
        ["Superficie total",
         f"{format_number(terrain['area_m2'])} m²"],
        ["Lotes generados",
         str(summary["total_lots"])],
        ["Superficie por lote",
         f"{format_number(summary['lot_area_m2'])} m²"],
        ["Superficie residencial",
         f"{format_number(summary['residential_area_m2'])} m²"],
        ["Superficie de vialidad",
         f"{format_number(summary['road_area_m2'])} m²"],
        ["Superficie disponible",
         f"{format_number(summary['remaining_area_m2'])} m²"],
        ["Aprovechamiento residencial",
         f"{summary['residential_percentage']}%"],
    ]

    story.append(styled_table(
        rows,
        [95 * mm, 75 * mm],
    ))

    # PLANO DE LOTIFICACION

    story.append(PageBreak())

    story.append(Paragraph(
        "Plano de distribucion residencial",
        styles["Heading2"],
    ))

    story.append(Paragraph(
        "Vista superior proporcional basada en las "
        "coordenadas calculadas por Moon Root.",
        styles["Normal"],
    ))

    story.append(Spacer(1, 5 * mm))

    story.append(create_lotification_drawing(data))

    legend = Table([
        ["", "Lotes residenciales"],
        ["", "Vialidad central"],
        ["", "Superficie disponible"],
    ], colWidths=[10 * mm, 120 * mm])

    legend.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), LOT_COLOR),
        ("BACKGROUND", (0, 1), (0, 1), ROAD_COLOR),
        ("BACKGROUND", (0, 2), (0, 2), GREEN),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))

    story.append(legend)

    story.append(Spacer(1, 10 * mm))

    story.append(Paragraph(
        "Consideraciones tecnicas",
        styles["Heading2"],
    ))

    story.append(Paragraph(
        "El proyecto utiliza coordenadas locales en metros. "
        "Las superficies disponibles no representan areas "
        "verdes aprobadas. Los parametros requieren revision "
        "del usuario. El documento no sustituye estudios "
        "topograficos, permisos ni planos constructivos.",
        styles["Normal"],
    ))

    # INVENTARIO DE LOTES

    story.append(PageBreak())

    story.append(Paragraph(
        "Inventario de lotes",
        styles["Heading2"],
    ))

    lot_rows = [
        ["Lote", "Frente", "Profundidad", "Superficie"]
    ]

    for lot in data["lots"]:

        lot_rows.append([
            str(lot["id"]),
            f"{format_number(lot['width'])} m",
            f"{format_number(lot['depth'])} m",
            f"{format_number(lot['area_m2'])} m²",
        ])

    story.append(styled_table(
        lot_rows,
        [25 * mm, 45 * mm, 50 * mm, 50 * mm],
    ))

    doc.build(
        story,
        onFirstPage=draw_page,
        onLaterPages=draw_page,
    )

    buffer.seek(0)

    return buffer

# ---------------------------------------------------------------------------
# Moon Root Studio: PDF conceptual con los datos reales del proyecto.
# ---------------------------------------------------------------------------

def _safe(text, limit=600):
    return escape(str(text if text is not None else ""))[:limit]


def _hex(value, fallback="#9ca3af"):
    try:
        return colors.HexColor(value if isinstance(value, str) else fallback)
    except (ValueError, TypeError):
        return colors.HexColor(fallback)


def create_scene_drawing(scene, existing=()):
    terrain = scene.get("terrain") or {}
    W = float(terrain.get("width") or 1)
    D = float(terrain.get("depth") or 1)
    max_w, max_h = 170 * mm, 110 * mm
    k = min(max_w / W, max_h / D)
    drawing = Drawing(W * k, D * k + 4)
    drawing.add(Rect(0, 0, W * k, D * k, fillColor=colors.HexColor("#e8ecdf"),
                     strokeColor=NAVY, strokeWidth=1))

    def box(x, y, w, d, fill, dashed=False):
        drawing.add(Rect((x - w / 2) * k, (D - y - d / 2) * k, w * k, d * k,
                         fillColor=fill, strokeColor=NAVY, strokeWidth=0.6,
                         strokeDashArray=[3, 2] if dashed else None))

    for ob in existing:
        box(ob["x"], ob["y"], ob["width"], ob["depth"],
            colors.HexColor("#cbd5c0"), dashed=True)

    for obj in scene.get("objects", []):
        pos, size = obj.get("position") or {}, obj.get("size") or {}
        w, d = float(size.get("width", 0)), float(size.get("depth", 0))
        if w <= 0 or d <= 0:
            continue
        x, y = float(pos.get("x", 0)), float(pos.get("y", 0))
        box(x, y, w, d, _hex(obj.get("color"), "#d9c7a7"))
        drawing.add(String(x * k, (D - y) * k, str(obj.get("name", ""))[:24],
                           fontSize=6, textAnchor="middle"))
    return drawing


def generate_project_pdf(project: dict):
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4, rightMargin=18 * mm, leftMargin=18 * mm,
        topMargin=30 * mm, bottomMargin=22 * mm,
        title="Moon Root - Proyecto conceptual", author="Root Access",
    )
    styles = getSampleStyleSheet()
    story = []
    h1, h2, body = styles["Title"], styles["Heading2"], styles["BodyText"]

    story.append(Paragraph(_safe(project.get("name") or "Proyecto conceptual", 120), h1))
    story.append(Paragraph(
        "Propuesta conceptual preliminar generada por Moon Root. No sustituye "
        "planos, calculos estructurales ni certificaciones profesionales. "
        "No incluye precios.", body))
    story.append(Spacer(1, 6))
    story.append(Paragraph("Solicitud", h2))
    story.append(Paragraph(_safe(project.get("description"), 1500), body))

    scene = (project.get("scene") or {}).get("data")
    if scene:
        terrain = scene.get("terrain") or {}
        summary = scene.get("summary") or {}
        story.append(Paragraph("Plano conceptual", h2))
        story.append(create_scene_drawing(scene, scene.get("existing_obstacles") or ()))
        story.append(Spacer(1, 6))
        rows = [["Indicador", "Valor"],
                ["Terreno", f"{format_number(terrain.get('width', 0))} x {format_number(terrain.get('depth', 0))} m"]]
        for key, label in (("terrain_area_m2", "Superficie del terreno (m2)"),
                           ("construction_footprint_m2", "Huella constructiva (m2)"),
                           ("construction_percentage", "Ocupacion constructiva (%)"),
                           ("total_objects", "Elementos propuestos")):
            if key in summary:
                value = summary[key]
                rows.append([label, str(int(value)) if key == "total_objects"
                             else format_number(value)])
        story.append(styled_table(rows, [90 * mm, 80 * mm]))
        story.append(Spacer(1, 6))
        rows = [["Elemento", "Tipo", "Medidas (m)", "Posicion (m)", "Niveles"]]
        for obj in scene.get("objects", []):
            size, pos = obj.get("size") or {}, obj.get("position") or {}
            rows.append([_safe(obj.get("name"), 40), _safe(obj.get("type"), 20),
                         f"{format_number(size.get('width', 0))} x {format_number(size.get('depth', 0))}",
                         f"{format_number(pos.get('x', 0))}, {format_number(pos.get('y', 0))}",
                         str(obj.get("levels", 1))])
        story.append(styled_table(rows, [50 * mm, 28 * mm, 32 * mm, 32 * mm, 20 * mm]))

    fence = project.get("fence") or {}
    if fence.get("data"):
        data, params = fence["data"], fence.get("parameters") or {}
        story.append(Paragraph("Cercado perimetral", h2))
        rows = [["Indicador", "Valor"],
                ["Perimetro (m)", format_number(data.get("perimeter_m", 0))],
                ["Altura (m)", format_number(params.get("fence_height", 0))],
                ["Separacion de postes (m)", format_number(params.get("post_spacing", 0))],
                ["Postes", format_number(data.get("post_count", 0))],
                ["Material", _safe(params.get("material_type"), 20)]]
        story.append(styled_table(rows, [90 * mm, 80 * mm]))

    materials = project.get("materials") or []
    if materials:
        story.append(PageBreak())
        story.append(Paragraph("Materiales y cantidades preliminares", h2))
        rows = [["Material", "Cantidad", "Unidad", "Elementos", "Base / dato pendiente"]]
        for m in materials:
            qty = m.get("quantity")
            basis = (f"Falta: {m['required_input']}" if m.get("required_input")
                     else "; ".join(str(b.get("basis", "")) for b in m.get("breakdown", [])))
            rows.append([Paragraph(_safe(m.get("name"), 80), body),
                         "Pendiente" if qty is None else format_number(qty),
                         _safe(m.get("unit"), 12),
                         Paragraph(_safe(", ".join(m.get("elements", [])), 120), body),
                         Paragraph(_safe(basis, 200), body)])
        story.append(styled_table(rows, [42 * mm, 20 * mm, 16 * mm, 38 * mm, 58 * mm]))

    notes = list(project.get("material_warnings") or []) + list(project.get("warnings") or [])
    missing = project.get("missing_material_inputs") or []
    if notes or missing:
        story.append(Paragraph("Advertencias y datos pendientes", h2))
        for text in list(dict.fromkeys(notes))[:30]:
            story.append(Paragraph("- " + _safe(text, 300), body))
        for text in missing[:30]:
            story.append(Paragraph("- Dato pendiente: " + _safe(text, 200), body))

    doc.build(story, onFirstPage=draw_page, onLaterPages=draw_page)
    buffer.seek(0)
    return buffer
