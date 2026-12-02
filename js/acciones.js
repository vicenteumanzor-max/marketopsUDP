
const API_ACCIONES = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://127.0.0.1:4000/api'
    : '/api';

window.reportarFalla = async function(idEquipo) {
    const descripcionFalla = prompt(
        "Por favor, describa el problema que presenta este equipo:"
    );

    if (descripcionFalla === null) {
        return;
    }

    if (!descripcionFalla.trim()) {
        alert("Debe ingresar una descripción de la falla.");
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
                descripcion: descripcionFalla.trim()
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(datos.error || 'No se pudo registrar la falla');
        }

        alert('Falla reportada correctamente.');

        await window.imprimirDatosSucursal();

    } catch (error) {
        console.error('Error al reportar la falla:', error);
        alert(error.message);
    }
};

window.repararEquipo = async function(idEquipo) {
    const confirmacion = confirm(
        "¿Confirma que este equipo ha sido reparado y está funcionando correctamente?"
    );

    if (!confirmacion) {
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

        alert('Equipo marcado como reparado correctamente.');

        await window.imprimirDatosSucursal();

    } catch (error) {
        console.error('Error al reparar el equipo:', error);
        alert(error.message);
    }
};
