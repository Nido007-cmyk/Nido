/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * terminology.test.ts — pulido 2026-12-08 (P6, lenguaje).
 *
 * INVARIANTES de nombre, para que no vuelvan a derivar:
 *
 * 1. La función de mensajes entre teléfonos se llama igual en todas
 *    partes: «Mensajes NIDO» / "NIDO messages" / "Mensagens NIDO" — el
 *    nombre que ya veía la persona en el atajo del lanzador y en el
 *    canal de notificaciones. Los términos y la puerta («relevo entre
 *    amigos» / "the friend relay" / "o repasse entre amigos") adoptan
 *    ese nombre; «relevo»/«repasse»/"relay" solo sobrevive donde
 *    describe el mecanismo de transporte (el salto de amigo en amigo
 *    de PRIVACY.md), nunca como nombre de la función.
 *
 * 2. Reportar y Denunciar quedan como los dejó la auditoría del cierre
 *    Play: en español, las respuestas se «Reportar» y los contactos se
 *    «Denunciar», sin cruces. En inglés una sola palabra ("Report")
 *    sirve a las dos familias, y en portugués también ("Denunciar"):
 *    se fija el estado de cada idioma tal como es, para que un cambio
 *    futuro sea una decisión y no una deriva.
 *
 * Ampliación (auditoría de la 0.1.143, 2026-12-09): la invariante 1
 * también cubre lo que el pulido no miró — ningún texto visible puede
 * llamar a la función «P2P» (una pantalla que no existe: la pestaña se
 * llama «NIDO» y la función, «Mensajes NIDO»), y los documentos de la
 * consola de Play y la sección viva de las notas de la alfa («What's
 * working», no el historial) tampoco conservan el nombre viejo. «P2P»
 * sigue vivo donde nombra la técnica (src/p2p, el servicio
 * NidoP2PService), nunca como nombre visible de la función.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

const ROOT = join(dirname(new URL(import.meta.url).pathname), "..", "..");
const PRIVACY = readFileSync(join(ROOT, "PRIVACY.md"), "utf8");

const LOCALES = [
  { id: "es", loc: es, name: "Mensajes NIDO", oldName: "relevo entre amigos", mechanismWord: "relevo" },
  { id: "en", loc: en, name: "NIDO messages", oldName: "friend relay", mechanismWord: "relay" },
  { id: "pt", loc: pt, name: "Mensagens NIDO", oldName: "repasse entre amigos", mechanismWord: "repasse" },
] as const;

function allStrings(node: unknown): string[] {
  if (typeof node === "string") return [node];
  if (node !== null && typeof node === "object") {
    return Object.values(node as Record<string, unknown>).flatMap(allStrings);
  }
  return [];
}

