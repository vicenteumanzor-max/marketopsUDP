
document.addEventListener('DOMContentLoaded', function() {

    const ruta = window.location.pathname;

    const esInicio = ruta.endsWith('index.html') || ruta === '/';

    // URL de la API de MarketOps
    const esLocal = ['localhost', '127.0.0.1']
        .includes(window.location.hostname);

    const API = esLocal
        ? `http://${window.location.hostname}:4000/api`
        : '/api';

    // Verificar la sesión almacenada en MongoDB
    fetch(`${API}/me`, {
        credentials: 'include'
    })
    .then(respuesta => {

        if (!respuesta.ok) {
            throw new Error('No autenticado');
        }

        return respuesta.json();
    })
    .then(usuarioActivo => {

        // Si ya inició sesión, no debe volver al login
        if (esInicio) {

            if (
                usuarioActivo.rol === 'administrador' ||
                usuarioActivo.rol === 'administrativo' ||
                usuarioActivo.rol === 'soporte'
            ) {
                window.location.href = 'html/panel-sucursales.html';
            }

            else if (usuarioActivo.rol === 'encargado') {
                window.location.href =
                    `html/detalles.html?id=${usuarioActivo.sucursal}`;
            }

            return;
        }

        // Restricciones para encargados
        if (usuarioActivo.rol === 'encargado') {

            if (
                ruta.includes('panel-sucursales.html') ||
                ruta.includes('historial.html')
            ) {
                alert('Acceso denegado. Su rol no puede acceder a esta página');

                window.location.href =
                    `detalles.html?id=${usuarioActivo.sucursal}`;

                return;
            }

            if (ruta.includes('detalles.html')) {

                const params = new URLSearchParams(window.location.search);
                const idSucursalURL = params.get('id');

                if (idSucursalURL !== usuarioActivo.sucursal) {

                    alert('Acceso denegado. No tienes permisos para ver otra sucursal.');

                    window.location.href =
                        `detalles.html?id=${usuarioActivo.sucursal}`;

                    return;
                }
            }
        }

        // Mostrar nombre del usuario
        const container = document.getElementById('usuario');

        if (container) {
            container.textContent = `Usuario: ${usuarioActivo.nombre}`;
        }

        // Mostrar navegación según el rol
        if (
            usuarioActivo.rol === 'administrador' ||
            usuarioActivo.rol === 'administrativo' ||
            usuarioActivo.rol === 'soporte'
        ) {
            const barra = document.querySelector('.barra');

            if (barra) {
                const panel = document.createElement('a');
                panel.href = 'panel-sucursales.html';
                panel.textContent = 'Panel Sucursales';

                const historial = document.createElement('a');
                historial.href = 'historial.html';
                historial.textContent = 'Historial de Fallas';

                barra.prepend(panel, historial);
            }
        }

        // Cerrar sesión utilizando Express
        const cerrarSesion = document.getElementById('cerrar-sesión');

        if (cerrarSesion) {
            cerrarSesion.addEventListener('click', function(event) {
                event.preventDefault();

                fetch(`${API}/logout`, {
                    method: 'POST',
                    credentials: 'include'
                })
                .then(respuesta => {

                    if (!respuesta.ok) {
                        throw new Error('No se pudo cerrar sesión');
                    }

                    alert('Sesión cerrada correctamente.');

                    window.location.href = '../index.html';
                })
                .catch(error => {
                    console.error('Error al cerrar sesión:', error);
                    alert('Hubo un error al cerrar sesión.');
                });
            });
        }
    })
    .catch(error => {

        console.error('Error al verificar sesión:', error);

        // Si no hay sesión, no puede entrar a páginas protegidas
        if (!esInicio) {
            alert('Acceso denegado. Debe iniciar sesión primero.');
            window.location.replace('../index.html');
        }
    });
});
