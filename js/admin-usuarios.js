
document.addEventListener('DOMContentLoaded', async function() {

    const API = ['localhost', '127.0.0.1']
        .includes(window.location.hostname)
        ? 'http://127.0.0.1:4000/api'
        : '/api';

    const panel = document.getElementById('panel-usuarios');
    const errorAcceso = document.getElementById('error-acceso-usuarios');

    const tabla = document.getElementById('tabla-usuarios');
    const mensaje = document.getElementById('mensaje-usuarios');

    const formulario = document.getElementById('formulario-usuario');
    const titulo = document.getElementById('titulo-formulario-usuario');

    const idInput = document.getElementById('usuario-id');
    const nombreInput = document.getElementById('usuario-nombre');
    const correoInput = document.getElementById('usuario-correo');
    const rolInput = document.getElementById('usuario-rol');
    const sucursalInput = document.getElementById('usuario-sucursal');
    const passwordInput = document.getElementById('usuario-password');

    const campoSucursal = document.getElementById('campo-sucursal-usuario');
    const indicacionPassword = document.getElementById('indicacion-password');
    const botonGuardar = document.getElementById('guardar-usuario');

    let usuarios = [];
    let usuarioActual = null;

    const nombresRoles = {
        administrador: 'Administrador',
        administrativo: 'Administrador',
        soporte: 'Soporte',
        encargado: 'Encargado'
    };

    // Comunicacion con el backend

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

    // Mensajes

    function mostrarMensaje(texto, esError = false) {
        mensaje.textContent = texto;

        mensaje.className = texto
            ? `usuarios-mensaje ${
                esError ? 'usuarios-error' : 'usuarios-exito'
            }`
            : '';
    }

    // Celdas de la tabla

    function agregarCelda(fila, texto, clase = '') {
        const celda = document.createElement('td');

        celda.textContent = texto ?? '';

        if (clase) {
            celda.className = clase;
        }

        fila.appendChild(celda);
        return celda;
    }

    function mensajeTabla(texto) {
        tabla.replaceChildren();

        const fila = document.createElement('tr');
        const celda = agregarCelda(fila, texto);

        celda.colSpan = 6;
        tabla.appendChild(fila);
    }

    // Dibujar usuarios

    function mostrarUsuarios() {
        tabla.replaceChildren();

        if (usuarios.length === 0) {
            mensajeTabla('No hay usuarios registrados.');
            return;
        }

        usuarios.forEach(usuario => {
            const fila = document.createElement('tr');

            agregarCelda(fila, usuario.nombre);
            agregarCelda(fila, usuario.correo);

            agregarCelda(
                fila,
                nombresRoles[usuario.rol] || usuario.rol
            );

            agregarCelda(
                fila,
                usuario.sucursalId?.nombre || 'No corresponde'
            );

            const activo = usuario.activo !== false;

            agregarCelda(
                fila,
                activo ? 'Activo' : 'Inactivo',
                activo
                    ? 'usuarios-estado-activo'
                    : 'usuarios-estado-inactivo'
            );

            const celdaAcciones = document.createElement('td');
            const contenedorAcciones = document.createElement('div');

            contenedorAcciones.className = 'usuarios-acciones-tabla';

            const botonEditar = document.createElement('button');

            botonEditar.type = 'button';
            botonEditar.textContent = 'Editar';
            botonEditar.className = 'usuarios-boton';
            botonEditar.dataset.accion = 'editar';
            botonEditar.dataset.id = usuario._id;

            contenedorAcciones.appendChild(botonEditar);

            if (usuario._id !== usuarioActual.id) {
                const botonEstado = document.createElement('button');

                botonEstado.type = 'button';

                botonEstado.textContent = activo
                    ? 'Desactivar'
                    : 'Reactivar';

                botonEstado.className = activo
                    ? 'usuarios-boton usuarios-desactivar'
                    : 'usuarios-boton';

                botonEstado.dataset.accion = activo
                    ? 'desactivar'
                    : 'reactivar';

                botonEstado.dataset.id = usuario._id;

                contenedorAcciones.appendChild(botonEstado);
            }

            celdaAcciones.appendChild(contenedorAcciones);
            fila.appendChild(celdaAcciones);
            tabla.appendChild(fila);
        });
    }

    // Cargar usuarios

    async function cargarUsuarios() {
        mensajeTabla('Cargando usuarios...');

        usuarios = await solicitar('/usuarios');

        mostrarUsuarios();
    }

    // Mostrar campo de sucursal solo para encargados

    function actualizarCampoSucursal() {
        const esEncargado = rolInput.value === 'encargado';

        campoSucursal.hidden = !esEncargado;
        sucursalInput.required = esEncargado;
        sucursalInput.disabled = !esEncargado;
    }

    // Cerrar formulario

    function cerrarFormulario() {
        formulario.reset();
        formulario.hidden = true;
        idInput.value = '';
        titulo.textContent = 'Agregar usuario';
        botonGuardar.textContent = 'Guardar usuario';
    }

    // Crear usuario

    function nuevoUsuario() {
        formulario.reset();
        idInput.value = '';

        rolInput.value = 'soporte';
        passwordInput.value = '';
        passwordInput.required = true;

        indicacionPassword.textContent =
            'Obligatoria para usuarios nuevos.';

        titulo.textContent = 'Agregar usuario';
        botonGuardar.textContent = 'Guardar usuario';

        actualizarCampoSucursal();

        formulario.hidden = false;
        mostrarMensaje('');

        nombreInput.focus();
    }

    // Editar usuario

    function editarUsuario(id) {
        const usuario = usuarios.find(u => u._id === id);

        if (!usuario) {
            mostrarMensaje('Usuario no encontrado.', true);
            return;
        }

        idInput.value = usuario._id;
        nombreInput.value = usuario.nombre;
        correoInput.value = usuario.correo;

        rolInput.value = usuario.rol === 'administrativo'
            ? 'administrador'
            : usuario.rol;

        actualizarCampoSucursal();

        const sucursalId = usuario.sucursalId?._id ||
            usuario.sucursalId || '';

        sucursalInput.value = String(sucursalId);

        passwordInput.value = '';
        passwordInput.required = false;

        indicacionPassword.textContent =
            'Opcional. Déjala vacía para mantener la contraseña actual.';

        titulo.textContent = 'Editar usuario';
        botonGuardar.textContent = 'Guardar cambios';

        formulario.hidden = false;
        mostrarMensaje('');

        formulario.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }

    // Validar contraseña

    function passwordValida(password) {
        return (
            password.length >= 8 &&
            password.length <= 128 &&
            /[a-z]/.test(password) &&
            /[A-Z]/.test(password) &&
            /\d/.test(password) &&
            !/\s/.test(password)
        );
    }

    // Crear o modificar usuario

    formulario.addEventListener('submit', async function(event) {
        event.preventDefault();

        const id = idInput.value;
        const esEdicion = Boolean(id);

        const password = passwordInput.value;

        if (!esEdicion && !password) {
            mostrarMensaje(
                'Debes ingresar una contraseña.',
                true
            );
            return;
        }

        if (password && !passwordValida(password)) {
            mostrarMensaje(
                'La contraseña debe tener al menos 8 caracteres, ' +
                'una mayúscula, una minúscula y un número, sin espacios.',
                true
            );
            return;
        }

        if (
            rolInput.value === 'encargado' &&
            !sucursalInput.value
        ) {
            mostrarMensaje(
                'Debes asignar una sucursal al encargado.',
                true
            );
            return;
        }

        const datos = {
            nombre: nombreInput.value.trim(),
            correo: correoInput.value.trim().toLowerCase(),
            rol: rolInput.value,
            sucursalId: rolInput.value === 'encargado'
                ? sucursalInput.value
                : null
        };

        // si se esta en edición, no modificar la contraseña si está vacía
        if (password) {
            datos.password = password;
        }

        const ruta = esEdicion
            ? `/usuarios/${encodeURIComponent(id)}`
            : '/usuarios';

        botonGuardar.disabled = true;

        try {
            await solicitar(ruta, {
                method: esEdicion ? 'PATCH' : 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(datos)
            });

            cerrarFormulario();
            await cargarUsuarios();

            mostrarMensaje(
                esEdicion
                    ? 'Usuario actualizado correctamente.'
                    : 'Usuario creado correctamente.'
            );

        } catch (error) {
            console.error(error);
            mostrarMensaje(error.message, true);

        } finally {
            botonGuardar.disabled = false;
        }
    });

    // Desactivar o reactivar usuarios

    async function cambiarEstado(id, activar, boton) {
        const usuario = usuarios.find(u => u._id === id);

        if (!usuario) {
            mostrarMensaje('Usuario no encontrado.', true);
            return;
        }

        if (usuario._id === usuarioActual.id) {
            mostrarMensaje(
                'No puedes desactivar tu propia cuenta.',
                true
            );
            return;
        }

        const accion = activar ? 'reactivar' : 'desactivar';

        if (!confirm(
            `¿Estás seguro de ${accion} a "${usuario.nombre}"?`
        )) {
            return;
        }

        boton.disabled = true;

        try {
            if (activar) {
                await solicitar(
                    `/usuarios/${encodeURIComponent(id)}`,
                    {
                        method: 'PATCH',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ activo: true })
                    }
                );
            } else {
                await solicitar(
                    `/usuarios/${encodeURIComponent(id)}`,
                    { method: 'DELETE' }
                );
            }

            await cargarUsuarios();

            mostrarMensaje(
                activar
                    ? 'Usuario reactivado correctamente.'
                    : 'Usuario desactivado correctamente.'
            );

        } catch (error) {
            console.error(error);
            mostrarMensaje(error.message, true);

        } finally {
            boton.disabled = false;
        }
    }

    // Botones de la tabla

    tabla.addEventListener('click', function(event) {
        const boton = event.target.closest('button[data-accion]');

        if (!boton) {
            return;
        }

        const accion = boton.dataset.accion;
        const id = boton.dataset.id;

        if (accion === 'editar') {
            editarUsuario(id);
        }

        if (accion === 'desactivar') {
            cambiarEstado(id, false, boton);
        }

        if (accion === 'reactivar') {
            cambiarEstado(id, true, boton);
        }
    });

    // Otros botones

    document.getElementById('agregar-usuario')
        .addEventListener('click', nuevoUsuario);

    document.getElementById('cancelar-usuario')
        .addEventListener('click', cerrarFormulario);

    rolInput.addEventListener('change', actualizarCampoSucursal);

    // Inicialización

    try {
        usuarioActual = await solicitar('/me');

        if (usuarioActual.rol !== 'administrador') {
            errorAcceso.textContent =
                'Acceso denegado. Solo el administrador puede gestionar usuarios.';

            errorAcceso.hidden = false;
            return;
        }

        const sucursales = await solicitar('/sucursales');

        sucursales.sort((a, b) =>
            a.nombre.localeCompare(b.nombre, 'es')
        );

        sucursales.forEach(sucursal => {
            const opcion = document.createElement('option');

            opcion.value = sucursal._id;
            opcion.textContent = sucursal.nombre;

            sucursalInput.appendChild(opcion);
        });

        panel.hidden = false;

        await cargarUsuarios();

    } catch (error) {
        console.error('Error de administración:', error);

        if (panel.hidden) {
            errorAcceso.textContent =
                'No se pudo abrir la administración: ' +
                error.message;

            errorAcceso.hidden = false;

        } else {
            mostrarMensaje(error.message, true);
        }
    }
});
