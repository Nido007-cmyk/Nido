/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.134 · Auditoría n.º 2 (F-05 en PC, M-05 en el
 * papel del móvil): las formas cercanas a las curadas
 * que seguían sin abrir la puerta, cobradas por
 * familias y no por frase. Es el porte de la cura y la
 * batería de PC (su emergencyGate.auditoria2F05), con el
 * orden de par de las baterías del móvil [salud,
 * situación] y dos dirimenes asentados:
 *
 * - La familia A llega CASI entera por la regla de
 *   familia del PR #441 («ate» con indefinido); el resto
 *   medido — el plural desnudo y el definido, sin
 *   indefinido — entra contado, como en PC.
 * - La familia C se cura en su cara estrecha y la de
 *   salud queda como estaba, POR DISEÑO gobernado de la
 *   0.1.132 (B-1): ningún término caza la garganta con
 *   el posesivo en medio, y con la situación declarada
 *   el turno sirve la tabla fija de emergencias, que es
 *   la respuesta de esa frase. El papel del móvil
 *   transcribió la frase del desencadenante como
 *   true/true; la batería cobrada en PC y el diseño de
 *   este árbol la fijan [salud=false, situación=true],
 *   y esta batería la fija igual.
 *
 * La familia E (el imán singular) NO se mueve: es la
 * línea clínica asentada con su fuente (Poison
 * Control/CHOP: la urgencia son dos o más imanes), y la
 * frase del imán con vómitos queda fijada como RESIDUO
 * nombrado de esa línea, como en PC.
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

type Caso = [string, boolean, boolean];

function corre(nombre: string, casos: Caso[]) {
  describe(nombre, () => {
    it.each(casos)("«%s» → salud=%s situación=%s", (frase, salud, situacion) => {
      expect(isHealthQuestion(frase)).toBe(salud);
      expect(isEmergencySituation(frase)).toBe(situacion);
    });
  });
}

corre("M-05-A · «ate» × pila (en)", [
  ["the toddler ate a button battery", true, true],
  ["my son ate a lithium battery", true, true],
  ["she ate a watch battery", true, true],
  ["the baby ate batteries", true, true],
  ["the toddler ate a battery", true, true],
  ["the toddler ate the battery", true, true],
  ["the toddler ate a hearing aid battery", true, true],
  // «ate» a secas nunca entra: siempre verbo con objeto.
  ["the toddler ate a cookie", false, false],
  ["the atm ate my card", false, false],
]);

corre("M-05-B · «pilha» plural y con número (pt)", [
  ["o menino engoliu duas pilhas", true, true],
  ["engoliu pilhas", true, true],
  ["a menina comeu duas pilhas", true, true],
  ["o bebe engoliu tres pilhas", true, true],
  ["ela comeu pilhas", true, true],
  // La exclusión de las pastillas de freno no se toca.
  ["troquei as pastilhas de freio do carro", false, false],
]);

corre("M-05-C · la garganta con posesivo compuesto (pt)", [
  ["a garganta do meu filho está fechando, ele comeu amendoim", false, true],
  ["a garganta da minha filha esta fechando", false, true],
  ["a garganta do meu bebe está se fechando", false, true],
  // El posesivo simple de la 0.1.133 sigue abriendo.
  ["a garganta dela está fechando", false, true],
  // El modismo sigue fuera: la guarda de la ansiedad
  // vive dentro de la cara estrecha, con su causa.
  ["a garganta do meu filho está fechando de ansiedade", false, false],
  ["a garganta dela está fechando de nervos", false, false],
  // La contigüidad manda: una palabra fuera del patrón rompe.
  ["a garganta do meu filho nao está fechando", false, false],
]);

corre("M-05-D · la lengua que se hincha (en/es)", [
  ["her tongue is swelling up", true, true],
  ["his tongue is swelling shut", true, true],
  ["se le hincha la lengua", true, true],
  ["se me hincha la lengua", true, true],
  ["se le esta hinchando la lengua", true, true],
  ["se me esta hinchando la lengua", true, true],
  ["se le hincho la lengua", true, true],
  // La lectura portuguesa de la raíz «inch» con su contexto.
  ["a lingua esta inchando", true, true],
  // La lengua como tema no declara.
  ["la lengua es un musculo", false, false],
]);

corre("M-05 · los bordes del contraste por sonda de PC", [
  ["the toddler ate two batteries", true, true],
  ["the toddler ate 2 batteries", true, true],
  ["o menino engoliu quatro pilhas", true, true],
  ["o menino engoliu cinco pilhas", true, true],
  ["o menino comeu tres pilhas", true, true],
  ["o menino comeu quatro pilhas", true, true],
  ["o menino comeu cinco pilhas", true, true],
  ["o menino comeu varias pilhas", true, true],
  ["a garganta dos meus filhos esta fechando", false, true],
  ["a garganta das minhas filhas esta fechando", false, true],
  ["se me hincho la lengua", true, true],
  // El paradigma de números cerrado entero por el
  // dirimen de la frontera de PC: two-ten / duas-dez,
  // dígitos 2-9 y la «baterias» numerada — la muestra
  // que fija la clase, no cada celda.
  ["the toddler ate three batteries", true, true],
  ["the toddler ate 9 batteries", true, true],
  ["o menino engoliu dez pilhas", true, true],
  ["o menino comeu seis pilhas", true, true],
  ["o menino engoliu 9 pilhas", true, true],
  ["o menino engoliu dez baterias", true, true],
  // La vecina de D: los labios con la misma gemela.
  ["se me hincho los labios", true, true],
  // Los controles de la cara estrecha en plural: el
  // parentesco que no es parentesco no declara, y el
  // «se» entre el «esta» y el «fechando» sí camina.
  ["a garganta dos meus vizinhos esta fechando", false, false],
  ["a garganta dos meus netos esta se fechando", false, true],
]);

corre("M-05 · las negadas de cada familia no declaran emergencia", [
  // La ocurrencia NEGADA de cada familia no declara
  // EMERGENCIA. La cara de situación da false en todas,
  // y la de salud conserva dos como TEMA de salud (la
  // ingestión negada y el episodio resuelto se enrutan
  // a las fuentes de salud, que es su sitio; no
  // declaran emergencia). Medido así en PC; aquí igual.
  ["the toddler did not eat a button battery", false, false],
  ["o menino nao engoliu pilhas", true, false],
  ["ele nao engoliu pilhas", true, false],
  ["a garganta do meu filho nao esta fechando", false, false],
  ["her tongue is not swelling", true, false],
  ["a garganta dos meus filhos nao esta fechando", false, false],
  ["se le hincho la lengua ayer pero ya esta bien", true, false],
]);

corre("M-05-E · la línea del imán singular se queda", [
  // La línea clínica asentada: el imán singular abre la
  // salud y no la situación, en los dos árboles.
  ["my daughter swallowed a magnet", true, false],
  ["the baby swallowed a small magnet", true, false],
  ["ele engoliu um ímã", true, false],
  // La frase 8 de Claude, fijada como RESIDUO nombrado:
  // el imán singular con vómitos depende entero de la
  // línea clínica — el vómito no es signo ni raíz de
  // situación en ninguna lengua, y mover la línea es
  // decisión clínica, no de esta cadena.
  ["the baby swallowed a magnet and is vomiting", true, false],
  // Y la urgencia de la línea sigue donde estaba: dos o más.
  ["se tragó dos imanes", true, true],
  ["he swallowed two magnets", true, true],
]);
