import { useState } from "react";
import { useDatos } from "./api.js";

export default function PanelSucursales() {
  const { data, error, cargando, recargar } = useDatos("/sucursales");
  const [filtro, setFiltro] = useState("todas");
  const [orden, setOrden] = useState("nombre");

  if (cargando) return <p role="status" className="aviso">Cargando sucursales…</p>;
  if (error) return (
    <div role="alert" className="error">
      <p>{error}</p><button onClick={recargar}>Reintentar</button>
    </div>
  );

  const totalFallando = data.reduce((n, s) => n + s.equiposFallando, 0);
  let lista = data.filter((s) => filtro === "todas" || s.equiposFallando > 0);
  lista = [...lista].sort((a, b) =>
    orden === "fallas" ? b.equiposFallando - a.equiposFallando
                       : a.nombre.localeCompare(b.nombre, "es"));

  return (
    <section>
      <h1>Panel de sucursales</h1>
      <p className="resumen">
        <b>{totalFallando}</b> equipos con problemas en <b>{data.filter((s) => s.equiposFallando > 0).length}</b> sucursales
      </p>
      <div className="controles">
        <label>Mostrar
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="todas">Todas</option>
            <option value="fallas">Solo con fallas</option>
          </select>
        </label>
        <label>Ordenar por
          <select value={orden} onChange={(e) => setOrden(e.target.value)}>
            <option value="nombre">Nombre</option>
            <option value="fallas">Más equipos fallando</option>
          </select>
        </label>
      </div>
      {lista.length === 0 ? (
        <p className="aviso">No hay sucursales que coincidan con el filtro.</p>
      ) : (
        <ul className="tarjetas">
          {lista.map((s) => (
            <li key={s._id}>
              <h2>{s.nombre}</h2>
              <p>{s.direccion}</p>
              <p>Equipos: <b>{s.totalEquipos}</b></p>
              <p>Estado: <b className={s.equiposFallando ? "rojo" : "verde"}>
                {s.equiposFallando ? `${s.equiposFallando} con problemas` : "Sin fallas"}
              </b></p>
              <a className="boton" href={`#/sucursal/${s._id}`}>Ver equipos</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
