"""Prueba frases guía distintas con el modelo ligero y la búsqueda de la app."""
import importlib.util, json, os, subprocess, sys, time
LG = sys.argv[1]
subprocess.run("git clone -q --depth 1 -b voz/dictado-mas-preciso https://github.com/Nido007-cmyk/Nido /tmp/dic", shell=True, check=True)
sp = importlib.util.spec_from_file_location("b", "/tmp/dic/scripts/dictation-bench.py"); B = importlib.util.module_from_spec(sp); sp.loader.exec_module(B)
W = "/tmp/w"; os.makedirs(W, exist_ok=True)
B.sh(f"git init -q {W}/cpp; cd {W}/cpp; git fetch -q --depth 1 https://github.com/ggml-org/whisper.cpp {B.WHISPER_CPP}; git checkout -q FETCH_HEAD; cmake -B build -DWHISPER_BUILD_TESTS=OFF; cmake --build build -j --target whisper-cli")
f, sha = B.MODELS["base"]; B.fetch(f"{B.HF}/ggerganov/whisper.cpp/resolve/{B.MODEL_REV}/{f}", f"{W}/{f}", sha)
A = B.guides()[LG]
G = {
    "es": {
        "ordenes": "Hola, NIDO. Recuérdame pagar la luz el viernes a las 9. Avísame en una hora. Pon una alarma a las 7. Anota: llevar el coche al taller. Borra la nota. Abre Telegram. Enciende la luz. Baja el volumen. Llama a mi papá. Mándale un mensaje a Laura. Muéstrame los recordatorios de hoy. ¿Cuánto es 15 por 4? ¿Quién fue Frida Kahlo? ¿Cómo se hace el arroz?",
        "raras": "Hola, NIDO. Recuérdame pagar la luz el viernes a las 9 y 20. Avísame en una hora y cuarto. Pon una alarma a las 7 menos 10. Anota: llevar el coche azul al taller. Borra la nota del garaje. Abre Telegram y Spotify. Enciende la luz del patio. Baja el volumen al 3. Llama a mi tía Lupe. Mándale un mensaje a Laura Ibarra. Muéstrame los recordatorios del domingo. ¿Cuánto es 15 por 47? ¿Quién fue Rosario Castellanos? ¿Cómo se hace el arroz con leche?",
        "raras2": "Hola, NIDO. Recuérdame pagar la luz el viernes a las 9 y 20. Avísame en una hora y cuarto. Pon una alarma a las 7 menos 10. Pon un temporizador de 12 minutos y medio. Apunta comprar arroz y jabón. Guarda una nota: llevar el coche azul al taller. Borra la nota del garaje. Cambia la cita del domingo. Abre Telegram y Spotify. Abre los ajustes de sonido. Enciende la luz del patio. Baja el volumen al 3. Llama a mi tía Lupe. Mándale un mensaje a Laura Ibarra. Traduce esto al francés. Resume la carta del banco. ¿Cuánto es 15 por 47? ¿Quién fue Rosario Castellanos? ¿Cómo se hace el arroz con leche? ¿Qué día cae la Pascua de este año?",
    },
    "en": {
        "ordenes": "Hello, NIDO. Remind me to pay the electric bill on Friday at 9. Let me know in an hour. Set an alarm for 7. Note: take the car to the shop. Delete the note. Open Telegram. Turn on the light. Turn down the volume. Call my dad. Text Laura. Show me today's reminders. What is 15 times 4? Who was Frida Kahlo? How do I make rice?",
        "raras": "Hello, NIDO. Remind me to pay the electric bill on Friday at 9:20. Let me know in an hour and a quarter. Set an alarm for 10 to 7. Note: take the blue car to the shop. Delete the garage note. Open Telegram and Spotify. Turn on the patio light. Turn the volume down to 3. Call my aunt Lucy. Text Laura Ibarra. Show me Sunday's reminders. What is 15 times 47? Who was Rosario Castellanos? How do I make rice pudding?",
        "raras2": "Hello, NIDO. Remind me to pay the electric bill on Friday at 9:20. Let me know in an hour and a quarter. Set an alarm for 10 to 7. Set a timer for 12 and a half minutes. Write down buy rice and soap. Save a note: take the blue car to the shop. Delete the garage note. Change Sunday's appointment. Open Telegram and Spotify. Open the sound settings. Turn on the patio light. Turn the volume down to 3. Call my aunt Lucy. Text Laura Ibarra. Translate this into French. Summarize the letter from the bank. What is 15 times 47? Who was Rosario Castellanos? How do I make rice pudding? What day is Easter this year?",
    },
    "pt": {
        "ordenes": "Olá, NIDO. Me lembre de pagar a luz na sexta-feira às 9. Me avise em uma hora. Coloque um alarme para as 7. Anote: levar o carro à oficina. Apague a nota. Abra o Telegram. Ligue a luz. Abaixe o volume. Ligue para o meu pai. Mande uma mensagem para a Laura. Mostre os lembretes de hoje. Quanto é 15 vezes 4? Quem foi Frida Kahlo? Como se faz arroz?",
        "raras": "Olá, NIDO. Me lembre de pagar a luz na sexta-feira às 9 e 20. Me avise em uma hora e quinze. Coloque um alarme para as 7 e 10. Anote: levar o carro azul à oficina. Apague a nota da garagem. Abra o Telegram e o Spotify. Ligue a luz do quintal. Abaixe o volume para 3. Ligue para a minha tia Lúcia. Mande uma mensagem para a Laura Ibarra. Mostre os lembretes de domingo. Quanto é 15 vezes 47? Quem foi Rosario Castellanos? Como se faz arroz-doce?",
        "raras2": "Olá, NIDO. Me lembre de pagar a luz na sexta-feira às 9 e 20. Me avise em uma hora e quinze. Coloque um alarme para as 7 e 10. Coloque um temporizador de 12 minutos e meio. Anote comprar arroz e sabão. Guarde uma nota: levar o carro azul à oficina. Apague a nota da garagem. Mude a consulta de domingo. Abra o Telegram e o Spotify. Abra as configurações de som. Ligue a luz do quintal. Abaixe o volume para 3. Ligue para a minha tia Lúcia. Mande uma mensagem para a Laura Ibarra. Traduza isto para o francês. Resuma a carta do banco. Quanto é 15 vezes 47? Quem foi Rosario Castellanos? Como se faz arroz-doce? Que dia cai a Páscoa deste ano?",
    },
}[LG]
for juego, L in (("personas", B.people(LG, W)), ("a NIDO", B.to_nido(LG, W))):
    files = [f for f, _ in L]
    for n, g in G.items():
        t = time.time()
        subprocess.run([f"{W}/cpp/build/bin/whisper-cli", "-m", f"{W}/{B.MODELS['base'][0]}", "-l", LG, "-np", "-otxt", "-t", "4", "-bs", "5", "-bo", "5", "-nfa", "--prompt", g] + files, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        P = [(B.words(s, LG), B.words(" ".join(open(f + ".txt", encoding="utf8").read().split()), LG)) for f, s in L]
        tot = sum(len(a) for a, _ in P)
        print(f"RES {LG} {juego} [{n}] {100 * sum(B.distance(a, b) for a, b in P) / tot:.1f} % de {tot}; {sum(a == b for a, b in P)} de {len(P)} sin un error; {(time.time() - t) / len(P):.1f} s", flush=True)
        if juego == "a NIDO":
            open(f"/tmp/{n}.json", "w").write(json.dumps([[s, " ".join(open(f + ".txt", encoding="utf8").read().split())] for f, s in L], ensure_ascii=False))
import base64, gzip
print("DATOS", base64.b64encode(gzip.compress(json.dumps({n: json.load(open(f"/tmp/{n}.json")) for n in G}, ensure_ascii=False).encode())).decode())
