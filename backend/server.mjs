import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import session from "express-session";
import MongoStore from "connect-mongo";
import argon2 from "argon2";
import bcrypt from "bcrypt";
import { rateLimit } from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Sucursal } from "./models/sucursal.mjs";
import { Equipo } from "./models/equipo.mjs";
import { Falla } from "./models/falla.mjs";
import { User } from "./models/users.mjs";

const app = express();
const PORT = Number(process.env.PORT || 3001);
const PRODUCCION = process.env.NODE_ENV === "production";
const ORIGENES = (process.env.FRONTEND_ORIGIN || process.env.APP_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter((o) => o.length > 0);

const ESTADOS_EQUIPO = ["Sin fallas", "Con fallas", "Fuera de servicio"];
const ESTADOS_FALLA = ["Pendiente", "En proceso", "Resuelta", "Reabierta"];
const GRAVEDADES_FALLA = ["Baja", "Media", "Alta"];
const TIPOS_EQUIPO = ["caja", "balanza", "impresora"];
const ROLES = ["administrador", "soporte", "encargado"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (!process.env.MONGODB_URI || !process.env.SESSION_SECRET) {
  throw new Error("Faltan MONGODB_URI o SESSION_SECRET en backend/.env");
}

app.disable("x-powered-by");
app.set("trust proxy", 1); // Necesario si Nginx u otro proxy termina el HTTPS.
app.use(express.json({ limit: "32kb" }));

if (ORIGENES.length > 0) {
  app.use(cors({ origin: ORIGENES, credentials: true }));
}

// Evita solicitudes de escritura desde otros orígenes del navegador.
app.use((req, res, next) => {
  if (["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) {
    const origen = req.get("origin");
    const mismoOrigen = `${req.protocol}://${req.get("host")}`;
    if (origen && origen !== mismoOrigen && !ORIGENES.includes(origen)) {
      return res.status(403).json({ error: "Origen no autorizado" });
    }
  }
  next();
});

app.use(session({
  name: "marketops.sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    collectionName: "sesiones"
  }),
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: PRODUCCION,
    maxAge: 8 * 60 * 60 * 1000
  }
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Demasiados intentos. Intenta más tarde." }
});

const errorHttp = (codigo, mensaje) =>
  Object.assign(new Error(mensaje), { status: codigo });
const idValido = (id) => mongoose.isValidObjectId(id);
const rolNormalizado = (rol) => (rol === "administrativo" ? "administrador" : rol);
const textoValido = (valor, max = 200) =>
  typeof valor === "string" && valor.trim().length > 0 && valor.trim().length <= max;
const passwordValida = (p) =>
  typeof p === "string" && p.length >= 8 && p.length <= 128 &&
  /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && !/\s/.test(p);

async function verificarPassword(password, hash) {
  if (typeof hash !== "string") return false;
  try {
    if (hash.startsWith("$argon2")) return await argon2.verify(hash, password);
    if (/^\$2[aby]\$/.test(hash)) return await bcrypt.compare(password, hash);
  } catch { /* Hash inválido: respuesta genérica de login. */ }
  return false;
}

// Se vuelve a consultar MongoDB para respetar desactivaciones y cambios de rol.
async function requireAuth(req, res, next) {
  if (!req.session.usuario?.id) {
    return res.status(401).json({ error: "No autenticado" });
  }
  const user = await User.findById(req.session.usuario.id);
  if (!user || user.activo === false) {
    return req.session.destroy(() => {
      res.status(401).json({ error: "Sesión no válida" });
    });
  }
  req.usuario = {
    id: String(user._id),
    nombre: user.nombre,
    correo: user.correo,
    rol: rolNormalizado(user.rol),
    sucursalId: user.sucursalId ? String(user.sucursalId) : null
  };
  next();
}

const requireRol = (...roles) => [
  requireAuth,
  (req, res, next) => (roles.includes(req.usuario.rol)
    ? next()
    : res.status(403).json({ error: "Sin permiso" }))
];

function validarId(id) {
  if (!idValido(id)) throw errorHttp(400, "ID inválido");
}

function comprobarSucursal(req, sucursalId) {
  if (req.usuario.rol === "encargado" &&
    (!req.usuario.sucursalId || String(sucursalId) !== req.usuario.sucursalId)) {
    throw errorHttp(403, "Solo puedes acceder a tu sucursal");
  }
}

app.get("/api/salud", (req, res) => res.json({ ok: true }));

app.post("/api/login", loginLimiter, async (req, res, next) => {
  const { password } = req.body ?? {};
  const correo = req.body?.correo ?? req.body?.email;
  if (!textoValido(correo, 100) || !EMAIL_RE.test(correo.trim()) ||
    typeof password !== "string" || password.length === 0 || password.length > 256) {
    return res.status(400).json({ error: "Datos de inicio de sesión inválidos" });
  }

  const user = await User.findOne({ correo: correo.trim().toLowerCase() })
    .select("+passwordHash");
  const correcto = user && user.activo !== false &&
    await verificarPassword(password, user.passwordHash);
  if (!correcto) return res.status(401).json({ error: "Credenciales incorrectas" });

  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.usuario = { id: String(user._id) };
    req.session.save((error) => {
      if (error) return next(error);
      res.json({
        id: String(user._id),
        nombre: user.nombre,
        correo: user.correo,
        rol: rolNormalizado(user.rol),
        sucursalId: user.sucursalId ? String(user.sucursalId) : null
      });
    });
  });
});

