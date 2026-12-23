import { describe, expect, it } from "vitest";
import { fileNameOf } from "./fileName";

describe("solo el nombre del archivo", () => {
  it.each([
    ["file:///data/user/0/team.nido.app/files/nido-backup-2026-12-23T05-21-31.db", "nido-backup-2026-12-23T05-21-31.db"],
    ["/storage/emulated/0/Download/mi%20respaldo.nidobackup.json", "mi respaldo.nidobackup.json"],
    ["content://com.android.externalstorage.documents/tree/primary%3ADownload/document/primary%3ADownload%2Fnido.json", "nido.json"],
    ["nido.db", "nido.db"],
    ["file:///carpeta/", "carpeta"],
    ["file:///a/100%.db", "100%.db"],
    ["", ""],
  ])("%s → %s", (path, name) => {
    expect(fileNameOf(path)).toBe(name);
  });
});
