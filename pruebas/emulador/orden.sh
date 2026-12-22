# cierre
adb shell dumpsys activity exit-info team.nido.app | head -30
echo ==== crash
adb logcat -d -b crash | tail -45 | cut -c1-230
