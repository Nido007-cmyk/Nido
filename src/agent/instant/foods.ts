/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * foods.ts: calorías de lo que más se pregunta, con las cifras medias de
 * FoodData Central (USDA) para una ración corriente. Lo que no está aquí no
 * se adivina: el modelo daba un número distinto cada vez.
 *
 * Una línea por alimento: kcal | es | en | pt. En cada idioma, primero la
 * ración como se dice en la respuesta y luego, tras «;», cómo se pregunta.
 */
import { LANGS, plain, strip, tr, type Lang } from "./text";

const TABLE = `
72|un huevo grande;huevo,huevos,un huevo cocido,huevo cocido,huevo duro|a large egg;egg,eggs,boiled egg,hard boiled egg|um ovo grande;ovo,ovos,ovo cozido
90|un huevo frito;huevo frito,huevos fritos|a fried egg;fried egg|um ovo frito;ovo frito
105|un plátano mediano;platano,banana,banano,guineo,cambur|a medium banana;banana,bananas|uma banana média;banana
95|una manzana mediana;manzana,manzanas|a medium apple;apple,apples|uma maçã média;maca
62|una naranja mediana;naranja,naranjas|a medium orange;orange,oranges|uma laranja média;laranja
202|un mango entero;mango|a whole mango;mango|uma manga inteira;manga
160|medio aguacate;aguacate,palta|half an avocado;avocado|meio abacate;abacate
101|una pera mediana;pera|a medium pear;pear|uma pera média;pera
49|una taza de fresas;fresas,fresa,frutillas|a cup of strawberries;strawberries,strawberry|uma xícara de morangos;morango,morangos
104|una taza de uvas;uvas,uva|a cup of grapes;grapes|uma xícara de uvas;uva,uvas
46|una taza de sandía;sandia,patilla|a cup of watermelon;watermelon|uma xícara de melancia;melancia
82|una taza de piña;pina|a cup of pineapple;pineapple|uma xícara de abacaxi;abacaxi
161|una papa mediana al horno;papa,papas,patata,papa cocida,papa al horno|a medium baked potato;potato,potatoes,baked potato|uma batata média assada;batata,batata assada
103|un camote mediano al horno;camote,batata,boniato|a medium baked sweet potato;sweet potato|uma batata-doce média assada;batata doce,batata-doce
25|una zanahoria mediana;zanahoria,zanahorias|a medium carrot;carrot,carrots|uma cenoura média;cenoura
22|un tomate mediano;tomate,jitomate|a medium tomato;tomato|um tomate médio;tomate
44|una cebolla mediana;cebolla|a medium onion;onion|uma cebola média;cebola
31|una taza de brócoli crudo;brocoli|a cup of raw broccoli;broccoli|uma xícara de brócolis cru;brocolis
88|un elote mediano;elote,maiz,choclo,mazorca|a medium ear of corn;corn,ear of corn|uma espiga de milho média;milho,espiga de milho
77|una rebanada de pan blanco;pan,pan blanco,rebanada de pan,una rebanada de pan|a slice of white bread;bread,slice of bread,white bread|uma fatia de pão branco;pao,fatia de pao
81|una rebanada de pan integral;pan integral|a slice of whole wheat bread;whole wheat bread,wheat bread|uma fatia de pão integral;pao integral
52|una tortilla de maíz;tortilla,tortilla de maiz,tortillas|a corn tortilla;corn tortilla,tortilla|uma tortilha de milho;tortilha
146|una tortilla de harina mediana;tortilla de harina|a medium flour tortilla;flour tortilla|uma tortilha de farinha média;tortilha de farinha
231|un croissant mediano;croissant,cuernito|a medium croissant;croissant|um croissant médio;croissant
205|una taza de arroz blanco cocido;arroz,arroz blanco,taza de arroz|a cup of cooked white rice;rice,white rice,cup of rice|uma xícara de arroz branco cozido;arroz,arroz branco
221|una taza de espagueti cocido;pasta,espagueti,espaguetis,fideos|a cup of cooked spaghetti;pasta,spaghetti,noodles|uma xícara de espaguete cozido;macarrao,espaguete,massa
166|una taza de avena cocida con agua;avena|a cup of oatmeal cooked with water;oatmeal,oats|uma xícara de aveia cozida com água;aveia
227|una taza de frijoles negros cocidos;frijoles,frijol,caraotas,porotos|a cup of cooked black beans;beans,black beans|uma xícara de feijão-preto cozido;feijao,feijao preto
230|una taza de lentejas cocidas;lentejas|a cup of cooked lentils;lentils|uma xícara de lentilhas cozidas;lentilha,lentilhas
149|una taza de leche entera;leche,leche entera,vaso de leche|a cup of whole milk;milk,whole milk,glass of milk|uma xícara de leite integral;leite,leite integral
83|una taza de leche descremada;leche descremada,leche desnatada|a cup of skim milk;skim milk,nonfat milk|uma xícara de leite desnatado;leite desnatado
149|una taza de yogur natural entero;yogur,yogurt|a cup of plain whole yogurt;yogurt|uma xícara de iogurte natural integral;iogurte
115|una onza (28 g) de queso cheddar;queso,queso cheddar|an ounce (28 g) of cheddar;cheese,cheddar,cheddar cheese|28 g de queijo cheddar;queijo,cheddar
102|una cucharada de mantequilla;mantequilla,manteca|a tablespoon of butter;butter|uma colher de sopa de manteiga;manteiga
137|media taza de helado de vainilla;helado,nieve|half a cup of vanilla ice cream;ice cream|meia xícara de sorvete de baunilha;sorvete
165|100 gramos de pechuga de pollo asada sin piel;pollo,pechuga de pollo,pechuga|100 grams of roasted skinless chicken breast;chicken,chicken breast|100 gramas de peito de frango assado sem pele;frango,peito de frango
215|85 gramos de carne molida cocida (15 % grasa);carne molida,carne,carne de res|3 ounces of cooked ground beef (15% fat);ground beef,beef,meat|85 gramas de carne moída cozida (15% de gordura);carne moida,carne
175|85 gramos de salmón cocido;salmon|3 ounces of cooked salmon;salmon|85 gramas de salmão cozido;salmao
43|una tira de tocino cocido;tocino,tocineta,beicon|a slice of cooked bacon;bacon|uma fatia de bacon cozido;bacon
119|una cucharada de aceite de oliva;aceite,aceite de oliva|a tablespoon of olive oil;oil,olive oil|uma colher de sopa de azeite;azeite,oleo
16|una cucharadita de azúcar;azucar,cucharadita de azucar|a teaspoon of sugar;sugar,teaspoon of sugar|uma colher de chá de açúcar;acucar
64|una cucharada de miel;miel|a tablespoon of honey;honey|uma colher de sopa de mel;mel
190|dos cucharadas de crema de cacahuate;crema de cacahuate,mantequilla de mani,crema de mani|two tablespoons of peanut butter;peanut butter|duas colheres de sopa de pasta de amendoim;pasta de amendoim
164|una onza (28 g) de almendras;almendras,almendra|an ounce (28 g) of almonds;almonds|28 g de amêndoas;amendoas
161|una onza (28 g) de cacahuates;cacahuates,cacahuetes,mani|an ounce (28 g) of peanuts;peanuts|28 g de amendoim;amendoim
2|una taza de café solo;cafe,cafe negro,cafe solo|a cup of black coffee;coffee,black coffee|uma xícara de café puro;cafe
140|una lata de refresco de cola (355 ml);refresco,coca cola,coca,gaseosa,soda,una coca|a 12-ounce can of cola;soda,coke,coca cola,cola|uma lata de refrigerante de cola (355 ml);refrigerante,coca,coca cola
112|una taza de jugo de naranja;jugo de naranja,zumo de naranja|a cup of orange juice;orange juice|uma xícara de suco de laranja;suco de laranja
153|una cerveza de 355 ml;cerveza|a 12-ounce beer;beer|uma cerveja de 355 ml;cerveja
125|una copa de vino tinto (150 ml);vino,vino tinto,copa de vino|a 5-ounce glass of red wine;wine,red wine,glass of wine|uma taça de vinho tinto (150 ml);vinho,vinho tinto
285|una rebanada de pizza de queso;pizza,rebanada de pizza,pedazo de pizza|a slice of cheese pizza;pizza,slice of pizza|uma fatia de pizza de queijo;pizza,fatia de pizza
365|unas papas fritas medianas (117 g);papas fritas,patatas fritas|a medium order of fries (117 g);fries,french fries|uma porção média de batata frita (117 g);batata frita
152|una onza (28 g) de papas de bolsa;papitas,chips,sabritas|an ounce (28 g) of potato chips;chips,potato chips|28 g de batata chips;batata chips,chips
31|una taza de palomitas sin aceite;palomitas,cotufas,pochoclo|a cup of air-popped popcorn;popcorn|uma xícara de pipoca sem óleo;pipoca
170|una onza (28 g) de chocolate oscuro;chocolate,chocolate oscuro,chocolate negro|an ounce (28 g) of dark chocolate;chocolate,dark chocolate|28 g de chocolate amargo;chocolate,chocolate amargo
269|una dona glaseada;dona,donas,donut|a glazed doughnut;donut,doughnut|uma rosquinha glaceada;rosquinha,donut
`;

