# r2-nido-ajustes
python3 -c "import PIL" 2>/dev/null || pip install -q pillow --break-system-packages 2>&1 | tail -1
cat > /tmp/clic.sh <<'F'
# clic.sh nombre : guarda una captura con nombre para el mosaico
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
rm -f /tmp/fs/*
python3 /tmp/ver.py "NIDO" ; sleep 3; bash /tmp/clic.sh 1
python3 /tmp/ver.py > /tmp/n.txt; cut -c1-150 /tmp/n.txt | head -60
echo ----; python3 /tmp/ver.py "Ajustes" ; sleep 3; bash /tmp/clic.sh 2; python3 /tmp/ver.py | cut -c1-150 | head -50
python3 /tmp/mosaico.py
