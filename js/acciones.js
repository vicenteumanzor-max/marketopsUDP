const API_ACCIONES = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://127.0.0.1:4000/api'
    : '/api';

const GRAVEDADES_PERMITIDAS = ['Baja', 'Media', 'Alta'];

function mostrarAvisoFalla(mensaje, esError = false) {
    let toast = document.getElementById('aviso-falla-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'aviso-falla-toast';
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
    }

    toast.className = esError
        ? 'aviso-falla-toast aviso-falla-toast--error'
        : 'aviso-falla-toast';
    toast.textContent = mensaje;
    toast.hidden = false;

    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.hidden = true;
    }, 3500);
}

function obtenerModalFalla() {
    let backdrop = document.getElementById('modal-accion-falla');
    if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'modal-accion-falla';
        backdrop.className = 'modal-falla-backdrop';
        backdrop.hidden = true;
        backdrop.innerHTML = `
            <div class="modal-falla-caja" role="dialog" aria-modal="true" aria-labelledby="titulo-modal-accion">
                <h3 id="titulo-modal-accion" class="modal-falla-titulo"></h3>
                <p id="texto-modal-accion" class="modal-falla-texto" hidden></p>
                <form id="form-modal-accion" novalidate>
                    <div id="grupo-texto-accion" class="modal-falla-campo" hidden>
                        <label id="label-texto-accion" for="input-texto-accion"></label>
                        <textarea id="input-texto-accion" maxlength="1000"></textarea>
                    </div>
                    <div id="grupo-gravedad-accion" class="modal-falla-campo" hidden>
                        <div class="modal-falla-label-fila">
                            <label for="select-gravedad-accion">Gravedad</label>
                            <button
                                type="button"
                                id="toggle-guia-gravedad"
                                class="modal-falla-ayuda-btn"
                                aria-expanded="false"
                                aria-controls="guia-gravedad-accion"
                                title="Ver criterios de gravedad"
                            >
                                ? Guía
                            </button>
                        </div>
                        <select id="select-gravedad-accion">
                            <option value="Baja">Baja</option>
                            <option value="Media" selected>Media</option>
                            <option value="Alta">Alta</option>
                        </select>
                        <div id="guia-gravedad-accion" class="modal-falla-guia" hidden>
                            <p class="modal-falla-guia-titulo">Guía rápida de gravedad:</p>
                            <ul class="modal-falla-guia-lista">
                                <li><b>Alta:</b> equipo detenido o bloquea caja/balanza clave.</li>
                                <li><b>Media:</b> falla parcial, intermitente o con respaldo cercano.</li>
                                <li><b>Baja:</b> detalle menor que no impide operar con normalidad.</li>
                            </ul>
                        </div>
                    </div>
                    <p id="error-modal-accion" class="modal-falla-error" role="alert"></p>
                    <div class="modal-falla-acciones">
                        <button type="button" id="cancelar-modal-accion" class="modal-falla-btn modal-falla-btn-cancelar">
                            Cancelar
                        </button>
                        <button type="submit" id="confirmar-modal-accion" class="modal-falla-btn modal-falla-btn-enviar">
                            Confirmar
                        </button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(backdrop);

        const btnToggleGuia = backdrop.querySelector('#toggle-guia-gravedad');
        const guiaEl = backdrop.querySelector('#guia-gravedad-accion');
        btnToggleGuia.addEventListener('click', () => {
            const seAbre = guiaEl.hidden;
            guiaEl.hidden = !seAbre;
            btnToggleGuia.setAttribute('aria-expanded', String(seAbre));
        });
    }
    return backdrop;
}

function abrirModalAccion({
    titulo,
    texto = '',
    mostrarTexto = false,
    labelTexto = '',
    placeholderTexto = '',
    textoRequerido = false,
    mostrarGravedad = false,
    textoConfirmar = 'Confirmar'
}) {
    const backdrop = obtenerModalFalla();
    const form = backdrop.querySelector('#form-modal-accion');
    const tituloEl = backdrop.querySelector('#titulo-modal-accion');
    const textoEl = backdrop.querySelector('#texto-modal-accion');
    const grupoTexto = backdrop.querySelector('#grupo-texto-accion');
    const labelEl = backdrop.querySelector('#label-texto-accion');
    const textarea = backdrop.querySelector('#input-texto-accion');
    const grupoGravedad = backdrop.querySelector('#grupo-gravedad-accion');
    const btnToggleGuia = backdrop.querySelector('#toggle-guia-gravedad');
    const guiaGravedad = backdrop.querySelector('#guia-gravedad-accion');
    const selectGravedad = backdrop.querySelector('#select-gravedad-accion');
    const errorEl = backdrop.querySelector('#error-modal-accion');
    const btnCancelar = backdrop.querySelector('#cancelar-modal-accion');
    const btnConfirmar = backdrop.querySelector('#confirmar-modal-accion');

    tituloEl.textContent = titulo;
    textoEl.textContent = texto;
    textoEl.hidden = !texto;

    grupoTexto.hidden = !mostrarTexto;
    labelEl.textContent = labelTexto;
    textarea.value = '';
    textarea.placeholder = placeholderTexto;

    grupoGravedad.hidden = !mostrarGravedad;
    guiaGravedad.hidden = true;
    btnToggleGuia.setAttribute('aria-expanded', 'false');
    selectGravedad.value = 'Media';

    btnConfirmar.textContent = textoConfirmar;
    errorEl.textContent = '';
    backdrop.hidden = false;

    setTimeout(() => {
        if (mostrarTexto) {
            textarea.focus();
        } else {
            btnConfirmar.focus();
        }
    }, 0);

    return new Promise((resolve) => {
        function limpiarYResolver(resultado) {
            backdrop.hidden = true;
            form.removeEventListener('submit', onSubmit);
            btnCancelar.removeEventListener('click', onCancelar);
            backdrop.removeEventListener('click', onBackdropClick);
            document.removeEventListener('keydown', onKeyDown);
            resolve(resultado);
        }

        function onSubmit(event) {
            event.preventDefault();
            const valorTexto = textarea.value.trim();
            const gravedad = selectGravedad.value;

            if (mostrarTexto && textoRequerido && !valorTexto) {
                errorEl.textContent = 'Debes ingresar una descripción de la falla.';
                textarea.focus();
                return;
            }

            if (mostrarGravedad && !GRAVEDADES_PERMITIDAS.includes(gravedad)) {
                errorEl.textContent = 'Selecciona una gravedad válida.';
                selectGravedad.focus();
                return;
            }

            limpiarYResolver({
                texto: valorTexto,
                gravedad
            });
        }

        function onCancelar() {
            limpiarYResolver(null);
        }

        function onBackdropClick(event) {
            if (event.target === backdrop) {
                limpiarYResolver(null);
            }
        }

        function onKeyDown(event) {
            if (event.key === 'Escape') {
                limpiarYResolver(null);
            }
        }

        form.addEventListener('submit', onSubmit);
        btnCancelar.addEventListener('click', onCancelar);
        backdrop.addEventListener('click', onBackdropClick);
        document.addEventListener('keydown', onKeyDown);
    });
}

window.reportarFalla = async function(idEquipo) {
    const resultado = await abrirModalAccion({
        titulo: 'Reportar falla',
        mostrarTexto: true,
        labelTexto: 'Descripción del problema',
        placeholderTexto: 'Describe qué ocurre con el equipo...',
        textoRequerido: true,
        mostrarGravedad: true,
        textoConfirmar: 'Reportar falla'
    });

    if (!resultado) {
        return;
    }

    try {
        const respuesta = await fetch(`${API_ACCIONES}/fallas`, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                equipoId: idEquipo,
                descripcion: resultado.texto,
                gravedad: resultado.gravedad
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || 'No se pudo registrar la falla');
        }

        mostrarAvisoFalla('Falla reportada correctamente.');
        await window.imprimirDatosSucursal();
    } catch (error) {
        console.error('Error al reportar la falla:', error);
        mostrarAvisoFalla(error.message, true);
    }
};

window.repararEquipo = async function(idEquipo) {
    const resultado = await abrirModalAccion({
        titulo: 'Marcar equipo como reparado',
        texto: '¿Confirma que este equipo ha sido reparado y está funcionando correctamente?',
        textoConfirmar: 'Marcar reparado'
    });

    if (!resultado) {
        return;
    }

    try {
        const respuesta = await fetch(
            `${API_ACCIONES}/equipos/${encodeURIComponent(idEquipo)}/estado`,
            {
                method: 'PATCH',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    estado: 'Sin fallas'
                })
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || 'No se pudo reparar el equipo');
        }

        mostrarAvisoFalla('Equipo marcado como reparado correctamente.');
        await window.imprimirDatosSucursal();
    } catch (error) {
        console.error('Error al reparar el equipo:', error);
        mostrarAvisoFalla(error.message, true);
    }
};

window.reabrirFalla = async function(idFalla) {
    const resultado = await abrirModalAccion({
        titulo: 'Reabrir última falla',
        texto: '¿Confirma que desea reabrir esta falla anterior para que soporte la vuelva a atender?',
        mostrarTexto: true,
        labelTexto: 'Motivo de reapertura (opcional)',
        placeholderTexto: 'Si lo dejas vacío, se usará un motivo por defecto...',
        textoRequerido: false,
        textoConfirmar: 'Reabrir falla'
    });

    if (!resultado) {
        return;
    }

    try {
        const cuerpo = {};
        if (resultado.texto) {
            cuerpo.motivo = resultado.texto;
        }

        const respuesta = await fetch(
            `${API_ACCIONES}/fallas/${encodeURIComponent(idFalla)}/reabrir`,
            {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(cuerpo)
            }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || 'No se pudo reabrir la falla');
        }

        mostrarAvisoFalla('Falla reabierta correctamente. El equipo quedó marcado con fallas.');
        await window.imprimirDatosSucursal();
    } catch (error) {
        console.error('Error al reabrir la falla:', error);
        mostrarAvisoFalla(error.message, true);
    }
};