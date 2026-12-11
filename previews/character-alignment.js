import { assetUrl, describeKit, getSocket, layersFor, roleName } from './character-alignment-catalog.js';

const $ = (id) => document.getElementById(id);
const key = 'lantern-character-alignment-v1';
const mirror = { se:'sw', sw:'se', nw:'ne', ne:'nw' };
const clamp = (v,min,max) => Math.max(min,Math.min(v,max));
const rad = (v) => v * Math.PI / 180;
const deg = (v) => v * 180 / Math.PI;
const cleanAngle = (v) => (v + 540) % 360 - 180;
const edits = new Map();
const images = new Map();
const scale = 4;
const drawSample = 3;
const work = document.createElement('canvas');
const temp = document.createElement('canvas');
const baseLayer = document.createElement('canvas');
const maskLayer = document.createElement('canvas');
const scene = document.createElement('canvas');
let library = [];
let signature = '';
let kit = null;
let loaded = null;
let serial = 0;
let activeDrag = null;
let last = 0;
let elapsed = 0;
let timer = 0;
let playVersion = 0;
let playing = false;

const setStatus = (message) => { $('status').textContent = message; };
const option = (name,id) => new Option(name,id);
const select = ($select, entries, previous) => {
  $select.replaceChildren(...entries.map(([id,name]) => option(name,id)));
  if (entries.some(([id]) => id === previous)) $select.value = previous;
};
const fetchJson = async (url) => {
  const response = await fetch(url, {cache:'no-store'});
  if (!response.ok) throw new Error('Could not load ' + url);
  return response.json();
};
function image(id,file) {
  if (!file) return Promise.resolve(null);
  const url = assetUrl(id,file);
  if (!images.has(url)) images.set(url,new Promise((resolve,reject) => {
    const source = new Image();
    source.onload = () => resolve(source);
    source.onerror = () => { images.delete(url); reject(new Error('Could not load ' + file)); };
    source.src = url;
  }));
  return images.get(url);
}
function current() {
  return { character:kit.id, weapon:$('weapon').value, clip:$('clip').value, facing:$('facing').value,
    hand:$('hand').value, frame:Number($('frame').value)-1 };
}
const idOf = ({character,weapon,clip,facing,frame,hand}) => [character,weapon,clip,facing,frame,hand].join('/');
const keyId = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
const finitePoint = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
function valid(entry) {
  return entry && ['character','weapon','clip','facing','hand'].every((k)=>keyId.test(entry[k] ?? ''))
    && ['main','off'].includes(entry.hand) && Number.isInteger(entry.frame) && entry.frame >= 0
    && Number.isInteger(entry.dx) && Math.abs(entry.dx) <= 64
    && Number.isInteger(entry.dy) && Math.abs(entry.dy) <= 64
    && Number.isFinite(entry.angle) && Math.abs(entry.angle) <= 180
    && ['default','front','back'].includes(entry.depth)
    && (!entry.pivot || finitePoint(entry.pivot) && Math.abs(entry.pivot.x)<=1024 && Math.abs(entry.pivot.y)<=1024);
}
function storeDraft() {
  try { localStorage.setItem(key,JSON.stringify([...edits.values()])); }
  catch { setStatus('Browser storage is unavailable. Export to keep the draft.'); }
}
try {
  const saved = JSON.parse(localStorage.getItem(key) || '[]');
  if (Array.isArray(saved)) for (const entry of saved.filter(valid)) edits.set(idOf(entry),entry);
} catch { /* a broken local draft has no effect on the library */ }

