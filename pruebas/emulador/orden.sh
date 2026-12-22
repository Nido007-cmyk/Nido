# r23-mira
adb shell input tap 840 1812; sleep 3; bash /tmp/foto.sh; python3 -c "
from PIL import Image
i=Image.open('captura.png').convert('RGB').crop((0,0,1200,900)); i.save('captura.png')"
