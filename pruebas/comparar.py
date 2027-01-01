import sqlite3,struct,sys,math,os
B='build/knowledge-pack/'
for f in [k+s for k in sys.argv[1:] for s in ('','-e5')]:
    a=sqlite3.connect(f'assets/bundled-packs/{f}.sqlite');b=sqlite3.connect(B+f+'.sqlite')
    print('==',f,os.path.getsize(f'assets/bundled-packs/{f}.sqlite'),os.path.getsize(B+f+'.sqlite'))
    for t in ('meta','guides','regions','facts'):
        try: x=a.execute(f'select * from {t}').fetchall();y=b.execute(f'select * from {t}').fetchall()
        except Exception as e: print(t,e);continue
        print(t,'igual' if x==y else ('DISTINTO',[(p,q) for p,q in zip(x,y) if p!=q][:3]))
    q='select id,title,body,source,guide,keys,scale,vec from chunks order by id';X=a.execute(q).fetchall();Y=b.execute(q).fetchall();print(len(X),len(Y));m=1;n=0;mt=1
    for x,y in zip(X,Y):
        u=struct.unpack(f'{len(x[7])}b',x[7]);v=struct.unpack(f'{len(y[7])}b',y[7]);c=sum(p*q for p,q in zip(u,v))/math.sqrt(sum(p*p for p in u)*sum(q*q for q in v))
        if x[:6]!=y[:6]:
            n+=1;mt=min(mt,c);i=next((k for k,(p,q) in enumerate(zip(x[2],y[2])) if p!=q),0);print(' cambia',x[0],'cos',round(c,4),'|',x[2][max(0,i-25):i+60].replace('\n',' / '),'=>',y[2][max(0,i-25):i+60].replace('\n',' / '))
        else: m=min(m,c)
    print('trozos con texto distinto',n,'· parecido mínimo en los iguales',round(m,5))
