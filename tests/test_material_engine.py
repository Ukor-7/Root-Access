from backend.app.services.material_engine import moon_material_engine


def _scene(*objects):
    return {"scene": {"data": {"objects": list(objects)}}}


def _obj(kind, w, d, h=3, levels=1, name=None):
    return {"type": kind, "name": name or kind, "size": {"width": w, "depth": d},
            "height": h, "levels": levels}


def _get(result, key):
    return next(m for m in result["materials"] if m["id"] == key)


def test_missing_data_gives_null_and_required_input():
    r = moon_material_engine.build(_scene(_obj("crop", 6, 4)), "huerto de 6 x 4 metros")
    assert _get(r, "yuta_cultivo")["quantity"] == 24
    sustrato = _get(r, "yuta_sustrato")
    assert sustrato["quantity"] is None
    assert "Espesor" in sustrato["required_input"]
    assert _get(r, "yuta_plantas")["quantity"] is None
    assert r["missing_material_inputs"]
    assert r["material_summary"]["prices_included"] is False


def test_confirmed_values_are_used():
    desc = "huerto de 6 x 4 m, sustrato con espesor de 20 cm y separacion de 0.5 m"
    r = moon_material_engine.build(_scene(_obj("crop", 6, 4)), desc)
    assert _get(r, "yuta_sustrato")["quantity"] == 4.8
    assert _get(r, "yuta_plantas")["quantity"] == 12 * 8
    assert _get(r, "yuta_cultivo")["source"] == "user_provided"


def test_ai_dimensions_are_flagged():
    r = moon_material_engine.build(_scene(_obj("house", 10, 8, h=6, levels=2)),
                                   "casa de 10 x 8 metros de dos niveles")
    assert _get(r, "pat_pisos")["quantity"] == 160
    assert _get(r, "pat_pisos")["source"] == "user_provided"
    assert _get(r, "pat_pintura")["source"] == "ai_conceptual"  # altura no confirmada
    assert _get(r, "pat_acero")["quantity"] is None
    assert any("IA" in w for w in r["material_warnings"])


def test_duplicates_are_consolidated():
    r = moon_material_engine.build(
        _scene(_obj("house", 10, 8, name="Casa"), _obj("garage", 6, 5, name="Cochera")),
        "casa 10 x 8, cochera 6 x 5")
    ids = [m["id"] for m in r["materials"]]
    assert len(ids) == len(set(ids))
    assert _get(r, "pat_pisos")["quantity"] == 110
    assert _get(r, "pat_pisos")["elements"] == ["Casa", "Cochera"]


def test_lotification_and_fence_reuse_existing_engine():
    project = {
        "lotification": {"parameters": {"length": 100, "width": 80, "road_width": 10},
                         "data": {"road": {"length": 100, "width": 10},
                                  "summary": {"total_lots": 16}}},
        "fence": {"parameters": {"length": 100, "width": 80, "fence_height": 2,
                                 "post_spacing": 2.5, "material_type": "mesh"},
                  "data": {}},
    }
    r = moon_material_engine.build(project, "terreno de 100 x 80 metros", "ruco")
    assert _get(r, "ruco_pavimento")["quantity"] == 1000
    assert _get(r, "ruco_pavimento_vol")["quantity"] is None
    assert _get(r, "ruco_guarniciones")["quantity"] == 200
    assert _get(r, "ruco_cercado_postes")["quantity"] == 144
    assert _get(r, "ruco_cercado_malla")["quantity"] == 360


def test_empty_project_has_no_materials():
    r = moon_material_engine.build({}, "hola mundo")
    assert r["materials"] == [] and r["material_warnings"] == []


def test_no_fence_when_user_excludes_it():
    r = moon_material_engine.build(_scene(_obj("corral", 5, 5)), "corral de 5 x 5 m sin cercado")
    ids = {m["id"] for m in r["materials"]}
    assert "yuta_corral_cercado" not in ids and "yuta_bebederos" in ids
