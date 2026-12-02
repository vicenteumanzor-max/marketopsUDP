import { useState } from "react";
import { api } from "./api.js";

export default function Login({ onLogin }) {
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      onLogin(await api("/login", { method: "POST", body: { correo, password } }));
    } catch (err) {
      setError(err.status === 401 ? "Correo o contraseña incorrectos" : err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login">
      <h1>MarketOps</h1>
      <p>Monitoreo de equipos en sucursal</p>
      <form onSubmit={enviar}>
        <label htmlFor="correo">Correo</label>
        <input id="correo" type="email" required autoComplete="username"
          value={correo} onChange={(e) => setCorreo(e.target.value)} />
        <label htmlFor="password">Contraseña</label>
        <input id="password" type="password" required autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" disabled={enviando}>
          {enviando ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
    </main>
  );
}

