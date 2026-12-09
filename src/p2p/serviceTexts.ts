/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Textos del aviso persistente del servicio de Mensajes NIDO (Android
 * exige un aviso mientras el servicio en primer plano corre), en el
 * idioma de la app. Auditoría de la 0.1.143: el aviso nativo decía
 * «NIDO P2P activo», fijo en español aunque la app estuviera en inglés
 * o portugués, y su canal se llamaba «NIDO P2P» — un tercer nombre de
 * la función. Mismo patrón que el aviso «respondiendo»
 * (services/answerKeepAlive.ts): JS manda los textos de i18n al nativo.
 *
 * NidoScreen los aplica antes de arrancar Mensajes NIDO y cada vez que
 * cambia el idioma (el nativo repinta el aviso si el servicio ya corre).
 * Nunca lanza: un binario sin la función se queda con sus textos.
 */
import type { NidoP2PBindings } from "./nativeTransport";

type TextSetter = Pick<NidoP2PBindings, "setServiceTexts">;
type Translate = (key: string) => string;

export function messagesServiceTexts(t: Translate): [string, string, string, string] {
  return [t("p2p.serviceTitle"), t("p2p.serviceText"), t("p2p.serviceChannel"), t("p2p.serviceChannelDescription")];
}

export function applyMessagesServiceTexts(bindings: TextSetter | null | undefined, t: Translate): void {
  if (!bindings?.setServiceTexts) return;
  try {
    const [title, text, channel, description] = messagesServiceTexts(t);
    bindings.setServiceTexts(title, text, channel, description);
  } catch (e: unknown) {
    console.warn("[p2p] could not set the service notice texts:", (e as Error)?.message ?? e);
  }
}
