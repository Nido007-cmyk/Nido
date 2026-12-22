# q5 quemadura
adb logcat -d | grep "ReactNativeJS" | grep -E "verified on staging|resolved" | cut -c1-140 | tail -4
python3 /tmp/ver.py "Empezar a chatear"; sleep 3; python3 /tmp/ver.py "Saltar"; sleep 2; adb logcat -c
python3 /tmp/ver.py "Pregunta lo que sea…" ; sleep 1; adb shell input text "como%strato%suna%squemadura"; sleep 1; adb shell input keyevent BACK; sleep 1
T0=$(date +%s%N); python3 /tmp/ver.py "Enviar mensaje"; for i in $(seq 1 60); do adb emu screenrecord screenshot /tmp/f/y$i.png >/dev/null; sleep 0.7; python3 /tmp/ver.py | grep -q "Abrir la guía completa\|Leer la guía entera" && break; done; echo "ms $(( ($(date +%s%N)-T0)/1000000 ))"
bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 6,16p
echo "líneas de RNLlama con fichas: $(adb logcat -d | grep RNLlama | grep -c prompt_tokens) de $(adb logcat -d | grep -c RNLlama)"
