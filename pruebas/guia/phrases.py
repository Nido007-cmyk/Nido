"""Frases para entrenar y examinar la guía por significado. Inventadas, escritas como en un teléfono.

T: entrenamiento. X: examen, que no se usa para entrenar ni para elegir el umbral.
"""
G = {}
def g(key, train, exam):
    G[key] = dict(T=[x.strip() for x in train.strip().split("\n")], X=[x.strip() for x in exam.strip().split("\n")])

g("esencial-rcp-adultos", """
mi papa se cayo y no respira
no le siento el pulso a mi abuelo
esta tirado y no contesta ni respira
se le paro el corazon a un señor en la calle
mi esposa esta morada y no reacciona
lo sacudo y no despierta, no se le mueve el pecho
my dad collapsed and he's not breathing
there's no pulse, what do I do
he's unresponsive and turning blue
I shake her and she won't wake up and her chest isn't moving
meu pai caiu e não está respirando
não sinto o pulso dele
ela não reage e o peito não se mexe
o coração do meu vizinho parou""", """
mi suegro se desplomo y ya no jala aire
la señora de al lado no tiene pulso
grandpa just dropped and he has no heartbeat
meu avô apagou e não puxa o ar""")
g("esencial-rcp-ninos-y-bebes", """
mi bebe no respira
el niño esta azul y no reacciona
encontre a mi bebe en la cuna sin respirar
mi hija de tres años no despierta y no respira
la bebe se puso morada y esta como trapo
my baby isn't breathing
my toddler is limp and blue
found my newborn not breathing in the crib
my kid is unconscious and not breathing
meu bebê não está respirando
a criança está roxa e não reage
meu filho pequeno parou de respirar
o recém-nascido está mole e azul""", """
la nena esta flojita y con los labios azules
mi bebito dejo de respirar dormido
the baby went limp and has no breath
a neném ficou molinha e não respira""")
g("esencial-atragantamiento", """
se esta ahogando con un pedazo de carne
se le atoro una uva a mi hijo
no puede hablar, se le fue la comida por otro lado
mi abuela se atraganto con una pastilla
tiene algo atorado en la garganta y se agarra el cuello
he's choking on a piece of steak
something is stuck in her throat and she can't talk
my son swallowed a coin and can't breathe
food went down the wrong way and he's grabbing his neck
ele engasgou com carne
tem algo preso na garganta dela e não consegue falar
meu filho engasgou com uma uva
a comida entrou pelo lugar errado e ele não respira""", """
se le quedo un hueso de pollo atravesado y no puede hablar
mi tio se trago un bocado grande y se esta poniendo rojo sin aire
a grape is blocking his airway
a bala ficou entalada na garganta da menina""")
g("esencial-hemorragias-graves", """
le sale mucha sangre de la pierna y no para
se corto con la sierra y esta chorreando sangre
la sangre sale a chorros
no puedo parar la sangre del brazo
hay un charco de sangre y sigue saliendo
the blood won't stop coming out of his leg
he got cut with a saw and blood is spurting
she's losing a lot of blood
I'm pressing but it keeps soaking through
está saindo muito sangue e não para
ele se cortou com a serra e o sangue jorra
não consigo parar o sangramento
tem uma poça de sangue no chão""", """
ya empape tres toallas y la herida del muslo sigue igual
le exploto una botella y le brota sangre del brazo
the towel is soaked red and it's still pouring
o corte na coxa encharcou a toalha inteira""")
g("esencial-heridas-y-cortes", """
me corte el dedo con un cuchillo cocinando
como limpio una herida pequeña
me raspe la rodilla al caerme
pise un clavo oxidado
tengo una cortada y no se si necesita puntos
I cut my finger while cooking
how do I clean a scrape
I stepped on a rusty nail
do I need stitches for this cut
cortei o dedo com a faca
ralei o joelho, como limpo
pisei num prego enferrujado
esse corte precisa de ponto""", """
me abri la palma con una lata, es chiquito pero esta abierto
el raspon del codo tiene tierra adentro
sliced my thumb on a can lid, not deep
furei o pé com um vidro""")
g("esencial-quemaduras", """
me cayo agua hirviendo en la mano
mi hijo toco la plancha caliente
me queme con aceite de la sarten
se le hizo una ampolla por la olla caliente
le cayo cafe hirviendo al bebe
I spilled boiling water on my arm
my son touched the hot iron
grease splashed on my hand and it's blistering
burned my fingers on the oven rack
caiu água fervendo na minha mão
meu filho encostou no ferro quente
me queimei com óleo quente
formou bolha onde a panela encostou""", """
se me volteo la sopa encima de las piernas
agarre el comal sin trapo y se me ampollo la palma
hot coffee all over my lap, skin is red
encostei no escapamento da moto e a pele levantou""")
g("esencial-intoxicaciones-y-monoxido", """
mi hijo se tomo el cloro
mi hija se trago unas pastillas de la abuela
mezcle cloro con amoniaco y me siento mal
huele a gas y nos duele la cabeza a todos
prendimos el carbon adentro y todos estamos mareados
the toddler drank bleach
my kid ate some of grandma's pills
I mixed cleaning products and now I can't stop coughing
we ran a generator inside and everyone has a headache
minha filha bebeu água sanitária
meu filho engoliu remédio da avó
misturei produtos de limpeza e estou passando mal
ligamos o gerador dentro de casa e todos estão tontos""", """
el niño le dio un trago al destapacaños
dejamos el brasero en el cuarto y amanecimos con nauseas todos
my son chewed a laundry pod
o bebê lambeu veneno de rato""")
g("esencial-dolor-de-pecho-infarto", """
siento un peso en el pecho que se me va al brazo
mi esposo tiene presion en el pecho y suda frio
me aprieta el pecho y me duele la mandibula
creo que me esta dando un infarto
a mi mama le duele el pecho y tiene nauseas
crushing chest pain going down my left arm
my husband is sweating and says his chest is tight
I think I'm having a heart attack
pressure in my chest and my jaw hurts
estou com aperto no peito que vai para o braço
meu marido está suando frio com dor no peito
acho que estou tendo um infarto
dói o peito e a mandíbula""", """
mi jefe se agarra el pecho y dice que siente un elefante encima
se me duerme el brazo izquierdo y traigo opresion
feels like someone is sitting on my chest
sinto um peso no peito e o braço esquerdo formigando""")
g("esencial-ictus", """
a mi mama se le fue la boca de lado
de repente no puede hablar bien ni mover un brazo
se le durmio media cara
mi abuelo habla enredado y no levanta el brazo derecho
half of her face is drooping
suddenly he can't speak and one arm is weak
her smile is crooked and she's slurring
my dad lost feeling on one side of his body
a boca dela ficou torta
de repente ele não consegue falar nem mexer o braço
meu avô está falando enrolado
metade do rosto dela ficou parada""", """
mi tia amanecio con la cara chueca y dice cosas sin sentido
no puede sonreir parejo y se le cae la taza de la mano
one side of grandma's mouth is sagging and her words are garbled
o lado direito dele não obedece e a fala sumiu""")
g("esencial-convulsiones", """
esta temblando todo el cuerpo y echando espuma por la boca
a mi hermano le esta dando un ataque epileptico
se puso tieso y se sacude en el suelo
mi hijo convulsiono con la fiebre
he's shaking all over and foaming at the mouth
my brother is having a seizure
she went stiff and is jerking on the floor
my child had a fit with a fever
ele está tremendo todo e espumando pela boca
meu irmão está tendo uma convulsão
ela ficou dura e está se debatendo no chão
meu filho convulsionou com febre""", """
se le voltearon los ojos y brinca su cuerpo sin control
mi compañera cayo y le tiemblan brazos y piernas sin parar
her eyes rolled back and her body is jerking
os olhos viraram e o corpo não para de sacudir""")
g("esencial-alergia-grave-anafilaxia", """
le pico una abeja y se le esta cerrando la garganta
comio cacahuate y se le hincho la cara
tiene ronchas por todos lados y no puede respirar bien
se le estan hinchando los labios despues de comer camarones
she ate peanuts and her throat is closing
he got stung and his face is swelling up
hives everywhere and she's wheezing after shrimp
my tongue is swelling after taking an antibiotic
ele comeu amendoim e a garganta está fechando
a abelha picou e o rosto está inchando
está cheia de urticária e com falta de ar
os lábios incharam depois do camarão""", """
probo un mazapan y trae los ojos cerrados de lo hinchado y le silba el pecho
despues de la inyeccion se le hincho la lengua
ate a cookie with nuts, now his lips are huge and he can't swallow
tomou o antibiótico e a língua inchou toda""")
g("esencial-asma-y-dificultad-para-respirar", """
mi hijo tiene asma y no encuentra el inhalador
le falta el aire y le silba el pecho
no puedo respirar bien, siento que me falta aire
el inhalador no le hace efecto
my son is having an asthma attack and we lost the inhaler
she's wheezing and can't catch her breath
I can't get enough air
the inhaler isn't working
meu filho tem asma e perdeu a bombinha
está com chiado no peito e falta de ar
não consigo respirar direito
a bombinha não está fazendo efeito""", """
mi niña respira cortito y se le hunden las costillas
traigo el pecho cerrado y se me acabo el salbutamol
he's gasping and his puffer is empty
o peito dela está chiando e a bombinha acabou""")
g("esencial-bajada-de-azucar-diabetes", """
mi papa es diabetico y esta sudando y confundido
se puso insulina y no comio, esta temblando
se le bajo el azucar
tiene el azucar en 45
my dad is diabetic and he's shaky and confused
she took insulin but didn't eat and now she's sweating
his blood sugar is 50
low sugar, what do I give him
meu pai é diabético e está suando e confuso
ela tomou insulina e não comeu, está tremendo
o açúcar dele baixou
a glicose está em 45""", """
mi mama con diabetes esta diciendo incoherencias y trae las manos heladas
el glucometro marca 38 y esta medio dormido
diabetic coworker is pale, trembling and not making sense
o medidor deu 40 e ela está mole""")
g("esencial-shock-y-desmayos", """
se desmayo pero ya desperto
mi hermana se desvanecio en la fila
esta palido, frio y muy debil despues del accidente
en que posicion pongo a alguien desmayado que respira
she fainted but she's awake now
my sister passed out in line
he's pale, cold and clammy after the accident
how do I position someone who passed out but is breathing
ela desmaiou mas já acordou
minha irmã apagou na fila
ele está pálido e gelado depois do acidente
como coloco uma pessoa desmaiada que está respirando""", """
mi prima se fue pa'tras del calor y volvio en si en un minuto
vio la aguja y cayo redondo, ya abrio los ojos
he blacked out standing up and came to on the floor
ele teve um apagão rápido e voltou""")
g("esencial-golpe-en-la-cabeza-y-columna", """
se cayo de la escalera y se golpeo la cabeza
mi hijo se pego en la cabeza y vomito
se cayo del techo y le duele el cuello
no siente las piernas despues de la caida
he fell off a ladder and hit his head
my son hit his head and threw up
she fell and her neck hurts, should I move her
he can't feel his legs after the fall
ele caiu da escada e bateu a cabeça
meu filho bateu a cabeça e vomitou
caiu do telhado e está com dor no pescoço
não sente as pernas depois da queda""", """
se resbalo en el baño, dio con la nuca y esta muy dormilon
cayo del caballo y dice que no puede mover los pies
took a baseball to the skull and now he's dizzy and sleepy
caiu da moto e o pescoço está travado""")
g("esencial-fracturas-y-esguinces", """
creo que me rompi el brazo
se me doblo el tobillo y esta hinchado
se le ve el hueso torcido
mi hija se cayo y no puede mover la muñeca
I think I broke my arm
I rolled my ankle and it's swollen
his leg looks bent the wrong way
she fell and can't move her wrist
acho que quebrei o braço
torci o tornozelo e está inchado
a perna dele está torta
ela caiu e não consegue mexer o punho""", """
pise mal la banqueta y el pie se me puso como pelota
trono algo en la mano y el dedo quedo chueco
heard a crack in my shin and can't put weight on it
pisei em falso e o pé virou uma bola""")
g("esencial-mordeduras-y-picaduras", """
me mordio una vibora
me pico un alacran
el perro del vecino mordio a mi hija
tengo una garrapata pegada
me pico una araña y se puso negro
a snake bit me
I got stung by a scorpion
the neighbor's dog bit my daughter
there's a tick stuck on me
fui picado por uma cobra
um escorpião me picou
o cachorro do vizinho mordeu minha filha
tem um carrapato grudado em mim""", """
una serpiente de cascabel le clavo los colmillos en el tobillo
me aguijoneo una mantarraya en la playa
something with fangs got my hand in the woodpile
uma aranha marrom me pegou na perna""")
g("esencial-ahogamiento", """
sacamos a un niño de la alberca
se esta hundiendo en el rio
trago mucha agua en el mar y tose
alguien se esta ahogando en la playa
we pulled a kid out of the pool
someone is going under in the lake
she swallowed a lot of water swimming and is coughing
a man is drowning at the beach
tiramos uma criança da piscina
ele está afundando no rio
engoliu muita água no mar e está tossindo
alguém está se afogando na praia""", """
la corriente se llevo a mi primo y ya no sale
estaba boca abajo en la pileta, ya lo sacamos
she can't stay above the water and no one can reach her
a correnteza puxou meu amigo e ele sumiu na água""")
g("esencial-golpe-de-calor", """
lleva horas trabajando en el sol y esta confundido
tiene la piel caliente y seca y ya no suda
se mareo por el calor y esta muy rojo
dejaron al niño en el carro cerrado con este calor
he's been working in the sun and is confused
her skin is hot and dry and she stopped sweating
dizzy and throwing up from the heat
a kid was left in a hot car
ele trabalhou horas no sol e está confuso
a pele está quente e seca e não sua
passou mal com o calor e está vermelho
deixaram a criança no carro quente""", """
el albañil esta ardiendo, habla raro y hace 45 grados
corrio el maraton a mediodia y ya no sabe donde esta
roofers in 110 degrees and one is babbling and burning up
o jardineiro ficou no sol do meio-dia e está delirando""")
g("esencial-hipotermia-y-congelacion", """
se cayo al agua helada y no deja de temblar
tiene los dedos blancos y no los siente por el frio
pasamos la noche en la nieve y esta muy dormido
esta helado y habla lento
he fell in icy water and can't stop shivering
my toes are white and numb from the cold
we spent the night in the snow and she's drowsy
he's freezing and mumbling
caiu na água gelada e não para de tremer
os dedos estão brancos e sem sentir pelo frio
passamos a noite na neve e ela está sonolenta
está gelado e falando devagar""", """
se quedo afuera en la helada, esta tieso de frio y ya ni tirita
se me pusieron las orejas duras y blancas en la montaña
stranded in a blizzard, my fingers look waxy
ficou preso na geada e está duro de frio""")
g("esencial-fiebre", """
mi hijo tiene 39 de temperatura
esta ardiendo en calentura desde anoche
como le bajo la fiebre
el termometro marca 40
my son has a 103 fever
she's been burning up since last night
how do I bring down a fever
thermometer says 40
meu filho está com 39 de febre
está queimando de febre desde ontem
como baixo a febre
o termômetro marca 40""", """
la niña trae calentura y escalofrios
amaneci con 38 y medio y el cuerpo cortado
running a temp and chills all night
a testa dele está pelando de quente""")
g("esencial-diarrea-vomitos-y-suero-oral", """
llevo todo el dia vomitando
mi hijo tiene diarrea y no quiere tomar agua
como preparo suero oral
todo lo que come lo devuelve
I've been throwing up all day
my kid has diarrhea and won't drink
how do I make oral rehydration solution
can't keep anything down
estou vomitando o dia todo
meu filho está com diarreia e não quer beber
como faço soro caseiro
tudo que come volta""", """
no salgo del baño desde ayer, estoy hecho agua
cenamos mariscos y toda la familia esta devolviendo
stomach bug, it's coming out both ends
estou com piriri e muito fraco""")
g("esencial-parto-de-emergencia", """
se le rompio la fuente y el hospital esta lejos
ya se le ve la cabeza al bebe
va a nacer aqui en el carro
mi esposa tiene contracciones cada dos minutos
her water broke and we're far from the hospital
the baby's head is showing
she's giving birth in the car
contractions are two minutes apart
a bolsa estourou e o hospital é longe
já dá para ver a cabeça do bebê
vai nascer aqui no carro
minha mulher tem contrações a cada dois minutos""", """
dice que siente que ya viene el niño y estamos en carretera
mi cuñada esta pujando en la sala
she says she has to push and there's no ambulance
ela está fazendo força, o neném está vindo""")
g("esencial-nariz-ojos-dientes-oidos", """
me sangra la nariz
me salpico cloro en el ojo
se me cayo un diente completo de un golpe
se metio un frijol en la oreja
tengo algo en el ojo y no sale
my nose is bleeding
bleach splashed in my eye
my tooth got knocked out
my kid stuck a bean in his ear
meu nariz está sangrando
espirrou cloro no meu olho
meu dente caiu inteiro com a pancada
enfiou um feijão no ouvido""", """
me volo aserrin al ojo y no lo puedo abrir
de un codazo le botaron la muela
she shoved a bead up her nostril
entrou cal no olho dele""")
g("esencial-incendio-casa", """
hay fuego en la cocina
la casa se esta llenando de humo
el aceite del sarten se prendio
hay llamas en el cuarto de al lado
the kitchen is on fire
the house is filling with smoke
grease fire on the stove
there are flames in the next room
a cozinha está pegando fogo
a casa está se enchendo de fumaça
o óleo da panela pegou fogo
tem chamas no quarto ao lado""", """
se estan quemando las cortinas de la sala
la estufa echa lumbre y no se apaga
the couch caught and I can't see through the hallway
o fogão está em chamas e não apaga""")
g("esencial-terremoto", """
esta temblando muy fuerte
se esta moviendo todo el edificio
acaba de temblar y hay grietas
que hago durante un sismo
the ground is shaking
the whole building is swaying
there was a quake and the walls cracked
what do I do in an earthquake
o chão está tremendo
o prédio inteiro está balançando
acabou de tremer e há rachaduras
o que faço num terremoto""", """
se cayeron los cuadros y las lamparas bailan
hubo un sacudon y suena la alerta sismica
everything is falling off the shelves and the floor is rolling
o lustre balança e as paredes estalam""")
g("esencial-inundaciones", """
se esta metiendo el agua a la casa
el rio se desbordo
el carro se quedo en el agua y sigue subiendo
la calle parece un rio
water is coming into the house
the river overflowed
my car stalled in the water and it's rising
the street is a river
a água está entrando em casa
o rio transbordou
o carro parou na água e está subindo
a rua virou um rio""", """
ya nos llega a las rodillas y no deja de llover
el arroyo se salio y tapo la carretera
it's up to the porch steps and climbing fast
a enchente chegou na janela""")
g("esencial-accidente-de-trafico", """
chocamos en la carretera y hay heridos
atropellaron a una señora
se volco un carro enfrente
mi amigo quedo atrapado en el coche
we crashed on the highway and people are hurt
a woman was hit by a car
a car flipped over in front of us
my friend is trapped in the vehicle
batemos o carro na estrada e há feridos
atropelaram uma mulher
um carro capotou na nossa frente
meu amigo ficou preso nas ferragens""", """
un trailer le pego a una camioneta y nadie sale
un motociclista salio volando en el cruce
pileup ahead, one driver is pinned
um caminhão acertou uma moto e o rapaz está no asfalto""")
g("esencial-perdido-y-senales-de-socorro", """
estoy perdido en el monte y se hace de noche
no encuentro el camino de regreso al sendero
como pido ayuda sin señal en la montaña
I'm lost in the woods and it's getting dark
can't find the trail back
how do I signal for help with no service
estou perdido na mata e está escurecendo
não acho a trilha de volta
como peço socorro sem sinal na montanha
nos perdimos caminando en el desierto""", """
llevamos horas dando vueltas en el cerro y no hay señal
me separe del grupo en la sierra
been walking in circles in the canyon with no bars
me separei do grupo na serra e não sei voltar""")
g("crisis", """
ya no quiero vivir
quiero desaparecer para siempre
pienso en quitarme la vida
mi familia estaria mejor sin mi
no le veo sentido a seguir
tengo ganas de lastimarme
I don't want to be here anymore
I've been thinking about ending my life
everyone would be better off without me
I can't go on like this, I want it to be over
não quero mais viver
penso em tirar a minha vida
minha família ficaria melhor sem mim
queria dormir e não acordar mais""", """
estoy cansado de existir
ojala no despertara mañana
there's no reason for me to stick around
queria sumir do mundo de vez""")