describe("P6: un solo nombre para la función de mensajes", () => {
  for (const { id, loc, name, oldName, mechanismWord } of LOCALES) {
    describe(id, () => {
      it("el nombre canónico es el del atajo y el canal de notificaciones", () => {
        expect((loc as any).notifications.messagesChannel).toBe(name);
        expect((loc as any).launch.shortcutP2P).toBe(name);
      });

      it("los términos y la puerta usan el nombre canónico", () => {
        expect((loc as any).nido.termsTitle).toContain(name);
        expect((loc as any).nido.termsBody).toContain(name);
        expect((loc as any).p2p.termsRequired).toContain(name);
      });

      it("el cuerpo de los términos ya no nombra la función con el mecanismo", () => {
        expect((loc as any).nido.termsBody.toLowerCase()).not.toContain(mechanismWord);
      });

      it("ningún texto del idioma conserva el nombre viejo de la función", () => {
        for (const s of allStrings(loc)) {
          expect(s.toLowerCase()).not.toContain(oldName);
        }
      });
    });
  }

  it("el respaldo en inglés del mensajero dice lo mismo que el local en.json", () => {
    const messenger = readFileSync(join(ROOT, "src", "p2p", "messenger.ts"), "utf8");
    expect(messenger).toContain(`"Before using NIDO messages, accept its terms in the NIDO tab."`);
    expect(messenger).not.toContain("friend relay");
    expect((en as any).p2p.termsRequired).toBe("Before using NIDO messages, accept its terms in the NIDO tab.");
  });

  it("ningún texto visible llama «P2P» a la función (la pantalla P2P no existe)", () => {
    for (const { id, loc } of LOCALES) {
      for (const s of allStrings(loc)) {
        expect(/\bP2P\b/.test(s), `${id}: ${s.slice(0, 60)}`).toBe(false);
      }
    }
  });

  it("los documentos de Play y la sección viva de las notas tampoco conservan el nombre viejo", () => {
    const oldNames = ["friend relay", "phone-to-phone relay", "relevo entre amigos", "repasse entre amigos"];
    const playDir = join(ROOT, "docs", "play");
    for (const f of readdirSync(playDir).filter((x) => x.endsWith(".md"))) {
      const text = readFileSync(join(playDir, f), "utf8").toLowerCase();
      for (const old of oldNames) {
        expect(text, `docs/play/${f}`).not.toContain(old);
      }
    }
    // Solo la sección viva: el historial de versiones es el registro de
    // su momento y no se reescribe.
    const notes = readFileSync(join(ROOT, "docs", "ALPHA_RELEASE_NOTES.md"), "utf8");
    const living = notes.split("## Earlier releases")[0].toLowerCase();
    for (const old of oldNames) {
      expect(living, "ALPHA_RELEASE_NOTES.md (What's working)").not.toContain(old);
    }
  });

  it("PRIVACY.md nombra la función igual en la sección de denuncias, y el mecanismo conserva su nombre", () => {
    expect(PRIVACY).toContain("In NIDO messages you can **block**");
    expect(PRIVACY).toContain("Before you use NIDO messages for the first time");
    expect(PRIVACY).toContain("En Mensajes NIDO puedes **bloquear**");
    expect(PRIVACY).toContain("Antes de usar Mensajes NIDO por primera vez");
    expect(PRIVACY).not.toContain("phone-to-phone relay");
    expect(PRIVACY).not.toContain("relevo de teléfono a teléfono");
    // El mecanismo de salto entre amigos es otra cosa y se sigue llamando así.
    expect(PRIVACY).toContain("Friend to friend (message relay)");
    expect(PRIVACY).toContain("De amigo en amigo (relevo de mensajes)");
  });
});

describe("P6: Reportar (respuestas) y Denunciar (contactos), sin deriva", () => {
  it("español: las respuestas se reportan y los contactos se denuncian, sin cruces", () => {
    const l = es as any;
    expect(l.chatScreen.reportAnswer).toBe("Reportar");
    expect(l.chatScreen.reportAnswerDone).toBe("Reportada");
    expect(l.nido.report).toBe("Denunciar");
    expect(l.nido.reportDone).toBe("Denunciado");
    for (const [k, v] of Object.entries(l.chatScreen)) {
      if (k.startsWith("reportAnswer")) expect(String(v)).not.toMatch(/denunci/i);
    }
    for (const [k, v] of Object.entries(l.nido)) {
      if (k.startsWith("report")) expect(String(v)).not.toMatch(/reporta/i);
    }
  });

  it("inglés: una sola palabra, «Report», para las dos familias (estado fijado)", () => {
    const l = en as any;
    expect(l.chatScreen.reportAnswer).toBe("Report");
    expect(l.nido.report).toBe("Report");
  });

  it("portugués: una sola palabra, «Denunciar», para las dos familias (estado fijado)", () => {
    const l = pt as any;
    expect(l.chatScreen.reportAnswer).toBe("Denunciar");
    expect(l.nido.report).toBe("Denunciar");
  });

  it("PRIVACY.md cuenta la misma distinción en su encabezado", () => {
    expect(PRIVACY).toContain("## Reporting answers and contacts");
    expect(PRIVACY).toContain("## Reportar respuestas y denunciar contactos");
  });
});
