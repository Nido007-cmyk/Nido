// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

import { X509Certificate } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { FILES, ISRG_ROOT_X1, setNetworkConfig } = require("./withDownloadCertificate.js");

describe("withDownloadCertificate", () => {
  it("la raíz es ISRG Root X1, la de Let's Encrypt, y no otra", () => {
    const cert = new X509Certificate(ISRG_ROOT_X1);
    expect(cert.subject).toContain("CN=ISRG Root X1");
    // La huella que publica Let's Encrypt.
    expect(cert.fingerprint256.replace(/:/g, "").toLowerCase()).toBe(
      "96bcec06264976f37460779acf28c5a7cfe8a3c0aae11a8ffcee05c0bddf08c6",
    );
    expect(ISRG_ROOT_X1.match(/BEGIN CERTIFICATE/g)).toHaveLength(1);
  });

  it("la app publicada confía en el sistema y en esa raíz, y nada va sin cifrar", () => {
    const xml = FILES["main/res/xml/network_security_config.xml"];
    expect(xml.match(/certificates src="[^"]+"/g)).toEqual([
      'certificates src="system"',
      'certificates src="@raw/isrg_root_x1"',
    ]);
    expect(xml).toContain('cleartextTrafficPermitted="false"');
    expect(xml).not.toContain("user");
  });

  it("solo las compilaciones de desarrollo permiten http, que es como hablan con Metro", () => {
    const open = Object.keys(FILES).filter((f) => FILES[f].includes('cleartextTrafficPermitted="true"'));
    expect(open).toEqual([
      "debug/res/xml/network_security_config.xml",
      "debugOptimized/res/xml/network_security_config.xml",
    ]);
  });

  it("apunta el manifiesto al fichero, y avisa si no hay <application>", () => {
    const m = setNetworkConfig({ manifest: { application: [{ $: {} }] } });
    expect(m.manifest.application[0].$["android:networkSecurityConfig"]).toBe("@xml/network_security_config");
    expect(() => setNetworkConfig({ manifest: {} })).toThrow(/application/);
  });
});