app.get("/api/me", requireAuth, (req, res) => res.json(req.usuario));

app.post("/api/logout", (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("marketops.sid", { path: "/" });
    res.status(204).end();
  });
});

app.get("/api/sucursales", requireAuth, async (req, res) => {
  const filtro = req.usuario.rol === "encargado"
    ? { _id: req.usuario.sucursalId || null }
    : {};
  const sucursales = await Sucursal.find(filtro).lean();
  const pesoGravedad = { Alta: 3, Media: 2, Baja: 1 };

  const resultado = await Promise.all(sucursales.map(async (s) => {
    const equiposSucursal = await Equipo.find({ sucursalId: s._id })
      .select("_id estado")
      .lean();
    const idsEquipos = equiposSucursal.map((e) => e._id);

    const fallasActivas = idsEquipos.length > 0
      ? await Falla.find({
          equipoId: { $in: idsEquipos },
          estado: { $ne: "Resuelta" }
        }).select("gravedad").lean()
      : [];

    const conteoGravedad = { Alta: 0, Media: 0, Baja: 0 };
    let maxPeso = 0;
    let gravedadMaxima = null;

    for (const f of fallasActivas) {
      const g = GRAVEDADES_FALLA.includes(f.gravedad) ? f.gravedad : "Media";
      conteoGravedad[g] += 1;
      if ((pesoGravedad[g] || 0) > maxPeso) {
        maxPeso = pesoGravedad[g];
        gravedadMaxima = g;
      }
    }

    return {
      ...s,
      totalEquipos: equiposSucursal.length,
      equiposFallando: equiposSucursal.filter((e) => e.estado !== "Sin fallas").length,
      gravedadMaxima,
      conteoGravedad
    };
  }));

  res.json(resultado);
});

app.get("/api/sucursales/:id", requireAuth, async (req, res) => {
  validarId(req.params.id);
  comprobarSucursal(req, req.params.id);
  const sucursal = await Sucursal.findById(req.params.id);
  if (!sucursal) throw errorHttp(404, "Sucursal no encontrada");
  res.json(sucursal);
});

app.get("/api/sucursales/:id/fallas", requireRol("soporte", "administrador"), async (req, res) => {
  validarId(req.params.id);
  if (!(await Sucursal.exists({ _id: req.params.id }))) {
    throw errorHttp(404, "Sucursal no encontrada");
  }
  const ids = await Equipo.find({ sucursalId: req.params.id }).distinct("_id");
  const fallas = await Falla.find({ equipoId: { $in: ids } })
    .populate("equipoId", "nombre tipo sucursalId estado")
    .sort({ fechaFalla: -1 });
  res.json(fallas);
});

