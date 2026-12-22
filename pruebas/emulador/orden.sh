# o38 preguntar
python3 /tmp/ver.py "OK"; sleep 1; python3 /tmp/ver.py "Continue without gate"; sleep 4; python3 /tmp/ver.py "Ask anything…"; sleep 1; adb shell input text "How%sdo%sI%streat%sa%sburn?"; sleep 1; adb shell input keyevent BACK; sleep 1; python3 /tmp/ver.py "Send message"; T0=$(date +%s); for i in 1 2 3 4 5 6; do sleep 4; adb emu screenrecord screenshot /tmp/g/c$i.png >/dev/null; done
cd /tmp/g; for i in 1 2 3 4 5 6; do convert c$i.png -resize 400x q$i.png; done; montage q1.png q2.png q3.png q4.png q5.png q6.png -tile 3x -geometry +3+3 /tmp/m.png; cp /tmp/m.png $OLDPWD/captura.png; cd - >/dev/null
adb logcat -d | grep -i "ReactNativeJS\|ANR in\|FATAL" | cut -c1-240 | tail -8; adb shell dumpsys meminfo team.nido.app | grep "TOTAL PSS"