function getEdit(sel) {
  return edits.get(idOf(sel)) ?? { ...sel, dx:0, dy:0, angle:0, depth:'default' };
}
function slotSocket(sel) {
  const socket = getSocket(kit,sel.clip,sel.frame,sel.facing,sel.hand);
  if (!finitePoint(socket.point)) {
    const center = loaded?.slots[sel.hand]?.centers.get(sel.facing + '/' + sel.frame);
    socket.point = center ?? { x:kit.ground.x,y:Math.max(4,kit.ground.y-13) };
  }
  return socket;
}
function pivotFor(sel, edit, socket) {
  return edit.pivot ?? socket.point;
}
function lineTip(sel, pivot, socket) {
  return socket.tip ?? { x:pivot.x + (['nw','sw'].includes(sel.facing) ? -16 : 16), y:pivot.y-8 };
}
function transformed(p, center, edit) {
  const c=Math.cos(rad(edit.angle)),s=Math.sin(rad(edit.angle));
  const ox=p.x-center.x,oy=p.y-center.y;
  return { x:center.x+edit.dx+ox*c-oy*s, y:center.y+edit.dy+ox*s+oy*c };
}
function patch(sel,changes) {
  const placement={ ...getEdit(sel),...changes };
  if (!valid(placement)) return;
  edits.set(idOf(sel),placement);
  const facing=mirror[sel.facing];
  if ($('mirror').checked && facing && kit.rows.includes(facing)) {
    const opposite={...sel,facing};
    const converted={...getEdit(opposite)};
    if ('dx' in changes) converted.dx=-placement.dx;
    if ('dy' in changes) converted.dy=placement.dy;
    if ('angle' in changes) converted.angle=cleanAngle(-placement.angle);
    if ('depth' in changes) converted.depth=placement.depth;
    if ('pivot' in changes) converted.pivot={x:kit.size.width-1-placement.pivot.x,y:placement.pivot.y};
    edits.set(idOf(opposite),converted);
  }
  storeDraft();
  syncControls();
  render();
}

