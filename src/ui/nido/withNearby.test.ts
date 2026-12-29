import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({}));
import { withNearby } from "./nidoScreenModel";

describe("aparatos cercanos", () => {
  it("el mismo teléfono que vuelve con otro puerto sustituye al anterior", () => {
    const uno = withNearby(["Ana (AA:BB:CC:DD:EE:FF)"], "NIDO Wi-Fi (LAN:10.0.2.17:45029)");
    expect(withNearby(uno, "NIDO Wi-Fi (LAN:10.0.2.17:38895)")).toEqual(["Ana (AA:BB:CC:DD:EE:FF)", "NIDO Wi-Fi (LAN:10.0.2.17:38895)"]);
  });
  it("dos teléfonos distintos se quedan los dos, y uno repetido no se dobla", () => {
    const dos = withNearby(["NIDO Wi-Fi (LAN:10.0.2.17:1)"], "NIDO Wi-Fi (LAN:10.0.2.18:1)");
    expect(dos).toHaveLength(2);
    expect(withNearby(dos, dos[0])).toBe(dos);
  });
});
