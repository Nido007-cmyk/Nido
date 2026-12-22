# p13 quemadura
adb shell input keycombination 113 29; adb shell input keyevent DEL; sleep 1
adb shell input text "como%strato%suna%squemadura"; sleep 1; adb logcat -c; T0=$(date +%s); python3 /tmp/ver.py "Enviar mensaje"; adb shell input keyevent BACK
for i in $(seq 1 24); do sleep 5; if python3 /tmp/ver.py | grep -q "Detener\|Parar"; then :; else if [ $i -gt 2 ]; then break; fi; fi; done; echo "segundos $(( $(date +%s)-T0 ))"
bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 4,40p
adb logcat -d > /tmp/log.txt; wc -l /tmp/log.txt; grep -c "prompt_tokens" /tmp/log.txt; grep -i "quemadura" /tmp/log.txt | cut -c1-260 | head -5; grep "ReactNativeJS" /tmp/log.txt | cut -c1-200 | head -20
