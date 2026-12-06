# MarketOps - Plataforma de monitoreo de equipos en sucursal

Proyecto de **Desarrollo Web y Móvil (CIT2308)**, Universidad Diego Portales, semestre 2026-2.

MarketOps es una cadena de supermercados con 12 sucursales. Esta plataforma web permite al equipo de soporte técnico ver el estado de las cajas, balanzas e impresoras de cada sucursal, registrar fallas y consultar su historial.

- **Plataforma en línea:** https://marketopsudp.duckdns.org
- **Instancia en vivo: 44.207.193.27** (http://44.207.193.27)
- **Repositorio:** https://github.com/vicenteumanzor-max/marketopsUDP


---

# Equipo
- Rocío Molina
- Genesis Llancanao
- Vicente Umanzor

---

# Estado actual (Entrega 3)

Plataforma funcional con servidor y base de datos reales: los datos se guardan de forma permanente y el inicio de sesión se valida en el servidor.

| Capa | Tecnología |
|---|---|
| Interfaz | HTML, CSS y JavaScript (sin framework) |
| Servidor / API | Node.js + Express 5 |
| Base de datos | MongoDB Atlas, con Mongoose |
| Sesiones | express-session guardadas en MongoDB (connect-mongo) |
| Contraseñas | Hash con Argon2 (también se verifican hashes bcrypt) |
| Despliegue | AWS EC2 (Ubuntu), Nginx, PM2, HTTPS con Let's Encrypt, dominio DuckDNS |

---

# Qué cambió respecto a la Entrega 2

- Los datos pasaron de archivos JSON a **MongoDB Atlas**; los cambios ya no se pierden al cerrar sesión.
- El inicio de sesión se valida en el **backend**, con sesión por cookie `httpOnly` y límite de intentos.
- Cada operación protegida verifica el **rol** y, en el caso de los encargados, su **sucursal**.
- Reporte y reparación de fallas usan **transacciones** de MongoDB.
- Nuevo **historial de fallas** con filtros por sucursal, estado y gravedad.
- Nueva **gravedad** de las fallas (Baja, Media, Alta), visible en el panel y en el historial.
- Nueva opción de **reabrir una falla** resuelta, sin crear un registro nuevo.
- Nueva **administración de equipos** (crear, editar y eliminar) y de **usuarios** (crear, editar, desactivar y reactivar).
- Tema claro y oscuro, y diseño adaptado a celular, tablet y escritorio.
- Despliegue con HTTPS.

---

# Funcionalidades por rol

| Rol | Puede hacer |
|---|---|
| **Administrador** | Ver todas las sucursales y el historial; administrar equipos y usuarios. No cambia el estado de las fallas. |
| **Soporte técnico** | Ver todas las sucursales y el historial; cambiar el estado de las fallas y marcarlas como reparadas. |
| **Encargado de sucursal** | Ver los equipos de su sucursal, reportar fallas y reabrir la última falla resuelta de un equipo. |

Reglas principales:
- Un equipo pertenece a una sola sucursal y siempre tiene un estado: `Sin fallas`, `Con fallas` o `Fuera de servicio`.
- Una falla siempre está asociada a un equipo existente, y un equipo solo puede tener una falla activa.
- Las fallas se conservan después de resueltas, y no se puede eliminar un equipo que tenga historial.
- Los usuarios no se eliminan: se desactivan, y una cuenta desactivada no puede iniciar sesión.

---

# Estructura

```
marketopsUDP/
├── index.html              Inicio e inicio de sesión
├── html/
│   ├── panel-sucursales.html   Panel con las 12 sucursales y filtros
│   ├── detalles.html           Equipos de una sucursal (cajas, balanzas, impresoras)
│   ├── historial.html          Historial de fallas
│   ├── admin-equipos.html      Administración de equipos (administrador)
│   └── admin-usuarios.html     Administración de usuarios (administrador)
├── css/                    Estilos por página, base.css, stylesize.css (responsivo) y modulofalla.css
├── js/                     login, sesion, panel, detalles, acciones, historial, admin-equipos, admin-usuarios, tema
├── img/                    Logo
└── backend/
    ├── server.mjs          Rutas de la API, autenticación y autorización
    ├── models/             Modelos Mongoose: sucursal, equipo, falla, users
    ├── package.json
    └── .env.example        Plantilla de variables de entorno
```

---



# Despliegue

- **Servidor:** instancia EC2 con Ubuntu e IP elástica.
- **Nginx:** entrega los archivos de la interfaz y reenvía `/api` a la API, que escucha solo en `127.0.0.1`.
- **PM2:** mantiene la API en ejecución y la reinicia si falla o si el servidor se reinicia.
- **HTTPS:** certificado de Let's Encrypt (Certbot) con renovación automática, y redirección de HTTP a HTTPS.
- **Producción:** la API se ejecuta con `NODE_ENV=production`, lo que activa la cookie de sesión solo por HTTPS.

Para actualizar el servidor: `git pull`, `npm install` en `backend/` si cambiaron las dependencias, y `pm2 restart` de la API.

---

# API

Todas las respuestas son JSON; los errores tienen la forma `{ "error": "mensaje" }`. Códigos usados: 200, 201, 204 (sin cuerpo), 400, 401, 403, 404 y 409.

| Método y ruta | Quién puede usarla |
|---|---|
| `POST /api/login` | Público (máximo 10 intentos cada 15 minutos) |
| `POST /api/logout` | Cualquiera |
| `GET /api/me` | Usuario autenticado |
| `GET /api/sucursales` | Autenticado (el encargado solo ve la suya) |
| `GET /api/sucursales/:id` | Autenticado (el encargado solo la suya) |
| `GET /api/sucursales/:id/fallas` | Soporte, administrador |
| `GET /api/equipos`, `GET /api/equipos/:id` | Autenticado (el encargado solo su sucursal) |
| `POST /api/equipos`, `PATCH /api/equipos/:id/datos`, `DELETE /api/equipos/:id` | Administrador |
| `PATCH /api/equipos/:id/estado` | Soporte |
| `GET /api/fallas` | Soporte, administrador, encargado |
| `GET /api/fallas/:id` | Soporte, administrador |
| `POST /api/fallas` | Encargado (solo equipos de su sucursal) |
| `PATCH /api/fallas/:id` | Soporte |
| `POST /api/fallas/:id/reabrir` | Encargado |
| `GET/POST /api/usuarios`, `PATCH/DELETE /api/usuarios/:id` | Administrador |

---

# Acceso de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@marketops.cl | ejemploadmin |
| Soporte técnico | soporte@marketops.cl | ejemplosupp |
| Encargado Maipú | maipu@marketops.cl | ejemplomaipu |
| Encargado Providencia | providencia@marketops.cl | ejemploprovi |
| Encargado Melipilla | melipilla@marketops.cl | ejemplomeli |

Son cuentas de prueba para la evaluación; las contraseñas se guardan como hash en la base de datos.

---

# Pruebas realizadas

El detalle, con capturas, está en el informe de la Entrega 3. Se verificó:

- Reporte, reparación y reapertura de una falla (Caja 1, sucursal Maipú), con el registro correspondiente en MongoDB.
- Permisos por rol llamando directamente a la API desde la consola del navegador (códigos 200, 400, 401, 403 y 409).
- Creación, edición y eliminación de un equipo temporal, y alta, cambio de rol, desactivación y reactivación de un usuario de prueba.

---
