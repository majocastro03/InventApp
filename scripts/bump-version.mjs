/**
 * Sube la versión de la app en los tres archivos que tienen que ir sincronizados:
 *
 *   src-tauri/tauri.conf.json  -> la que usa el instalador (fuente de verdad)
 *   src-tauri/Cargo.toml       -> metadata del binario
 *   package.json               -> versión del paquete npm
 *
 * Uso:
 *   npm run version:bump -- 1.0.1     versión explícita
 *   npm run version:bump -- patch     1.0.0 -> 1.0.1
 *   npm run version:bump -- minor     1.0.0 -> 1.1.0
 *   npm run version:bump -- major     1.0.0 -> 2.0.0
 *   npm run version:bump              solo muestra las versiones actuales
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const TAURI_CONF = join(ROOT, "src-tauri", "tauri.conf.json");
const CARGO_TOML = join(ROOT, "src-tauri", "Cargo.toml");
const PACKAGE_JSON = join(ROOT, "package.json");

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

function fail(message) {
  console.error(`\n  ERROR  ${message}\n`);
  process.exit(1);
}

function read(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    fail(`No se pudo leer ${path}`);
  }
}

/**
 * Reemplaza el primer `"version": "..."` del JSON con una sustitución puntual,
 * en vez de reescribir el archivo con JSON.stringify: así el diff queda en una
 * sola línea y no se altera el formato ni el orden de las claves.
 */
function replaceJsonVersion(text, next) {
  const pattern = /("version"\s*:\s*")([^"]*)(")/;
  const match = text.match(pattern);
  if (!match) return null;
  return { current: match[2], text: text.replace(pattern, `$1${next}$3`) };
}

/**
 * En Cargo.toml hay varios `version = "..."` (uno por dependencia), así que hay
 * que ubicar el de la sección [package] y no el primero que aparezca.
 */
function replaceCargoVersion(text, next) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  let section = "";
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].match(/^\s*\[([^\]]+)\]/);
    if (header) {
      section = header[1];
      continue;
    }
    if (section !== "package") continue;

    const version = lines[i].match(/^(\s*version\s*=\s*")([^"]*)(".*)$/);
    if (version) {
      current = version[2];
      lines[i] = `${version[1]}${next}${version[3]}`;
      break;
    }
  }

  if (current === null) return null;
  return { current, text: lines.join(eol) };
}

function parse(version) {
  const match = version.match(SEMVER);
  if (!match) return null;
  return match.slice(1, 4).map(Number);
}

function compare(a, b) {
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

function bump(version, kind) {
  const [major, minor, patch] = parse(version);
  if (kind === "major") return `${major + 1}.0.0`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

// --- Estado actual -----------------------------------------------------------

const files = [
  { label: "tauri.conf.json", path: TAURI_CONF, text: read(TAURI_CONF), replace: replaceJsonVersion },
  { label: "Cargo.toml", path: CARGO_TOML, text: read(CARGO_TOML), replace: replaceCargoVersion },
  { label: "package.json", path: PACKAGE_JSON, text: read(PACKAGE_JSON), replace: replaceJsonVersion },
];

// Se hace una pasada en seco con la versión actual para leer cada valor sin escribir nada.
for (const file of files) {
  const probe = file.replace(file.text, "0.0.0");
  if (!probe) fail(`No se encontró el campo de versión en ${file.label}`);
  file.current = probe.current;
}

const source = files[0].current; // tauri.conf.json manda
const desynced = files.filter((f) => f.current !== source);

if (desynced.length > 0) {
  console.warn(
    `\n  AVISO  Las versiones no coinciden entre archivos:\n` +
      files.map((f) => `           ${f.current.padEnd(10)} ${f.label}`).join("\n") +
      `\n         Se tomará ${source} (tauri.conf.json) como referencia y quedarán todas iguales.\n`
  );
}

// --- Versión objetivo --------------------------------------------------------

const arg = process.argv[2];

if (!arg) {
  console.log(`\n  Versión actual: ${source}\n`);
  console.log(`  Para subirla:`);
  console.log(`    npm run version:bump -- patch      ${source} -> ${bump(source, "patch")}`);
  console.log(`    npm run version:bump -- minor      ${source} -> ${bump(source, "minor")}`);
  console.log(`    npm run version:bump -- major      ${source} -> ${bump(source, "major")}`);
  console.log(`    npm run version:bump -- 1.2.3      versión explícita\n`);
  process.exit(0);
}

if (!parse(source)) {
  fail(`La versión actual en tauri.conf.json ("${source}") no tiene formato X.Y.Z`);
}

let next;
if (arg === "patch" || arg === "minor" || arg === "major") {
  next = bump(source, arg);
} else if (SEMVER.test(arg)) {
  next = arg;
} else {
  fail(`"${arg}" no es válido. Usá X.Y.Z (ej. 1.0.1) o patch | minor | major`);
}

if (compare(next, source) < 0) {
  fail(
    `${next} es anterior a la versión actual (${source}).\n` +
      `         El instalador de Windows no actualiza hacia atrás: el cliente quedaría en ${source}.`
  );
}

if (compare(next, source) === 0) {
  fail(`Ya estás en ${source}. Elegí una versión mayor.`);
}

// --- Escritura ---------------------------------------------------------------

for (const file of files) {
  const result = file.replace(file.text, next);
  writeFileSync(file.path, result.text, "utf8");
  console.log(`  ${file.current.padEnd(10)} ->  ${next.padEnd(10)} ${file.label}`);
}

console.log(`\n  Versión ${next} lista. Siguientes pasos:\n`);
console.log(`    npx tsc --noEmit`);
console.log(`    npm run tauri build -- --bundles nsis`);
console.log(`\n  El instalador queda en:`);
console.log(`    src-tauri\\target\\release\\bundle\\nsis\\InventApp_${next}_x64-setup.exe\n`);
console.log(`  Después de compilar, para dejar registro de qué versión tiene el cliente:\n`);
console.log(`    git commit -am "chore: versión ${next}"`);
console.log(`    git tag v${next}`);
console.log(`    git push --tags\n`);
