/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Un viaje largo se dice en horas: «386 min» no se entiende de un vistazo. */
import { expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { formatTravelTime } from "./distance";

it("hasta una hora, en minutos; desde ahí, en horas y minutos", () => {
  expect(formatTravelTime(3, "es")).toBe("1 min");
  expect(formatTravelTime(523, "es")).toBe("9 min");
  expect(formatTravelTime(59 * 60, "es")).toBe("59 min");
  expect(formatTravelTime(60 * 60, "es")).toBe("1 h");
  expect(formatTravelTime(386 * 60, "es")).toBe("6 h 26 min");
  expect(formatTravelTime(386 * 60, "pt")).toBe("6 h 26 min");
  expect(formatTravelTime(386 * 60, "en")).toBe("6 hr 26 min");
  // 59 min y 40 s ya es una hora, no «60 min».
  expect(formatTravelTime(59 * 60 + 40, "es")).toBe("1 h");
  expect(formatTravelTime(Number.NaN, "es")).toBe("?");
});

it("el resumen de la ruta usa ese texto en los tres idiomas", () => {
  for (const texts of [es, en, pt]) expect((texts as { mapScreen: { route: { summary: string } } }).mapScreen.route.summary).toBe("{{time}} · {{distance}}");
});