function tile(ctx,img,sel) {
  const {width,height}=kit.size;
  ctx.drawImage(img,sel.frame*width,kit.rows.indexOf(sel.facing)*height,width,height,0,0,width,height);
}
function sizeBuffers() {
  const {width,height}=kit.size;
  for (const c of [temp,baseLayer,maskLayer,scene]) { c.width=width; c.height=height; }
  work.width=width*drawSample; work.height=height*drawSample;
  $('preview').width=width*scale; $('preview').height=height*scale;
}
function getArt(ctx,sel,slot,socket,depth) {
  const restore=depth!=='default' && socket.behind && slot.unmaskedImage;
  if (slot.file && !restore) {
    if (socket.hidden && !slot.named) return;
    tile(ctx,slot.img,sel);
  } else if (!socket.hidden) {
    const {pivot}=restore ? slot.unmasked : slot.loose;
    ctx.save();
    ctx.translate(socket.point.x+.5,socket.point.y+.5);
    ctx.rotate(rad(socket.angle));
    if (socket.flip) ctx.scale(-1,1);
    ctx.drawImage(restore || slot.img,-pivot.x-.5,-pivot.y-.5);
    ctx.restore();
  }
}
function behindBody(edit,socket) {
  return edit.depth==='back' || (edit.depth==='default' && socket.behind);
}
function drawLayer(sel, maskBehind) {
  const {width,height}=kit.size;
  const slot=loaded.slots[sel.hand];
  const transformedLayer=temp.getContext('2d',{willReadFrequently:true});
  transformedLayer.clearRect(0,0,width,height);
  if (!slot) return temp;
  const edit=getEdit(sel);
  const socket=slotSocket(sel);
  const pivot=pivotFor(sel,edit,socket);
  const local=baseLayer.getContext('2d');
  local.clearRect(0,0,width,height);
  local.imageSmoothingEnabled=false;
  getArt(local,sel,slot,socket,edit.depth);
  if (edit.angle || edit.dx || edit.dy) {
    const turn=work.getContext('2d');
    turn.clearRect(0,0,work.width,work.height);
    turn.save();
    turn.scale(drawSample,drawSample);
    turn.translate(pivot.x+edit.dx,pivot.y+edit.dy);
    turn.rotate(rad(edit.angle));
    turn.imageSmoothingEnabled=false;
    turn.drawImage(baseLayer,-pivot.x,-pivot.y);
    turn.restore();
    transformedLayer.imageSmoothingEnabled=true;
    transformedLayer.drawImage(work,0,0,width,height);
    const data=transformedLayer.getImageData(0,0,width,height);
    for (let i=3;i<data.data.length;i+=4) data.data[i]=data.data[i]>=112?255:0;
    transformedLayer.putImageData(data,0,0);
  } else {
    transformedLayer.drawImage(baseLayer,0,0);
  }
  if (maskBehind && behindBody(edit,socket)) {
    const mask=maskLayer.getContext('2d');
    mask.clearRect(0,0,width,height);
    tile(mask,loaded.body,sel);
    transformedLayer.globalCompositeOperation='destination-out';
    transformedLayer.drawImage(maskLayer,0,0);
    transformedLayer.globalCompositeOperation='source-over';
  }
  return temp;
}
function render() {
  const c=$('preview').getContext('2d');
  c.clearRect(0,0,$('preview').width,$('preview').height);
  if (!kit || !loaded) return;
  const {width,height}=kit.size;
  const sel=current();
  const live=scene.getContext('2d');
  live.clearRect(0,0,width,height);
  const def=kit.clips[sel.clip].definition;
  const authoredOrder=def.sockets?.[sel.facing]?.[sel.frame]?.drawOrder ?? [];
  const order=[...new Set([...authoredOrder,'off','main'])].filter((hand)=>loaded.slots[hand]);
  const behind=(hand)=>behindBody(getEdit({...sel,hand}),slotSocket({...sel,hand}));
  for (const hand of order.filter(behind)) {
    live.drawImage(drawLayer({...sel,hand},false),0,0);
  }
  tile(live,loaded.body,sel);
  for (const hand of order.filter(hand=>!behind(hand))) {
    live.drawImage(drawLayer({...sel,hand},false),0,0);
  }
  c.save();
  c.scale(scale,scale);
  const {x,y}=kit.ground;
  c.lineWidth=.3;
  c.strokeStyle='#50637f';
  c.beginPath();
  c.moveTo(x-29,y); c.lineTo(x,y-14); c.lineTo(x+29,y); c.lineTo(x,y+14); c.closePath(); c.stroke();
  c.imageSmoothingEnabled=false;
  c.drawImage(scene,0,0);
  if (sel.hand && $('markers').checked) {
    const edit=getEdit(sel);
    const socket=slotSocket(sel);
    const pivot=pivotFor(sel,edit,socket);
    const grip=transformed(pivot,pivot,edit);
    const tip=transformed(lineTip(sel,pivot,socket),pivot,edit);
    c.lineWidth=.6;
    c.strokeStyle='#90e4ea';
    c.strokeRect(grip.x-2,grip.y-2,4,4);
    c.strokeStyle='#ffcf7c';
    c.beginPath();c.arc(tip.x,tip.y,2.3,0,2*Math.PI);c.stroke();
  }
  c.restore();
}
function syncControls() {
  if (!kit || !loaded) return;
  const sel=current();
  $('frame-number').textContent=(sel.frame+1)+' / '+kit.clips[sel.clip].count;
  const equipped=Boolean(sel.hand);
  for (const id of ['hand','x','y','angle','reset','download','mirror']) $(id).disabled=!equipped;
  for (const control of $('depth-fields').querySelectorAll('select')) {
    control.value=getEdit({...sel,hand:control.dataset.hand}).depth;
  }
  if (equipped) {
    const e=getEdit(sel);
    $('x').value=e.dx; $('y').value=e.dy; $('angle').value=e.angle;
  } else {
    for (const id of ['x','y','angle']) $(id).value='';
  }
}
function showDepthControls(slots) {
  const rows=Object.keys(slots).map((hand)=>{
    const field=document.createElement('div');
    field.className='field';
    const control=document.createElement('select');
    control.id='depth-'+hand;
    control.dataset.hand=hand;
    select(control,[['default','Use kit order'],['front','In front of body'],['back','Behind body']]);
    control.onchange=()=>{
      if (!loaded?.slots[hand]) return;
      pause();
      patch({...current(),hand},{depth:control.value});
    };
    const label=document.createElement('label');
    label.htmlFor=control.id;
    label.textContent=roleName(hand);
    field.append(label,control);
    return field;
  });
  $('depth-fields').replaceChildren(...rows);
  $('depth-controls').hidden=!rows.length;
}
function xys(event) {
  const r=$('preview').getBoundingClientRect();
  return { x:(event.clientX-r.left)*kit.size.width/r.width, y:(event.clientY-r.top)*kit.size.height/r.height };
}
function scanCenters(art, info, kitWidth,kitHeight) {
  const centers=new Map();
  if (!info.file) return centers;
  const canvas=document.createElement('canvas');
  canvas.width=art.width;canvas.height=art.height;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.drawImage(art,0,0);
  const raw=c.getImageData(0,0,art.width,art.height).data;
  for (let row=0;row<kit.rows.length;row++) for (let frame=0;frame<info.count;frame++) {
    let sx=0,sy=0,n=0;
    for (let y=0;y<kitHeight;y++) for (let x=0;x<kitWidth;x++) {
      if (raw[((row*kitHeight+y)*art.width+frame*kitWidth+x)*4+3]) { sx+=x;sy+=y;n++; }
    }
    if (n) centers.set(kit.rows[row]+'/'+frame,{x:Math.round(sx/n),y:Math.round(sy/n)});
  }
  return centers;
}

