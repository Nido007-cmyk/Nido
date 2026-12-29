# prep
import sys; sys.path.insert(0,"/tmp/t")
import os
print(os.popen('adb devices').read())
for s in ('emulator-5554','emulator-5556'):
    print(s, os.popen(f"adb -s {s} install -r -g apks/apk-nueva/app-release.apk; adb -s {s} shell ip -4 addr | grep inet; adb -s {s} shell settings get global wifi_on; adb -s {s} shell settings get global bluetooth_on").read())
