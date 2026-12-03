// LAP Cerebro en un NAS (Docker). Hace lo mismo que la app en el PC servidor:
// arranca el servidor solo, responde a los PC que lo buscan en la red y se actualiza solo
// con cada versión publicada en GitHub Releases.
//
//   node /data/cerebro.js                         arranca el servidor (lo usa docker-compose.yml)
//   node /data/cerebro.js maestro correo clave "Nombre"   crea o recupera el perfil maestro
//   node /data/cerebro.js clave correo clave-nueva        cambia la contraseña de una persona
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");
const { createHost, health } = require("./host");

const DATA = process.env.DATA_DIR || "/data";
const APP = path.join(DATA, "app");
const REPO = process.env.LAP_REPO || "Diegondre18/REA";
const LATEST_URL = process.env.LAP_LATEST_URL || `https://api.github.com/repos/${REPO}/releases/latest`;
const DOWNLOAD_BASE = process.env.LAP_DOWNLOAD_BASE || `https://github.com/${REPO}/releases/download`;
const PB_BASE = process.env.PB_DOWNLOAD_BASE || "https://github.com/pocketbase/pocketbase/releases/download";
const CHECK_HOURS = Number(process.env.LAP_CHECK_HOURS || 0.5); // cada 30 minutos
const ARCH = { x64: "amd64", arm64: "arm64", arm: "armv7" }[process.arch] || "amd64";

const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);
const read = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { return ""; } };

