> **Idioma:** [English](../NIDO_DESIGN_LANGUAGE.md) · Español

# Lenguaje de diseño de NIDO

**Estado:** v1, describe la UI común de NIDO para Android y NIDO PC tal como está en el código (diciembre de 2026).
**Regla:** la UI *representa* las reglas de NIDO. Nunca debilita el motor de políticas, el consentimiento, la mínima revelación ni el funcionamiento local para simplificar una pantalla.

Las dos apps comparten un solo sistema visual. La fuente de verdad son dos ficheros idénticos en los dos repositorios:

- `tokens/nido.tokens.json`: colores, letra, espaciado, radios, elevación, movimiento y tamaños táctiles. `scripts/build-tokens.mjs` genera `src/ui/theme/tokens.generated.ts` (Android) y las variables CSS de NIDO PC. Una huella SHA-256 en las pruebas de los dos repositorios falla si las dos copias se separan.
- `tokens/nido.icons.json`: los glifos añadidos para la UI común, también con huella en los dos repositorios.

Un valor se cambia en el JSON (en los dos repositorios) y se regenera. Los ficheros generados no se editan a mano.

---

## 1. Principios

1. **Calma antes que ingenio.** Una pantalla es una habitación tranquila, no una cabina de mando. Nada parpadea ni pide atención salvo que una persona tenga que decidir algo.
2. **Lo privado se ve, sin ruido.** A dónde van los datos está siempre a un vistazo, en palabras llanas.
3. **Primero, que se lea.** La letra, el tamaño mínimo y cada pareja de colores están elegidos para leer bien con los ojos cansados, con poca visión y a pleno sol.
4. **Una idea por tarjeta, una acción principal por pantalla.**
5. **El mismo NIDO en el teléfono y en la computadora.** Mismos colores, letra, iconos y componentes; solo cambian los tamaños para el dedo o el puntero.
6. **El asistente es alguien con quien hablas.** El inicio empieza una conversación; no es un panel de control.

---

## 2. Temas

Tres opciones en Ajustes, iguales en las dos apps:

| Opción | Id del tema | Qué es |
|---|---|---|
| Daylight | `daylight` | Claro: fondo de papel cálido, acento verde pino. |
| Night Garden | `nightgarden` | Oscuro: fondo verde casi negro, acento menta. En oscuro no hay sombras (`elevation.darkShadows: false`); la profundidad la dan superficies más claras. |
| Como el sistema | `system` | Sigue al teléfono o a la computadora entre claro y oscuro. **Es la opción de las instalaciones nuevas.** |

En Android, la ventana nativa (la que se ve al abrir, girar o cambiar de app) toma el fondo de página del tema en uso, con `expo-system-ui`.

---

## 3. Color

Todos los colores salen de los tokens. Los componentes nunca escriben un hexadecimal; piden al tema un papel.

### Papeles

| Papel | Daylight | Night Garden | Uso |
|---|---|---|---|
| `bgPage` | `#F6F4EF` | `#0E1411` | Fondo de pantalla |
| `bgSurface` | `#FFFFFF` | `#172019` | Tarjetas, hojas, campos |
| `bgRaised` | `#EFECE5` | `#1F2A23` | Superficies secundarias, filas pulsadas |
| `bgSunken` | `#E9E5DC` | `#121A15` | Huecos, carriles |
| `textPrimary` | `#15201A` | `#EEF1EC` | Texto principal |
| `textSecondary` | `#4B564E` | `#AEB8B0` | Texto de apoyo |
| `textTertiary` | `#5A645C` | `#A6B0A8` | Pistas, metadatos |
| `accent` | `#1E5B45` | `#7CC4A2` | Acciones principales, estados activos, foco |
| `accentText` | `#174A38` | `#9AD6B8` | Enlaces y texto de acento |
| `accentSoft` | `#DCEBE3` | `#1E3A2E` | Superficie teñida para lo elegido o positivo |
| `accentGold` / `iconGold` | `#A87F2B` | `#E8C56B` | Solo acento fino: el segundo tono de los iconos a dos tonos, detalles finos |
| `warningIcon` | `#A47224` | `#E3B868` | Iconos de aviso |
| `warningText` | `#8A5A12` | `#E3B868` | Texto de aviso |
| `warningSoft` | `#F7EBD3` | `#33260F` | Franjas de aviso |
| `danger` | `#B42318` | `#D43B2D` | Rellenos destructivos, emergencia |
| `dangerText` | `#912018` | `#FF8A7A` | Texto de error y de peligro |
| `dangerSoft` | `#FBE6E2` | `#3A1C18` | Franjas de error |
| `borderDefault` | `#E4E0D7` | `#2A362E` | Líneas de tarjeta y separadores |
| `borderStrong` / `fieldBorder` | `#7E857E` | `#6E7A71` | Bordes de campo, botones secundarios |

### Reglas de pareja

