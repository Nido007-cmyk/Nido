# o39 respuesta
sleep 25; bash /tmp/foto.sh; adb logcat -d | grep -i "ReactNativeJS\|ANR in\|FATAL" | cut -c1-240 | tail -5
