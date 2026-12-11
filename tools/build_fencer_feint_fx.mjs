/** Build Feinting Step's four-view afterimages and silver thrust. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const kit = resolve(process.argv[3] ?? resolve(root, 'assets/characters/fencer/modular'));
const load = (file) => import(pathToFileURL(resolve(library, file)).href);
const { createFrame, painterFor, composite, rand, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const output = resolve(root, 'assets/characters/fencer/modular/skills');
const icon = resolve(root, 'assets/ui/skills/fencer');
mkdirSync(output, { recursive: true });
mkdirSync(icon, { recursive: true });
const ink = ['#242b45','#455e8c','#5d91c1','#85b8df','#c2e7f8','#f3fcff'].map(hex);
const axes = [[1,1],[-1,1],[-1,-1],[1,-1]];
const poses = execFileSync(process.env.PIXELFX_PYTHON || 'python', ['-B', '-c', [
  'from pathlib import Path',
  'from PIL import Image',
  'import sys',
  'kit=Path(sys.argv[1])',
  'base=Image.open(kit/"fencer-cuff-attack-4dir.png").convert("RGBA")',
  'gear=Image.open(kit/"fencer-hand-gear-attack-4dir.png").convert("RGBA")',
  'for row in range(4):',
  '    box=(96,96*row,192,96*(row+1))',
  '    frame=base.crop(box)',
  '    frame.alpha_composite(gear.crop(box))',
  '    sys.stdout.buffer.write(frame.tobytes())',
].join('\n'), kit]);

function star(p,x,y,r,c) {
  p.poly([[x,y-r],[x+1,y-1],[x+r-1,y],[x+1,y+1],[x,y+r],[x-1,y+1],[x-r+1,y],[x-1,y-1]],c);
}

function blurstep(p,i,row) {
  const [sx,sy]=axes[row];
  for(let n=0;n<16;n++){
    const x=(rand(n,41)-.5)*29-sx*(11+i*3);
    const y=-5-rand(n,43)*32+sy*x*.21;
    if(i>2 && n%2===0)continue;
    if(n%4===0 && i<3){
      p.poly([[x,y],[x+sx*8,y+sy*4],[x+sx*4,y+sy*4],[x-sx*4,y+1]],ink[3-i]);
    }else{
      p.dot(x,y,ink[i<3?4:2]);
    }
  }
  for(let n=0;n<4;n++){
    const x=-sx*(4+n*8+i*2),y=-3-n*3;
    p.polyline([[x,y],[x-sx*(8+i),y-sy*4]],ink[Math.max(1,3-i)]);
  }
}

function thrust(p,i,row) {
  const [sx,sy]=axes[row];
  const tip=[-8,4,13,19,24,29,32,34][i];
  const length=[18,46,63,60,45,30,17,12][i];
  const width=[2,5,7,5,3,2,1,1][i];
  const at=(f,h)=>[sx*f,sy*f*.46+h];
  if(i<7){
    p.poly([at(tip-length,0),at(tip-14,-width),at(tip+1,0),at(tip-14,width),at(tip-length+9,2)],ink[i<4?2:1]);
    p.poly([at(tip-length+1,0),at(tip-10,-width*.48),at(tip,0),at(tip-10,width*.36)],ink[i<4?4:2]);
    p.polyline([at(tip-length+7,0),at(tip-12,0),at(tip,0)],ink[i<4?5:3]);
  }
  if(i>=1 && i<=4)star(p,0,0,[0,8,12,7,4][i],ink[5]);
  for(let j=0;j<22;j++){
    if(i>4 && rand(j,29)<(i-4)*.18)continue;
    const [x,y]=at((rand(j,89)-.45)*(17+i*5),(rand(j,49)-.5)*(14+i*3));
    if(j%7===0 && i<5)star(p,x,y,3,ink[4]);
    else p.dot(x,y,ink[i<4?4:2]);
  }
}

function strip(path,w,h,n,rows,pivot,draw,ghost=false) {
  const stride=w*n*4, sheet=new Uint8Array(stride*h*rows);
  for(let r=0;r<rows;r++){
    for(let i=0;i<n;i++){
      const frame=createFrame(w,h);
      draw(painterFor(frame).place(...pivot),i,r);
      const rgba=composite(frame,new Uint8ClampedArray(w*h*4));
      if(ghost){
        const alpha=[205,158,112,78,47,24][i];
        for(let y=10;y<88;y++){
          for(let x=7;x<92;x++){
            const source=((r*96+y)*96+x)*4;
            if(!poses[source+3] || (i>1 && rand(x+37*y,2)<(i-1)*.17))continue;
            const pixel=((y+4)*w+x+6)*4;
            const light=.27*poses[source]+.61*poses[source+1]+.12*poses[source+2];
            rgba.set([74+light*.55,122+light*.46,178+light*.30,Math.round(poses[source+3]*alpha/255)],pixel);
          }
        }
      }
      for(let y=0;y<h;y++)sheet.set(rgba.subarray(y*w*4,(y+1)*w*4),(r*h+y)*stride+i*w*4);
    }
  }
  writeFileSync(path,encodePNG(w*n,h*rows,sheet));
}
strip(resolve(output,'feint-afterimage.png'),112,106,6,4,[54,74],blurstep,true);
strip(resolve(output,'feint-thrust.png'),174,96,8,4,[87,48],thrust);
strip(resolve(icon,'feinting-step.png'),24,24,1,1,[12,12],p=>{
  p.poly([[-10,-6],[-6,-10],[6,-10],[10,-6],[10,6],[6,10],[-6,10],[-10,6]],ink[0]);
  p.poly([[-8,4],[-6,1],[-3,3],[1,1],[-3,7],[-7,7]],ink[2]);
  p.poly([[-7,5],[-2,0],[8,-6],[5,-1],[-4,5]],ink[5]);
  p.polyline([[-7,6],[-4,4],[-1,7]],ink[4]);
  star(p,6,-3,3,ink[4]);
});
const entry=(file,width,height,x,y,frames,frameMs)=>({file,frameSize:{width,height},origin:{x,y},frames,frameMs});
writeFileSync(resolve(output,'feinting-step.json'),JSON.stringify({
  afterimage:entry('feint-afterimage.png',112,106,54,74,6,47),
  thrust:entry('feint-thrust.png',174,96,87,48,8,40),
},null,2)+'\n');

