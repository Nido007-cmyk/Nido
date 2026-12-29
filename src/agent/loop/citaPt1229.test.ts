import { describe, expect, it } from "vitest";
import { extractToolAction } from "./toolRouter";

// Tableta emulada en portugués, 29 dic: «agende dentista sexta as 10» se
// apuntaba el viernes a las 9 con el título «dentista as 10».
describe("la cita en portugués sin acentos", () => {
  const now = new Date(2026, 11, 29, 18, 0);
  const at = (text: string) => {
    const a = extractToolAction(text, now) as { title: string; start: string } | null;
    const d = new Date(a?.start ?? NaN);
    return [a?.title, d.getDate(), d.getHours(), d.getMinutes()];
  };
  it.each([
    ["agende dentista sexta as 10", "dentista", 1, 10, 0],
    ["agende dentista sexta feira as 10 da manha", "dentista", 1, 10, 0],
    ["agende dentista amanha as 15:30", "dentista", 30, 15, 30],
    ["agende dentista as 10h na sexta", "dentista", 1, 10, 0],
    ["agende consulta com as 10 pessoas sexta às 9", "consulta com as 10 pessoas", 1, 9, 0],
  ])("%s", (text, ...want) => expect(at(text)).toEqual(want));
});
