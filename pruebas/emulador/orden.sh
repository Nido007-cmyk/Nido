# o31 reabrir
adb logcat -c; adb shell am force-stop team.nido.app; sleep 1
adb shell am start -W -n team.nido.app/.MainActivity | grep -E "TotalTime|LaunchState"
rm -f /tmp/g/r*; for i in 1 2 3 4 5 6; do adb emu screenrecord screenshot /tmp/g/r$i.png >/dev/null; sleep 0.7; done
python3 /tmp/ver.py "Continue without gate"; sleep 1; for i in 7 8 9; do adb emu screenrecord screenshot /tmp/g/r$i.png >/dev/null; sleep 1.2; done
cd /tmp/g; for i in 1 2 3 4 5 6 7 8 9; do convert r$i.png -resize 260x q$i.png; done; montage q1.png q2.png q3.png q4.png q5.png q6.png q7.png q8.png q9.png -tile 5x -geometry +3+3 /tmp/m.png; cp /tmp/m.png $OLDPWD/captura.png
adb logcat -d | grep -i "ReactNativeJS\|ANR in\|Skipped\|FATAL" | cut -c1-240 | tail -12
