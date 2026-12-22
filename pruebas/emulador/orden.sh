# s5-suena
rm -f /tmp/fs/*
python3 /tmp/ver.py "PERMITIR"; sleep 3; bash /tmp/clic.sh 1; python3 /tmp/ver.py | cut -c1-160 | head -14
python3 /tmp/ver.py "Permitir la configuración de alarmas y recordatorios" || python3 /tmp/ver.py "Permitir" 0 parte; sleep 2; bash /tmp/clic.sh 2; adb shell cmd appops get team.nido.app SCHEDULE_EXACT_ALARM; adb shell dumpsys alarm | grep -A3 "team.nido.app" | grep -iE "type=|when=|exact|policy" | cut -c1-200 | head -6
adb shell input keyevent 4; sleep 3; bash /tmp/clic.sh 3; echo ---; python3 /tmp/ver.py | cut -c1-230 | sed -n 6,16p
adb shell input keyevent 3; P=x; for i in $(seq 1 150); do N=$(adb shell "dumpsys notification --noredact" | grep -c "regar las plantas"); [ "$N" != "$P" ] && { echo "$(adb shell date +%T) → $N"; P=$N; [ "$N" -gt 0 ] && break; }; sleep 1; done
adb shell cmd statusbar expand-notifications; sleep 2; bash /tmp/clic.sh 4; python3 /tmp/ver.py | grep -iE "plantas|recordatorio" | cut -c1-200; adb shell cmd statusbar collapse
python3 /tmp/mosaico.py
