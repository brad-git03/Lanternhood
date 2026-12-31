const {chromium}=require('C:/Users/kazen/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright')
const assert=require('assert');
(async()=>{
const browser=await chromium.launch({channel:'msedge'})
try{
const page=await browser.newPage()
page.on('pageerror',e=>console.error(e))
await page.goto(require('url').pathToFileURL(process.cwd()+'/qa-preview.html').href)
for(const width of [1250,375]){
await page.setViewportSize({width,height:780})
console.log(await page.evaluate(()=>{
if(document.documentElement.scrollWidth>innerWidth)throw Error('overflow')
return Object.keys(timings).map(n=>{
buttons[n].click()
step(cues[n]??frames.length-1)
if(!views.every(v=>v.canvas.width===200&&v.canvas.height===186&&images[n].naturalHeight===744&&images[n].naturalWidth===frames.length*200))throw Error(n)
return n+' '+document.querySelector('output').textContent
})
}))
}
}finally{await browser.close()}
})()

