# o32 foto
adb logcat -c
adb shell screencap -p /sdcard/Pictures/prueba.png; adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/prueba.png >/dev/null
python3 /tmp/ver.py "Add a photo to ask about it"; sleep 4; bash /tmp/foto.sh; python3 /tmp/ver.py | sed -n 1,40p
