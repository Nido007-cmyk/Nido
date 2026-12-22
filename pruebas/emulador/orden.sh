# 001 abrir
adb shell am start -W -n team.nido.app/.MainActivity
sleep 12
adb exec-out screencap -p > captura.png
adb shell uiautomator dump /sdcard/v.xml > /dev/null && adb exec-out cat /sdcard/v.xml | python3 -c "
import sys,re
for m in re.finditer(r'<node [^>]*>',sys.stdin.read()):
    n=m[0]; g=lambda k:re.search(k+'=\"([^\"]*)\"',n)[1]
    if g('text') or g('content-desc'): print(g('bounds'),'·',g('text')[:120],'|',g('content-desc')[:120],'| clic' if g('clickable')=='true' else '')
"