app.get("/api/equipos", requireAuth, async (req, res) => {
  const solicitada = req.query.sucursalId;
  if (solicitada) validarId(solicitada);
  if (req.usuario.rol === "encargado") {
    if (!req.usuario.sucursalId) {
      throw errorHttp(403, "No tienes una sucursal asignada");
    }
    if (solicitada) comprobarSucursal(req, solicitada);
  }
  const sucursalId = req.usuario.rol === "encargado" ? req.usuario.sucursalId : solicitada;
  const filtro = sucursalId ? { sucursalId } : {};
  res.json(await Equipo.find(filtro));
});

app.get("/api/equipos/:id", requireAuth, async (req, res) => {
  validarId(req.params.id);
  const equipo = await Equipo.findById(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");
  comprobarSucursal(req, equipo.sucursalId);
  res.json(equipo);
});

app.post("/api/equipos", requireRol("administrador"), async (req, res) => {
  const { nombre, tipo, sucursalId } = req.body ?? {};
  if (!textoValido(nombre) || !TIPOS_EQUIPO.includes(tipo)) {
    throw errorHttp(400, "Nombre o tipo de equipo inválido");
  }
  validarId(sucursalId);
  if (!(await Sucursal.exists({ _id: sucursalId }))) {
    throw errorHttp(404, "Sucursal no encontrada");
  }
  const equipo = await Equipo.create({
    nombre: nombre.trim(),
    tipo,
    sucursalId,
    estado: "Sin fallas"
  });
  res.status(201).json(equipo);
});

// El administrador edita datos del equipo, no su estado de falla.
app.patch("/api/equipos/:id/datos", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  const equipo = await Equipo.findById(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");
  const { nombre, tipo, sucursalId } = req.body ?? {};
  if (nombre !== undefined) {
    if (!textoValido(nombre)) throw errorHttp(400, "Nombre inválido");
    equipo.nombre = nombre.trim();
  }
  if (tipo !== undefined) {
    if (!TIPOS_EQUIPO.includes(tipo)) throw errorHttp(400, "Tipo inválido");
    equipo.tipo = tipo;
  }
  if (sucursalId !== undefined && String(sucursalId) !== String(equipo.sucursalId)) {
    validarId(sucursalId);
    if (!(await Sucursal.exists({ _id: sucursalId }))) {
      throw errorHttp(404, "Sucursal no encontrada");
    }
    if (await Falla.exists({ equipoId: equipo._id })) {
      throw errorHttp(409, "No puedes mover un equipo con historial de fallas");
    }
    equipo.sucursalId = sucursalId;
  }
  await equipo.save();
  res.json(equipo);
});

// Solo soporte cambia el estado; la falla y el equipo se actualizan juntos.
async function actualizarEstadoEquipo(req, res) {
  validarId(req.params.id);
  const { estado } = req.body ?? {};
  const descripcion = req.body?.descripcion ?? req.body?.motivo;
  const gravedad = req.body?.gravedad ?? "Media";
  if (!ESTADOS_EQUIPO.includes(estado)) throw errorHttp(400, "Estado inválido");
  if (!GRAVEDADES_FALLA.includes(gravedad)) throw errorHttp(400, "Gravedad inválida");

  let actualizado;
  await mongoose.connection.transaction(async (sesion) => {
    const equipo = await Equipo.findById(req.params.id).session(sesion);
    if (!equipo) throw errorHttp(404, "Equipo no encontrado");
    const abierta = await Falla.findOne({
      equipoId: equipo._id,
      estado: { $ne: "Resuelta" }
    }).session(sesion);

    if (estado === "Sin fallas") {
      await Falla.updateMany(
        { equipoId: equipo._id, estado: { $ne: "Resuelta" } },
        { $set: { estado: "Resuelta", fechaResolucion: new Date() } },
        { session: sesion }
      );
    } else if (!abierta) {
      if (!textoValido(descripcion, 1000)) {
        throw errorHttp(400, "Describe la falla para cambiar este estado");
      }
      await Falla.create([{
        equipoId: equipo._id,
        descripcion: descripcion.trim(),
        gravedad,
        fechaFalla: new Date(),
        estado: "Pendiente",
        fechaResolucion: null
      }], { session: sesion });
    }
    equipo.estado = estado;
    await equipo.save({ session: sesion });
    actualizado = equipo;
  });
  res.json(actualizado);
}
app.patch("/api/equipos/:id", requireRol("soporte"), actualizarEstadoEquipo);
app.patch("/api/equipos/:id/estado", requireRol("soporte"), actualizarEstadoEquipo);

// No se eliminan equipos que aparecen en el historial.
app.delete("/api/equipos/:id", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  if (await Falla.exists({ equipoId: req.params.id })) {
    throw errorHttp(409, "No puedes eliminar un equipo con historial de fallas");
  }
  const equipo = await Equipo.findByIdAndDelete(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");
  res.status(204).end();
});

app.get("/api/fallas", requireRol("soporte", "administrador", "encargado"), async (req, res) => {
  const { sucursalId, equipoId } = req.query;
  const filtro = {};

  if (equipoId) {
    validarId(equipoId);
    filtro.equipoId = equipoId;
  }

  let sucursalEfectiva = sucursalId;
  if (req.usuario.rol === "encargado") {
    if (!req.usuario.sucursalId) {
      throw errorHttp(403, "No tienes una sucursal asignada");
    }
    if (sucursalId) {
      validarId(sucursalId);
      comprobarSucursal(req, sucursalId);
    }
    sucursalEfectiva = req.usuario.sucursalId;
  }

  if (sucursalEfectiva) {
    validarId(sucursalEfectiva);
    const ids = await Equipo.find({ sucursalId: sucursalEfectiva }).distinct("_id");
    if (equipoId && !ids.some((id) => String(id) === equipoId)) {
      return res.json([]);
    }
    filtro.equipoId = equipoId || { $in: ids };
  }

  const fallas = await Falla.find(filtro)
    .populate({
      path: "equipoId",
      select: "nombre tipo estado sucursalId",
      populate: {
        path: "sucursalId",
        select: "nombre direccion"
      }
    })
    .sort({ fechaFalla: -1 });

  res.json(fallas);
});

app.get("/api/fallas/:id", requireRol("soporte", "administrador"), async (req, res) => {
  validarId(req.params.id);
  const falla = await Falla.findById(req.params.id)
    .populate("equipoId", "nombre tipo estado sucursalId");
  if (!falla) throw errorHttp(404, "Falla no encontrada");
  res.json(falla);
});

app.post("/api/fallas", requireRol("encargado"), async (req, res) => {
  const { equipoId, descripcion, gravedad = "Media" } = req.body ?? {};
  validarId(equipoId);
  if (!textoValido(descripcion, 1000)) {
    throw errorHttp(400, "La descripción es obligatoria");
  }
  if (!GRAVEDADES_FALLA.includes(gravedad)) {
    throw errorHttp(400, "La gravedad es inválida");
  }

  let creada;
  await mongoose.connection.transaction(async (sesion) => {
    const equipo = await Equipo.findById(equipoId).session(sesion);
    if (!equipo) throw errorHttp(404, "Equipo no encontrado");
    comprobarSucursal(req, equipo.sucursalId);
    const abierta = await Falla.exists({
      equipoId: equipo._id,
      estado: { $ne: "Resuelta" }
    }).session(sesion);
    if (abierta || equipo.estado !== "Sin fallas") {
      throw errorHttp(409, "El equipo ya tiene una falla activa");
    }
    const [falla] = await Falla.create([{
      equipoId: equipo._id,
      descripcion: descripcion.trim(),
      gravedad,
      fechaFalla: new Date(),
      fechaResolucion: null,
      estado: "Pendiente"
    }], { session: sesion });
    equipo.estado = "Con fallas";
    await equipo.save({ session: sesion });
    creada = falla;
  });
  res.status(201).json(creada);
});

// El técnico cambia el progreso de la falla y la puede resolver.
app.patch("/api/fallas/:id", requireRol("soporte"), async (req, res) => {
  validarId(req.params.id);
  const { estado, estadoEquipo } = req.body ?? {};
  if (!ESTADOS_FALLA.includes(estado)) throw errorHttp(400, "Estado de falla inválido");
  if (estadoEquipo !== undefined &&
    !["Con fallas", "Fuera de servicio"].includes(estadoEquipo)) {
    throw errorHttp(400, "Estado de equipo inválido");
  }
  if (estado === "Resuelta" && estadoEquipo !== undefined) {
    throw errorHttp(400, "Al resolver una falla, el equipo se actualiza automáticamente");
  }

  let actualizada;
  await mongoose.connection.transaction(async (sesion) => {
    const falla = await Falla.findById(req.params.id).session(sesion);
    if (!falla) throw errorHttp(404, "Falla no encontrada");
    if (falla.estado === "Resuelta") {
      throw errorHttp(409, "La falla ya está resuelta; registra una nueva si reaparece");
    }
    const equipo = await Equipo.findById(falla.equipoId).session(sesion);
    if (!equipo) throw errorHttp(409, "La falla no tiene un equipo existente");

    falla.estado = estado;
    if (estado === "Resuelta") {
      falla.fechaResolucion = new Date();
      const otraAbierta = await Falla.exists({
        _id: { $ne: falla._id },
        equipoId: equipo._id,
        estado: { $ne: "Resuelta" }
      }).session(sesion);
      if (!otraAbierta) equipo.estado = "Sin fallas";
    } else if (estadoEquipo !== undefined) {
      equipo.estado = estadoEquipo;
    }
    await falla.save({ session: sesion });
    await equipo.save({ session: sesion });
    actualizada = falla;
  });
  res.json(actualizada);
});

// El encargado reabre una falla resuelta del mismo equipo sin crear un documento nuevo.
app.post("/api/fallas/:id/reabrir", requireRol("encargado"), async (req, res) => {
  validarId(req.params.id);
  const motivo = req.body?.motivo;
  if (motivo !== undefined && motivo !== null && String(motivo).trim() !== "" && !textoValido(motivo, 1000)) {
    throw errorHttp(400, "El motivo de reapertura es inválido");
  }

  let reabierta;
  await mongoose.connection.transaction(async (sesion) => {
    const falla = await Falla.findById(req.params.id).session(sesion);
    if (!falla) throw errorHttp(404, "Falla no encontrada");
    if (falla.estado !== "Resuelta") {
      throw errorHttp(409, "Solo se pueden reabrir fallas que estén resueltas");
    }

    const equipo = await Equipo.findById(falla.equipoId).session(sesion);
    if (!equipo) throw errorHttp(404, "Equipo asociado no encontrado");
    comprobarSucursal(req, equipo.sucursalId);

    const abierta = await Falla.exists({
      _id: { $ne: falla._id },
      equipoId: equipo._id,
      estado: { $ne: "Resuelta" }
    }).session(sesion);

    if (abierta || equipo.estado !== "Sin fallas") {
      throw errorHttp(409, "El equipo ya tiene una falla activa");
    }

    const motivoLimpio = motivo && String(motivo).trim()
      ? String(motivo).trim()
      : "Reabierta por encargado: la falla persistió tras la reparación.";

    falla.estado = "Reabierta";
    falla.fechaResolucion = null;
    falla.fechaReapertura = new Date();
    falla.reabiertaCount = (falla.reabiertaCount || 0) + 1;
    falla.motivoReapertura = motivoLimpio;
    await falla.save({ session: sesion });

    equipo.estado = "Con fallas";
    await equipo.save({ session: sesion });

    reabierta = falla;
  });

  res.json(reabierta);
});

app.get("/api/usuarios", requireRol("administrador"), async (req, res) => {
  const usuarios = await User.find({})
    .select("nombre correo rol sucursalId activo")
    .populate("sucursalId", "nombre")
    .sort({ nombre: 1 })
    .lean();

  res.json(usuarios);
});

async function sucursalParaRol(rol, sucursalId) {
  if (rol !== "encargado") return null;
  validarId(sucursalId);
  if (!(await Sucursal.exists({ _id: sucursalId }))) {
    throw errorHttp(404, "Sucursal del encargado no encontrada");
  }
  return sucursalId;
}

app.post("/api/usuarios", requireRol("administrador"), async (req, res) => {
  const { nombre, correo, password, rol, sucursalId } = req.body ?? {};
  const rolFinal = rolNormalizado(rol);
  if (!textoValido(nombre) || !textoValido(correo, 100) ||
    !EMAIL_RE.test(correo.trim()) || !ROLES.includes(rolFinal) ||
    !passwordValida(password)) {
    throw errorHttp(400, "Nombre, correo, rol o contraseña inválidos");
  }
  const sucursal = await sucursalParaRol(rolFinal, sucursalId);
  const user = await User.create({
    nombre: nombre.trim(),
    correo: correo.trim().toLowerCase(),
    rol: rolFinal,
    sucursalId: sucursal,
    activo: true,
    passwordHash: await argon2.hash(password)
  });
  res.status(201).json(await User.findById(user._id));
});

app.patch("/api/usuarios/:id", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  const user = await User.findById(req.params.id).select("+passwordHash");
  if (!user) throw errorHttp(404, "Usuario no encontrado");
  const datos = req.body ?? {};
  const rolFinal = rolNormalizado(datos.rol ?? user.rol);
  const activoFinal = datos.activo ?? (user.activo !== false);
  if (!ROLES.includes(rolFinal) || typeof activoFinal !== "boolean") {
    throw errorHttp(400, "Rol o estado activo inválido");
  }
  if (String(user._id) === req.usuario.id &&
    (rolFinal !== "administrador" || activoFinal === false)) {
    throw errorHttp(409, "No puedes quitarte tus propios permisos");
  }
  if (datos.nombre !== undefined) {
    if (!textoValido(datos.nombre)) throw errorHttp(400, "Nombre inválido");
    user.nombre = datos.nombre.trim();
  }
  if (datos.correo !== undefined) {
    if (!textoValido(datos.correo, 100) || !EMAIL_RE.test(datos.correo.trim())) {
      throw errorHttp(400, "Correo inválido");
    }
    user.correo = datos.correo.trim().toLowerCase();
  }
  if (datos.password !== undefined) {
    if (!passwordValida(datos.password)) throw errorHttp(400, "Contraseña inválida");
    user.passwordHash = await argon2.hash(datos.password);
  }
  user.rol = rolFinal;
  user.activo = activoFinal;
  user.sucursalId = await sucursalParaRol(
    rolFinal, datos.sucursalId !== undefined ? datos.sucursalId : user.sucursalId
  );
  await user.save();
  res.json(await User.findById(user._id).populate("sucursalId", "nombre"));
});

// Baja lógica: conserva el registro y bloquea el acceso del usuario.
app.delete("/api/usuarios/:id", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  if (req.params.id === req.usuario.id) {
    throw errorHttp(409, "No puedes desactivar tu propia cuenta");
  }
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { activo: false },
    { new: true, runValidators: true }
  );
  if (!user) throw errorHttp(404, "Usuario no encontrado");
  res.json(user);
});

// Frontend -> build de React (útil cuando se sirve desde el mismo backend).
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "../client/dist");
app.use(express.static(DIST));

app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api")) {
    return next();
  }
  res.sendFile(path.join(DIST, "index.html"), (err) => {
    if (err) next();
  });
});

app.use((req, res) => res.status(404).json({ error: "Ruta no encontrada" }));

app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.code === 11000) return res.status(409).json({ error: "Dato duplicado" });
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON inválido" });
  }
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
});

try {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("MongoDB conectado correctamente");
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Servidor MarketOps iniciado en http://127.0.0.1:${PORT}`);
  });
} catch (err) {
  console.error("No se pudo conectar a MongoDB:", err.message);
  process.exitCode = 1;
}