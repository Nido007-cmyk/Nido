import sys,glob
from PIL import Image, ImageDraw
# hoja.py salida ancho_por_foto fotos...
o,w,*F=sys.argv[1:]; w=int(w); I=[]
for f in F:
    i=Image.open(f).convert('RGB'); i=i.resize((w,round(i.height*w/i.width))); d=ImageDraw.Draw(i); d.rectangle((0,0,w,12),fill=(0,0,0)); d.text((2,0),f.split('/')[-1][:-5],fill=(255,255,0)); I.append(i)
c=int(min(len(I),max(1,2000//w))); h=max(i.height for i in I); R=-(-len(I)//c)
S=Image.new('RGB',(c*w,R*h),(90,90,90))
for n,i in enumerate(I): S.paste(i,((n%c)*w,(n//c)*h))
S.save(o,quality=80); print(o,S.size)
