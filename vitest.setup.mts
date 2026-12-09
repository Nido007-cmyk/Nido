import { vi } from "vitest";

// Puerta de términos del relevo (src/p2p/termsGate.ts): las baterías del
// relevo emparejan, conectan y envían sin pasar por la tarjeta de términos
// de la pantalla NIDO. Se dan por aceptados aquí; p2pTermsGate.test.ts
// vuelve a la puerta real. El punto de inyección solo actúa con
// NODE_ENV === "test" (verificación de la casa, B-2).
import { setP2pTermsGateForTests } from "./src/p2p/termsGate";
setP2pTermsGateForTests(async () => true);

/**
 * vitest.setup.mts — mocks globales para módulos nativos.
 *
 * src/security/secureDatabase.ts usa import ES de primer nivel para
 * expo-sqlite y expo-file-system/legacy (fix 2026-10-06 del
 * "undefined is not a function" en openAndMigrate). En Node/vitest esos
 * módulos nativos no existen (expo-sqlite importa 'react-native', cuya
 * sintaxis Flow rompe el parser); sin mock, cualquier test que importe
 * secureDatabase (directa o transitivamente) falla al cargar.
 *
 * Estos mocks son benignos: los tests usan setSecureDbTestDriver() con
 * FakeDriver y nunca llaman prodDriver(), así que los valores mockeados
 * jamás se ejercitan. Los archivos de test con necesidades específicas
 * declaran su propio vi.mock (tiene precedencia sobre este global).
 */
vi.mock("expo-sqlite", () => ({
  openDatabaseAsync: vi.fn(),
  openDatabaseSync: vi.fn(),
  deleteDatabaseAsync: vi.fn(),
  deleteDatabaseSync: vi.fn(),
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  cacheDirectory: "file:///cache/",
  getInfoAsync: vi.fn(),
  deleteAsync: vi.fn(),
  moveAsync: vi.fn(),
  writeAsStringAsync: vi.fn(),
  readAsStringAsync: vi.fn(),
}));

/**
 * Auditoría 0.1.138 (H-10): los permisos del agente fallan cerrado; hasta
 * que la app lee la lista del usuario, todas las herramientas cuentan como
 * apagadas. Las pruebas simulan la app ya arrancada con la lista leída y
 * vacía. Las que miden el arranque o el fallo de lectura vuelven al estado
 * real con resetToolPermissionsForTests() (toolPermissions.h10.test.ts).
 */
import { setDisabledTools } from "./src/agent/tools/toolPermissions";
setDisabledTools([]);
