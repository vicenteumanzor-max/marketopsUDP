import { useCallback, useEffect, useState } from "react";

// llama a la api de Express
export async function api(ruta, opciones = {}) {
  const metodo = opciones.method || "GET";
  const body = opciones.body;

  const config = { method: metodo, credentials: "include" };
  if (body) {
    config.headers = { "Content-Type": "application/json" };
    config.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch("/api" + ruta, config);
  } catch (e) {
    throw new Error("No hay conexión con el servidor");
  }

  // 204 -> sin contenido
  if (res.status === 204) return null;

  let datos = null;
  try {
    datos = await res.json();
  } catch (e) {
    datos = null;
  }

  if (!res.ok) {
    let mensaje = "Error del servidor";
    if (datos && datos.error) {
      mensaje = datos.error;
    }
    const error = new Error(mensaje);
    error.status = res.status;
    throw error;
  }
  return datos;
}



export function useDatos(ruta) {
  const [estado, setEstado] = useState({ data: null, error: null, cargando: true });

  const cargar = useCallback(async () => {
    setEstado((s) => ({ ...s, cargando: true, error: null }));
    try {
      const data = await api(ruta);
      setEstado({ data: data, error: null, cargando: false });
    } catch (e) {
      setEstado({ data: null, error: e.message, cargando: false });
    }
  }, [ruta]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return { ...estado, recargar: cargar };
}


export function fecha(f) {
  if (!f) return "—";
  return new Date(f).toLocaleString("es-CL");
}