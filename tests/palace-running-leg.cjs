// Track painted markers through the actual software mesh renderer. A straight
// knee-to-ankle line and a heel-to-toe line should stay near a right angle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const guard = JSON.parse(fs.readFileSync(path.join(root,'assets/game/palace-motion/cast.json')))['palace-guard'];
const atlas = {colors: []};
const knee = 0xff0000ff, ankle = 0xff00ff00, toe = 0xffff0000;
const parts = Object.fromEntries(['nearThigh','nearShin','nearFoot'].map(name => [name,guard.parts[name]]));
const markers = [[...guard.joints.nearShin,knee], [...guard.joints.nearFoot,ankle],
  [guard.joints.nearFoot[0]+23,guard.joints.nearFoot[1]+5,toe]];
for (const [sx,sy,w,h,x,y] of Object.values(parts)) {
  for (let row=0;row<h;row++) {
    atlas.colors[sy+row] ??= [];
    for (let col=0;col<w;col++) {
      const marker=markers.find(([mx,my])=>Math.hypot(x+col-mx,y+row-my)<4.5);
      atlas.colors[sy+row][sx+col]=marker?.[2] ?? 0xff887755;
    }
  }
}

function canvas() {
  const surface={width:0,height:0};
  let buffer;
  const ctx={
    drawImage(source,sx,sy,w,h,dx,dy) {
      assert.equal(source,atlas);
      buffer ??= new Uint32Array(surface.width*surface.height);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++)
        buffer[(dy+y)*surface.width+dx+x]=source.colors[sy+y][sx+x];
    },
    getImageData() { return {data:new Uint8ClampedArray(buffer.buffer)}; },
    createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; },
    putImageData(frame) { surface.pixels=new Uint32Array(frame.data.buffer); }
  };
  surface.getContext=type=>type==='2d'?ctx:null;
  return surface;
}
const walker=vm.runInNewContext(fs.readFileSync(path.join(root,'palace-walker.js'),'utf8')+'\nPalaceWalker',
  {document:{createElement:canvas}});
const surface=canvas();
surface.width=295; surface.height=492;
const paint=walker.bind(surface,'palace-guard',{...guard,parts},atlas);
function angles(phase) {
  paint({action:'run',amount:1,cycles:phase,seconds:0});
  const points=new Map(markers.map(([, , color])=>[color,{x:0,y:0,count:0}]));
  surface.pixels.forEach((color,i)=>{
    const p=points.get(color);
    if(p){p.x+=i%surface.width;p.y+=Math.floor(i/surface.width);p.count++;}
  });
  for(const p of points.values()){
    assert(p.count>4,'a painted joint disappeared');
    p.x/=p.count;p.y/=p.count;
  }
  const direction=(a,b)=>Math.atan2(points.get(b).y-points.get(a).y,points.get(b).x-points.get(a).x)*180/Math.PI;
  return {shin:direction(knee,ankle)-90, boot:direction(ankle,toe)};
}
let highestBoot=-Infinity;
for(let i=0;i<32;i++){
  const {shin,boot}=angles(i/32);
  assert(Math.abs(boot-shin)<35,'the boot folded away from the greave at phase '+i+'/32');
  highestBoot=Math.max(highestBoot,boot);
}
assert(highestBoot>40,'the heel should lift and the toes should point down at toe-off');
console.log('Palace running boot stays aligned with the shin over a full stride.');
