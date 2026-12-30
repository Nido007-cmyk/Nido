/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que hay que ejecutar al abrir aunque nadie lo haya usado todavía.
 *
 * Los módulos se cargan cuando se usan (metro.config.js). Estos hacen algo con
 * solo importarse, y de eso depende otro que no los nombra: sin la comprobación
 * de secureDatabase, keyManager no sabría que hay bases cifradas sin su llave y
 * creería que la app está recién instalada.
 *
 * Los `import` sin nombre no se aplazan. No cambies uno por `import { … }`.
 */
import "./security/secureDatabase";
import "./security/keyVault";
import "./p2p/crypto";
import "./i18n";
