# abrir de nuevo
cat > /tmp/ver.py <<'P'
import sys,re,subprocess
def ver():
    subprocess.run(["adb","shell","uiautomator","dump","/sdcard/v.xml"],capture_output=True)
    x=subprocess.run(["adb","exec-out","cat","/sdcard/v.xml"],capture_output=True,text=True).stdout
    r=[]
    for m in re.finditer(r'<node [^>]*>',x):
        n=m[0]; g=lambda k:(re.search(k+'="([^"]*)"',n) or [0,''])[1]
        b=list(map(int,re.findall(r'-?\d+',g('bounds')))); t=g('text') or g('content-desc')
        if t: r.append((t,b,g('clickable')=='true',g('enabled')=='true',g('content-desc')))
    return r
def tocar(que,n=0,parte=False):
    for t,b,c,e,d in ver():
        if (que in t or que in d) if parte else (t==que or d==que):
            if n==0: subprocess.run(["adb","shell","input","tap",str((b[0]+b[2])//2),str((b[1]+b[3])//2)]); return True
            n-=1
    print("no está:",que); return False
if __name__=="__main__":
    if len(sys.argv)>1: tocar(sys.argv[1],int(sys.argv[2]) if len(sys.argv)>2 else 0,len(sys.argv)>3)
    else:
        for t,b,c,e,d in ver(): print(b,'·',t[:110].replace('&#10;',' / '),'| toca' if c else '','' if e else '| apagado')
P
adb logcat -c
adb shell am start -W -n team.nido.app/.MainActivity
sleep 10
adb exec-out screencap -p > captura.png
python3 /tmp/ver.py
adb shell pidof team.nido.app
adb logcat -d | grep -i "FATAL\|ReactNativeJS\|ANR" | tail -5 | cut -c1-200
