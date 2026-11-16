
document.addEventListener('DOMContentLoaded', function() {
    const botonTema = document.getElementById('cambiar-tema');

    if (!botonTema) return;

    let temaGuardado = localStorage.getItem('tema') || 'light';

    function aplicarTema(tema) {
        document.documentElement.setAttribute('data-theme', tema);

        botonTema.textContent = tema === 'dark' ? '🌙' : '☀️';

        localStorage.setItem('tema', tema);
    }

    aplicarTema(temaGuardado);

    botonTema.addEventListener('click', function() {
        temaGuardado = temaGuardado === 'light' ? 'dark' : 'light';
        aplicarTema(temaGuardado);
    });
});
