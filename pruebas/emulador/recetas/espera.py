import subprocess,sys,time
P=[('/tmp/trae.py','cfdf2dfec84e7897620e100e5f2f1387185b0ee6'),('/tmp/trae4.py','d704a39ab8f767a1465e7df3fd7a4b7d4e86f70c'),('/tmp/trae6.py','29afa576972a718469a17c71b0b6faae9988e6ce'),('/tmp/trae7.py','9b9043cc7c9278b206de9a9fb1eedf7dee69fdc0')]; t=time.time(); lim=float(sys.argv[1]) if len(sys.argv)>1 else 50
while True:
    X=[subprocess.Popen(['python3',*p],stdout=subprocess.PIPE,text=True) for p in P]; o=[x.communicate()[0].strip() for x in X]
    if any(q!='nuevos: []' for q in o) or time.time()-t>lim: print(o); break
    time.sleep(10)
