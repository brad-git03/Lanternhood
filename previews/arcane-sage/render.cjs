const sharp=require('sharp'),dir='assets/characters/aegis-sage/modular/',kit=require('../../'+dir+'animation-and-equipment.json'),out='previews/arcane-sage/';
const palette='0e0c20 211833 322852 51407d 7962ab b18de1 151c36 293559 425380 687fa8 b4c9ea 863e37 ce7639 ffb948 fff3a4 ae5450 ed9166 ffd09a ffe6be 116580 19b8ce 72faff f7ffff'.split(' ').map(h=>Buffer.from(h+'ff','hex'));
const R=Math.round,S=Math.sin,C=Math.cos;
function draw(i){
let b=Buffer.alloc(16384),X=0,Y=0;
function p(x,y,c){x=R(x)+X;y=R(y)+Y;if(x>=0&&x<64&&y>=0&&y<64)palette[c].copy(b,4*(64*y+x))}
function l(c,x,y,u,v,...rest){let n=Math.max(1,Math.abs(u-x),Math.abs(v-y));for(let j=0;j<=n;j++)p(x+(u-x)*j/n,y+(v-y)*j/n,c);if(rest.length)l(c,u,v,...rest)}
function f(c,...a){let ys=a.filter((_,j)=>j%2);for(let y=Math.min(...ys);y<=Math.max(...ys);y++){let xs=[];for(let j=0;j<a.length;j+=2){let k=(j+2)%a.length;if((a[j+1]>y)!=(a[k+1]>y))xs.push(a[j]+(y-a[j+1])*(a[k]-a[j])/(a[k+1]-a[j+1]))}xs.sort((a,b)=>a-b);for(let j=0;j<xs.length;j+=2)for(let x=Math.ceil(xs[j]);x<xs[j+1];x++)p(x,y,c)}l(c,...a,a[0],a[1])}
function star(x,y,n){l(21,x-n,y,x+n,y);l(21,x,y-n-1,x,y+n+1);p(x,y,22)}
function key(...a){for(let j=2;j<a.length;j+=2)if(i<=a[j]){let t=(i-a[j-2])/(a[j]-a[j-2]);return R(a[j-1]+(a[j+1]-a[j-1])*t)}return a.at(-1)}
let t=i*Math.PI/20,dx=key(0,0,16,0,23,-2,25,-2,27,3,29,2,35,0),dy=key(0,0,6,-1,14,1,19,0,24,2,27,-2,30,0,33,1,39,0),wind=key(0,0,18,0,25,2,29,7,34,3,39,0),w=R(2*S(t*2))+wind;
let x=30+dx,y=31+dy;
// mantle and two fluttering tails
f(0,x-6,y-2,x+6,y+2,40,46,36,48,23,47,14-w,43,18-w,41,20-w,y+4);
f(2,x-6,y,x+4,y+3,36,46,24,46,16-w,43,20-w,40,21-w,y+4);
f(3,x-5,y,21-w,41,17-w,43,23,44,x+1,y+3);
l(12,17-w,43,23,45,26,45);l(13,19-w,43,22,44);
f(0,25,36,37,37,40,49,38,50,33,50,31,43,28,50,21,50,21,48);
f(7,25,40,30,41,26,47,23,47);f(7,33,41,36,41,38,47,35,47);
l(12,23,47,27,47);l(13,35,47,38,47);l(8,22,49,25,49);l(8,36,49,39,49);
X=x;Y=y;
f(0,-6,-3,5,-3,7,7,10,13,3,11,1,8,-4,14,-10,12,-6,4);
f(7,-5,-2,4,-2,6,7,8,11,4,10,1,6,-4,13,-8,11,-5,4);
f(8,-4,-1,0,3,-5,11,-7,11);f(3,1,1,4,0,4,6,2,8);
l(13,-8,11,-4,13,0,7);l(12,4,8,8,11);
l(0,-5,6,5,5);l(12,-5,5,5,4);l(14,1,5,3,5);p(21,2,5);
// back hand
f(0,4,-2,8,-1,10,5,8,8,5,6);l(13,6,3,9,2);l(16,7,5,8,6);
// collar
f(0,-9,-6,5,-4,8,-6,6,0,2,3,-6,0);
f(4,-8,-5,1,-2,6,-4,4,-1,1,1,-6,-1);
l(13,-8,-5,-5,-2,1,2,6,-2);l(14,0,1,2,3,4,1);p(21,2,2);
// face
Y+=key(0,0,17,0,21,1,25,0,27,1,31,0);
f(0,-9,-13,-5,-17,4,-17,9,-13,9,-5,5,-2,-2,-2,-8,-6);
f(15,-6,-10,7,-13,8,-6,5,-3,0,-3,-5,-6);
f(17,-2,-7,6,-12,7,-6,5,-3,1,-3);
l(16,-2,-6,1,-5);p(5,-5,18);
for(let a of [1,6]){l(0,a-1,-7,a,-7);if(i!==10&&i!==11&&i!==24){l(0,a,-7,a,-5);p(a,-6,i>=20&&i<=30?22:20)}}
l(15,3,-4,4,-4);
// swept hair
let h=R(w/3);
f(0,-8,-6,-12-h,-7,-9,-10,-12-h,-12,-8,-14,-10,-17,-4,-16,0,-20,1,-18,8,-18,6,-16,10,-14,11,-9,8,-11,7,-9,5,-12,-1,-8,-3,-8,-4,-4,-6,-6,-9,-4);
f(6,-8,-7,-10-h,-7,-7,-11,-10-h,-12,-6,-14,-8,-16,-3,-15,-1,-18,0,-16,6,-17,4,-15,9,-13,9,-11,6,-13,2,-11,-3,-9,-5,-6,-6,-8,-8,-6);
f(7,-9,-12,-3,-14,0,-17,0,-15,6,-17,0,-12,-5,-10,-4,-12);
f(8,-7,-12,-2,-15,3,-15,-2,-12);l(9,-4,-14,-1,-15);l(8,4,-14,7,-14,9,-12);
l(10,6,-14,7,-14);l(9,-6,-10,-5,-11);l(12,-7,-8,-5,-10,-4,-9);l(14,-6,-8,-6,-6);p(-6,-5,21);
if(i>=22&&i<=30)l(21,7,-15,10,-12,10,-11);
Y=y;
// leading sleeve, cuff and casting hand
let ax=key(0,-4,15,-4,21,0,25,-3,26,5,27,13,29,12,32,7,36,-3,39,-4),ay=key(0,8,15,8,21,1,25,2,26,2,27,1,29,2,32,4,36,7,39,8);
function stroke(c,r,a,d,u,v){for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++)if(j*j+k*k<=r*r+1)l(c,a+j,d+k,u+j,v+k)}
stroke(0,3,-6,1,ax-2,ay-1);stroke(7,2,-6,1,ax-2,ay-1);l(9,-7,0,ax-3,ay-2);
stroke(0,2,ax,ay,ax+1,ay);stroke(16,1,ax,ay,ax+1,ay);l(18,ax,ay-1,ax+1,ay-1);
l(12,ax-2,ay-2,ax-2,ay+1);l(14,ax-2,ay-2,ax-2,ay-1);p(ax-2,ay,21);
if(i>=27&&i<32)l(18,ax+1,ay-1,ax+3,ay-2);
// hovering folio
X=50+key(0,0,15,0,24,-4,28,3,35,0);Y=24+R(2*S(t*2+1))+key(0,0,15,0,24,-6,28,-10,36,0);
let q=R(S(t*2)),open=key(0,0,16,0,22,4,30,4,36,0);
f(0,-6,-3+q,0,-6,5,-4,5,4,0,7,-6,5);
f(11,-5,-3+q,0,-5,4,-3,4,3,0,6,-5,4);
f(2,-4,-2+q,0,0,0,5,-4,3);
f(8,1,0,4,-2,4,3,1,5);
l(13,-5,-2+q,-5,4,0,6,4,3,4,-2);l(14,0,0,0,5);
f(13,-5,-3+q,-1,-5,4,-3,0,-1);
l(14,-4,-3+q,0,-2,3,-3);
if(open){f(14,-5,-3,-5-open,-3-open,-1,-4,0,-2,4,-4,4+open,-4-open,4,-2,0,0);l(22,-5-open,-3-open,0,-2,4+open,-4-open)}
p(-3,1,21);p(-2,2,22);p(2,2,21);
for(let k=0;k<3;k++){let a=t*2+k*2.094;let u=R(8*C(a)),v=R(8*S(a));if(k===0)star(u,v,1);else p(u,v,13)}
X=0;Y=0;
if(i>=18&&i<=32){let n=i-18;for(let j=0;j<6;j++){let r=i<27?13-n:5+(i-27)*2,a=j*1.047+t*4;p(40+R(r*C(a)),28+R(r*S(a)),j%2?21:14)}
if(i<27)star(36+R(n/2),30-R(n/3),R(n/4));else star(50+(i-27)*2,30-(i-27),[5,4,3,2,1,0][i-27])}
return b}
async function run(){
let frames=Array.from({length:40},(_,i)=>draw(i));
const raw=(data,width,height,pageHeight)=>sharp(data,{raw:{width,height,channels:4,pageHeight}});

const sheet=Buffer.alloc(320*512*4);
frames.forEach((b,i)=>{for(let y=0;y<64;y++)b.copy(sheet,((Math.floor(i/5)*64+y)*320+i%5*64)*4,y*256,y*256+256)});
await raw(sheet,320,512).png().toFile(out+'sage.png');
let original=[];
for(let clip of ['idle','cast-windup','cast-release']){
const layers=await Promise.all(['body','grimoire'].map(k=>sharp(dir+'aegis-sage-'+k+'-'+clip+'-4dir.png').ensureAlpha().raw().toBuffer()));
let durations=kit.clips[clip].durationMs;
durations.forEach((ms,j)=>{let b=Buffer.alloc(16384);for(let a of layers)for(let k=0;k<4096;k++){let u=(Math.floor(k/64)*64*durations.length+j*64+k%64)*4;if(a[u+3])a.copy(b,k*4,u,u+4)}original.push({ms,b})})
}
let W=640,H=350;
let bg=await sharp(Buffer.from(`<svg width="640" height="350" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="h"><stop stop-color="#393552"/><stop offset="1" stop-color="#16162b"/></radialGradient></defs><rect width="640" height="350" fill="#16162b"/>${[160,480].map((x,j)=>`<ellipse cx="${x}" cy="169" rx="175" ry="180" fill="url(#h)"/><ellipse cx="${x}" cy="268" rx="86" ry="17" fill="#1c1a31" stroke="#514563"/><ellipse cx="${x}" cy="268" rx="78" ry="13" fill="none" stroke="#35314d"/><ellipse cx="${x}" cy="266" rx="54" ry="8" fill="#100f23"/><text x="${x}" y="320" text-anchor="middle" font-family="Consolas" font-weight="bold" font-size="16" letter-spacing="2" fill="${j?'#85f4fa':'#c2bdda'}">${j?'ARCANE SAGE':'AEGIS SAGE'}</text><text x="${x}" y="35" text-anchor="middle" font-family="Consolas" font-size="13" letter-spacing="3" fill="#efc77d">${j?'REDESIGN':'ORIGINAL'}</text>`).join('')}<path d="M320 45V305" stroke="#393652"/></svg>`)).ensureAlpha().raw().toBuffer();
let pages=[],delay=[],end=original.reduce((s,v)=>s+v.ms,0),pos=0,idx=0;
for(let m=0;m<end;m+=20){
let ms=m*end/(R(end/10)*10);
while(ms>=pos+original[idx].ms){pos+=original[idx++].ms}
let j=Math.floor(ms*40/end),id=idx*40+j;
if(pages.at(-1)?.id===id){delay[delay.length-1]+=20;continue}
let page=Buffer.from(bg);
for(let [a,offset] of [[original[idx].b,0],[frames[j],320]])for(let k=0;k<4096;k++)if(a[4*k+3])for(let y=0;y<5;y++)for(let x=0;x<5;x++)a.copy(page,4*((Math.floor(k/64)*5+y+12)*W+offset+k%64*5+x),4*k,4*k+4);
pages.push({page,id});delay.push(20);
if(j===0)await raw(page,W,H).png().toFile(out+'pose'+j+'.png')
}
for(let rate of [1,3])await raw(Buffer.concat(pages.map(o=>o.page)),W,H*pages.length,H).gif({delay:delay.map(v=>v*rate),loop:0,dither:0,effort:4}).toFile(out+(rate===1?'compare':'slow')+'.gif');
console.log(end,pages.length);
}
run()