- El texto sobre un botón relleno usa el papel de texto de ese botón: `buttonPrimaryText` sobre `buttonPrimaryBg`, `buttonDangerText` sobre `buttonDangerBg`. Todo lo que va sobre un relleno de peligro usa `buttonDangerText`, nunca el color de texto del botón principal.
- `accentGold` nunca es texto: en Daylight mide 3,66:1 sobre blanco, suficiente para el trazo de un icono, no para palabras.
- El rojo de emergencia es el papel de peligro (`emergencyRed()` en `src/ui/theme/emergencyRed.ts`), con blanco encima. Queda para emergencias y acciones destructivas.
- Un estado nunca va solo por color: cada estado lleva su color, un icono y una palabra.

### Contraste medido (razón WCAG)

| Pareja | Daylight | Night Garden |
|---|---|---|
| textPrimary sobre bgPage | 15,2 | 16,4 |
| textSecondary sobre bgSurface | 7,7 | 8,2 |
| textTertiary sobre bgSurface | 6,2 | 7,5 |
| textTertiary sobre bgRaised | 5,2 | 6,7 |
| accentText sobre bgSurface | 10,1 | 10,1 |
| buttonPrimaryText sobre buttonPrimaryBg | 8,0 | 9,1 |
| buttonDangerText sobre buttonDangerBg | 6,6 | 4,7 |
| dangerText sobre bgSurface | 8,7 | 7,3 |
| warningText sobre bgSurface | 5,9 | 9,0 |
| fieldBorder sobre fieldBg (no es texto) | 3,8 | 3,7 |

Cada pareja de texto pasa AA (4,5:1); cada borde e icono pasa 3:1. Las pruebas de contraste de los dos repositorios recalculan estas cifras desde los tokens, así que un cambio de color que rompa una pareja hace fallar la compilación.

---

## 4. Letra

- **Sans: Atkinson Hyperlegible Next**, para todo el texto de la interfaz. Pensada para lectores con poca visión: letras que no se confunden (I, l, 1; 0, O) aun en tamaño pequeño.
- **Serif: Source Serif 4**, solo para títulos grandes y saludos.
- Las dos van dentro de las apps con la licencia SIL Open Font License (`assets/fonts/`). No se descarga nada al usarlas.

| Papel | Tamaño / línea | Peso | Familia |
|---|---|---|---|
| `display` | 28 / 34 | 600 | serif |
| `titleLg` | 24 / 30 | 600 | serif |
| `title` | 20 / 26 | 700 | sans |
| `bodyLg` | 17 / 26 | 400 | sans |
| `body` | 15 / 22 (PC: 16 / 24) | 400 | sans |
| `label` | 13 / 18 | 600 | sans |
| `caption` | 12 / 16 | 500 | sans |
| `mono` | 13 / 18 | 400 | mono |

- **Ninguna letra por debajo de 12**, ni con la letra compacta. Una prueba en cada app revisa todos los estilos.
- La app respeta la escala de texto del sistema y el tamaño de texto propio de NIDO (compacto, normal, grande). Las pantallas se desplazan; las acciones importantes nunca se cortan.

---

## 5. Espaciado, radios, elevación y toque

- **Espaciado (base de 4):** 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48. Margen de pantalla 16 en el teléfono y 24 en PC.
- **Radios:** `sm` 8 (chips, controles pequeños) · `md` 12 (campos, botones) · `lg` 16 (tarjetas) · `xl` 20 (hojas, diálogos) · `pill` para píldoras y botones redondos.
- **Elevación (solo en claro):** `flat` sin sombra; `raised` y 2, desenfoque 8, 6 %; `overlay` y 12, desenfoque 32, 14 % para hojas y diálogos. Las filas de lista se separan con líneas `divider`, no con sombras.
- **Zonas táctiles:** 48 en el teléfono para todo lo que se pulsa, incluidos los botones de icono y los del cuadro de escribir del chat. En PC, 40 con puntero y 44 en ventanas estrechas.
- **Foco:** en PC cada control que recibe el foco muestra un anillo visible en `focusRing` para usar el teclado. En Android, un campo con foco toma ese mismo color en su borde.

---

## 6. Movimiento

- Duraciones: `fast` 120 ms, `base` 200 ms, `slow` 240 ms; curva ease-out; distancias de 8 a 16.
- **Movimiento reducido:** cuando el sistema lo pide, los bucles se paran y las transiciones pasan a fundidos de 150 ms (`useReducedMotion` en Android, `prefers-reduced-motion` en PC).
- Sin vibraciones decorativas.

---

## 7. Iconos

