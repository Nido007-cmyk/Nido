import { describe, expect, it } from "vitest";
import { extractPeople } from "./rememberRouter";

// Teléfono emulado en inglés, 29 dic: «my moms name is Carmen» lo contestaba el modelo y no se guardaba.
describe("my mom's name, con el apóstrofo que sea", () => {
  it.each(["my mom's name is Carmen", "my mom’s name is Carmen", "my moms name is Carmen", "My moms' name is Carmen"])("%s", (text) => {
    expect(extractPeople(text)).toEqual([{ name: "Carmen", relationship: "mom" }]);
  });
  it("una pregunta sigue siendo pregunta", () => {
    for (const q of ["whats my moms name?", "what’s my mom’s name"]) expect(extractPeople(q)).toEqual([]);
  });
});
