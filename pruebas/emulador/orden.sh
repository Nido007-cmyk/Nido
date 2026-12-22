# o40 respuesta
adb shell top -b -n 1 | grep nido; sleep 60; adb shell top -b -n 1 | grep nido; bash /tmp/foto.sh; adb logcat -d | grep -i "llama\|rnllama\|ReactNativeJS\|ANR in\|FATAL" | cut -c1-240 | tail -12
