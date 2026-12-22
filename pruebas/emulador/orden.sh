# s7-app-cerrada
rm -f /tmp/fs/*
adb shell cmd appops set team.nido.app SCHEDULE_EXACT_ALARM allow; sleep 2
adb shell am start -n team.nido.app/.MainActivity >/dev/null; sleep 3
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%sllamar%sa%sAna%sen%s1%sminuto"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; sleep 3; echo "pedido a las $(adb shell date +%T)"
adb shell dumpsys alarm | grep -A2 "RTC_WAKEUP.*team.nido.app" | grep -E "origWhen" | cut -c1-160 | head -3
adb shell input keyevent 3; sleep 1; adb shell am kill team.nido.app; sleep 1; echo "proceso: $(adb shell pidof team.nido.app || echo muerto)"
for i in $(seq 1 100); do adb shell "dumpsys notification --noredact" | grep -q "llamar a Ana" && { echo "suena a las $(adb shell date +%T)"; break; }; sleep 1; done
echo "--- reinicio con el recordatorio vencido apagado"
adb shell am start -n team.nido.app/.MainActivity >/dev/null; sleep 4
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%ssacar%sal%sperro%sen%s1%sminuto"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; sleep 3; echo "pedido a las $(adb shell date +%T)"; python3 /tmp/ver.py | grep -i "perro" | cut -c1-160 | tail -1
adb shell input keyevent 3; bash /tmp/foto.sh