async function download(url, file) {
  const res = await fetch(url, { headers: { "User-Agent": "lap-cerebro-nas" }, redirect: "follow" });
  if (!res.ok) throw new Error(`${url} respondió ${res.status}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}
const unzip = (zip, dir) => { fs.mkdirSync(dir, { recursive: true }); execFileSync("unzip", ["-o", "-q", zip, "-d", dir]); };

// Instala la última versión publicada si es distinta de la instalada.
// Devuelve { changed, selfChanged }: selfChanged indica que cambió este mismo programa.
async function installLatest() {
  const res = await fetch(LATEST_URL, { headers: { "User-Agent": "lap-cerebro-nas", Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`no se pudo consultar la última versión (${res.status})`);
  const tag = (await res.json()).tag_name;
  if (!tag) throw new Error("la respuesta no trae versión");
  if (tag === read(path.join(APP, "VERSION")) && fs.existsSync(path.join(APP, "bin", "pocketbase"))) return { changed: false };

  log(`instalando la versión ${tag}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lap-"));
  try {
    await download(`${DOWNLOAD_BASE}/${tag}/LAP-Cerebro-Reglas.zip`, path.join(tmp, "reglas.zip"));
    unzip(path.join(tmp, "reglas.zip"), path.join(tmp, "nuevo"));
    const nuevo = path.join(tmp, "nuevo");
    const pbVersion = read(path.join(nuevo, "PB_VERSION"));
    fs.mkdirSync(path.join(APP, "bin"), { recursive: true });
    if (pbVersion && (pbVersion !== read(path.join(APP, "PB_VERSION")) || !fs.existsSync(path.join(APP, "bin", "pocketbase")))) {
      log(`descargando PocketBase ${pbVersion} (${ARCH})`);
      await download(`${PB_BASE}/v${pbVersion}/pocketbase_${pbVersion}_linux_${ARCH}.zip`, path.join(tmp, "pb.zip"));
      unzip(path.join(tmp, "pb.zip"), path.join(tmp, "pb"));
      fs.copyFileSync(path.join(tmp, "pb", "pocketbase"), path.join(APP, "bin", "pocketbase.nuevo"));
      fs.chmodSync(path.join(APP, "bin", "pocketbase.nuevo"), 0o755);
      fs.renameSync(path.join(APP, "bin", "pocketbase.nuevo"), path.join(APP, "bin", "pocketbase"));
      fs.writeFileSync(path.join(APP, "PB_VERSION"), pbVersion);
    }
    for (const dir of ["pb_migrations", "pb_hooks"]) {
      fs.rmSync(path.join(APP, dir), { recursive: true, force: true });
      fs.cpSync(path.join(nuevo, dir), path.join(APP, dir), { recursive: true });
    }
    // Este mismo programa también se actualiza; Docker lo vuelve a arrancar ya actualizado.
    let selfChanged = false;
    for (const f of ["cerebro.js", "host.js"]) {
      const src = path.join(nuevo, "nas", f);
      if (fs.existsSync(src) && read(src) !== read(path.join(DATA, f))) { fs.copyFileSync(src, path.join(DATA, f)); selfChanged = true; }
    }
    fs.writeFileSync(path.join(APP, "VERSION"), tag);
    log(`versión ${tag} instalada`);
    return { changed: true, selfChanged };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// Respaldo diario del estudio: el servidor hace una copia completa y queda en la carpeta
// cerebro/respaldos del NAS (o en RESPALDO_DIR si se monta otro disco). Se guardan las últimas 30
// y cada intento se registra, para que Dirección vea en la app cuándo fue el último.
const RESPALDO_DIR = process.env.RESPALDO_DIR || path.join(DATA, "respaldos");
const RESPALDO_KEEP = Number(process.env.RESPALDO_KEEP || 30);
const RESPALDO_STATE = path.join(DATA, "respaldo.json");
const crypto = require("crypto");
function respaldoKey() {
  const f = path.join(DATA, "pb_data", "lap_respaldo.key");
  const k = read(f);
  if (k) return k;
  const n = crypto.randomBytes(24).toString("hex");
  fs.writeFileSync(f, n);
  return n;
}
async function respaldoCall(h, route, body) {
  const r = await fetch(h.localUrl + route, { method: "POST", headers: { "content-type": "application/json", "X-Lap-Respaldo": respaldoKey() }, body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || "el servidor respondió " + r.status);
  return data;
}
async function respaldar(h, motivo) {
  const destino = process.env.RESPALDO_DIR ? RESPALDO_DIR : "carpeta cerebro/respaldos del NAS";
  const result = { at: new Date().toISOString(), ok: false, motivo, archivo: "", tamano: 0, destino, error: "" };
  try {
    fs.mkdirSync(RESPALDO_DIR, { recursive: true });
    const { name } = await respaldoCall(h, "/api/lap/respaldo/crear");
    const src = path.join(DATA, "pb_data", "backups", name);
    const dest = path.join(RESPALDO_DIR, name);
    fs.copyFileSync(src, dest + ".parcial");
    const a = fs.statSync(src).size, b = fs.statSync(dest + ".parcial").size;
    if (a !== b || !b) throw new Error("La copia quedó incompleta.");
    fs.renameSync(dest + ".parcial", dest);
    fs.rmSync(src, { force: true }); fs.rmSync(src + ".attrs", { force: true });
    const old = fs.readdirSync(RESPALDO_DIR).filter((n) => /^lap_\d{8}_\d{6}\.zip$/.test(n)).sort().reverse().slice(RESPALDO_KEEP);
    for (const n of old) fs.rmSync(path.join(RESPALDO_DIR, n), { force: true });
    Object.assign(result, { ok: true, archivo: name, tamano: b });
    fs.writeFileSync(RESPALDO_STATE, JSON.stringify({ lastOk: result.at }));
    log(`respaldo listo: ${name} (${Math.round(b / 1024)} KB)`);
  } catch (e) {
    result.error = /ENOSPC/.test(e.message) ? "No hay espacio en el NAS para el respaldo." : "No se pudo hacer el respaldo en el NAS: " + e.message.split("\n")[0].slice(0, 200);
    log(result.error);
  }
  await respaldoCall(h, "/api/lap/respaldo/resultado", result).catch((e) => log("no se pudo registrar el respaldo: " + e.message));
  return result;
}
// Uno al día; si el último falló o el NAS estuvo apagado, se intenta en la siguiente revisión (cada 30 min).
async function respaldoSiToca(h) {
  let st = {};
  try { st = JSON.parse(read(RESPALDO_STATE) || "{}"); } catch (e) { /* primera vez */ }
  if (st.lastOk && Date.now() - Date.parse(st.lastOk) < 22 * 3600e3) return;
  await respaldar(h, "auto");
}

function makeHost() {
  return createHost({
    bin: path.join(APP, "bin", "pocketbase"),
    dataDir: path.join(DATA, "pb_data"),
    migrationsDir: path.join(APP, "pb_migrations"),
    hooksDir: path.join(APP, "pb_hooks"),
    logFile: path.join(DATA, "servidor.log"),
  });
}

async function serve() {
  try {
    const u = await installLatest();
    // Si cambió este mismo programa, se reinicia para usar ya la versión nueva (Docker lo vuelve a arrancar).
    if (u.selfChanged) { log("reiniciando con la versión nueva"); process.exit(0); }
  } catch (e) {
    if (!fs.existsSync(path.join(APP, "bin", "pocketbase"))) { log("no se pudo instalar el servidor: " + e.message + ". Se reintenta en 1 minuto."); setTimeout(() => process.exit(1), 60000); return; }
    log("sin conexión para buscar versiones nuevas (" + e.message + "); sigue la versión instalada");
  }
  let host = makeHost();
  const r = await host.start(180000);
  if (!r.ok) { log("el servidor no arrancó: " + r.error); setTimeout(() => process.exit(1), 30000); return; }
  log(`servidor listo en el puerto ${host.PORT} (${host.status().addresses.join(", ") || "sin red"}) · versión ${read(path.join(APP, "VERSION"))}`);

  try { const res = await host.resumen(); if (res) log(res); } catch (e) { /* no es grave */ }
  if (process.env.CLAVE_EMAIL && process.env.CLAVE_PASSWORD) {
    const c = await host.clave(process.env.CLAVE_EMAIL, process.env.CLAVE_PASSWORD);
    log("cambio de contraseña: " + c.message);
  }
  // clave.txt en la carpeta del NAS: una línea "correo contraseña-nueva" por persona.
  // Se revisa cada 20 segundos; al aplicarlo, el archivo se borra para que la clave no quede escrita.
  const claveFile = path.join(DATA, "clave.txt");
  const revisarClave = async () => {
    if (!fs.existsSync(claveFile)) return;
    const lines = read(claveFile).replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
    try { fs.rmSync(claveFile, { force: true }); } catch (e) { /* sin permiso */ }
    if (!lines.length) { log("clave.txt estaba vacío: escribe el correo y la contraseña nueva separados por un espacio"); return; }
    for (const l of lines) {
      const [email, ...pw] = l.split(/[\s,;]+/);
      const r = await host.clave(email, pw.join(" ")).catch((e) => ({ message: e.message }));
      log("cambio de contraseña: " + r.message);
    }
  };
  await revisarClave();
  setInterval(() => revisarClave().catch((e) => log("clave.txt: " + e.message)), 20000);
  // Respaldo diario (al arrancar, si toca, y luego se revisa cada media hora).
  setTimeout(() => respaldoSiToca(host).catch((e) => log("respaldo: " + e.message)), 60000);
  setInterval(() => respaldoSiToca(host).catch((e) => log("respaldo: " + e.message)), 30 * 60000);
  if (process.env.MAESTRO_EMAIL && process.env.MAESTRO_PASSWORD) {
    const m = await host.maestro(process.env.MAESTRO_EMAIL, process.env.MAESTRO_PASSWORD, process.env.MAESTRO_NAME || "Soporte LAP");
    log("perfil maestro: " + m.message);
  }

  setInterval(async () => {
    try {
      const u = await installLatest();
      if (!u.changed) return;
      host.stop();
      if (u.selfChanged) { log("reiniciando con la versión nueva"); process.exit(0); }
      host = makeHost();
      const again = await host.start(180000);
      if (again.ok) log("servidor actualizado y en marcha");
      else { log("el servidor no arrancó tras actualizar: " + again.error + ". Se reinicia el contenedor."); process.exit(1); }
    } catch (e) { log("búsqueda de versiones: " + e.message); }
  }, CHECK_HOURS * 3600 * 1000);

  // Vigilante: si el servidor deja de responder 3 minutos seguidos (se colgó, no arrancó tras una
  // actualización, el NAS estuvo muy lento…), el contenedor se reinicia solo y vuelve a arrancar.
  let fallos = 0;
  setInterval(async () => {
    if (await health(r.url, 10000)) { fallos = 0; return; }
    fallos += 1;
    log(`el servidor no responde (${fallos}/3)`);
    if (fallos >= 3) { log("reiniciando el contenedor para recuperar el servidor"); host.stop(); process.exit(1); }
  }, Number(process.env.LAP_WATCH_MS || 60000));

  const stop = () => { host.stop(); process.exit(0); };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

async function maestro([email, password, ...name]) {
  if (!email || !password) { console.log('Uso: node /data/cerebro.js maestro correo contraseña "Nombre"'); process.exit(1); }
  const r = await makeHost().maestro(email, password, name.join(" ") || "Soporte LAP");
  console.log(r.message);
  process.exit(r.ok ? 0 : 1);
}

async function clave([email, password]) {
  if (!email || !password) { console.log("Uso: node /data/cerebro.js clave correo contraseña-nueva"); process.exit(1); }
  const r = await makeHost().clave(email, password);
  console.log(r.message);
  process.exit(r.ok ? 0 : 1);
}

const [cmd, ...rest] = process.argv.slice(2);
(cmd === "maestro" ? maestro(rest) : cmd === "clave" ? clave(rest) : serve()).catch((e) => { log("error: " + e.message); process.exit(1); });
