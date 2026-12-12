/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// «Denunciar a un contacto» del relevo entre amigos (Google Play,
// política de contenido generado por usuarios: comunicación 1:1). Como
// con las respuestas de la IA, NIDO no envía nada: se abre el correo
// del usuario con un borrador que él lee, edita y decide enviar. La
// denuncia NO incluye el contenido de la conversación: solo el nombre
// que el usuario le puso al contacto y el principio de su huella
// pública, que es lo que identifica al par sin exponer mensajes
// privados de nadie. Puro, sin React, para poder probarlo.

import { REPORT_ADDRESS, REPORT_FIELD_MAX, langOf, reportMailText } from "../ui/reportAnswer";


function clip(s: string): string {
  const t = s.trim();
  return t.length <= REPORT_FIELD_MAX ? t : `${t.slice(0, REPORT_FIELD_MAX)}…`;
}

export function buildPeerReportMailto(args: {
  contactName: string;
  /** Clave pública del par (hex); solo viajan los primeros 16 caracteres. */
  peerPkHex: string;
  lang: string | undefined;
  version: string;
}): string {
  const L = reportMailText(langOf(args.lang), "peer");
  const body = [
    L.intro,
    "",
    `${L.why}:`,
    "",
    "",
    `${L.who}: ${clip(args.contactName)}`,
    `${L.fp}: ${args.peerPkHex.slice(0, 16)}…`,
    "",
    `${L.foot}: ${args.version}`,
  ].join("\n");
  return `mailto:${REPORT_ADDRESS}?subject=${encodeURIComponent(L.subject)}&body=${encodeURIComponent(body)}`;
}
