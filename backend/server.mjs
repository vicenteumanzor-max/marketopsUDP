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
const PORT = process.env.PORT || 4000;
const PRODUCCION = process.env.NODE_ENV === "production";
const ORIGENES = (process.env.FRONTEND_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter((o) => o.length > 0);



const ESTADOS_EQUIPO = ["Sin fallas", "Con fallas", "Fuera de servicio"];
const ESTADOS_FALLA = ["Pendiente", "En proceso", "Resuelta"];
const TIPOS_EQUIPO = ["caja", "balanza", "impresora"];
const ROLES = ["administrador", "soporte", "encargado"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

if (!process.env.MONGODB_URI || !process.env.SESSION_SECRET) {
  throw new Error("Faltan MONGODB_URI o SESSION_SECRET en backend/.env");
}

app.disable("x-powered-by");
app.set("trust proxy", 1); 
app.use(express.json({ limit: "32kb" }));

if (ORIGENES.length > 0) {
  app.use(cors({ origin: ORIGENES, credentials: true }));
}



app.use((req, res, next) => {
  const escritura = ["POST", "PATCH", "PUT", "DELETE"].includes(req.method);
  const origen = req.get("origin");
  if (escritura && origen) {
    const mismoOrigen = req.protocol + "://" + req.get("host");
    if (origen !== mismoOrigen && !ORIGENES.includes(origen)) {
      return res.status(403).json({ error: "Origen no autorizado" });
    }
  }
  next();
});

// laas sesiones ->se guardan en mongoDB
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


// pueden hacer max 10 intentos de login cada 15 min
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { error: "Demasiados intentos. Intenta mas tarde." }
});



function errorHttp(codigo, mensaje) {
  const error = new Error(mensaje);
  error.status = codigo;
  return error;
}

function validarId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw errorHttp(400, "ID invalido");
  }
}

// sin poder poner espacio
function textoValido(valor, max = 200) {
  if (typeof valor !== "string") return false;
  const limpio = valor.trim();
  return limpio.length > 0 && limpio.length <= max;
}

// 8 a 128 caracteres
function passwordValida(p) {
  if (typeof p !== "string") return false;
  if (p.length < 8 || p.length > 30) return false;
  if (!/[a-z]/.test(p)) return false;
  if (!/[A-Z]/.test(p)) return false;
  if (!/\d/.test(p)) return false;
  if (/\s/.test(p)) return false;
  return true;
}

// acepta hashes argon2 y bcrypt
async function verificarPassword(password, hash) {
  if (typeof hash !== "string") return false;
  try {
    if (hash.startsWith("$argon2")) {
      return await argon2.verify(hash, password);
    }
    if (hash.startsWith("$2")) {
      return await bcrypt.compare(password, hash);
    }
  } catch (error) {
    return false;
  }
  return false;
}



function comprobarSucursal(req, sucursalId) {
  if (req.usuario.rol === "encargado") {
    if (String(sucursalId) !== req.usuario.sucursalId) {
      throw errorHttp(403, "Solo puedes acceder a tu sucursal");
    }
  }
}





async function requireAuth(req, res, next) {
  if (!req.session.usuario) {
    return res.status(401).json({ error: "No autenticado" });
  }
  const user = await User.findById(req.session.usuario.id);
  if (!user || user.activo === false) {
    return req.session.destroy(() => {
      res.status(401).json({ error: "Sesion no valida" });
    });
  }
  let sucursalId = null;
  if (user.sucursalId) {
    sucursalId = String(user.sucursalId);
  }
  req.usuario = {
    id: String(user._id),
    nombre: user.nombre,
    correo: user.correo,
    rol: user.rol,
    sucursalId: sucursalId
  };
  next();
}


function requireRol(...roles) {
  function revisarRol(req, res, next) {
    if (!roles.includes(req.usuario.rol)) {
      return res.status(403).json({ error: "Sin permiso" });
    }
    next();
  }
  return [requireAuth, revisarRol];
}

// sesion
app.get("/api/salud", (req, res) => {
  res.json({ ok: true });
});




app.get("/api/usuarios", requireRol("administrador"), async (req, res) => {
  const usuarios = await User.find({})
    .select("nombre correo rol sucursalId activo")
    .populate("sucursalId", "nombre")
    .sort({ nombre: 1 })
    .lean();

  res.json(usuarios);
});



