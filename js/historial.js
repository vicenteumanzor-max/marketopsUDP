document.addEventListener('DOMContentLoaded', async () => {
    const tabla = document.getElementById('tabla-fallas');
    const filtroSucursal = document.getElementById('filtro-sucursal');
    const filtroEstado = document.getElementById('filtro-estado');
    const filtroGravedad = document.getElementById('filtro-gravedad');
    const totalFallas = document.getElementById('total-fallas');
    const totalAbiertas = document.getElementById('total-abiertas');
    const totalResueltas = document.getElementById('total-resueltas');

    const esLocal = ['localhost', '127.0.0.1']
        .includes(window.location.hostname);

    const API = esLocal
        ? `http://${window.location.hostname}:4000/api`
        : '/api';

    let fallas = [];

    function mostrarMensaje(mensaje) {
        tabla.replaceChildren();

        const fila = document.createElement('tr');
        const celda = document.createElement('td');

        celda.colSpan = 7;
        celda.className = 'sin-datos';
        celda.textContent = mensaje;

        fila.appendChild(celda);
        tabla.appendChild(fila);
    }

    function formatearFecha(fecha) {
        if (!fecha) return '—';

        const valor = new Date(fecha);

        if (Number.isNaN(valor.getTime())) {
            return 'Fecha inválida';
        }

        return valor.toLocaleString('es-CL', {
            timeZone: 'America/Santiago'
        });
    }

    function claseEstado(estado) {
        if (estado === 'Resuelta') return 'estado-resuelta';
        if (estado === 'En proceso') return 'estado-proceso';
        if (estado === 'Reabierta') return 'estado-reabierta';
        return 'estado-pendiente';
    }

    function claseGravedad(gravedad) {
        if (gravedad === 'Alta') return 'gravedad-alta';
        if (gravedad === 'Baja') return 'gravedad-baja';
        return 'gravedad-media';
    }

    function agregarCelda(fila, texto) {
        const celda = document.createElement('td');
        celda.textContent = texto ?? '—';
        fila.appendChild(celda);
    }

    function dibujar(lista) {
        tabla.replaceChildren();

        if (lista.length === 0) {
            mostrarMensaje('No hay fallas para mostrar.');
            return;
        }

        lista.forEach(falla => {
            const fila = document.createElement('tr');

            const equipo = falla.equipoId;
            const sucursal = equipo?.sucursalId;
            const gravedad = falla.gravedad || 'Media';

            agregarCelda(
                fila,
                sucursal?.nombre || 'Sucursal no disponible'
            );

            agregarCelda(
                fila,
                equipo?.nombre || 'Equipo no disponible'
            );

            agregarCelda(fila, falla.descripcion);

            const celdaGravedad = document.createElement('td');
            const badgeGravedad = document.createElement('span');
            badgeGravedad.className = 'gravedad ' + claseGravedad(gravedad);
            badgeGravedad.textContent = gravedad;
            celdaGravedad.appendChild(badgeGravedad);
            fila.appendChild(celdaGravedad);

            agregarCelda(fila, formatearFecha(falla.fechaFalla));
            agregarCelda(fila, formatearFecha(falla.fechaResolucion));

            const celdaEstado = document.createElement('td');
            const etiqueta = document.createElement('span');

            etiqueta.className = 'estado ' + claseEstado(falla.estado);
            etiqueta.textContent = falla.estado;

            celdaEstado.appendChild(etiqueta);
            fila.appendChild(celdaEstado);
            tabla.appendChild(fila);
        });
    }

    function actualizarResumen() {
        const resueltas = fallas.filter(
            falla => falla.estado === 'Resuelta'
        ).length;

        totalFallas.textContent = fallas.length;
        totalResueltas.textContent = resueltas;
        totalAbiertas.textContent = fallas.length - resueltas;
    }

    function filtrar() {
        const lista = fallas.filter(falla => {
            const nombreSucursal =
                falla.equipoId?.sucursalId?.nombre || '';
            const gravedadFalla = falla.gravedad || 'Media';

            return (
                (!filtroSucursal.value ||
                    nombreSucursal === filtroSucursal.value) &&
                (!filtroEstado.value ||
                    falla.estado === filtroEstado.value) &&
                (!filtroGravedad?.value ||
                    gravedadFalla === filtroGravedad.value)
            );
        });

        dibujar(lista);
    }

    function llenarSucursales() {
        filtroSucursal.innerHTML = '<option value="">Todas</option>';

        const nombres = [
            ...new Set(
                fallas
                    .map(falla => falla.equipoId?.sucursalId?.nombre)
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, 'es'));

        nombres.forEach(nombre => {
            const opcion = document.createElement('option');
            opcion.value = nombre;
            opcion.textContent = nombre;
            filtroSucursal.appendChild(opcion);
        });
    }

    filtroSucursal.addEventListener('change', filtrar);
    filtroEstado.addEventListener('change', filtrar);
    filtroGravedad?.addEventListener('change', filtrar);

    mostrarMensaje('Cargando fallas desde MongoDB...');

    try {
        const respuesta = await fetch(`${API}/fallas`, {
            method: 'GET',
            credentials: 'include'
        });

        if (!respuesta.ok) {
            if (respuesta.status === 401) {
                throw new Error('Debes iniciar sesión mediante la API.');
            }

            if (respuesta.status === 403) {
                throw new Error(
                    'Tu usuario no tiene permiso para ver el historial.'
                );
            }

            throw new Error(
                `Error al cargar las fallas (HTTP ${respuesta.status}).`
            );
        }

        const datos = await respuesta.json();

        if (!Array.isArray(datos)) {
            throw new Error('La API no devolvió una lista de fallas.');
        }

        fallas = datos.sort(
            (a, b) => new Date(b.fechaFalla) - new Date(a.fechaFalla)
        );

        llenarSucursales();
        actualizarResumen();
        filtrar();

    } catch (error) {
        console.error('Error al cargar el historial:', error);
        mostrarMensaje(error.message);
    }
});