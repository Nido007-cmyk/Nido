/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// «Denunciar a un contacto» del relevo: el borrador lleva el nombre del
// contacto y solo el principio de su huella pública; NUNCA el contenido
// de la conversación (privacidad de las dos partes). Nada sale sin que
// el usuario revise y envíe el correo (solo se construye un mailto).
import { describe, expect, it } from "vitest";
import { buildPeerReportMailto } from "./reportPeer";
import { REPORT_ADDRESS } from "../ui/reportAnswer";

const parse = (url: string) => {
  const [head, query] = url.split("?");
  const p = new URLSearchParams(query.replace(/\+/g, "%2B"));
  return { to: head.replace("mailto:", ""), subject: p.get("subject") ?? "", body: p.get("body") ?? "" };
};

const PK = "0123456789abcdeffedcba9876543210" + "00".repeat(16);

describe("reportPeer", () => {
  it("es/en/pt: nombre, huella recortada, versión y aviso de revisar", () => {
    for (const [lang, word] of [["es", "Revisa"], ["en", "Review"], ["pt", "Revise"]] as const) {
      const m = parse(buildPeerReportMailto({ contactName: "Rubén", peerPkHex: PK, lang, version: "0.1.141" }));
      expect(m.to).toBe(REPORT_ADDRESS);
      expect(m.subject).toContain("NIDO");
      expect(m.body.startsWith(word)).toBe(true);
      expect(m.body).toContain("Rubén");
      expect(m.body).toContain("0.1.141");
    }
  });

  it("solo viajan los primeros 16 caracteres de la huella, nunca la clave entera", () => {
    const m = parse(buildPeerReportMailto({ contactName: "Ana", peerPkHex: PK, lang: "es", version: "1" }));
    expect(m.body).toContain(`${PK.slice(0, 16)}…`);
    expect(m.body).not.toContain(PK);
    expect(m.body).not.toContain(PK.slice(16, 32));
  });

  it("el borrador declara que no incluye los mensajes", () => {
    const es = parse(buildPeerReportMailto({ contactName: "Ana", peerPkHex: PK, lang: "es", version: "1" }));
    expect(es.body).toContain("no incluye tus mensajes");
    const en = parse(buildPeerReportMailto({ contactName: "Ana", peerPkHex: PK, lang: "en", version: "1" }));
    expect(en.body).toContain("does not include your messages");
    const pt = parse(buildPeerReportMailto({ contactName: "Ana", peerPkHex: PK, lang: "pt", version: "1" }));
    expect(pt.body).toContain("não inclui suas mensagens");
  });

  it("lengua desconocida → inglés", () => {
    const m = parse(buildPeerReportMailto({ contactName: "Ana", peerPkHex: PK, lang: "fr", version: "1" }));
    expect(m.body.startsWith("Review")).toBe(true);
  });
});