app.post("/api/login", loginLimiter, async (req, res, next) => {
  const body = req.body || {};
  const correo = body.correo || body.email;
  const password = body.password;

  if (!textoValido(correo, 100) || !EMAIL_RE.test(correo.trim())) {
    return res.status(400).json({ error: "Correo invalido" });
  }
  if (typeof password !== "string" || password.length === 0 || password.length > 256) {
    return res.status(400).json({ error: "Contrasena invalida" });
  }

  const user = await User.findOne({ correo: correo.trim().toLowerCase() })
    .select("+passwordHash");
  if (!user || user.activo === false) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }
  const correcta = await verificarPassword(password, user.passwordHash);
  if (!correcta) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }

  
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.usuario = { id: String(user._id) };
    req.session.save((err2) => {
      if (err2) return next(err2);
      let sucursalId = null;
      if (user.sucursalId) {
        sucursalId = String(user.sucursalId);
      }
      res.json({
        id: String(user._id),
        nombre: user.nombre,
        correo: user.correo,
        rol: user.rol,
        sucursalId: sucursalId
      });
    });
  });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json(req.usuario);
});

app.post("/api/logout", (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("marketops.sid", { path: "/" });
    res.status(204).end();
  });
});


// las sucursales
app.get("/api/sucursales", requireAuth, async (req, res) => {
  let filtro = {};
  if (req.usuario.rol === "encargado") {
    filtro = { _id: req.usuario.sucursalId };
  }
  const sucursales = await Sucursal.find(filtro).lean();

  const resultado = [];
  for (const s of sucursales) {
    const total = await Equipo.countDocuments({ sucursalId: s._id });
    const fallando = await Equipo.countDocuments({
      sucursalId: s._id,
      estado: { $ne: "Sin fallas" }
    });
    resultado.push({ ...s, totalEquipos: total, equiposFallando: fallando });
  }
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
  const existe = await Sucursal.exists({ _id: req.params.id });
  if (!existe) throw errorHttp(404, "Sucursal no encontrada");

  const idsEquipos = await Equipo.find({ sucursalId: req.params.id }).distinct("_id");
  const fallas = await Falla.find({ equipoId: { $in: idsEquipos } })
    .populate("equipoId", "nombre tipo sucursalId estado")
    .sort({ fechaFalla: -1 });
  res.json(fallas);
});

// ekipos
app.get("/api/equipos", requireAuth, async (req, res) => {
  const filtro = {};
  const pedida = req.query.sucursalId;

  if (req.usuario.rol === "encargado") {
    if (!req.usuario.sucursalId) {
      throw errorHttp(403, "No tienes una sucursal asignada");
    }
    if (pedida) {
      validarId(pedida);
      comprobarSucursal(req, pedida);
    }
    filtro.sucursalId = req.usuario.sucursalId;
  } else if (pedida) {
    validarId(pedida);
    filtro.sucursalId = pedida;
  }

  const equipos = await Equipo.find(filtro);
  res.json(equipos);
});

