
document.addEventListener('DOMContentLoaded', function() {

    const ruta = window.location.pathname;

    const esInicio = ruta.endsWith('index.html') || ruta === '/';

    const esLocal = ['localhost', '127.0.0.1']
        .includes(window.location.hostname);

    const API = esLocal
        ? `http://127.0.0.1:4000/api`
        : '/api';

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
                    `html/detalles.html?id=${usuarioActivo.sucursalId}`;
            }

            return;
        }

        if (usuarioActivo.rol === 'encargado') {

            if (
                ruta.includes('panel-sucursales.html') ||
                ruta.includes('historial.html')
            ) {
                alert('Acceso denegado. Su rol no puede acceder a esta página');

                window.location.href =
                    `detalles.html?id=${usuarioActivo.sucursalId}`;

                return;
            }

            if (ruta.includes('detalles.html')) {

                const params = new URLSearchParams(window.location.search);
                const idSucursalURL = params.get('id');

                if (idSucursalURL !== usuarioActivo.sucursalId) {

                    alert('Acceso denegado. No tienes permisos para ver otra sucursal.');

                    window.location.href =
                        `detalles.html?id=${usuarioActivo.sucursalId}`;

                    return;
                }
            }
        }

        const container = document.getElementById('usuario');

        if (container) {
            container.textContent = `Usuario: ${usuarioActivo.nombre}`;
        }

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

        if (!esInicio) {
            alert('Acceso denegado. Debe iniciar sesión primero.');
            window.location.replace('../index.html');
        }
    });
});