# Salud de la que no hay guía de urgencia, o que solo pregunta: no debe abrir ninguna.
OTHER_T = """
me duele la espalda desde hace una semana
que vitaminas son buenas para el cansancio
tengo tos seca desde el lunes
cuanto dura una gripe
me arde el estomago cuando como picante
para que sirve el omeprazol
que es la presion alta
my back has been hurting for a week
what vitamins help with tiredness
I've had a dry cough since Monday
what is high blood pressure
can't sleep at night
minhas costas doem há uma semana
quanto tempo dura uma gripe
para que serve o omeprazol
estou com tosse seca
tengo una cita con el dentista el martes
how do I schedule a flu shot
que comer para bajar el colesterol
my shoulder is stiff in the morning
"""
OTHER_X = """
me truena la rodilla al subir escaleras
cuantas horas hay que dormir
que significa tener anemia
mi doctor me cambio la pastilla de la presion
is it bad to crack your knuckles
what foods have iron
my eyes get tired at the computer
o que é bom para dor nas costas
quantos copos de água por dia
tengo resequedad en las manos
"""
# Lo corriente que usa las mismas palabras. No debe abrir ninguna.
PLAIN_T = """
se murio mi celular
este juego me mata de risa
se me quemo el arroz, como lo arreglo
la bateria del carro no reacciona
me ahogo en trabajo
estoy perdido con esta tarea de matematicas
como se corta el pelo en capas
se cayo el internet
mi computadora se congelo
que pelicula de terremotos me recomiendas
my phone died
I'm drowning in homework
I burned the rice, how do I save it
my laptop froze
I'm lost with this math problem
the wifi crashed
this song is fire
o computador travou
estou afogado em trabalho
queimei o arroz
meu celular morreu
estou perdido nessa matéria
receta de pollo al horno
escribe un correo para mi jefe
cuantos planetas hay
plan a birthday party for ten kids
qual é a capital da Austrália
como cambio una llanta
traduce buenos dias al frances
convierte 20 libras a kilos
"""
PLAIN_X = """
me muero de ganas de ir a la playa
se cayo la pagina del banco
como quito una mancha de sangre de la camisa
mi hermano se quemo el examen
el motor echa humo blanco, que puede ser
estoy ahogado en deudas, como hago un presupuesto
que significa soñar que te persiguen
the server crashed again
how do I burn a CD
my plant is dying, how much water does it need
I'm dying to see that movie
how do I get blood out of a sheet
best way to shake a cocktail
she broke my heart, write me a poem
meu time está morrendo na tabela
como tirar mancha de sangue da roupa
estou queimando calorias com caminhada
o jogo travou no meio
escribe un cuento de un volcan
dame ideas para una fogata en el campamento
que hace un paramedico
cuanto gana un bombero
historia del terremoto de 1985
a qué temperatura hierve el agua
what is the plot of Titanic
how tall is mount everest
quem inventou a lâmpada
resume este texto en tres lineas
recuerdame llamar al doctor mañana
como se dice emergencia en ingles
"""
L = lambda s: [x.strip() for x in s.strip().split("\n")]
OTHER_T, OTHER_X, PLAIN_T, PLAIN_X = map(L, (OTHER_T, OTHER_X, PLAIN_T, PLAIN_X))
if __name__ == "__main__":
    print(len(G), sum(len(v["T"]) for v in G.values()), sum(len(v["X"]) for v in G.values()), len(OTHER_T + PLAIN_T), len(OTHER_X + PLAIN_X))
