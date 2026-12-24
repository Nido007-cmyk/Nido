/** 2026-12-24 (pruebas en la tablet): el aviso de foto sin modelo mandaba a «Ajustes → Modelos» y el de respaldo a «Acerca de», que no existen con ese nombre. Las rutas usan los nombres reales del menú. */
import { describe, it, expect } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

type L = {
  chatScreen: { drawerItems: { settings: string }; photo: { noModel: string } };
  modelSetupScreen: { sections: { models: string }; photoTitle: string };
  aboutScreen: { title: string; backupOpen: string };
  vault: { errNeedBackup: string; offerConfirmHint: string; confirmBody: string };
};

describe("rutas de Ajustes con los nombres reales", () => {
  it.each([["en", en], ["es", es], ["pt", pt]] as const)("%s: foto sin modelo", (_l, d) => {
    const loc = d as unknown as L;
    expect(loc.chatScreen.photo.noModel).toContain(`${loc.chatScreen.drawerItems.settings} → ${loc.modelSetupScreen.sections.models} → `);
    expect(loc.chatScreen.photo.noModel).toContain(loc.modelSetupScreen.photoTitle);
  });
  it.each([["en", en], ["es", es], ["pt", pt]] as const)("%s: respaldo antes de la protección por hardware", (_l, d) => {
    const loc = d as unknown as L;
    for (const s of [loc.vault.errNeedBackup, loc.vault.offerConfirmHint, loc.vault.confirmBody]) {
      expect(s).toContain(`(${loc.aboutScreen.title} → ${loc.aboutScreen.backupOpen})`);
    }
  });
});
