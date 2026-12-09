
import { useEffect, useState } from "react";
import api from "./services/api";
import "./App.css";

function App() {
  const [status, setStatus] = useState("Comprobando conexion...");
  const [online, setOnline] = useState(false);

  useEffect(() => {
    api.get("/health")
      .then((response) => {
        setStatus(response.data.status);
        setOnline(true);
      })
      .catch(() => {
        setStatus("Backend desconectado");
        setOnline(false);
      });
  }, []);

  return (
    <main>
      <h1>ROOT ACCESS</h1>
      <p>Forjados por el conocimiento.</p>

      <div>
        API: {online ? "ONLINE" : "OFFLINE"} - {status}
      </div>
    </main>
  );
}

export default App;
