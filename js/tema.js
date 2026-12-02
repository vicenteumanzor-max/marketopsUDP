(function () {
    const CLAVE = 'tema';

    function leerGuardado() {
        try {
            const t = localStorage.getItem(CLAVE);
            return t === 'dark' || t === 'light' ? t : null;
        } catch (e) {
            return null;
        }
    }

    // Si la persona nunca eligió, se respeta el tema del sistema operativo
    function prefiereOscuro() {
        return window.matchMedia &&
            window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    let tema = leerGuardado() || (prefiereOscuro() ? 'dark' : 'light');

    // Se aplica de inmediato (con el script en el <head>) para evitar el parpadeo del tema claro
    document.documentElement.setAttribute('data-theme', tema);

    document.addEventListener('DOMContentLoaded', function () {
        const boton = document.getElementById('cambiar-tema');
        if (!boton) return;

        function pintarBoton() {
            boton.textContent = tema === 'dark' ? '🌙' : '☀️';
            boton.setAttribute('aria-pressed', String(tema === 'dark'));
        }

        pintarBoton();

        boton.addEventListener('click', function () {
            tema = tema === 'dark' ? 'light' : 'dark';
            document.documentElement.setAttribute('data-theme', tema);
            try {
                localStorage.setItem(CLAVE, tema);
            } catch (e) {}
            pintarBoton();
        });
    });
})();
