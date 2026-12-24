/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * skillLabel — cómo se ve una habilidad en Ajustes.
 *
 * Las integradas tienen un nombre interno («planifica-mi-dia») y una
 * descripción en español pensada para el agente. En pantalla se muestran con
 * un nombre y una descripción en el idioma de la app; las aprendidas, que no
 * tienen traducción, se quedan como las guardó el usuario.
 */
type Translate = (key: string, opts: { defaultValue: string }) => string;

export function skillLabel(
  skill: { name: string; description: string },
  t: Translate,
): { name: string; description: string } {
  const base = `skillsCard.builtIn.${skill.name}`;
  const name = t(`${base}.name`, { defaultValue: "" });
  if (!name) return skill;
  return { name, description: t(`${base}.description`, { defaultValue: skill.description }) };
}
