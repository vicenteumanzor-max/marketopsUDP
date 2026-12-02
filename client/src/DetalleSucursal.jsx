import { useState } from "react";
import { api, useDatos } from "./api.js";

const ESTADOS = ["Sin fallas", "Con fallas", "Fuera de servicio"];
const clase = (e) => (e === "Sin fallas" ? "verde" : e === "Fuera de servicio" ? "rojo" : "naranja");

function FilaEquipo({ equipo, rol, alGuardar }) {
  const [estado, setEstado] = useState(equipo.estado);
  const [motivo, setMotivo] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar(e) {
    e.preventDefault();
    setMsg(null);
    setEnviando(true);
    try {
      if (rol === "soporte") {
        await api(`/equipos/${equipo._id}/estado`, { method: "PATCH", body: { estado, descripcion: motivo } });
      } else {
        await api("/fallas", { method: "POST", body: { equipoId: equipo._id, descripcion: motivo } });
      }
      setMotivo(""); setAbierto(false);
      await alGuardar(`${equipo.nombre}: cambio guardado`);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setEnviando(false);
    }
  }

  const puedeReportar = rol === "encargado" && equipo.estado === "Sin fallas";
  return (
    <li>
      <h3>{equipo.nombre} <small>({equipo.tipo})</small></h3>
      <p>Estado: <b className={clase(equipo.estado)}>{equipo.estado}</b></p>
      {rol === "soporte" && (
        <form onSubmit={guardar}>
          <label htmlFor={`est-${equipo._id}`}>Nuevo estado</label>
          <select id={`est-${equipo._id}`} value={estado} onChange={(e) => setEstado(e.target.value)}>
            {ESTADOS.map((x) => <option key={x}>{x}</option>)}
          </select>
          <label htmlFor={`mot-${equipo._id}`}>Motivo (obligatorio si no hay una falla abierta)</label>
          <input id={`mot-${equipo._id}`} value={motivo} maxLength={1000}
            onChange={(e) => setMotivo(e.target.value)} />
          <button type="submit" disabled={enviando || estado === equipo.estado}>Guardar estado</button>
        </form>
      )}
      {puedeReportar && !abierto && <button onClick={() => setAbierto(true)}>Reportar falla</button>}
      {puedeReportar && abierto && (
        <form onSubmit={guardar}>
          <label htmlFor={`rep-${equipo._id}`}>¿Qué le pasa al equipo?</label>
          <input id={`rep-${equipo._id}`} required value={motivo} maxLength={1000}
            onChange={(e) => setMotivo(e.target.value)} />
          <button type="submit" disabled={enviando}>Enviar reporte</button>
          <button type="button" onClick={() => setAbierto(false)}>Cancelar</button>
        </form>
      )}
      {msg && <p role="alert" className="error">{msg}</p>}
    </li>
  );
}

export default function DetalleSucursal({ id, usuario }) {
  const suc = useDatos(`/sucursales/${id}`);
  const eq = useDatos(`/equipos?sucursalId=${id}`);
  const [aviso, setAviso] = useState("");

  if (suc.cargando || eq.cargando) return <p role="status" className="aviso">Cargando…</p>;
  const error = suc.error || eq.error;
  if (error) return (
    <div role="alert" className="error">
      <p>{error}</p>
      <button onClick={() => { suc.recargar(); eq.recargar(); }}>Reintentar</button>
    </div>
  );

  async function alGuardar(texto) {
    await eq.recargar();
    setAviso(texto);
  }
  const verHistorial = usuario.rol !== "encargado";
  const tipos = [["caja", "Cajas"], ["balanza", "Balanzas"], ["impresora", "Impresoras de etiquetas"]];

  return (
    <section>
      {usuario.rol !== "encargado" && <a href="#/panel">← Volver al panel</a>}
      <h1>{suc.data.nombre}</h1>
      <p>{suc.data.direccion}</p>
      {verHistorial && <a className="boton" href={`#/historial/${id}`}>Ver historial de fallas</a>}
      {aviso && <p role="status" className="ok">{aviso}</p>}
      {eq.data.length === 0 && <p className="aviso">Esta sucursal no tiene equipos registrados.</p>}
      {tipos.map(([tipo, titulo]) => {
        const items = eq.data.filter((x) => x.tipo === tipo);
        return items.length > 0 && (
          <div key={tipo}>
            <h2>{titulo}</h2>
            <ul className="tarjetas">
              {items.map((x) => <FilaEquipo key={x._id} equipo={x} rol={usuario.rol} alGuardar={alGuardar} />)}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
