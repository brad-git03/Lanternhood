from PIL import Image,ImageDraw,ImageFilter
from math import sin,cos,pi
from pathlib import Path
import json,random
out=Path(__file__).parent
W,H=200,144
AX,AY=100,116
K,A,B,C,D,E,F,G,J,L,M,N,P,Q,R,S,T,U,V,X=['#'+c for c in '100e20 211c35 38304c 554962 827087 64444a a5734a e3ad58 ffe4a2 77606a b29679 e2cf9e fff2cb 391838 762048 b13652 f06457 097579 29eac3 dafff2'.split()]
def frame(action,i,back):
 im=Image.new('RGBA',(W,H))
 d=ImageDraw.Draw(im)
 def xy(x,y):return (round(AX+x),round(AY+y))
 def points(t):return [xy(x,y) for x,y in zip(t[::2],t[1::2])]
 def p(c,*t):d.polygon(points(t),c)
 def l(c,w,*t):d.line(points(t),c,w)
 def dot(c,x,y,r=0):d.rectangle([xy(x-r,y-r),xy(x+r,y+r)],c)
 def gem(x,y,r):
  for a,c in [(r+2,K),(r+1,G),(r,U),(r-1,V)]:
   p(c,x-a,y,x,y-a-1,x+a,y,x,y+a+1)
  l(X,1,x,y-1,x,y+1)
 def spike(x,y,s,h):
  p(K,x-5,y,x+s,y-h,x+5,y+1)
  p(M,x-3,y,x+s,y-h+2,x+3,y)
  p(P,x-3,y-1,x+s,y-h+2,x,y-2)
  l(E,2,x-3,y,x+3,y+1)
 def flame(x,y,h,k):
  a=round(3*sin(t+k))
  p(U,x-4,y,x-5,y-h*.5,x-2,y-h*.35,x+a,y-h,x+2,y-h*.45,x+4,y-h*.65,x+4,y,x,y+3)
  p(V,x-3,y,x-2,y-h*.45,x,y-h*.3,x+2,y-h*.68,x+2,y,x,y+2)
  l(X,2,x,y-3,x,y)
 t=i*pi/4
 walk=action=='walk'
 atk=action=='attack'
 dead=action=='die'
 if dead and i>=11:return im
 hit=atk and 3<=i<=6
 f=-1 if back else 1
 x=([0,2,3,-7,-8,-7,-4,0][i] if atk else min(i*3,9) if dead else round(sin(t)*2) if walk else 0)
 y=-43+([2,4,4,0,-2,-2,0,1][i] if atk else [0,2,4,7,8,10,10,11,12,14,15][i] if dead else round(2*cos(2*t)) if walk else round(1.5*sin(t)))
 # Pennant and the reliquary above it
 bx=x+14
 by=y-49+round(sin(t+1)*2)
 if dead:by+=max(0,i-3)*4
 l(K,5,bx-5,y+13,bx,by)
 l(F,2,bx-5,y+13,bx,by)
 l(J,1,bx-6,y+13,bx-1,by)
 for j in range(30):
  a=by+6+round(2*sin(j*.23-t)+j*.17)
  b=a+20-int(j*.32)-(j%6 if j>17 else 0)
  l(Q,1,bx+j,a,bx+j,b)
  l([S,R,R,Q][int((j+t*2)%16)//4],1,bx+j,a+2,bx+j,b-2)
  dot(G,bx+j,a+1)
  dot(F,bx+j,b-1)
 gem(bx+9,by+16+round(2*sin(2-t)),3)
 gem(bx,by+2,3)
 flame(bx,by-4,8+round(sin(t)*2),1)
 # torn mantle
 def cape():
  for j in range(5):
   u=x+9+j*4
   a=u+13+j*3+4*sin(t+j)
   b=y+38-j*5+4*cos(t+j)
   p(Q,u-12,y,u+3,y-10,a+6,b-6,a-2,b-8,a,b,a-12,b-5)
   p(R,u-7,y,u+2,y-8,a+1,b-8,a-5,b-10,a-4,b-4,a-11,b-8)
   l(S,2,u,y-4,a-5,b-11)
 cape()
 # plated sabatons and greaves
 for s in [-f,f]:
  stride=round(9*cos(t)*s) if walk else 0
  u=s*11+stride
  b=s*f*4+stride*f*.55-(max(0,round(8*sin(t)*s)) if walk else 0)
  a=x+s*8
  l(K,14,a,y+19,u-2,b-14,u,b-5)
  l(B,10,a,y+19,u-2,b-14,u,b-5)
  p(K,u-12,b,u-11,b-5,u-5,b-8,u+5,b-8,u+6,b,u-4,b+2)
  p(C,u-10,b-2,u-9,b-5,u-3,b-7,u+3,b-4,u+3,b-1)
  l(F,2,u-10,b-1,u-3,b,u+4,b-2)
  for h in (7,12,17):
   z=b-h
   p(K,u-8,z-5,u+6,z-5,u+5,z,u-4,z+3,u-8,z)
   p(C,u-7,z-4,u+4,z-4,u-4,z+1,u-7,z-1)
   l(G if h==17 else D,1,u-7,z-1,u-4,z+1,u+4,z-2)
  spike(u+3,b-15,5,8)
 # cuirass
 p(K,x-22,y-9,x+21,y-11,x+14,y+15,x+20,y+26,x+2,y+31,x-19,y+24,x-14,y+14)
 for s in [-1,1]:
  for h in [13,18,23]:
   p(B,x+s*4,y+h,x+s*15,y+h-2,x+s*18,y+h+3,x+s*6,y+h+6)
   l(F,1,x+s*17,y+h+2,x+s*6,y+h+5)
 cx=x-5
 if not back:
  p(R,cx-5,y+16,cx+6,y+17,cx+4,y+35,cx-2,y+31,cx-6,y+36)
  l(S,2,cx-4,y+19,cx-5,y+33)
  for j in range(3):
   z=y+j*5
   for s in (-1,1):
    u=cx+(17-j*2 if s>0 else -10+j)
    l(L,4,u,z-4,u-s*3,z,cx+s*2,z+4)
    l(N,2,u,z-5,u-s*3,z-1,cx+s*2,z+3)
    l(P,1,cx+s*3,z+2,cx+s*6,z+1)
  gem(cx,y+7,3)
 else:
  cape()
  for j in range(6):
   z=y+4*j
   l(L,4,x+1,z,x+10,z)
   l(N,2,x+1,z-1,x+6,z+1,x+10,z-1)
  cx=x+5
 gem(cx,y+19,3)
 # blade in local coordinates
 def blade(u,z,ang,length):
  a=cos(ang);b=sin(ang)
  def poly(c,*coords):
   p(c,*[v for r,h in zip(coords[::2],coords[1::2]) for v in (u+a*r-b*h,z+b*r+a*h)])
  n=length
  poly(K,-11,-3,n,-3,n,3,-11,3)
  poly(F,-10,-1,10,-1,10,1,-10,1)
  poly(K,8,-8,n-10,-8,n,-14,n-2,5,n-9,10,14,7)
  poly(C,10,-6,n-8,-6,n-2,-10,n-4,4,n-9,8,14,5)
  poly(A,12,-5,n-5,-4,n-9,3,16,2)
  poly(N,13,3,n-8,4,n-2,-9,n-4,4,n-9,8,15,6)
  poly(P,16,5,n-8,6,n-4,3,n-9,8)
  for r in range(16,n-8,7):
   poly(V if atk else F,r,-3,r+3,-1,r,1,r-2,-1)
   poly(K,r+2,8,r+4,5,r+4,8)
  poly(K,4,-13,12,-9,12,9,4,13,7,0)
  poly(G,6,-11,10,-8,10,8,6,11,9,0)
  gem(u+8*a,z+8*b,3)
 def arm(s):
  u=x+s*23
  z=y+17+s*(round(5*sin(t)) if walk else 0)
  if s==1:
   ang=.27 if not back else .72
   if atk:ang=[.35,.52,.38,3.86,3.95,3.86,3.61,.35][i]
   if hit:u=x-14;z=y+3+(i-4)**2
   elif atk and i<3:z-=6
   if dead:ang-=i*.12
   if hit and i<=5:
    for j in range(3):
     r=52-j*4
     for k in range(67-i*8):
      a=ang-(k*.027)
      dot([X,V,U][j],u+r*cos(a),z+r*sin(a),1 if k<22 else 0)
   blade(u,z,ang,49 if hit else 43 if not back else 35)
  v=x+s*20
  l(K,14,v,y,v+s*5,y+8,u,z)
  l(B,10,v,y,v+s*5,y+8,u,z)
  for j in range(3):
   a=v+s*4+(u-v-s*4)*j/3
   b=y+7+(z-y-7)*j/3
   l(K,6,a-6,b,a+6,b-2)
   l(G if j==2 else C,3,a-6,b-1,a+6,b-3)
  for j in range(4):
   a=u-6+j*3
   l(K,4,a,z-3,a,z+3-j%2)
   l(N,2,a,z-2,a,z+2-j%2)
   dot(P,a,z-2)
  # spiked pauldrons
  a=v; b=y-4
  for j in range(3):spike(a+s*(j*6-4),b-6+j*3,s*(4+j*4),15-j*3)
  p(K,a-13,b+5,a-10,b-7,a-3,b-12,a+7,b-10,a+14,b+4,a+2,b+11)
  p(E,a-12,b+4,a-9,b-6,a-3,b-10,a+6,b-9,a+12,b+4,a+2,b+9)
  p(M,a-11,b+2,a-9,b-6,a-3,b-10,a+6,b-8,a+9,b,a,b+5)
  p(N,a-11,b+2,a-9,b-6,a-3,b-10,a+5,b-8,a+1,b-4,a-3,b-3,a-6,b+1)
  l(P,2,a-10,b-3,a-8,b-7,a-3,b-10,a+3,b-9)
  l(G,2,a-11,b+4,a+2,b+8,a+12,b+3)
  gem(a+2,b,3)
 arm(-f)
 def skull():
  a=x-7+(3 if dead and i else 0);b=y-14+(round(sin(t)) if not walk else 0)
  for s in (-1,1):
   u=a+s*9
   l(K,8,u,b-4,u+s*7,b-10,u+s*8,b-16)
   l(F,5,u,b-4,u+s*7,b-10,u+s*8,b-16)
   l(J,2,u,b-6,u+s*6,b-11,u+s*8,b-17)
   spike(u+s*8,b-14,-s*3,11)
  flame(a,b-11,14+round(3*sin(t)),2)
  p(K,a-12,b-7,a-5,b-13,a+6,b-12,a+12,b-5,a+10,b+6,a+3,b+10,a,b+15,a-10,b+13,a-11,b+6,a-14,b+3)
  p(M,a-11,b-6,a-5,b-11,a+6,b-10,a+10,b-5,a+8,b+5,a+1,b+8,a-9,b+6,a-12,b+2)
  p(N,a-11,b-6,a-5,b-11,a+3,b-10,a+6,b-4,a+3,b+3,a-10,b+5,a-12,b+1)
  l(P,2,a-11,b-4,a-9,b-8,a-4,b-11,a+2,b-10)
  if back:
   p(B,a-7,b+4,a+9,b-4,a+12,b+7,a+3,b+12)
   l(G,2,a-8,b+3,a+10,b-5)
   gem(a+4,b+4,3)
   return
  p(K,a-13,b-2,a-7,b+1,a-9,b+5,a-12,b+4)
  p(K,a-5,b+1,a+5,b-3,a+3,b+3,a-2,b+5)
  p(K,a-7,b+4,a-9,b+8,a-5,b+8)
  l(V,2,a-12,b+1,a-10,b+2)
  l(V,2,a-3,b+2,a+2,b)
  dot(X,a-1,b+1)
  l(P,1,a-5,b,a+4,b-4)
  l(E,1,a+1,b-10,a-2,b-7,a,b-6,a-2,b-4)
  l(M,3,a-10,b+11,a-3,b+13,a+2,b+10)
  for j in range(5):
   u=a-10+2*j
   l(P,1,u,b+8,u,b+10+(j%2))
  spike(a+4,b+10,3,9)
 if back:skull()
 arm(f)
 if not back:skull()
 rng=random.Random(45)
 for k in range(15):
  u=rng.randrange(-30,49)+i%4
  z=y+22-(rng.randrange(70)+i*3)%70
  dot(V if k%2 else G,u,z)
 if dead and i>=4:
  original=im
  im=Image.new('RGBA',(W,H))
  d=ImageDraw.Draw(im)
  for u in range(0,W,3):
   for z in range(0,H,3):
    if not original.getpixel((u+1,z+1))[3]:continue
    age=i-4-rng.random()*3-(AY-z)/55
    if age>2.2:continue
    if age<0:im.paste(original.crop((u,z,u+3,z+3)),(u,z))
    else:
     xx=u+round(age*rng.uniform(1,9));yy=z-round(age*rng.uniform(2,8))
     d.rectangle((xx,yy,xx+int(2-age),yy+int(2-age)),rng.choice([G,V,U,X]))
 alpha=im.getchannel('A')
 border=Image.new('RGBA',im.size,K)
 border.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
 border.alpha_composite(im)
 return border
actions={'idle':(8,162.5),'walk':(8,100),'attack':(8,75),'die':(15,100)}
meta=dict(frameWidth=W,frameHeight=H,anchor=[AX,AY],rows=[1,5,7,11],clips={})
clips={}
for name,(count,ms) in actions.items():
 sheet=Image.new('RGBA',(W*count,H*4))
 clips[name]=[]
 for row in range(4):
  frames=[]
  for i in range(count):
   im=frame(name,i,row in (0,3))
   if row<2:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
   if im.getbbox():
    a,b,c,e=im.getbbox()
    if min(a,b,W-c,H-e)<1:print('edge',name,row,i,im.getbbox())
   sheet.paste(im,(W*i,H*row))
   frames.append(im)
  clips[name].append(frames)
 sheet.save(out/(name+'.png'))
 meta['clips'][name]=dict(frames=count,frameMs=ms,loop=name in ('idle','walk'))
(out/'manifest.json').write_text(json.dumps(meta,indent=2))
def panel(name,i):
 board=Image.new('RGB',(800,144),'#272538')
 for row in range(4):
  x=row*200+100
  d=ImageDraw.Draw(board)
  if name!='die' or i<8:d.ellipse((x-33,104,x+33,118),'#171525')
  im=clips[name][row][i]
  board.paste(im,(x-AX,-5),im)
 return board.resize((1600,288),Image.Resampling.NEAREST)
seq=[];dur=[]
for name,(n,ms) in actions.items():
 for i in range(n):
  seq.append(panel(name,i));dur.append(10*(round((i+1)*ms/10)-round(i*ms/10)))
seq[0].save(out/'preview.gif',save_all=True,append_images=seq[1:],duration=dur,loop=0,disposal=2)

atlas=Image.new('RGBA',(15*W,16*H))
for j,name in enumerate(actions):
 atlas.paste(Image.open(out/(name+'.png')),(0,4*H*j))
 meta['clips'][name]['atlasFirstRow']=4*j
atlas.save(out/'juggernaut.png')
(out/'manifest.json').write_text(json.dumps(meta,indent=2))

