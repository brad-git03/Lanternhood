const sharp=require('sharp'),fs=require('fs'),out=__dirname+'/';
const R=Math.round,S=Math.sin,C=Math.cos,pi=Math.PI;
const colors=Object.fromEntries(Object.entries({
 x:'0b0912',a:'191722',b:'252332',c:'343343',d:'434456',e:'555669',f:'686a7e',g:'838699',
 h:'82504a',i:'b87660',j:'d89a7d',k:'f0bfa2',l:'ffdcc0',m:'fcead8',
 n:'39232a',o:'614136',p:'976439',q:'c08a47',r:'e3b965',s:'ffe29c',t:'fff6d9',
 u:'626071',v:'928c94',w:'c3baba',z:'eee3ce',A:'352740',B:'583751',D:'ad5854'
}).map(([k,v])=>[k,Buffer.from(v+'ff','hex')]));
const head=[
'..........xxxxxx.....',
'........xxcdeeeexx...',
'....xxxceeeefffeeex..',
'.....xdeefffeeeddex..',
'.....xceffeddcdeeeex.',
'...xxcdeeddcdeffeeedx',
'.xxbcddccdeeffeeedcdx',
'xbcddccdeeffeeeedxbex',
'..xbccdeeeeeeedcbixdx',
'..xbbccddeeedcbchjxbx',
'..xbbbbccedcabcjklxax',
'..xbaxxxbcaxxxhkjxx..',
'...xajkjxahkxaklxaxx.',
'....xlijxijltckktcx..',
'.....xkjhxkldllkldx..',
'......xxxhikklllkkx..',
'.......xabhjkkkkjx...',
'..........xxhjjix....',
'............xxxx.....'];
function frame(mode,i,N){
let b=Buffer.alloc(64*64*4),t=i/N,T=2*pi*t,walk=mode==='walk',cast=mode==='cast',idle=mode==='idle';
function dot(x,y,k){x=R(x);y=R(y);if(x>=0&&x<64&&y>=0&&y<64&&colors[k])colors[k].copy(b,(y*64+x)*4)}
function line(k,x,y,u,v,...a){let n=Math.max(1,Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))));for(let j=0;j<=n;j++)dot(x+(u-x)*j/n,y+(v-y)*j/n,k);if(a.length)line(k,u,v,...a)}
function poly(k,...a){let ys=a.filter((_,j)=>j%2);for(let y=Math.ceil(Math.min(...ys));y<=Math.max(...ys);y++){let xs=[];for(let j=0;j<a.length;j+=2){let h=(j+2)%a.length;if((a[j+1]>y)!=(a[h+1]>y))xs.push(a[j]+(y-a[j+1])*(a[h]-a[j])/(a[h+1]-a[j+1]))}xs.sort((a,b)=>a-b);for(let j=0;j<xs.length;j+=2)for(let x=Math.ceil(xs[j]);x<xs[j+1];x++)dot(x,y,k)}line(k,...a,a[0],a[1])}
function stamp(x,y,rows){rows.forEach((s,j)=>[...s].forEach((k,h)=>dot(x+h,y+j,k)))}
function rod(k,r,x,y,u,v){for(let j=-r;j<=r;j++)for(let h=-r;h<=r;h++)if(h*h+j*j<=r*r+1)line(k,x+j,y+h,u+j,v+h)}
function key(...a){if(!cast)return a[0];let pos=t*(a.length-1),j=Math.floor(pos);return a[j]+(a[j+1]-a[j])*(pos-j)}
let flow=key(0,0,1,2,3,3,2,6,5,3,1,0,0);
let X=32+R(walk?S(T)*0.65:key(0,0,-1,-2,-2,-2,-1,3,2,1,0,0,0)),Y=33+R(walk?C(T*2):idle?-S(T)*.8:key(0,1,2,1,0,-1,0,-2,-1,1,1,0,0));
let tail=R(1.2*S(T*2-.9)+flow+(walk?3:0)),end=21-tail,hem=45+R((walk?1.5:1)*S(2*T-.5)-flow*.7);
poly('x',X-5,Y-3,X+3,Y,35,46,26,47,end,hem,end+3,hem-3,X-9,Y+4);
poly('a',X-5,Y-2,32,45,26,46,end+2,hem,end+5,hem-4,X-8,Y+4);
poly('c',X-5,Y,26,44,end+3,hem-1,X-8,Y+5);
line('d',X-6,Y+2,end+5,hem-2);line('p',end+2,hem,26,46);dot(end+3,hem,'r');
function leg(side){
let a=T+(side===1?0:pi),lift=walk?Math.max(0,S(a)):0,foot=walk?32+side+6*C(a):32+side*4,fy=50-R(4*lift)-(walk&&side===1?1:0);
let hip=X+side*2,ky=R((Y+39)/2+8-2*lift),kx=R((hip+foot)/2+lift*4);
rod('x',3,hip,Y+7,kx,ky);rod('b',2,hip,Y+7,kx,ky);line('d',hip,Y+7,kx+1,ky);
rod('x',2,kx,ky,foot,fy-2);rod('o',1,kx,ky,foot,fy-2);
stamp(R(foot)-2,fy-4,['xpppqx','xocbax','xcdcbxx','xbbbccax','xxxxxxxx']);
}
leg(1);leg(-1);
let farX=X+R(walk?7+4*C(T):key(9,8,8,8,8,7,7,7,8,8,9,9,9)),farY=Y+R(walk?6-2*C(T):key(7,7,8,8,7,6,5,4,5,6,7,7,7));
function arm(x,y,h,v,near,raised){
let ex=R((x+h)/2+(near?-1:1)),ey=R((y+v)/2+1);
for(let [k,r] of [['x',3],[near?'c':'b',2]]){rod(k,r,x,y,ex,ey);rod(k,r,ex,ey,h,v)}
line('e',x-1,y-1,ex-2,ey);let cx=R(ex*.8+h*.2),cy=R(ey*.8+v*.2);
rod('x',2,cx,cy,ex,ey);rod('v',1,cx,cy,ex,ey);line('w',ex-1,ey-1,cx-1,cy);dot(ex,ey-1,'z');
if(near){
let px=R((x+ex)/2),py=R((y+ey)/2);
stamp(px-2,py-2,['.rrqp','pwvvu','xzwvu','xwvu.','.uu..']);
}
if(raised)stamp(h-2,v-3,['x...x.','kx.xlx','xjklkx','.xkkix','..xox.']);
else stamp(h-2,v-2,['xpppx.','xjklkx','xkkkjx','.xjix.','..xx..']);
}
arm(X+5,Y+2,farX,farY,false,false);
stamp(X-7,Y-2,[
'..xxxxxxxxxxx..','.xcddcccbbbcax.','xcbbdcbbabbbbx.','xabbaccabbabbx.',
'.xxbcbbxqxbcax.','..xbcbxqrqxbax.','..xabbbxpxbbax.','..xooooooppppx.',
'..xppqqrrqpoxx.','..xnnnnprnnnax.','.xbccbaxqxbcbx.','.xcdcbxpoxbcbbx',
'xbccbxqaxoxbpax','xcbbxpaxxoxxqbx','xapqrxx.xx..xpx','.xxx.........xx']);
line('p',X-7,Y+1,X-1,Y+4,X+5,Y);line('r',X-5,Y+2,X-2,Y+3);dot(X+2,Y+3,'s');dot(X+1,Y+6,'r');
let hx=X-10,hy=Y-18+R(walk?.55*S(T*2):key(0,0,0,1,0,0,0,1,0,0,0,0,0));
stamp(hx,hy,head);
if(idle&&[21,22].includes(i)){for(let h of [12,16]){line('k',hx+h,hy+12,hx+h,hy+14);line('j',hx+h+1,hy+12,hx+h+1,hy+14);line('a',hx+h-1,hy+13,hx+h+1,hy+13)}}
dot(hx+14,hy+15,'i');dot(hx+6,hy+14,'r');dot(hx+6,hy+15,'p');
let handX=X+R(walk?-5-5*C(T):key(-4,-2,1,-5,-12,-13,-8,11,10,6,1,-3,-4)),handY=Y+R(walk?7+2*C(T):key(8,5,3,2,-1,-2,3,1,2,4,5,7,8));
arm(X-6,Y+3,handX,handY,true,cast&&t>.26&&t<.45);
if(cast&&t>.55&&t<.71)stamp(handX,handY-2,['..x.','xlkx','kkjx','ijx.']);
function glint(x,y,r){line('r',x-r,y,x+r,y);line('s',x,y-r-1,x,y+r+1);dot(x,y,'t')}
let bx=R(50+S(T)+key(0,0,-1,-2,-2,-2,-1,2,2,0,0,0,0)),by=R(24+(walk?1.2:2)*S(2*T+.35)+key(0,0,-2,-4,-6,-7,-8,-8,-6,-3,-2,-1,0)),open=R(key(0,0,0,2,4,4,4,4,4,3,1,0,0));
if(!open){
stamp(bx-6,by-6,['......xxxrx..','....xrstzqqx.','..xrsszqpoox.','.xqzwqponnpx.','xqrqpnnnqnnx.','xopoxnpqrppx.','xppoxnprsqnx.','xoqoxnnrqnnx.','xopoxnnppopx.','xqrpxnnoprx..','.xopxoprxx...','..xqqrxx.....','...xxx.......']);
line('p',bx-5,by+1,bx-7,by+6,bx-7+R(S(T)),by+8);dot(bx-7+R(S(T)),by+8,'s')
}else{
for(let side of [-1,1]){
let e=bx+side*(3+open),z=by-6+(side===1?-1:1);
poly('x',bx,by-3,e,z,e,z+10,bx,by+7);poly('o',bx,by-2,e-side,z+1,e-side,z+9,bx,by+6);
line('q',bx,by+5,e-side,z+8,e-side,z+2);
poly('r',bx,by-2,e,z,e-side,z-2,bx,by-4);line('t',bx,by-3,e-side,z-2);
let m=bx+side*R((open+3)/2);
line('p',m-2,by+1,m,by-1,m+2,by+1,m,by+3,m-2,by+1);
dot(m,by,'r');dot(m,by+1,'t');dot(m,by+2,'q');dot(e-side,z+3,'s');dot(e-side,z+7,'r')
}
line('q',bx,by-2,bx,by+6);dot(bx,by,'t');let page=R(5*S(6*T));line('t',bx,by-3,bx+page,by-8);
}
if(idle&&i>=4&&i<=8)glint(bx+3,by-5,2-Math.abs(6-i));
if(cast&&i>=9&&i<=30){
let u=i<20?handX:handX+4,v=i<20?handY-5:handY;
if(i<20){for(let j=0;j<5;j++){let a=j*pi*.4+T*3,r=3+(20-i)*.45;dot(u+C(a)*r,v+S(a)*r,'r')}glint(u,v,R((i-9)/5))}
else if(i>=22){let r=i-22;u=51+Math.min(7,r*2);v=32+R(r*.7);
if(r<6)glint(u,v,[2,5,4,3,2,1][r]);
for(let j=0;j<10;j++){let a=j*pi*.2+T;dot(51+C(a)*(r+4),33+S(a)*(r+4),r<4?'s':'q')}
}
}
return b
}
let specs=[['idle',40,60],['walk',16,40],['cast',40,50]];
const raw=(buf,width,height,pageHeight)=>sharp(buf,{raw:{width,height,channels:4,pageHeight}});
async function run(){
let poses=[];
for(let [name,n,ms] of specs){
let frames=Array.from({length:n},(_,i)=>frame(name,i,n)),sheet=Buffer.alloc(n*16384);
frames.forEach((b,i)=>{for(let y=0;y<64;y++)b.copy(sheet,((Math.floor(i/8)*64+y)*512+i%8*64)*4,y*256,y*256+256)});
await raw(sheet,512,n*8).png().toFile(out+name+'.png');
poses.push(...(name==='idle'?[0,21]:name==='walk'?[0,4,8,12]:[15,23]).map(i=>frames[i]));
let bg=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><defs><radialGradient id="g"><stop stop-color="#5b5162"/><stop offset="1" stop-color="#211f2e"/></radialGradient></defs><rect width="320" height="320" fill="url(#g)"/><ellipse cx="160" cy="252" rx="74" ry="14" fill="#171522"/><ellipse cx="160" cy="252" rx="84" ry="18" stroke="#82664c" fill="none"/></svg>`)).ensureAlpha().raw().toBuffer();
let pages=frames.map(a=>{let b=Buffer.from(bg);for(let k=0;k<4096;k++)if(a[k*4+3])for(let y=0;y<5;y++)for(let x=0;x<5;x++)a.copy(b,4*((Math.floor(k/64)*5+y)*320+k%64*5+x),4*k,4*k+4);return b});
await raw(Buffer.concat(pages),320,320*n,320).gif({loop:0,delay:Array(n).fill(ms),dither:0,effort:2}).toFile(out+name+'.gif');
}
let buf=Buffer.alloc(16384*8);poses.forEach((b,i)=>{for(let y=0;y<64;y++)b.copy(buf,((Math.floor(i/4)*64+y)*256+i%4*64)*4,y*256,y*256+256)});
await raw(buf,256,128).flatten({background:'#514c5c'}).resize(1024,null,{kernel:'nearest'}).png().toFile(out+'study.png')
}
run()

