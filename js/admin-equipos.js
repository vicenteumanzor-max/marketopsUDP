
document.addEventListener('DOMContentLoaded', async function() {

    const API = ['localhost', '127.0.0.1']
        .includes(window.location.hostname)
        ? 'http://127.0.0.1:4000/api'
        : '/api';

    const filtroSucursal =
        document.getElementById('filtro-sucursal-admin');

    const tabla =
        document.getElementById('tabla-equipos-admin');

    const mensaje =
        document.getElementById('admin-mensaje');

    const formulario =
        document.getElementById('formulario-equipo');

    const tituloFormulario =
        document.getElementById('titulo-formulario');

    const idEquipo =
        document.getElementById('equipo-id');

    const nombreEquipo =
        document.getElementById('equipo-nombre');

    const tipoEquipo =
        document.getElementById('equipo-tipo');

    const sucursalEquipo =
        document.getElementById('equipo-sucursal');

    const botonGuardar =
        document.getElementById('guardar-equipo');

    let equipos = [];

    const tipos = {
        caja: 'Caja',
        balanza: 'Balanza',
        impresora: 'Impresora'
    };

    const ordenSucursales = [
        'Maipú',
        'Estación Central',
        'Pudahuel',
        'Santiago Centro',
        'Providencia',
        'Melipilla',
        'Rancagua',
        'Viña del mar',
        'Las Condes',
        'La Florida',
        'Talca',
        'Quilicura'
    ];

    // Solicitudes a la API

    async function solicitar(ruta, opciones = {}) {
        const respuesta = await fetch(API + ruta, {
            credentials: 'include',
            ...opciones
        });

        let datos = null;

        if (respuesta.status !== 204) {
            datos = await respuesta.json().catch(() => null);
        }

        if (!respuesta.ok) {
            throw new Error(
                datos?.error ||
                `Error del servidor (HTTP ${respuesta.status})`
            );
        }

        return datos;
    }

    // Mensajes para el usuario

    function mostrarMensaje(texto, esError = false) {
        mensaje.textContent = texto;

        mensaje.className = texto
            ? `admin-mensaje ${esError ? 'admin-error' : 'admin-exito'}`
            : '';
    }

    // Mostrar un mensaje dentro de la tabla

    function mensajeTabla(texto) {
        tabla.replaceChildren();

        const fila = document.createElement('tr');
        const celda = document.createElement('td');

        celda.colSpan = 4;
        celda.textContent = texto;

        fila.appendChild(celda);
        tabla.appendChild(fila);
    }

    // Agregar una celda de texto

    function agregarCelda(fila, texto, clase = '') {
        const celda = document.createElement('td');

        celda.textContent = texto ?? '';

        if (clase) {
            celda.className = clase;
        }

        fila.appendChild(celda);

        return celda;
    }

    // Dibujar los equipos

    function mostrarEquipos() {
        tabla.replaceChildren();

        if (equipos.length === 0) {
            mensajeTabla('No hay equipos registrados en esta sucursal.');
            return;
        }

        equipos.forEach(equipo => {
            const fila = document.createElement('tr');

            agregarCelda(fila, equipo.nombre);

            agregarCelda(
                fila,
                tipos[equipo.tipo] || equipo.tipo
            );

            agregarCelda(
                fila,
                equipo.estado,
                equipo.estado === 'Sin fallas'
                    ? 'texto-verde'
                    : 'texto-rojo'
            );

            const celdaAcciones =
                document.createElement('td');

            celdaAcciones.className = 'admin-acciones-tabla';

            const botonEditar =
                document.createElement('button');

            botonEditar.type = 'button';
            botonEditar.textContent = 'Editar';
            botonEditar.className = 'admin-boton';
            botonEditar.dataset.accion = 'editar';
            botonEditar.dataset.id = equipo._id;

            const botonEliminar =
                document.createElement('button');

            botonEliminar.type = 'button';
            botonEliminar.textContent = 'Eliminar';
            botonEliminar.className =
                'admin-boton admin-boton-eliminar';

            botonEliminar.dataset.accion = 'eliminar';
            botonEliminar.dataset.id = equipo._id;

            celdaAcciones.appendChild(botonEditar);
            celdaAcciones.appendChild(botonEliminar);

            fila.appendChild(celdaAcciones);
            tabla.appendChild(fila);
        });
    }

    // Consultar equipos de la sucursal seleccionada

    async function cargarEquipos() {
        const sucursalId = filtroSucursal.value;

        if (!sucursalId) {
            equipos = [];
            mensajeTabla('Selecciona una sucursal.');
            return;
        }

        mensajeTabla('Cargando equipos...');

        try {
            const datos = await solicitar(
                `/equipos?sucursalId=${encodeURIComponent(sucursalId)}`
            );

            // Evitar mostrar resultados de una selección anterior
            if (sucursalId !== filtroSucursal.value) {
                return;
            }

            equipos = datos.sort((a, b) =>
                a.nombre.localeCompare(b.nombre, 'es', {
                    numeric: true,
                    sensitivity: 'base'
                })
            );

            mostrarEquipos();

        } catch (error) {
            console.error(error);
            mensajeTabla('No se pudieron cargar los equipos.');
            mostrarMensaje(error.message, true);
        }
    }

    // Cerrar formulario

    function cerrarFormulario() {
        formulario.reset();
        formulario.hidden = true;
        idEquipo.value = '';
        tituloFormulario.textContent = 'Agregar equipo';
        botonGuardar.textContent = 'Guardar equipo';
    }

    // Abrir formulario para crear un equipo

    function agregarEquipo() {
        formulario.reset();

        idEquipo.value = '';

        sucursalEquipo.value = filtroSucursal.value;

        tituloFormulario.textContent = 'Agregar equipo';
        botonGuardar.textContent = 'Guardar equipo';

        formulario.hidden = false;

        mostrarMensaje('');

        nombreEquipo.focus();
    }

    // Abrir formulario para editar un equipo

    function editarEquipo(id) {
        const equipo = equipos.find(e => e._id === id);

        if (!equipo) {
            mostrarMensaje('Equipo no encontrado.', true);
            return;
        }

        idEquipo.value = equipo._id;
        nombreEquipo.value = equipo.nombre;
        tipoEquipo.value = equipo.tipo;
        sucursalEquipo.value = String(equipo.sucursalId);

        tituloFormulario.textContent = 'Editar equipo';
        botonGuardar.textContent = 'Guardar cambios';

        formulario.hidden = false;

        mostrarMensaje('');

        formulario.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }

    // Crear o actualizar equipo

    formulario.addEventListener('submit', async function(event) {
        event.preventDefault();

        const nombre = nombreEquipo.value.trim();

        if (!nombre) {
            mostrarMensaje(
                'Debes ingresar el nombre del equipo.',
                true
            );
            return;
        }

        const datosEquipo = {
            nombre: nombre,
            tipo: tipoEquipo.value,
            sucursalId: sucursalEquipo.value
        };

        const id = idEquipo.value;
        const esEdicion = Boolean(id);

        const ruta = esEdicion
            ? `/equipos/${encodeURIComponent(id)}/datos`
            : '/equipos';

        botonGuardar.disabled = true;

        try {
            await solicitar(ruta, {
                method: esEdicion ? 'PATCH' : 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(datosEquipo)
            });

            cerrarFormulario();

            await cargarEquipos();

            mostrarMensaje(
                esEdicion
                    ? 'Equipo actualizado correctamente.'
                    : 'Equipo agregado correctamente.'
            );

        } catch (error) {
            console.error(error);
            mostrarMensaje(error.message, true);

        } finally {
            botonGuardar.disabled = false;
        }
    });

    // Eliminar equipo

    async function eliminarEquipo(id, boton) {
        const equipo = equipos.find(e => e._id === id);

        if (!equipo) {
            mostrarMensaje('Equipo no encontrado.', true);
            return;
        }

        const confirmado = confirm(
            `¿Estás seguro de eliminar "${equipo.nombre}"?\n\n` +
            'Esta operación no se puede deshacer.'
        );

        if (!confirmado) {
            return;
        }

        boton.disabled = true;

        try {
            await solicitar(
                `/equipos/${encodeURIComponent(id)}`,
                { method: 'DELETE' }
            );

            await cargarEquipos();

            mostrarMensaje('Equipo eliminado correctamente.');

        } catch (error) {
            console.error(error);

            mostrarMensaje(error.message, true);

        } finally {
            boton.disabled = false;
        }
    }

    // Botones de editar y eliminar

    tabla.addEventListener('click', function(event) {
        const boton = event.target.closest(
            'button[data-accion]'
        );

        if (!boton) {
            return;
        }

        const accion = boton.dataset.accion;
        const id = boton.dataset.id;

        if (accion === 'editar') {
            editarEquipo(id);
        }

        if (accion === 'eliminar') {
            eliminarEquipo(id, boton);
        }
    });

    // Botón para mostrar formulario

    document.getElementById('mostrar-formulario')
        .addEventListener('click', agregarEquipo);

    // Botón cancelar

    document.getElementById('cancelar-formulario')
        .addEventListener('click', cerrarFormulario);

    // Cambio de sucursal

    filtroSucursal.addEventListener('change', function() {
        cerrarFormulario();
        mostrarMensaje('');
        cargarEquipos();
    });

    // Inicialización

    try {
        // Comprobar que el usuario sea administrador
        const usuario = await solicitar('/me');

        if (usuario.rol !== 'administrador') {
            mostrarMensaje(
                'No tienes permisos para administrar equipos.',
                true
            );

            return;
        }

        // Obtener sucursales
        const sucursales = await solicitar('/sucursales');

        // Mantener el orden original
        sucursales.sort((a, b) => {
            const aIndex = ordenSucursales.findIndex(
                nombre => nombre.toLowerCase() ===
                    a.nombre.toLowerCase()
            );

            const bIndex = ordenSucursales.findIndex(
                nombre => nombre.toLowerCase() ===
                    b.nombre.toLowerCase()
            );

            return (
                (aIndex === -1 ? ordenSucursales.length : aIndex) -
                (bIndex === -1 ? ordenSucursales.length : bIndex)
            );
        });

        // Llenar los dos selectores
        sucursales.forEach(sucursal => {
            const opcionFiltro =
                document.createElement('option');

            opcionFiltro.value = sucursal._id;
            opcionFiltro.textContent = sucursal.nombre;

            filtroSucursal.appendChild(opcionFiltro);

            const opcionFormulario =
                document.createElement('option');

            opcionFormulario.value = sucursal._id;
            opcionFormulario.textContent = sucursal.nombre;

            sucursalEquipo.appendChild(opcionFormulario);
        });

        await cargarEquipos();

    } catch (error) {
        console.error('Error al iniciar administración:', error);

        mostrarMensaje(
            'No se pudo cargar la administración: ' + error.message,
            true
        );
    }
});
