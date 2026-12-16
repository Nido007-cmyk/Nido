/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Tipos de scripts/build-tokens.mjs para las pruebas en TypeScript. */
export interface TokensJson {
  version: number;
  primitive: Record<string, string>;
  semantic: Record<"light" | "dark", Record<string, string>>;
  component: Record<string, string>;
  contrast: Array<{ fg: string; on: string[]; min: number; note?: string }>;
  [key: string]: unknown;
}
export interface ContrastRow {
  mode: "light" | "dark";
  fg: string;
  bg: string;
  ratio: number;
  min: number;
  ok: boolean;
}
export const ROOT: string;
export const TOKENS_PATH: string;
export const RN_OUT: string;
export const CSS_OUT: string;
export const CSS_BEGIN: string;
export const CSS_END: string;
export const CSS_COLOR_MAP: Array<[string, string]>;
export function tokensHash(text: string): string;
export function readTokens(): { text: string; json: TokensJson; hash: string };
export function resolveTheme(json: TokensJson, mode: "light" | "dark"): Record<string, string>;
export function luminance(hex: string): number;
export function contrastRatio(a: string, b: string): number;
export function contrastReport(json: TokensJson): ContrastRow[];
export function buildRn(json: TokensJson, hash: string): string;
export function buildCssBlocks(json: TokensJson): { day: string[]; night: string[] };
export function applyCss(css: string, json: TokensJson): string;
export function targets(): Array<"rn" | "css">;
export function expected(target: "rn" | "css"): { path: string; text: string };
