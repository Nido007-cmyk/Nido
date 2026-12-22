# o13 estado
python3 - <<'P'
s=open('/tmp/ver.py').read()
s=s.replace('''    subprocess.run(["adb","shell","uiautomator","dump","/sdcard/v.xml"],capture_output=True)
''','''    subprocess.run(["adb","shell","rm","-f","/sdcard/v.xml"],capture_output=True)
    for _ in range(3):
        o=subprocess.run(["adb","shell","uiautomator","dump","/sdcard/v.xml"],capture_output=True,text=True)
        if "dumped" in o.stdout+o.stderr: break
''')
open('/tmp/ver.py','w').write(s)
P
bash /tmp/foto.sh; python3 /tmp/ver.py | head -12
