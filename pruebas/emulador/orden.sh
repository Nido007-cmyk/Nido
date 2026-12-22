# s1-estreno
cat > /tmp/foto.sh <<'F'
rm -f /tmp/f/*.png; mkdir -p /tmp/f; adb emu screenrecord screenshot /tmp/f/x.png >/dev/null; sleep 1; cp /tmp/f/*.png captura.png 2>/dev/null || adb exec-out screencap -p > captura.png
F
cat > /tmp/ver.py <<'P'
import sys,re,subprocess
def ver():
    subprocess.run(["adb","shell","rm","-f","/sdcard/v.xml"],capture_output=True)
    for _ in range(3):
        o=subprocess.run(["adb","shell","uiautomator","dump","/sdcard/v.xml"],capture_output=True,text=True)
        if "dumped" in o.stdout+o.stderr: break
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
adb shell "su 0 setprop persist.sys.locale es-MX; su 0 setprop ctl.restart zygote" ; sleep 25; adb wait-for-device; adb shell 'while [ "$(getprop init.svc.bootanim)" != stopped ]; do sleep 1; done'; sleep 8
adb logcat -c; adb shell am start -W -n team.nido.app/.MainActivity | grep Time; sleep 8; python3 /tmp/ver.py | head -8; adb shell getprop persist.sys.locale; bash /tmp/foto.sh
adb logcat -d | grep "ReactNativeJS" | grep -v "deprecated\|extracted" | cut -c1-600 | tail -6
cat > /tmp/clic.sh <<'F'
bash /tmp/foto.sh; mkdir -p /tmp/fs; cp captura.png /tmp/fs/$1.png
F
cat > /tmp/mosaico.py <<'P'
import glob,sys
from PIL import Image
fs=sorted(glob.glob('/tmp/fs/*.png')); ims=[Image.open(f).convert('RGB') for f in fs]
if ims:
    h=1000; ims=[i.resize((round(i.width*h/i.height),h)) for i in ims]
    w=sum(i.width for i in ims)+12*(len(ims)-1); m=Image.new('RGB',(w,h),'#ff00aa'); x=0
    for i in ims: m.paste(i,(x,0)); x+=i.width+12
    m.save('captura.png')
P
python3 -c "import PIL" 2>/dev/null || pip install -q pillow --break-system-packages 2>&1 | tail -1
