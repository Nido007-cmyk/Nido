# r20-aviso
adb shell cmd statusbar collapse; adb shell am start -n team.nido.app/.MainActivity >/dev/null; sleep 3; python3 /tmp/ver.py "Cerrar"; sleep 1
python3 /tmp/ver.py "Pregunta lo que sea…"; sleep 2; adb shell input text "recuerdame%sregar%slas%splantas%sen%s1%sminuto"; sleep 1; adb shell input keyevent 111; sleep 1; python3 /tmp/ver.py "Enviar mensaje"; sleep 4; python3 /tmp/ver.py | grep -i "plantas" | cut -c1-220; adb shell date
P=x; for i in $(seq 1 170); do N=$(adb shell "dumpsys notification --noredact" | grep -c "StatusBarNotification(pkg=team.nido.app\|NotificationRecord.*pkg=team.nido.app\|regar las plantas"); [ "$N" != "$P" ] && { echo "$(adb shell date +%T) → $N"; P=$N; [ "$N" -gt 0 ] && adb shell dumpsys notification --noredact | grep -A25 "NotificationRecord.*team.nido.app" | cut -c1-200 | head -30; }; sleep 0.8; done
adb logcat -d -t 3000 | grep -iE "notif" | grep -i "nido" | cut -c1-240 | tail -8
