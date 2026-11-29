
document.addEventListener('DOMContentLoaded', function() {
    const formLogin = document.getElementById('Inicio-sesion');

    if (formLogin) {
        formLogin.addEventListener('submit', function(event) {
            event.preventDefault();

            const correo = document.getElementById('email').value.trim().toLowerCase();
            const contrasena = document.getElementById('password').value;

            fetch('http://127.0.0.1:4000/api/login', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    email: correo,
                    password: contrasena
                })
            })
            .then(async respuesta => {
                const datos = await respuesta.json();

                if (!respuesta.ok) {
                    if (respuesta.status === 401) {
                        throw new Error('Credenciales incorrectas');
                    }

                    throw new Error(datos.error || 'Error al iniciar sesión');
                }

                return datos;
            })
            .then(usuarioLogueado => {
                // La sesión se crea en Express y se guarda en MongoDB.
                // El navegador recibe la cookie automáticamente.

                if (
                    usuarioLogueado.rol === 'soporte' ||
                    usuarioLogueado.rol === 'administrativo' ||
                    usuarioLogueado.rol === 'administrador'
                ) {
                    window.location.href = "html/panel-sucursales.html";

                } else if (usuarioLogueado.rol === 'encargado') {
                    window.location.href =
                        `html/detalles.html?id=${usuarioLogueado.sucursal}`;
                }
            })
            .catch(error => {
                console.error("Error al iniciar sesión:", error);

                if (error.message === 'Credenciales incorrectas') {
                    alert('Correo o contraseña incorrectos. ¿Olvidó la contraseña? Contactese con algún administrativo');
                } else {
                    alert("Hubo un error de conexión o autenticación al intentar iniciar sesión");
                }
            });
        });
    }
});
