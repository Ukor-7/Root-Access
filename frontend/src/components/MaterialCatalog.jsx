
import { useEffect, useState } from "react";
import api from "../services/api";

function MaterialCatalog() {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [excelFile, setExcelFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    sku: "",
    category: "Cercados",
    unit: "metro",
    description: "",
    supplier_name: "",
    unit_price: "",
    currency: "MXN",
  });

  const loadMaterials = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/api/catalog/materials");
      setMaterials(response.data);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "No fue posible cargar el catálogo."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    try {
      setSaving(true);

      const materialData = {
        ...form,
        sku: form.sku.trim() || null,
        unit_price: Number(form.unit_price),
      };

      await api.post("/api/catalog/materials", materialData);

      setSuccess("Material registrado correctamente.");

      setForm({
        name: "",
        sku: "",
        category: "Cercados",
        unit: "metro",
        description: "",
        supplier_name: "",
        unit_price: "",
        currency: "MXN",
      });

      await loadMaterials();
    } catch (err) {
      const detail = err.response?.data?.detail;

      setError(
        typeof detail === "string"
          ? detail
          : "No fue posible registrar el material. Revisa los datos."
      );
    } finally {
      setSaving(false);
    }
    
  };

const downloadTemplate = async () => {
  try {
    const response = await api.get(
      "/api/catalog/materials/template",
      { responseType: "blob" }
    );

    const url = window.URL.createObjectURL(
      new Blob([response.data])
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = "plantilla_materiales.xlsx";
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(url);
  } catch {
    setError("No fue posible descargar la plantilla.");
  }
};

const importExcel = async () => {
  if (!excelFile) {
    setError("Selecciona primero un archivo Excel.");
    return;
  }

  const formData = new FormData();
  formData.append("file", excelFile);

  try {
    setImporting(true);
    setError("");
    setSuccess("");

    const response = await api.post(
      "/api/catalog/materials/import",
      formData
    );

    setSuccess(
      `${response.data.imported_count} materiales importados correctamente.`
    );

    setExcelFile(null);
    await loadMaterials();
  } catch (err) {
    const detail = err.response?.data?.detail;

    setError(
      typeof detail === "string"
        ? detail
        : detail?.errors?.join(" | ") ||
          detail?.message ||
          "No fue posible importar el archivo."
    );
  } finally {
    setImporting(false);
  }
};

  return (
    <section className="catalog-section">
      <div className="catalog-header">
        <div>
          <h2>Catálogo de materiales</h2>
          <p>Administra productos, unidades y precios.</p>
        </div>

        <button type="button" onClick={loadMaterials}>
          Actualizar catálogo
        </button>
      </div>

      <form className="catalog-form" onSubmit={handleSubmit}>
        <h3>Registrar material</h3>

        <div className="catalog-grid">
          <label>
            Nombre
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Ej. Malla galvanizada"
              required
              minLength={2}
              maxLength={150}
            />
          </label>

          <label>
            SKU
            <input
              name="sku"
              value={form.sku}
              onChange={handleChange}
              placeholder="Ej. MALLA-001"
              maxLength={60}
            />
          </label>

          <label>
            Categoría
            <input
              name="category"
              value={form.category}
              onChange={handleChange}
              placeholder="Ej. Cercados"
            />
          </label>

          <label>
            Unidad de compra
            <select
              name="unit"
              value={form.unit}
              onChange={handleChange}
            >
              <option value="metro">Metro</option>
              <option value="pieza">Pieza</option>
              <option value="rollo">Rollo</option>
              <option value="m3">Metro cúbico (m³)</option>
              <option value="kg">Kilogramo</option>
              <option value="litro">Litro</option>
            </select>
          </label>

          <label>
            Precio unitario
            <input
              name="unit_price"
              type="number"
              min="0"
              step="0.01"
              value={form.unit_price}
              onChange={handleChange}
              placeholder="125.50"
              required
            />
          </label>

          <label>
            Moneda
            <select
              name="currency"
              value={form.currency}
              onChange={handleChange}
            >
              <option value="MXN">MXN</option>
              <option value="USD">USD</option>
            </select>
          </label>

          <label>
            Proveedor
            <input
              name="supplier_name"
              value={form.supplier_name}
              onChange={handleChange}
              placeholder="Nombre del proveedor"
            />
          </label>

          <label>
            Descripción
            <input
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Características del material"
            />
          </label>
        </div>

        <button type="submit" disabled={saving}>
          {saving ? "Guardando..." : "Guardar material"}
        </button>
      </form>

      {error && <p className="catalog-error">{error}</p>}
      {success && <p className="catalog-success">{success}</p>}

<div className="excel-import">
  <h3>Importar materiales desde Excel</h3>

  <p>
    Descarga la plantilla, agrega tus materiales y vuelve a cargarla.
  </p>

  <button type="button" onClick={downloadTemplate}>
    Descargar plantilla Excel
  </button>

  <div className="excel-upload">
    <input
      type="file"
      accept=".xlsx"
      onChange={(event) =>
        setExcelFile(event.target.files?.[0] || null)
      }
    />

    <button
      type="button"
      onClick={importExcel}
      disabled={!excelFile || importing}
    >
      {importing ? "Importando..." : "Importar Excel"}
    </button>
  </div>
</div>

      <div className="catalog-list">
        <h3>Materiales registrados</h3>

        {loading ? (
          <p>Cargando catálogo...</p>
        ) : materials.length === 0 ? (
          <p>No hay materiales registrados.</p>
        ) : (
          <div className="catalog-table-wrapper">
            <table className="catalog-table">
              <thead>
                <tr>
                  <th>Material</th>
                  <th>SKU</th>
                  <th>Unidad</th>
                  <th>Proveedor</th>
                  <th>Precio</th>
                </tr>
              </thead>

              <tbody>
                {materials.map((material) => (
                  <tr key={material.id}>
                    <td>{material.name}</td>
                    <td>{material.sku || "—"}</td>
                    <td>{material.unit}</td>
                    <td>{material.supplier_name || "—"}</td>
                    <td>
                      {material.currency}{" "}
                      {Number(material.unit_price).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default MaterialCatalog;
