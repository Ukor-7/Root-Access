from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.api.project_export import router

app = FastAPI()
app.include_router(router)
client = TestClient(app)

SCENE = {"data": {"terrain": {"name": "T", "width": 20, "depth": 15},
                  "objects": [{"id": "h", "type": "crop", "name": "Huerto",
                               "position": {"x": 5, "y": 5}, "size": {"width": 6, "depth": 4},
                               "height": 0.4, "levels": 1, "rotation": 0}],
                  "summary": {"terrain_area_m2": 300, "total_objects": 1}}}


def test_materials_recalculated_without_ai():
    r = client.post("/api/projects/materials",
                    json={"description": "huerto de 6 x 4 m", "project": {"scene": SCENE}})
    assert r.status_code == 200
    assert r.json()["material_summary"]["total_materials"] > 0


def test_project_pdf_export():
    r = client.post("/api/projects/export/pdf",
                    json={"description": "huerto", "project": {"name": "Prueba <b>", "scene": SCENE,
                                                               "materials": [], "warnings": ["a & b"]}})
    assert r.status_code == 200
    assert r.content.startswith(b"%PDF")


def test_pdf_with_empty_project():
    r = client.post("/api/projects/export/pdf", json={"description": "", "project": {}})
    assert r.status_code == 200
