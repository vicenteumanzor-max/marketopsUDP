document.addEventListener('DOMContentLoaded', function() {
    const contenedor = document.querySelector('.lista-sucursales');
    const todas = document.getElementById('filtrar-todas');
    const conFallas = document.getElementById('solo-fallas');
    const inputBuscar = document.getElementById('buscar');
    const selectOrden = document.getElementById('orden');

    const API = ['localhost', '127.0.0.1'].includes(window.location.hostname)
        ? 'http://127.0.0.1:4000/api'
        : '/api';

    const ordenBase = [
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

    const pesoGravedad = {
        Alta: 3,
        Media: 2,
        Baja: 1
    };

    let sucursalesBase = [];
    let soloConFallas = false;

    function escaparHTML(valor) {
        return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[caracter]);
    }

    function obtenerPesoGravedad(sucursal) {
        if (Number(sucursal.equiposFallando || 0) <= 0) return 0;
        return pesoGravedad[sucursal.gravedadMaxima] || 2;
    }

    function print(datosSucursales) {
        contenedor.innerHTML = '';

        if (datosSucursales.length === 0) {
            contenedor.innerHTML = '<li><p>No hay sucursales que coincidan con el filtro.</p></li>';
            return;
        }

        datosSucursales.forEach((sucursal) => {
            const li = document.createElement('li');

            const total = Number(sucursal.totalEquipos || 0);
            const fallas = Number(sucursal.equiposFallando || 0);
            const numeroSucursal = sucursal._numeroOriginal;

            const claseColor = fallas > 0 ? 'texto-rojo' : 'texto-verde';
            const textoEstado = fallas > 0
                ? `${fallas} equipos con falla`
                : 'Sin fallas';

            const gravedadHTML = fallas > 0
                ? `<p>Gravedad máxima: <b>${escaparHTML(sucursal.gravedadMaxima || 'Media')}</b></p>`
                : '';

            li.innerHTML = `
                Sucursal ${numeroSucursal} - ${escaparHTML(sucursal.nombre)}:
                <p>Equipos totales: <b>${total}</b></p>
                <p>Estado: <b class="${claseColor}">${escaparHTML(textoEstado)}</b></p>
                ${gravedadHTML}
                <a href="detalles.html?id=${encodeURIComponent(sucursal._id)}" class="btn-ver">Ver equipos</a>
            `;

            contenedor.appendChild(li);
        });
    }

    function aplicarFiltrosYOrden() {
        const termino = (inputBuscar?.value || '').trim().toLowerCase();
        const criterio = selectOrden?.value || 'numero';

        let lista = sucursalesBase.filter(sucursal => {
            const fallas = Number(sucursal.equiposFallando || 0);
            if (soloConFallas && fallas <= 0) {
                return false;
            }
            if (termino) {
                const nombre = String(sucursal.nombre || '').toLowerCase();
                const direccion = String(sucursal.direccion || '').toLowerCase();
                return nombre.includes(termino) || direccion.includes(termino);
            }
            return true;
        });

        lista.sort((a, b) => {
            switch (criterio) {
                case 'gravedad-desc':
                    return (obtenerPesoGravedad(b) - obtenerPesoGravedad(a)) ||
                        (Number(b.equiposFallando || 0) - Number(a.equiposFallando || 0)) ||
                        (a._numeroOriginal - b._numeroOriginal);
                case 'gravedad-asc':
                    return (obtenerPesoGravedad(a) - obtenerPesoGravedad(b)) ||
                        (Number(a.equiposFallando || 0) - Number(b.equiposFallando || 0)) ||
                        (a._numeroOriginal - b._numeroOriginal);
                case 'az':
                    return String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', {
                        sensitivity: 'base'
                    });
                case 'za':
                    return String(b.nombre || '').localeCompare(String(a.nombre || ''), 'es', {
                        sensitivity: 'base'
                    });
                case 'equipos':
                    return Number(b.totalEquipos || 0) - Number(a.totalEquipos || 0) ||
                        (a._numeroOriginal - b._numeroOriginal);
                case 'fallas':
                    return Number(b.equiposFallando || 0) - Number(a.equiposFallando || 0) ||
                        (a._numeroOriginal - b._numeroOriginal);
                case 'numero':
                default:
                    return a._numeroOriginal - b._numeroOriginal;
            }
        });

        print(lista);
    }

    fetch(`${API}/sucursales`, {
        credentials: 'include'
    })
    .then(respuesta => {
        if (!respuesta.ok) {
            throw new Error('Error al obtener las sucursales');
        }
        return respuesta.json();
    })
    .then(datosSucursales => {
        const ordenadas = [...datosSucursales].sort((a, b) => {
            const indiceA = ordenBase.findIndex(nombre =>
                nombre.toLowerCase() === String(a.nombre || '').toLowerCase()
            );

            const indiceB = ordenBase.findIndex(nombre =>
                nombre.toLowerCase() === String(b.nombre || '').toLowerCase()
            );

            return (indiceA === -1 ? ordenBase.length : indiceA) -
                   (indiceB === -1 ? ordenBase.length : indiceB);
        });

        sucursalesBase = ordenadas.map((s, idx) => ({
            ...s,
            _numeroOriginal: idx + 1
        }));

        aplicarFiltrosYOrden();
    })
    .catch(error => {
        console.error('Error al cargar las sucursales:', error);
        contenedor.textContent = 'No se pudieron cargar las sucursales.';
    });

    conFallas?.addEventListener('click', function() {
        soloConFallas = true;
        aplicarFiltrosYOrden();
    });

    todas?.addEventListener('click', function() {
        soloConFallas = false;
        aplicarFiltrosYOrden();
    });

    inputBuscar?.addEventListener('input', aplicarFiltrosYOrden);
    selectOrden?.addEventListener('change', aplicarFiltrosYOrden);
});