function pause() {
  playing=false;
  playVersion++;
  $('play').textContent='Play';
}
function seek(index) {
  $('frame').value=index+1;
  syncControls();
  render();
}
function play(now, version) {
  if (!playing || playVersion !== version) return;
  elapsed+=now-last;
  last=now;
  const sel=current();
  const clip=kit.clips[sel.clip];
  let i=sel.frame;
  const playback=clip.definition.playback ?? 'once';
  while (elapsed>=(clip.durations[i] || (playback==='loop' ? 100 : 0))) {
    if ((!clip.durations[i] || i===clip.count-1) && playback!=='loop') {pause();break;}
    elapsed-=clip.durations[i] || 100;
    i=(i+1)%clip.count;
  }
  if (i!==sel.frame) seek(i);
  if (playing) requestAnimationFrame((time)=>play(time,version));
}
async function chooseClip() {
  if (!kit) return;
  pause();
  const token=++serial;
  loaded=null;
  render();
  const name=$('clip').value;
  const clip=kit.clips[name];
  const weapon=kit.weapons.find((v)=>v.id===$('weapon').value);
  const layers=layersFor(kit,name,weapon);
  const fallback=weapon?.id!=='default' && layers===clip.defaults && Object.keys(layers).length;
  setStatus('Loading ' + name.replaceAll('-',' ') + '…');
  const expected=(img)=>img.width===kit.size.width*clip.count && img.height===kit.size.height*kit.rows.length;
  const [art,all]=await Promise.all([
    image(kit.id,Object.keys(layers).length?clip.body:clip.bare),
    Promise.all(Object.entries(layers).map(async ([hand,slot])=>{
      const artwork=slot.file ?? slot.loose.file;
      const source=weapon?.id==='default' ? kit.baseline?.[artwork] ?? artwork : artwork;
      const [img,unmaskedImage]=await Promise.all([
        image(kit.id,source),
        image(kit.id,slot.unmasked?.file).catch(()=>null),
      ]);
      return [hand,{...slot,img,unmaskedImage,named:weapon?.overlays[name]?.[hand]===slot}];
    })),
  ]);
  if (serial!==token) return;
  if (!expected(art)) throw new Error('Body dimensions do not match the clip grid for ' + name + '.');
  const slots=Object.fromEntries(all.filter(([,slot])=>!slot.file || expected(slot.img)));
  const omitted=all.length-Object.keys(slots).length;
  for (const slot of Object.values(slots)) {
    slot.centers=scanCenters(slot.img,{file:slot.file,count:clip.count},kit.size.width,kit.size.height);
  }
  loaded={body:art,slots};
  select($('hand'),Object.keys(slots).map((hand)=>[hand,roleName(hand)]),$('hand').value);
  showDepthControls(slots);
  $('frame').max=clip.count;
  $('frame').value=clamp(Number($('frame').value),1,clip.count);
  $('compat').textContent = kit.id==='samurai'
    ? 'For Samurai placements that the kit builder reads, use its dedicated editor.'
    : Object.values(slots).some((slot)=>slot.file)
      ? 'Download the selected layer as a four-direction strip. Draw order affects the visible pixels in prebaked sheets.'
      : Object.keys(slots).length ? 'Download the selected layer as a four-direction strip.' : 'Body preview. This clip has no separate equipment layer.';
  const note=fallback ? 'This clip uses the default equipment layer.' : omitted ? 'An equipment sheet uses a different grid and was skipped.' : 'Ready.';
  setStatus(note);
  syncControls();
  render();
}
async function chooseCharacter() {
  pause();
  const token=++serial;
  const entry=library.find((candidate)=>candidate.id===$('character').value);
  if (!entry) return;
  const oldWeapon=kit?.id===entry.id ? $('weapon').value : 'default';
  const oldClip=kit?.id===entry.id ? $('clip').value : 'idle';
  const oldFacing=kit?.id===entry.id ? $('facing').value : 'se';
  loaded=null;
  render();
  setStatus('Loading ' + entry.name + '…');
  const readEntries=(files)=>Promise.all(files.map(async (file)=>{
    try {
      const data=await fetchJson(assetUrl(entry.id,file));
      return data && typeof data==='object' && !Array.isArray(data) ? [file,data] : null;
    }
    catch { return null; }
  }));
  const [manifest,weaponEntries,skillEntries]=await Promise.all([
    fetchJson(assetUrl(entry.id,entry.baseline?.[entry.manifests[0]] ?? entry.manifests[0])),
    readEntries(entry.weapons),
    readEntries(entry.skillManifests ?? []),
  ]);
  if (token!==serial) return;
  kit=describeKit(entry,manifest,entry.manifests[0],weaponEntries.filter(Boolean),skillEntries.filter(Boolean));
  if (!Object.keys(kit.clips).length) throw new Error('No compatible body sheets for ' + entry.id + '.');
  loaded=null;
  sizeBuffers();
  select($('weapon'),kit.weapons.map((w)=>[w.id,w.name]),oldWeapon);
  select($('clip'),Object.keys(kit.clips).map((clip)=>[clip,clip.replaceAll('-',' ')]),oldClip);
  select($('facing'),kit.rows.map((facing)=>[facing,facing.toUpperCase()]),oldFacing);
  await chooseClip();
}
async function refresh(force = false) {
  const incoming=await fetchJson('/__tools/character-alignment');
  const updated=JSON.stringify(incoming);
  if (updated===signature && !force) return;
  signature=updated;
  library=incoming;
  const old=$('character').value || 'samurai';
  select($('character'),library.map((c)=>[c.id,c.name]),old);
  if (force) images.clear();
  await chooseCharacter();
}
function download(blob,name) {
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

const report=(e)=>setStatus(e.message);
$('refresh').onclick=()=>refresh(true).catch(report);
$('character').onchange=()=>chooseCharacter().catch(report);
for (const name of ['weapon','clip']) $(name).onchange=()=>chooseClip().catch(report);
for (const name of ['facing','hand','frame','markers']) $(name).oninput=()=>{pause();syncControls();render();};
for (const [id,delta] of [['prev',-1],['next',1]]) $(id).onclick=()=>{
  if (!kit||!loaded) return;
  pause();
  const sel=current();
  seek(clamp(sel.frame+delta,0,kit.clips[sel.clip].count-1));
};
$('play').onclick=()=>{
  if (!kit||!loaded) return;
  if (playing) {pause();return;}
  const sel=current();
  const clip=kit.clips[sel.clip];
  if (sel.frame===clip.count-1 && clip.definition.playback!=='loop') seek(0);
  playing=true;
  elapsed=0;
  last=performance.now();
  const version=++playVersion;
  $('play').textContent='Pause';
  requestAnimationFrame((now)=>play(now,version));
};
for (const [id,field] of [['x','dx'],['y','dy'],['angle','angle']]) $(id).onchange=(event)=>{
  if (!loaded||!current().hand) return;
  const v=event.target.valueAsNumber;
  if (Number.isFinite(v)) patch(current(),{[field]:id==='angle'?cleanAngle(v):clamp(Math.round(v),-64,64)});
  else syncControls();
};
$('reset').onclick=()=>{
  if (!loaded||!current().hand) return;
  const sel=current();
  edits.delete(idOf(sel));
  if ($('mirror').checked) edits.delete(idOf({...sel,facing:mirror[sel.facing]}));
  storeDraft();syncControls();render();
};
$('preview').onpointerdown=(event)=>{
  if (!loaded||!current().hand||!$('markers').checked) return;
  const sel=current();
  const q=xys(event);
  pause();
  if (event.shiftKey) {
    patch(sel,{ pivot:{x:Math.round(q.x),y:Math.round(q.y)} });
    return;
  }
  const socket=slotSocket(sel);
  const edit=getEdit(sel);
  const center=pivotFor(sel,edit,socket);
  const origin=transformed(center,center,edit);
  const tip=transformed(lineTip(sel,center,socket),center,edit);
  if (Math.hypot(q.x-origin.x,q.y-origin.y)<=5) activeDrag='grip';
  else if (Math.hypot(q.x-tip.x,q.y-tip.y)<=6) activeDrag='tip';
  else return;
  $('preview').setPointerCapture(event.pointerId);
};
$('preview').onpointermove=(event)=>{
  if (!activeDrag||!loaded||!current().hand) return;
  const sel=current();
  const q=xys(event);
  const e=getEdit(sel);
  const socket=slotSocket(sel);
  const pivot=pivotFor(sel,e,socket);
  if (activeDrag==='grip') patch(sel,{dx:clamp(Math.round(q.x-pivot.x),-64,64),dy:clamp(Math.round(q.y-pivot.y),-64,64)});
  else {
    const tip=lineTip(sel,pivot,socket);
    const aim=deg(Math.atan2(q.y-pivot.y-e.dy,q.x-pivot.x-e.dx));
    const reference=deg(Math.atan2(tip.y-pivot.y,tip.x-pivot.x));
    patch(sel,{angle:cleanAngle(Math.round(aim-reference))});
  }
};
$('preview').onlostpointercapture=()=>{activeDrag=null;};
$('export').onclick=()=>{
  if (!kit) return;
  const placements=[...edits.values()].filter((item)=>item.character===kit.id);
  const data={version:1,format:'lantern-character-alignment',character:kit.id,placements};
  download(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}),kit.id+'-equipment-placements.json');
  setStatus('Exported ' + placements.length + ' placements for ' + kit.name + '.');
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  try {
    const file=$('file').files[0];
    if (!file) return;
    const data=JSON.parse(await file.text());
    if (data?.format!=='lantern-character-alignment'||data.version!==1||!Array.isArray(data.placements)||!data.placements.every(valid)) {
      throw new Error('Choose a character equipment placement export.');
    }
    for (const entry of data.placements) edits.set(idOf(entry),entry);
    storeDraft();syncControls();render();
    setStatus('Imported ' + data.placements.length + ' placements.');
  } catch (e) { report(e); }
  finally { $('file').value=''; }
};
$('download').onclick=()=>{
  if (!kit||!loaded||!current().hand) return;
  const sel=current();
  const clip=kit.clips[sel.clip];
  const {width,height}=kit.size;
  const atlas=document.createElement('canvas');
  atlas.width=clip.count*width;
  atlas.height=kit.rows.length*height;
  const c=atlas.getContext('2d');
  for (const [row,facing] of kit.rows.entries()) {
    for (let frame=0;frame<clip.count;frame++) {
      c.drawImage(drawLayer({...sel,facing,frame},true),frame*width,row*height);
    }
  }
  atlas.toBlob((blob)=>{
    if (blob) download(blob,[sel.character,sel.weapon,sel.clip,sel.hand,'aligned'].join('-')+'.png');
  },'image/png');
  setStatus('Exported the ' + roleName(sel.hand).toLowerCase() + ' layer in the original frame grid.');
};

try {
  await refresh();
  timer=setInterval(()=>refresh().catch(report),5000);
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
} catch (e) { report(e); }
