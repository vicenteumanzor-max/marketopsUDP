import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./Login.jsx";
import PanelSucursales from "./PanelSucursales.jsx";
import DetalleSucursal from "./DetalleSucursal.jsx";
import Historial from "./Historial.jsx";

function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const f = () => setHash(window.location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return hash;
}

export default function App() {
  const [usuario, setUsuario] = useState(undefined); // undefined = verificando sesión
  const hash = useHash();

  useEffect(() => {
    api("/me").then(setUsuario).catch(() => setUsuario(null));
  }, []);

  if (usuario === undefined) return <p role="status" className="aviso">Cargando…</p>;
  if (!usuario) return <Login onLogin={(u) => { window.location.hash = ""; setUsuario(u); }} />;

  async function salir() {
    try { await api("/logout", { method: "POST" }); } catch { /* igual se limpia la vista */ }
    window.location.hash = "";
    setUsuario(null);
  }

  const [, vista, id] = hash.split("/");
  const esEncargado = usuario.rol === "encargado";
  let contenido;
  if (esEncargado) {
    contenido = <DetalleSucursal id={usuario.sucursalId} usuario={usuario} />;
  } else if (vista === "sucursal" && id) {
    contenido = <DetalleSucursal key={id} id={id} usuario={usuario} />;
  } else if (vista === "historial" && id) {
    contenido = <Historial id={id} />;
  } else {
    contenido = <PanelSucursales />;
  }

  return (
    <>
      <header className="barra">
        <strong>MarketOps</strong>
        <nav aria-label="Principal">
          {!esEncargado && <a href="#/panel">Panel</a>}
          <span>{usuario.nombre} ({usuario.rol})</span>
          <button onClick={salir}>Cerrar sesión</button>
        </nav>
      </header>
      <main>{contenido}</main>
    </>
  );
}
