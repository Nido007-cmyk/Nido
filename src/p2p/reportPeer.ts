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

import { REPORT_ADDRESS, REPORT_FIELD_MAX, langOf } from "../ui/reportAnswer";

const TEXT = {
  es: {
    subject: "NIDO: denuncia de un contacto del relevo",
    intro: "Revisa este correo antes de enviarlo. Puedes borrar lo que no quieras compartir. NIDO no envía nada por sí solo y esta denuncia no incluye tus mensajes: solo el nombre del contacto y el principio de su huella pública.",
    who: "Contacto denunciado",
    fp: "Huella pública (principio)",
    why: "Qué pasó (escríbelo aquí)",
    foot: "Versión",
  },
  en: {
    subject: "NIDO: report of a relay contact",
    intro: "Review this email before sending it. You can delete anything you don't want to share. NIDO sends nothing on its own, and this report does not include your messages: only the contact's name and the start of their public fingerprint.",
    who: "Reported contact",
    fp: "Public fingerprint (start)",
    why: "What happened (write it here)",
    foot: "Version",
  },
  pt: {
    subject: "NIDO: denúncia de um contato do repasse",
    intro: "Revise este e-mail antes de enviá-lo. Você pode apagar o que não quiser compartilhar. O NIDO não envia nada sozinho, e esta denúncia não inclui suas mensagens: apenas o nome do contato e o início da impressão digital pública dele.",
    who: "Contato denunciado",
    fp: "Impressão digital pública (início)",
    why: "O que aconteceu (escreva aqui)",
    foot: "Versão",
  },
} as const;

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
  const L = TEXT[langOf(args.lang)];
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
