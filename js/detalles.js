document.addEventListener('DOMContentLoaded', function() {
    const params = new URLSearchParams(window.location.search);
    const idSucursal = params.get('id');
    const contenedor = document.getElementById('contenedor-detalles');

    const API = ['localhost', '127.0.0.1'].includes(window.location.hostname)
        ? 'http://127.0.0.1:4000/api'
        : '/api';

    if (!idSucursal) {
        contenedor.innerHTML = '<h2>Error: No se seleccionó ninguna sucursal.</h2>';
        return;
    }

    function escaparHTML(valor) {
        return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[caracter]);
    }

    window.imprimirDatosSucursal = async function(id = idSucursal) {
        contenedor.textContent = 'Cargando equipos...';

        try {
            const opciones = {
                credentials: 'include'
            };

            const [respuestaSucursal, respuestaEquipos, respuestaUsuario] =
                await Promise.all([
                    fetch(`${API}/sucursales/${encodeURIComponent(id)}`, opciones),
                    fetch(`${API}/equipos?sucursalId=${encodeURIComponent(id)}`, opciones),
                    fetch(`${API}/me`, opciones)
                ]);

            if (!respuestaSucursal.ok || !respuestaEquipos.ok || !respuestaUsuario.ok) {
                throw new Error('No se pudo obtener la información de la sucursal');
            }

            const [sucursal, equipos, usuarioActivo] = await Promise.all([
                respuestaSucursal.json(),
                respuestaEquipos.json(),
                respuestaUsuario.json()
            ]);

            const fallasActivas = new Map();
            const ultimaFallaResuelta = new Map();

            const puedeVerFallas =
                usuarioActivo.rol === 'soporte' ||
                usuarioActivo.rol === 'administrador' ||
                usuarioActivo.rol === 'administrativo' ||
                usuarioActivo.rol === 'encargado';

            if (puedeVerFallas) {
                const respuestaFallas = await fetch(
                    `${API}/fallas?sucursalId=${encodeURIComponent(id)}`,
                    opciones
                );

                if (!respuestaFallas.ok) {
                    throw new Error('No se pudieron obtener las fallas');
                }

                const fallas = await respuestaFallas.json();

                fallas.forEach(falla => {
                    const equipoId = falla.equipoId?._id ?? falla.equipoId;
                    if (!equipoId) return;
                    const claveEquipo = String(equipoId);

                    if (falla.estado === 'Resuelta') {
                        const actual = ultimaFallaResuelta.get(claveEquipo);
                        const fechaNueva = new Date(falla.fechaResolucion || falla.fechaFalla || 0).getTime();
                        const fechaActual = actual
                            ? new Date(actual.fechaResolucion || actual.fechaFalla || 0).getTime()
                            : -1;

                        if (!actual || fechaNueva >= fechaActual) {
                            ultimaFallaResuelta.set(claveEquipo, falla);
                        }
                        return;
                    }

                    if (!fallasActivas.has(claveEquipo)) {
                        fallasActivas.set(claveEquipo, falla);
                    }
                });
            }

            const total = equipos.length;

            const fallas = equipos.filter(equipo =>
                equipo.estado !== 'Sin fallas'
            ).length;

            let html = `
                <div class="resumen-sucursal">
                    <h2>
                        Sucursal ${escaparHTML(sucursal.nombre)} -
                        <i>${escaparHTML(sucursal.direccion)}</i>
                    </h2>

                    <p>Equipos totales: <b>${total}</b></p>

                    <p>
                        Estado:
                        <b class="${fallas > 0 ? 'texto-rojo' : 'texto-verde'}">
                            ${fallas > 0 ? fallas + ' equipos con falla' : 'Sin fallas'}
                        </b>
                    </p>
                </div>
            `;

            const categorias = [
                { tipo: 'caja', titulo: 'Cajas' },
                { tipo: 'balanza', titulo: 'Balanzas' },
                { tipo: 'impresora', titulo: 'Impresoras' }
            ];

            categorias.forEach(categoria => {
                const equiposCategoria = equipos.filter(equipo =>
                    equipo.tipo === categoria.tipo
                );

                const ordenBalanzas = [
                    'Balanza pan',
                    'Balanza verduras',
                    'Balanza fruta'
                ];

                equiposCategoria.sort((a, b) => {
                    if (categoria.tipo === 'balanza') {
                        const posicionA = ordenBalanzas.indexOf(a.nombre);
                        const posicionB = ordenBalanzas.indexOf(b.nombre);

                        if (posicionA !== -1 && posicionB !== -1) {
                            return posicionA - posicionB;
                        }

                        if (posicionA !== -1) return -1;
                        if (posicionB !== -1) return 1;
                    }

                    return a.nombre.localeCompare(b.nombre, 'es', {
                        numeric: true,
                        sensitivity: 'base'
                    });
                });

                html += `
                    <div class="categoria-equipos">
                        <h3>${categoria.titulo}</h3>
                        <ul class="lista-equipos">
                `;

                equiposCategoria.forEach(equipo => {
                    let botonAccion = '';
                    let descripcionHTML = '';
                    let fechaReporte = '';

                    const tieneFalla = equipo.estado !== 'Sin fallas';
                    const falla = fallasActivas.get(String(equipo._id));
                    const fallaPrevia = ultimaFallaResuelta.get(String(equipo._id));

                    if (tieneFalla && falla) {
                        const gravedadTexto = falla.gravedad || 'Media';
                        descripcionHTML = `
                            <p>
                                Gravedad: <b>${escaparHTML(gravedadTexto)}</b>
                            </p>
                            <p>
                                Descripción de falla:
                                <i>${escaparHTML(falla.descripcion)}</i>
                            </p>
                        `;

                        if (falla.estado === 'Reabierta' && falla.motivoReapertura) {
                            descripcionHTML += `
                                <p>
                                    Motivo reapertura:
                                    <i>${escaparHTML(falla.motivoReapertura)}</i>
                                </p>
                            `;
                        }

                        if (falla.fechaFalla) {
                            fechaReporte = new Date(
                                falla.fechaFalla
                            ).toLocaleString('es-CL');
                        }
                    }

                    if (
                        usuarioActivo.rol === 'encargado' &&
                        equipo.estado === 'Sin fallas'
                    ) {
                        botonAccion += `
                            <button
                                type="button"
                                data-accion="reportar"
                                data-equipo="${escaparHTML(equipo._id)}"
                                class="btn-ver btn-reportar"
                            >
                                Reportar Falla
                            </button>
                        `;

                        if (fallaPrevia) {
                            botonAccion += `
                                <button
                                    type="button"
                                    data-accion="reabrir"
                                    data-falla="${escaparHTML(fallaPrevia._id)}"
                                    class="btn-ver btn-reabrir"
                                    title="Falla anterior: ${escaparHTML(fallaPrevia.descripcion)}"
                                >
                                    Reabrir última falla
                                </button>
                            `;
                        }
                    } else if (
                        usuarioActivo.rol === 'soporte' &&
                        tieneFalla
                    ) {
                        botonAccion = `
                            <button
                                type="button"
                                data-accion="reparar"
                                data-equipo="${escaparHTML(equipo._id)}"
                                class="btn-ver"
                            >
                                Marcar Reparado
                            </button>
                        `;
                    }

                    html += `
                        <li>
                            <p>${escaparHTML(equipo.nombre)}</p>

                            <p>
                                Estado:
                                <b class="${tieneFalla ? 'texto-rojo' : 'texto-verde'}">
                                    ${escaparHTML(equipo.estado)}
                                </b>
                            </p>

                            ${descripcionHTML}
                            ${botonAccion}

                            <p>
                                <small class="fecha-reporte">
                                    ${escaparHTML(fechaReporte)}
                                </small>
                            </p>
                        </li>
                    `;
                });

                html += `</ul></div>`;
            });

            contenedor.innerHTML = html;

            contenedor.querySelectorAll('[data-accion="reportar"]')
                .forEach(boton => {
                    boton.addEventListener('click', function() {
                        window.reportarFalla(boton.dataset.equipo);
                    });
                });

            contenedor.querySelectorAll('[data-accion="reabrir"]')
                .forEach(boton => {
                    boton.addEventListener('click', function() {
                        if (typeof window.reabrirFalla === 'function') {
                            window.reabrirFalla(boton.dataset.falla);
                        }
                    });
                });

            contenedor.querySelectorAll('[data-accion="reparar"]')
                .forEach(boton => {
                    boton.addEventListener('click', function() {
                        window.repararEquipo(boton.dataset.equipo);
                    });
                });

        } catch (error) {
            console.error('Error al cargar la sucursal:', error);
            contenedor.textContent = 'No se pudieron cargar los equipos de la sucursal.';
        }
    };

    window.imprimirDatosSucursal(idSucursal);
});