interface Food {
  kcal: number;
  serving: Record<Lang, string>;
  asked: Record<Lang, string[]>;
}
let foods: Food[] | null = null;
export function allFoods(): Food[] {
  foods ??= TABLE.trim().split("\n").map((line) => {
    const [kcal, ...cols] = line.split("|");
    if (cols.length !== 3) throw new Error(`calorías: ${line}`);
    const serving = {} as Record<Lang, string>;
    const asked = {} as Record<Lang, string[]>;
    LANGS.forEach((l) => {
      const [says, names] = cols[LANGS.indexOf(l)].split(";");
      serving[l] = says;
      asked[l] = [...(names ? names.split(",") : []), plain(says)];
    });
    return { kcal: Number(kcal), serving, asked };
  });
  return foods;
}

const ASK: Record<Lang, RegExp> = {
  es: /^(?:cuant[oa]s (?:calorias|kcal|kilocalorias) (?:tiene|tienen|hay en|trae|lleva|aporta)|(?:cuales son las )?calorias (?:del?|de la|de los|de las|en|que tiene)) (.+)$/,
  en: /^(?:how many (?:calories|kcal) (?:are (?:there )?in|in|does|do|has|is in)|(?:whats the )?calories (?:in|of)) (.+?)(?: have| has)?$/,
  pt: /^(?:quantas (?:calorias|kcal) (?:tem|ha em|existem em)|(?:quais sao as )?calorias (?:de|do|da|em|no|na)) (.+)$/,
};
const ART: Record<Lang, RegExp> = {
  es: /^(?:(?:el|la|los|las|un|una|unos|unas) )/,
  en: /^(?:(?:the|a|an|one|some) )/,
  pt: /^(?:(?:o|a|os|as|um|uma) )/,
};