app.get("/api/equipos/:id", requireAuth, async (req, res) => {
  validarId(req.params.id);
  const equipo = await Equipo.findById(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");
  comprobarSucursal(req, equipo.sucursalId);
  res.json(equipo);
});

// crea equipo ->administrador
app.post("/api/equipos", requireRol("administrador"), async (req, res) => {
  const body = req.body || {};
  if (!textoValido(body.nombre)) {
    throw errorHttp(400, "El nombre del equipo es obligatorio");
  }
  if (!TIPOS_EQUIPO.includes(body.tipo)) {
    throw errorHttp(400, "Tipo de equipo invalido");
  }
  validarId(body.sucursalId);
  const sucursal = await Sucursal.exists({ _id: body.sucursalId });
  if (!sucursal) throw errorHttp(404, "Sucursal no encontrada");

  const equipo = await Equipo.create({
    nombre: body.nombre.trim(),
    tipo: body.tipo,
    sucursalId: body.sucursalId,
    estado: "Sin fallas"
  });
  res.status(201).json(equipo);
});


app.patch("/api/equipos/:id/datos", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  const equipo = await Equipo.findById(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");

  const body = req.body || {};
  if (body.nombre !== undefined) {
    if (!textoValido(body.nombre)) throw errorHttp(400, "Nombre invalido");
    equipo.nombre = body.nombre.trim();
  }
  if (body.tipo !== undefined) {
    if (!TIPOS_EQUIPO.includes(body.tipo)) throw errorHttp(400, "Tipo invalido");
    equipo.tipo = body.tipo;
  }
  if (body.sucursalId !== undefined && String(body.sucursalId) !== String(equipo.sucursalId)) {
    validarId(body.sucursalId);
    const sucursal = await Sucursal.exists({ _id: body.sucursalId });
    if (!sucursal) throw errorHttp(404, "Sucursal no encontrada");
    const conHistorial = await Falla.exists({ equipoId: equipo._id });
    if (conHistorial) {
      throw errorHttp(409, "No puedes mover un equipo con historial de fallas");
    }
    equipo.sucursalId = body.sucursalId;
  }
  await equipo.save();
  res.json(equipo);
});


app.patch("/api/equipos/:id/estado", requireRol("soporte"), async (req, res) => {
  validarId(req.params.id);
  const body = req.body || {};
  const estado = body.estado;
  const descripcion = body.descripcion || body.motivo;

  if (!ESTADOS_EQUIPO.includes(estado)) {
    throw errorHttp(400, "Estado invalido");
  }
  const equipo = await Equipo.findById(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");

  const abierta = await Falla.findOne({
    equipoId: equipo._id,
    estado: { $ne: "Resuelta" }
  });

  

  if (estado !== "Sin fallas" && !abierta) {
    if (!textoValido(descripcion, 1000)) {
      throw errorHttp(400, "Describe la falla para cambiar este estado");
    }
  }

  if (estado === "Sin fallas") {
    
    await Falla.updateMany(
      { equipoId: equipo._id, estado: { $ne: "Resuelta" } },
      { estado: "Resuelta", fechaResolucion: new Date() }
    );
  } else if (!abierta) {
    
    await Falla.create({
      equipoId: equipo._id,
      descripcion: descripcion.trim(),
      estado: "Pendiente"
    });
  }

  equipo.estado = estado;
  await equipo.save();
  res.json(equipo);
});

// esto eliminar equipo ->administrador
app.delete("/api/equipos/:id", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  const conHistorial = await Falla.exists({ equipoId: req.params.id });
  if (conHistorial) {
    throw errorHttp(409, "No puedes eliminar un equipo con historial de fallas");
  }
  const equipo = await Equipo.findByIdAndDelete(req.params.id);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");
  res.status(204).end();
});




// las fallitas
app.get("/api/fallas", requireRol("soporte", "administrador"), async (req, res) => {
  const filtro = {};
  if (req.query.equipoId) {
    validarId(req.query.equipoId);
    filtro.equipoId = req.query.equipoId;
  } else if (req.query.sucursalId) {
    validarId(req.query.sucursalId);
    const ids = await Equipo.find({ sucursalId: req.query.sucursalId }).distinct("_id");
    filtro.equipoId = { $in: ids };
  }
  const fallas = await Falla.find(filtro)
    .populate({
      path: "equipoId",
      select: "nombre tipo estado sucursalId",
      populate: { path: "sucursalId", select: "nombre direccion" }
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

// el encargado reporta una falla en un equipo de su sucursal
app.post("/api/fallas", requireRol("encargado"), async (req, res) => {
  const body = req.body || {};
  validarId(body.equipoId);
  if (!textoValido(body.descripcion, 1000)) {
    throw errorHttp(400, "La descripcion es obligatoria");
  }
  const equipo = await Equipo.findById(body.equipoId);
  if (!equipo) throw errorHttp(404, "Equipo no encontrado");
  comprobarSucursal(req, equipo.sucursalId);

  const abierta = await Falla.exists({
    equipoId: equipo._id,
    estado: { $ne: "Resuelta" }
  });
  if (abierta || equipo.estado !== "Sin fallas") {
    throw errorHttp(409, "El equipo ya tiene una falla activa");
  }

  const falla = await Falla.create({
    equipoId: equipo._id,
    descripcion: body.descripcion.trim(),
    estado: "Pendiente"
  });
  equipo.estado = "Con fallas";
  await equipo.save();
  res.status(201).json(falla);
});

// el soporte cambia el avance de una falla
app.patch("/api/fallas/:id", requireRol("soporte"), async (req, res) => {
  validarId(req.params.id);
  const body = req.body || {};
  if (!ESTADOS_FALLA.includes(body.estado)) {
    throw errorHttp(400, "Estado de falla invalido");
  }
  const falla = await Falla.findById(req.params.id);
  if (!falla) throw errorHttp(404, "Falla no encontrada");
  if (falla.estado === "Resuelta") {
    throw errorHttp(409, "La falla ya esta resuelta");
  }
  const equipo = await Equipo.findById(falla.equipoId);
  if (!equipo) throw errorHttp(409, "La falla no tiene un equipo existente");

  falla.estado = body.estado;
  if (body.estado === "Resuelta") {
    falla.fechaResolucion = new Date();
    const otraAbierta = await Falla.exists({
      _id: { $ne: falla._id },
      equipoId: equipo._id,
      estado: { $ne: "Resuelta" }
    });
    if (!otraAbierta) {
      equipo.estado = "Sin fallas";
    }
  }
  await falla.save();
  await equipo.save();
  res.json(falla);
});



// los usuarios
async function sucursalParaRol(rol, sucursalId) {
  if (rol !== "encargado") return null;
  validarId(sucursalId);
  const existe = await Sucursal.exists({ _id: sucursalId });
  if (!existe) throw errorHttp(404, "Sucursal del encargado no encontrada");
  return sucursalId;
}

app.post("/api/usuarios", requireRol("administrador"), async (req, res) => {
  const body = req.body || {};
  if (!textoValido(body.nombre)) throw errorHttp(400, "Nombre invalido");
  if (!textoValido(body.correo, 100) || !EMAIL_RE.test(body.correo.trim())) {
    throw errorHttp(400, "Correo invalido");
  }
  if (!ROLES.includes(body.rol)) throw errorHttp(400, "Rol invalido");
  if (!passwordValida(body.password)) {
    throw errorHttp(400, "La contrasena debe tener 8 o mas caracteres, mayuscula, minuscula y numero");
  }
  const sucursalId = await sucursalParaRol(body.rol, body.sucursalId);

  const user = await User.create({
    nombre: body.nombre.trim(),
    correo: body.correo.trim().toLowerCase(),
    rol: body.rol,
    sucursalId: sucursalId,
    activo: true,
    passwordHash: await argon2.hash(body.password)
  });
  res.status(201).json(await User.findById(user._id));
});

app.patch("/api/usuarios/:id", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  const user = await User.findById(req.params.id);
  if (!user) throw errorHttp(404, "Usuario no encontrado");

  const body = req.body || {};
  let rol = user.rol;
  if (body.rol !== undefined) rol = body.rol;
  let activo = user.activo;
  if (body.activo !== undefined) activo = body.activo;

  if (!ROLES.includes(rol)) throw errorHttp(400, "Rol invalido");
  if (typeof activo !== "boolean") throw errorHttp(400, "Activo debe ser verdadero o falso");

  const esElMismo = String(user._id) === req.usuario.id;
  if (esElMismo && (rol !== "administrador" || activo === false)) {
    throw errorHttp(409, "No puedes quitarte tus propios permisos");
  }
  if (body.nombre !== undefined) {
    if (!textoValido(body.nombre)) throw errorHttp(400, "Nombre invalido");
    user.nombre = body.nombre.trim();
  }
  if (body.correo !== undefined) {
    if (!textoValido(body.correo, 100) || !EMAIL_RE.test(body.correo.trim())) {
      throw errorHttp(400, "Correo invalido");
    }
    user.correo = body.correo.trim().toLowerCase();
  }
  if (body.password !== undefined) {
    if (!passwordValida(body.password)) throw errorHttp(400, "Contrasena invalida");
    user.passwordHash = await argon2.hash(body.password);
  }

  let sucursalId = user.sucursalId;
  if (body.sucursalId !== undefined) sucursalId = body.sucursalId;
  user.sucursalId = await sucursalParaRol(rol, sucursalId);
  user.rol = rol;
  user.activo = activo;

  await user.save();
  res.json(await User.findById(user._id).populate("sucursalId", "nombre"));
});




app.delete("/api/usuarios/:id", requireRol("administrador"), async (req, res) => {
  validarId(req.params.id);
  if (req.params.id === req.usuario.id) {
    throw errorHttp(409, "No puedes desactivar tu propia cuenta");
  }
  const user = await User.findByIdAndUpdate(req.params.id, { activo: false }, { new: true });
  if (!user) throw errorHttp(404, "Usuario no encontrado");
  res.json(user);
});

//  frontend->build de react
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

//los errores
app.use((req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});

app.use((err, req, res, next) => {
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: "Dato duplicado" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON invalido" });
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
    console.log("Servidor MarketOps iniciado en http://127.0.0.1:" + PORT);
  });
} catch (err) {
  console.error("No se pudo conectar a MongoDB:", err.message);
  process.exitCode = 1;
}