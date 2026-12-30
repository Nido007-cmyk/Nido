/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { appFileName, buildIndex, handoffPage, inOrder, localAddress, parseIndex, readOffer, searchModelFrom, spaceNeeded, suggested, wifiQr, type Receiver } from "./handoff";
import { MODEL_CATALOG } from "./manifest";
import { embeddingIdForPack } from "../rag/packVariants";

const asset = (id: string) => MODEL_CATALOG.find((m) => m.id === id)!;
const LIGHT = "qwen2.5-0.5b-instruct-q4km";
const BIG = "qwen2.5-1.5b-instruct-q4km";
const E5 = "multilingual-e5-small-q8";
const BGE = "bge-small-en-v1.5-q8";
const all = [BIG, LIGHT, E5, BGE, "wiki-vital5", "wiki-vital5-e5", "map-tucson"].map(asset);
const me: Receiver = { llmId: BIG, hasLlm: false, embeddingId: E5, packEmbedding: embeddingIdForPack };
const ids = (s: Set<string>) => [...s].sort();

describe("lo que se ofrece y lo que se toma", () => {
  it("la lista va y vuelve, y una que no es de un NIDO no vale", () => {
    const index = buildIndex("0.1.161", 90_000_000, all);
    expect(index.app).toEqual({ name: "NIDO-0.1.161.apk", size: 90_000_000 });
    expect(parseIndex(JSON.stringify(index))!.files).toEqual(index.files);
    expect(buildIndex("0.1.161", 0, []).app).toBeNull();
    for (const bad of ["", "null", "[]", "<html>", '{"nido":2,"files":[]}', '{"nido":1}']) expect(parseIndex(bad)).toBeNull();
    expect(appFileName('1.0/../"x')).not.toMatch(/[/"]/);
  });

  it("solo cuenta lo que está en el catálogo de aquí, con el mismo tamaño", () => {
    const index = buildIndex("9", 1, all);
    index.files.push({ name: "trampa.gguf", size: 5 }, { name: "../settings.json", size: 5 });
    index.files.find((f) => f.name === asset(E5).filename.split("/").pop())!.size += 1;
    const offer = readOffer(index, MODEL_CATALOG, new Set([LIGHT]));
    expect(offer.assets.map((a) => a.id)).toEqual([BIG, BGE, "wiki-vital5", "wiki-vital5-e5", "map-tucson"]);
    expect(offer.have).toBe(1);
    expect(offer.other).toBe(3);
  });

  it("marca un solo modelo, el buscador de aquí y sus paquetes", () => {
    expect(ids(suggested(all, me))).toEqual([E5, "map-tucson", BIG, "wiki-vital5-e5"].sort());
    expect(suggested(all, { ...me, hasLlm: true }).has(BIG)).toBe(false);
    // Si allí no tienen el que le va a este teléfono, el más ligero.
    expect(ids(suggested([asset(LIGHT), asset("lfm2.5-8b-a1b-q4km") ?? asset(LIGHT)], { ...me, llmId: "otro" }))).toEqual([LIGHT]);
    expect(suggested(all, { ...me, embeddingId: BGE }).has("wiki-vital5")).toBe(true);
  });

  it("sin el buscador de su idioma, se queda con el que haya, y con los paquetes de ese", () => {
    expect(searchModelFrom([E5, BGE], BGE)).toBe(BGE);
    expect(searchModelFrom([E5], BGE)).toBe(E5);
    expect(searchModelFrom([], BGE)).toBe(BGE);
    const spanishNido = [BIG, E5, "wiki-vital5-e5"].map(asset);
    const embeddingId = searchModelFrom([E5], BGE);
    expect(ids(suggested(spanishNido, { ...me, embeddingId }))).toEqual([E5, BIG, "wiki-vital5-e5"].sort());
  });

  it("primero lo que hace falta para contestar, y el sitio cuenta la copia que se comprueba", () => {
    expect(inOrder(all)[0]!.id).toBe(LIGHT);
    expect(spaceNeeded([], 10)).toBe(10);
    expect(spaceNeeded([asset(E5), asset(BIG)], 10)).toBe(asset(E5).sizeBytes + 2 * asset(BIG).sizeBytes + 10);
  });
});

describe("cómo se encuentran", () => {
  it("el código de la Wi-Fi aguanta los signos raros", () => {
    expect(wifiQr("AndroidShare_1", 'a;b:c"d\\e,f')).toBe('WIFI:T:WPA;S:AndroidShare_1;P:a\\;b\\:c\\"d\\\\e\\,f;;');
    expect(wifiQr("Abierta", "")).toBe("WIFI:T:nopass;S:Abierta;;");
  });

  it("una dirección escrita a mano solo vale si es de una red local", () => {
    expect(localAddress(" http://192.168.43.1:8765/ ")).toBe("192.168.43.1");
    expect(localAddress("10.0.2.2")).toBe("10.0.2.2");
    expect(localAddress("172.31.0.4")).toBe("172.31.0.4");
    for (const bad of ["8.8.8.8", "172.32.0.1", "192.168.1.300", "nido.app", "http://192.168.1.2/otra", "127.0.0.1", ""]) expect(localAddress(bad)).toBeNull();
  });

  it("la página lleva el botón de la app, sin guiones de programa ni nada de fuera", () => {
    const text = { title: "NIDO <b>", intro: "i", download: "Descargar", noApp: "No hay app", steps: ["uno", "dos"], trouble: "t" };
    const page = handoffPage("es", text, { name: "NIDO-1.apk", size: 1 });
    expect(page).toContain('href="/NIDO-1.apk"');
    expect(page).toContain("NIDO &lt;b&gt;");
    expect(page).not.toMatch(/<script|https?:|src=/i);
    expect(handoffPage("es", text, null)).toContain("No hay app");
  });
});
