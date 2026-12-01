import { useDatos, fecha } from "./api.js";

export default function Historial({ id }) {
  const suc = useDatos(`/sucursales/${id}`);
  const { data, error, cargando, recargar } = useDatos(`/sucursales/${id}/fallas`);

  if (cargando || suc.cargando) return <p role="status" className="aviso">Cargando historial…</p>;
  if (error || suc.error) return (
    <div role="alert" className="error">
      <p>{error || suc.error}</p><button onClick={recargar}>Reintentar</button>
    </div>
    
  );


  return (
    <section>
      <a href={`#/sucursal/${id}`}>← Volver a la sucursal</a>
      <h1>Historial de fallas — {suc.data.nombre}</h1>
      {data.length === 0 ? (
        <p className="aviso">Esta sucursal aún no tiene fallas registradas.</p>
      ) : (
        <div className="tabla-scroll">
          <table>
            <thead>
              <tr><th>Equipo</th><th>Descripción</th><th>Estado</th><th>Reportada</th><th>Resuelta</th></tr>
            </thead>
            <tbody>
              {data.map((f) => (
                <tr key={f._id}>
                  <td>{f.equipoId?.nombre ?? "(equipo eliminado)"}</td>
                  <td>{f.descripcion}</td>
                  <td>{f.estado}</td>
                  <td>{fecha(f.fechaFalla)}</td>
                  <td>{fecha(f.fechaResolucion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