- Una sola familia para las dos apps: rejilla de 24, trazo de 2 redondeado en el color del texto. Los glifos a dos tonos añaden un pequeño acento en `iconGold`.
- En PC el SVG se usa tal cual (`app/src/icons.tsx`); en Android se pinta a capas PNG blancas (tinta y, si lleva, oro) con `scripts/render-icons.mjs` y se tiñe al usarlo (`NidoIcon`).
- La UI común añade 36 glifos al paquete congelado anterior: agenda, backup, bell, bolt, choking, clock, drop, earthquake, edit, emergency, eye, eye-off, flame, flask, heart-pulse, hurricane, library, link, lock, loop, map, moon, more, nest, phone, share, snowflake, summary, sun, swap, theme-system, thinking, thumb-down, thumb-up, upload, user. En Android cada glifo a dos tonos necesita además su capa dorada en el registro de iconos; una prueba lo comprueba.
- Los controles de la interfaz usan iconos, no emojis. El 12 de diciembre de 2026 el dueño eligió iconos para los últimos: los tonos del asistente son rayo, biblioteca, resumen y ajustes, el selector de tema usa sol y luna, y los votos de los mensajes usan pulgar arriba y pulgar abajo. Solo quedan la mascota y el punto de grabación, en la prueba de higiene de iconos de NIDO para Android (`iconHygiene.test.ts`), que falla si aparece uno nuevo ahí. Las banderas de idioma son contenido, no iconos.
- Un botón que solo tiene icono lleva siempre una etiqueta accesible.

---

## 8. Componentes

Las dos apps tienen el mismo kit con los mismos nombres (`src/ui/kit` en Android, `app/src/kit` en PC). Las pantallas usan el kit en lugar de dibujar sus propios controles.

| Componente | Qué es |
|---|---|
| `Button` | Variantes `primary` (relleno de acento), `secondary` (borde), `tertiary` (solo texto) y `danger` (relleno de peligro). Icono y estado de carga opcionales. Alto mínimo, el tamaño táctil. |
| `IconButton` | Botón redondo solo con icono, etiqueta accesible y zona táctil completa. |
| `TopBar` | Título de pantalla con volver y acciones. |
| `SegmentedControl` | De dos a cuatro opciones excluyentes (tema, tamaño de texto). |
| `Card` | Relleno `bgSurface`, radio `lg`, borde o sombra elevada, nunca las dos. Sin tarjetas dentro de tarjetas. |
| `ListRow` | Fila a todo lo ancho con icono, título, texto de apoyo y control al final. |
| `SectionHeader` | Etiqueta pequeña que agrupa filas. |
| `TextField` | Campo con etiqueta, pista y texto de error; borde en `fieldBorder`, foco en `focusRing`. |
| `Switch`, `Checkbox` | Ajustes de sí o no. Los permisos de capacidades mantienen su lista de tres niveles, nunca un interruptor suelto. |
| `Chip`, `StatusPill` | Etiquetas y estados cortos, siempre con texto. |
| `Banner` | Aviso en línea en tono de información, aviso o peligro, con icono y palabras. |
| `Dialog` | Decisión con opciones explícitas. Los diálogos de aprobación mantienen las tres opciones que corresponden a `ALLOW_ONCE`, `ALLOW_FOR_CONTACT` y `DENY`. |
| `Sheet` | Panel para una tarea secundaria sobre la pantalla actual. |
| `Toast` | Mensaje breve en tono de información, éxito o error. En PC puede llevar una acción y siempre tiene botón para cerrarlo. |
| `EmptyState` | Icono, una frase y como mucho una acción. |
| `ProgressBar`, `Spinner`, `Skeleton` | Progreso medible, esperas cortas y marcadores de carga. |

---

## 9. Palabras en pantalla

- Los textos se escriben para personas: frases cortas, palabras llanas, sin guion largo. Una prueba en cada app falla si un texto en español, inglés o portugués lleva uno.
- Se dice qué pasó y qué puede hacer la persona. Se nombra exactamente qué se compartió y con quién («Compartido: disponibilidad de 6 a 7 de la tarde»).
- Los nombres técnicos (esquema de cifrado, tipos de clave) solo aparecen donde la persona pregunta cómo funciona algo, nunca como tranquilizante en pantallas normales.
- Lo que llega del NIDO de otra persona se marca como suyo y sin verificar.

---

## 10. Lista de accesibilidad

- Contraste de texto de al menos 4,5:1 y de bordes e iconos de al menos 3:1, en los dos temas (con prueba).
- Zonas táctiles de 48 en el teléfono; 40 o 44 en PC; anillo de foco visible.
- Ninguna letra por debajo de 12; se respeta la escala de texto del sistema.
- Cada control de solo icono y cada estado tiene una etiqueta hablada.
- Ningún estado solo por color.
- Se respeta el movimiento reducido.

---

## 11. Documentos relacionados

- `docs/NIDO_VISUAL_IDENTITY_SYSTEM.md`: logotipo y marcas.
- `docs/NIDO_AVATAR_SYSTEM.md`: el avatar y sus poses.
- `docs/NIDO_INFORMATION_ARCHITECTURE.md`: pantallas y navegación.
