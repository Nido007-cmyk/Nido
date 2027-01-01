#!/usr/bin/env node
// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Firma latest-version.json, el fichero que dice a la app cuál es la versión
// más nueva (src/models/latestVersion.ts). Lo corre la casa, con la clave del
// catálogo, DESPUÉS de publicar la release:
//
//   NIDO_MANIFEST_SIGN_KEY=…/nido-manifest-sign.key node scripts/sign-latest-version.mjs v0.1.165-alpha
//   node scripts/sign-latest-version.mjs --verify     # sin clave
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../latest-version.json", import.meta.url));
const trust = readFileSync(new URL("../src/models/manifestTrust.ts", import.meta.url), "utf8");
const PUB = /NIDO_MANIFEST_PUBLIC_KEY_BASE64 =\s*"([^"]+)"/.exec(trust)[1];
// La misma frase que latestVersionMessage; latestVersion.test.ts comprueba que no se separen.
const message = (v) => Buffer.from(`nido-latest-app-version:1\n${v.latestAppVersion}\n${v.tag}`, "utf8");
const publicKey = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(PUB, "base64")]), format: "der", type: "spki" });
const fail = (m) => {
  console.error(`FAIL: ${m}`);
  process.exit(1);
};

const arg = process.argv[2];
if (arg === "--verify") {
  const v = JSON.parse(readFileSync(FILE, "utf8"));
  if (!verify(null, message(v), publicKey, Buffer.from(v.signature, "base64"))) fail("la firma de latest-version.json no es válida");
  console.log(`OK: ${v.latestAppVersion} (${v.tag})`);
} else {
  const m = /^v(\d+\.\d+\.\d+)(?:-[a-z0-9.]{1,20})?$/.exec(arg ?? "");
  if (!m) fail("di la etiqueta de la release, p. ej. v0.1.165-alpha");
  const keyPath = process.env.NIDO_MANIFEST_SIGN_KEY;
  if (!keyPath) fail("falta NIDO_MANIFEST_SIGN_KEY, la ruta de la clave privada");
  const v = { latestAppVersion: m[1], tag: arg };
  const signature = sign(null, message(v), createPrivateKey(readFileSync(keyPath, "utf8")));
  if (!verify(null, message(v), publicKey, signature)) fail("esa clave no es la del catálogo");
  writeFileSync(FILE, `${JSON.stringify({ ...v, signature: signature.toString("base64") }, null, 2)}\n`);
  console.log(`OK: latest-version.json dice ${v.latestAppVersion}`);
}
