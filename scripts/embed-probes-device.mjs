#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * embed-probes-device.mjs — captura el conjunto sonda de embeddings
 * (src/rag/embeddingProbes.json) EN EL TELÉFONO, con su motor real
 * (llama.rn) y el modelo de embeddings activo, para la puerta de
 * compatibilidad de embeddings (AGENTS.md, punto 10).
 *
 * Auditoría de la 0.1.143: scripts/embed-probes.mjs incrusta con
 * node-llama-cpp, así que con él solo la puerta nunca medía llama.rn —
 * al subir su pin, las dos capturas salían del mismo motor de escritorio
 * y la puerta pasaba siempre. Este script es el transporte (adb, como
 * scripts/eval-device.mjs); la captura la hace la app
 * (src/eval/embedProbeRequest.ts), solo en builds de desarrollo.
 *
 * Uso: npm run embed:probes:device -- --out <fichero.json> [--prefix "passage: "]
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import {
  EMBED_PROBES_USAGE,
  METRO_PORT,
  embedProbeCommands,
  isDebuggable,
  isPackageListed,
  newRequestId,
  parseAdbDevices,
  parseEmbedProbeArgs,
  selectDevice,
} from "./lib/eval-device-lib.mjs";

const POLL_MS = 3000;

const fail = (msg) => {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
};

function run(argv, { allowFail = false } = {}) {
  try {
    return execFileSync(argv[0], argv.slice(1), { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 });
  } catch (e) {
    if (allowFail) return null;
    throw new Error(`${argv.join(" ")} failed: ${(e.stderr || e.message || "").toString().trim()}`);
  }
}

async function metroRunning() {
  try {
    const res = await fetch(`http://localhost:${METRO_PORT}/status`, { signal: AbortSignal.timeout(3000) });
    return (await res.text()).includes("packager-status:running");
  } catch {
    return false;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let opts;
  try {
    opts = parseEmbedProbeArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`${e.message}\n\n${EMBED_PROBES_USAGE}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(EMBED_PROBES_USAGE);
    return;
  }

  const found = selectDevice(parseAdbDevices(run(["adb", "devices"])), opts.serial);
  if (found.error) fail(found.error);
  const adb = (...args) => ["adb", "-s", found.serial, ...args];
  if (!isPackageListed(run(adb("shell", `pm list packages ${opts.pkg}`)), opts.pkg)) {
    fail(`${opts.pkg} is not installed. Build and install the development app first (npx expo run:android).`);
  }
  if (!isDebuggable(run(adb("shell", `dumpsys package ${opts.pkg}`)))) {
    fail(`${opts.pkg} is not a debuggable build; the capture needs a development build (its files are read with run-as).`);
  }
  if (!(await metroRunning())) {
    fail(`Metro isn't running on localhost:${METRO_PORT}. Start it with \`make start\` and open the app on the chat screen.`);
  }
  run(adb("reverse", `tcp:${METRO_PORT}`, `tcp:${METRO_PORT}`));

  const requestId = newRequestId();
  const cmd = embedProbeCommands({ serial: found.serial, pkg: opts.pkg, requestId });
  run(cmd.writeRequest({ requestId, prefix: opts.prefix }));
  console.log(`✓ request ${requestId} written (prefix ${JSON.stringify(opts.prefix)}); waiting for the app (chat screen open, models ready)…`);

  const deadline = Date.now() + opts.timeoutMin * 60 * 1000;
  let status = null;
  while (Date.now() < deadline) {
    const text = run(cmd.readStatus, { allowFail: true });
    try {
      status = text ? JSON.parse(text) : null;
    } catch {
      status = null; // a medio escribir
    }
    if (status?.state === "done") break;
    if (status?.state === "failed") fail(`the app reported: ${status.error}`);
    await sleep(POLL_MS);
  }
  if (status?.state !== "done") fail(`no capture after ${opts.timeoutMin} minutes`);

  const json = run(cmd.readResult(status.resultPath));
  let capture;
  try {
    capture = JSON.parse(json);
  } catch {
    fail(`could not read ${status.resultPath}: ${json.trim().slice(0, 200)}`);
  }
  if (!Array.isArray(capture?.vectors) || capture.vectors.length === 0) fail("the capture has no vectors");
  let llamaRn = null;
  try {
    llamaRn = JSON.parse(readFileSync("node_modules/llama.rn/package.json", "utf8")).version;
  } catch {
    // sin node_modules: el fichero sigue sirviendo, sin la versión anotada
  }
  const out = { ...capture, llamaRn, device: found.serial, capturedAt: new Date().toISOString() };
  writeFileSync(opts.out, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`✓ ${capture.vectors.length} probes × ${capture.vectors[0]?.length ?? 0} dims (${capture.model}, llama.rn ${llamaRn ?? "?"}) → ${opts.out}`);
}

main().catch((e) => fail(e.message));
