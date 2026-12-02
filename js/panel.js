
document.addEventListener('DOMContentLoaded', function() {
    const contenedor = document.querySelector('.lista-sucursales');
    const todas = document.getElementById('filtrar-todas');
    const conFallas = document.getElementById('solo-fallas');

    function print(datosSucursales) {
        contenedor.innerHTML = '';

        datosSucursales.forEach((sucursal, index) => {
            const li = document.createElement('li');

            const total = sucursal.totalEquipos;
            const fallas = sucursal.equiposFallando;

            const claseColor = fallas > 0 ? 'texto-rojo' : 'texto-verde';
            const textoEstado = fallas > 0
                ? `${fallas} equipos con falla`
                : 'Sin fallas';

            li.innerHTML = `
                Sucursal ${index + 1} - ${sucursal.nombre}:
                <p>Equipos totales: <b>${total}</b></p>
                <p>Estado: <b class="${claseColor}">${textoEstado}</b></p>
                <a href="detalles.html?id=${sucursal._id}" class="btn-ver">Ver equipos</a>
            `;

            contenedor.appendChild(li);
        });
    }

    // Obtener las sucursales desde MongoDB mediante la API
    fetch('http://127.0.0.1:4000/api/sucursales', {
        credentials: 'include'
    })
    .then(respuesta => {
        if (!respuesta.ok) {
            throw new Error('Error al obtener las sucursales');
        }

        return respuesta.json();
    })
    .then(datosSucursales => {
        // Mantener el orden original de las 12 sucursales
        const orden = [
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

        datosSucursales.sort((a, b) => {
            const indiceA = orden.findIndex(nombre =>
                nombre.toLowerCase() === a.nombre.toLowerCase()
            );

            const indiceB = orden.findIndex(nombre =>
                nombre.toLowerCase() === b.nombre.toLowerCase()
            );

            return (indiceA === -1 ? orden.length : indiceA) -
                   (indiceB === -1 ? orden.length : indiceB);
        });

        print(datosSucursales);
    })
    .catch(error => {
        console.error('Error al cargar las sucursales:', error);
        contenedor.textContent = 'No se pudieron cargar las sucursales.';
    });

    conFallas.addEventListener('click', function() {
        const filtro = document.querySelectorAll('.lista-sucursales li');

        filtro.forEach(sucursal => {
            const sinFallas = sucursal.querySelector('.texto-verde');

            if (sinFallas) {
                sucursal.style.display = 'none';
            } else {
                sucursal.style.display = '';
            }
        });
    });

    todas.addEventListener('click', function() {
        const filtro = document.querySelectorAll('.lista-sucursales li');

        filtro.forEach(sucursal => {
            sucursal.style.display = '';
        });
    });
});
