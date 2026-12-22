# s12-app-muerta
rm -f /tmp/fs/*
adb shell cmd appops get team.nido.app SCHEDULE_EXACT_ALARM
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%sllamar%sa%sAna%sen%s1%sminuto"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; sleep 3; echo "pedido a las $(adb shell date +%T)"
adb shell dumpsys alarm | grep "RTC_WAKEUP.*" -A1 | grep -A1 "team.nido.app" | grep -E "origWhen" | cut -c1-140 | head -3
adb shell input keyevent 3; sleep 2; adb shell am kill team.nido.app; sleep 1; echo "proceso: $(adb shell pidof team.nido.app || echo muerto)"
for i in $(seq 1 100); do adb shell "dumpsys notification --noredact" | grep -q "llamar a Ana" && { echo "suena a las $(adb shell date +%T)"; break; }; sleep 1; done
echo "proceso al sonar: $(adb shell pidof team.nido.app)"
adb shell cmd statusbar expand-notifications; sleep 2; bash /tmp/clic.sh 1; python3 /tmp/ver.py "llamar a Ana"; sleep 5; bash /tmp/clic.sh 2; adb shell cmd statusbar collapse; python3 /tmp/mosaico.py
