# r21-imagen
rm -f /tmp/fs/*
python3 - <<'P'
from PIL import Image, ImageDraw, ImageFont
import glob
f=ImageFont.truetype(sorted(glob.glob('/usr/share/fonts/truetype/*/*Sans*.ttf')+glob.glob('/usr/share/fonts/truetype/**/*.ttf',recursive=True))[0],44)
i=Image.new('RGB',(1400,800),'white'); d=ImageDraw.Draw(i)
for k,l in enumerate(['Receta de la abuela Carmen','Bizcocho de limon: 3 huevos, 200 gramos de harina,','150 gramos de azucar y la ralladura de 2 limones.','Hornear 35 minutos a 180 grados.']): d.text((60,80+k*110),l,font=f,fill='black')
i.save('/tmp/receta.png'); i.save('/tmp/receta_escaneada.pdf','PDF',resolution=150)
P
for x in receta.png receta_escaneada.pdf; do adb push /tmp/$x /sdcard/Download/$x >/dev/null 2>&1; done; adb shell "content call --method scan_volume --uri content://media --arg external_primary" >/dev/null 2>&1
adb shell am start -n team.nido.app/.MainActivity >/dev/null 2>&1; sleep 3; python3 /tmp/ver.py "Cerrar" >/dev/null
adb shell input tap 600 1812; sleep 2; python3 /tmp/ver.py "Mis documentos"; sleep 2; python3 /tmp/ver.py "Elegir archivos"; sleep 4
python3 /tmp/ver.py "receta.png"; T0=$(date +%s); for i in $(seq 1 60); do python3 /tmp/ver.py > /tmp/n.txt; grep -q "receta" /tmp/n.txt && grep -q "fragmento" /tmp/n.txt && [ $(grep -c "fragmento" /tmp/n.txt) -gt 1 ] && break; sleep 2; done; echo "imagen: $(( $(date +%s)-T0 )) s"; grep -v "Chat\|Emergencia\|Ajustes\|NIDO" /tmp/n.txt | cut -c1-200 | sed -n 6,30p; bash /tmp/clic.sh 1
adb logcat -d -t 3000 | grep -iE "nidoocr|tess|ReactNativeJS.*(rror|arn)" | grep -v "deprecated\|extracted" | cut -c1-240 | tail -6
