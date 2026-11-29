/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.130 · H-5 + H-7 (auditoría de Claude sobre
 * la 0.1.129, hallazgos 5 y 7, MEDIO y BAJO): la foto pendiente
 * y la precedencia que L-9 extrajo a `decidePhotoRoute`.
 *
 * H-7: la función pura decide que el contenido pegado o
 * compartido (inerte) NO va a visión, pero la rama de foto de
 * ChatScreen se activaba con `photoTurn` a secas, sin mirar la
 * ruta decidida: con texto pegado y una foto pendiente, la
 * visión contestaba igual. La función de precedencia tiene que
 * ser la que decide, como ya prometía el comentario de L-9.
 *
 * H-5 (desde la 0.1.126): si un turno con foto lo contesta una
 * respuesta fija (monóxido o el número de emergencias), el
 * retorno de esa rama salía antes de limpiar la foto: la copia
 * de la caché no se borraba (la promesa del propio código: «se
 * borra al contestar o al quitarla») y el siguiente mensaje
 * salía con esa foto adjunta sin que nadie la hubiera elegido
 * para él. Al servir la ruta fija, la foto se descarta con su
 * copia, por el mismo `dropPhoto` que la quita a mano.
 *
 * Prueba por lectura del código de la pantalla (la pantalla
 * entera no se monta en las pruebas de vitest), como la de
 * H-1 del dictado; la decisión pura sigue cobrada en
 * photoQuestion.precedencia.test.ts.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const chat = readFileSync(join(__dirname, "ChatScreen.tsx"), "utf8");

describe("lote 0.1.130 · H-7: la rama de foto obedece la ruta decidida", () => {
  it("la foto se consume solo si decidePhotoRoute dijo visión", () => {
    expect(chat).toContain(
      'const photo = photoRoute.route === "vision" ? pendingPhotoRef.current : null;',
    );
  });

  it("la forma vieja (photoTurn a secas) ya no gobierna la rama", () => {
    expect(chat).not.toContain("const photo = photoTurn ? pendingPhotoRef.current : null;");
  });
});

describe("lote 0.1.131 · H-7 resto: la ruta que no es visión también descarta la foto", () => {
  // Re-auditoría de Claude sobre la 0.1.130 (hallazgo 7 a medias):
  // la cura de H-7 dejó la foto fuera del modelo de visión, pero
  // la ruta «normal» sin texto fijo (contenido pegado con foto
  // pendiente: decidePhotoRoute devuelve { route: "normal",
  // text: null }, fijado en photoQuestion.precedencia) caía al
  // camino del modelo sin descartarla: la copia no se borraba y
  // el siguiente mensaje salía con esa foto adjunta. La frase
  // del CHANGELOG («A photo no longer leaks into the next
  // message») ha de ser verdad por todas las vías: todo turno
  // de foto cuya ruta no es visión la descarta al consumirse.
  it("el descarte gobierna por la ruta decidida y el turno de foto", () => {
    expect(chat).toContain('if (photoRoute.route !== "vision" && photoTurn) dropPhoto();');
  });

  it("el descarte vive tras la rama de respuesta fija y antes de consumir la foto", () => {
    // La rama kbAnswer cierra con su retorno antes del marcador
    // del camino del agente; el descarte va tras ese marcador
    // (ya fuera de la rama fija) y antes de la línea que consume
    // la foto para visión: así gobierna sobre todos los caminos
    // que siguen (agente o chat) y sobre ninguno anterior.
    const iKb = chat.indexOf("if (kbAnswer !== null) {");
    const iAgent = chat.indexOf("// --- NIDO agent path");
    const iDrop = chat.indexOf('if (photoRoute.route !== "vision" && photoTurn) dropPhoto();');
    const iPhoto = chat.indexOf('const photo = photoRoute.route === "vision" ? pendingPhotoRef.current : null;');
    expect(iKb).toBeGreaterThan(-1);
    expect(iAgent).toBeGreaterThan(iKb);
    expect(iDrop).toBeGreaterThan(iAgent);
    expect(iDrop).toBeLessThan(iPhoto);
  });
});

describe("lote 0.1.130 · H-5: la respuesta fija descarta la foto y borra su copia", () => {
  it("la rama de la respuesta del turno descarta la foto antes de su retorno", () => {
    // La rama kbAnswer cubre la ruta «fixed» y los textos fijos
    // de la ruta «normal» (guía, smalltalk, hechos): todas
    // cierran el turno con el mismo retorno, así que el
    // descarte vive a la entrada de la rama, no en una ruta.
    const iKb = chat.indexOf("if (kbAnswer !== null) {");
    const iDrop = chat.indexOf("dropPhoto();", iKb);
    const iReturn = chat.indexOf("return;", iKb);
    const iAgent = chat.indexOf("// --- NIDO agent path");
    expect(iKb).toBeGreaterThan(-1);
    expect(iDrop).toBeGreaterThan(iKb);
    expect(iDrop).toBeLessThan(iReturn);
    expect(iReturn).toBeLessThan(iAgent);
  });

  it("dropPhoto borra la copia de la caché, no solo el estado", () => {
    const start = chat.indexOf("const dropPhoto = useCallback");
    const body = chat.slice(start, start + 400);
    expect(body).toContain("setPhoto(null);");
    expect(body).toContain("deletePhotoCopy(prev.uri)");
  });
});