export function caloriesAnswer(raw: string, uiLang: Lang): { lang: Lang; text: string } | null {
  if (raw.length > 100) return null;
  const p = plain(raw);
  for (const l of [uiLang, ...LANGS.filter((x) => x !== uiLang)]) {
    const m = ASK[l].exec(strip(p, l));
    if (!m) continue;
    const said = m[1].trim();
    const bare = said.replace(ART[l], "");
    const hit = allFoods().find((f) => f.asked[l].includes(said) || f.asked[l].includes(bare));
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    if (hit) {
      const plural = l !== "en" && /^(?:unas|dos|duas|\d)/.test(hit.serving[l]);
      return {
        lang: l,
        text: tr(
          l,
          `${cap(hit.serving.es)} ${plural ? "tienen" : "tiene"} unas ${hit.kcal} calorías.\n\nEs la media que da el USDA; cambia con el tamaño y con cómo se prepare.`,
          `${cap(hit.serving.en)} has about ${hit.kcal} calories.\n\nThat's the USDA average; it changes with the size and how it's prepared.`,
          `${cap(hit.serving.pt)} ${plural ? "têm" : "tem"} umas ${hit.kcal} calorias.\n\nÉ a média do USDA; muda com o tamanho e com o preparo.`,
        ),
      };
    }
    return {
      lang: l,
      text: tr(
        l,
        `No tengo comprobadas las calorías de «${bare}», y no quiero darte un número inventado. Si viene en paquete, están en la etiqueta, por porción.`,
        `I don't have verified calories for “${bare}”, and I don't want to give you a made-up number. If it comes in a package, they're on the label, per serving.`,
        `Não tenho as calorias de «${bare}» verificadas, e não quero dar um número inventado. Se vier em embalagem, estão no rótulo, por porção.`,
      ),
    };
  }
  return null;
}
