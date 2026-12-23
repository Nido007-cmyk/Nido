/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · partida BOAR-127 (adopción de la
 * cola BOAR, PR #135 de boar-app): stripAll repite un replace
 * hasta el punto fijo — quitar una coincidencia puede
 * ENSAMBLAR otra que una sola pasada deja viva (la clase de
 * la alerta CodeQL js/incomplete-multi-character-sanitization)
 * — y tras 100 pasadas que aún cambian el texto, una pasada
 * más y fuera todo «<»: ningún tag ni comentario sobrevive y
 * el coste queda acotado.
 */
import { describe, it, expect } from "vitest";
import { stripAll } from "./strip.mjs";

describe("stripAll (BOAR-127)", () => {
  it("una pasada no basta: lo que la primera retirada ensambla, la segunda lo quita", () => {
    // Con reemplazo vacío, una sola pasada de /<script>/g
    // deja «<script>» entero, ensamblado al juntarse las dos
    // mitades que rodeaban a la coincidencia retirada.
    expect("<scr<script>ipt>".replace(/<script>/g, "")).toBe("<script>");
    expect(stripAll("<scr<script>ipt>", /<script>/g, "")).toBe("");
  });

  it("el reemplazo por defecto es un espacio (el de htmlToText en esta casa)", () => {
    expect(stripAll("x<!--c-->y", /<!--[\s\S]*?-->/g)).toBe("x y");
  });

  it("sin coincidencias devuelve el texto intacto", () => {
    expect(stripAll("texto limpio", /<[^>]+>/g, " ")).toBe("texto limpio");
  });

  it("el tope corta: 100 pasadas y una más, aunque el texto siga cambiando", () => {
    // La costura «ab» solo cede una pareja por pasada: sin
    // tope harían falta 300 pasadas para el punto fijo.
    const s = `${"a".repeat(300)}${"b".repeat(300)}`;
    const out = stripAll(s, /ab/g, "");
    // 101 pasadas × 2 caracteres: ni el punto fijo (600) ni
    // una sola pasada (598): el tope manda.
    expect(out.length).toBe(600 - 2 * 101);
    expect(out).toContain("ab");
  });
});
