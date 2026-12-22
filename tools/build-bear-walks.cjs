// Bake the battle costumes into 2D walk cycles. Run with Node and @napi-rs/canvas.
// Pivots and garment outlines are in the original 230px costume coordinates.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const fs = require('node:fs');
const path = require('node:path');
const assets = path.join(__dirname, '../assets/game/bear-revenge');
const size = 256, steps = 12;
const rigs = {
  'kan-full': {
    art: 'mg-kan', hip: [74, 155], stride: 83, lift: 16,
    hem: 'M0 186 L22 186 Q24 181 27 182 L47 197 69 202 78 194 92 203 106 194 Q128 176 135 188 L182 186',
    near: {ankle:[24,205], knee:[35,184], edge:'M0 206 L14 198 Q25 196 38 203 L45 213 45 230 H0Z'},
    far: {ankle:[123,207], knee:[118,183], edge:'M104 202 Q124 200 134 195 L140 196 177 203 V230 H104Z'},
    arm: 'M13 119 Q23 103 29 104 Q40 108 48 117 L41 125 41 137 44 139 Q54 137 59 149 Q58 159 46 161 Q35 164 29 155 L27 146 10 130Z',
    shoulder: [36,108], swing: .43,
    blade: 'M117 127 L119 121 178 61 185 61 185 103 135 145 128 140Z',
    grip: [122,135],
  },
  'than-full': {
    art:'nga-than', hip:[82,157], stride:81, lift:15,
    hem:'M0 184 L21 184 Q32 169 66 183 L79 194 87 205 113 198 134 198 161 194 179 192',
    near:{ankle:[32,209], knee:[43,182], edge:'M0 202 L18 190 Q36 179 54 194 L58 208 58 230 H0Z'},
    far:{ankle:[136,211], knee:[135,197], edge:'M120 204 L149 203 157 208 179 211 V230 H116Z'},
    arm:'M17 109 Q24 89 41 90 L58 103 50 127 54 139 117 162 104 188 51 161 31 157 14 152 9 141 22 134Z',
    shoulder:[40,99], swing:.24,
  },
  'than-startled': {
    art:'nga-than-startled', hip:[84,161], stride:82, lift:17,
    hem:'M0 184 L20 184 Q33 172 64 187 L90 204 118 198 140 196 165 191 182 184',
    near:{ankle:[26,208], knee:[41,182], edge:'M0 205 L14 190 Q28 180 53 198 L49 211 49 230 H0Z'},
    far:{ankle:[139,207], knee:[138,195], edge:'M122 202 L154 198 158 202 182 211 V230 H120Z'},
    arm:'M17 117 Q24 91 39 95 L58 105 39 138 46 150 103 182 90 203 38 171 11 162 0 154 0 140 16 136Z',
    shoulder:[38,104], swing:.23,
  },
  'pan-full': {
    art:'mae-pan', hip:[54,149], stride:70, lift:12,
    hem:'M-2 206 Q35 216 96 206 L112 206',
    near:{ankle:[18,213], knee:[20,205], edge:'M0 208 L33 212 48 216 48 230 H0Z'},
    far:{ankle:[78,211], knee:[79,204], edge:'M67 211 L87 209 98 213 112 216 V230 H64Z'},
  },
};

function drawPose(g, art, rig, t) {
  const phase = t * 2 * Math.PI;
  const [hipX, hipY] = rig.hip;
  const weight = Math.sin(phase) ** 2;
  const bob = -4 * weight + Math.sin(phase * 2) * 1.8;
  const swing = (1 - Math.cos(phase)) / 2;
  function pivot(x,y,radians) {
    g.translate(x,y);
    g.rotate(radians);
    g.translate(-x,-y);
  }
  function layer(outline) {
    g.save();
    g.clip(new Path2D(outline));
    g.drawImage(art,0,0);
    g.restore();
  }
  // Each leg bears weight for half a stride. The other foot clears the
  // ground, passing from toe-off to heel contact under the pasoe.
  function leg(part, near) {
    const u = (t + (near ? 0 : .5)) % 1;
    const lift = u < .5 ? Math.sin(2*Math.PI*u) : 0;
    const travel = u < .5 ? (1-Math.cos(2*Math.PI*u))/2 : 2-2*u;
    const [ax,ay] = part.ankle;
    const [kx,ky] = part.knee;
    const x = ax + rig.stride * (travel - (near ? 0 : 1));
    const y = ay - rig.lift * lift;
    const kneeX = kx + (x-ax)*.72 + 9*lift;
    // Continue the shin behind the moving hem, including when the sandal lifts.
    const wrapped = near && rig.art.startsWith('nga-than');
    const width = wrapped ? 34 : rig.art === 'mae-pan' ? 18 : 23;
    g.save();
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hipX+(near ? -15 : 15),hipY+bob);
    g.lineTo(kneeX, ky-11+bob-6*lift);
    g.lineTo(x,y-3);
    g.strokeStyle = '#492619';
    g.lineWidth = width+4;
    g.stroke();
    const light = g.createLinearGradient(x-width/2, y, x+width/2, y);
    light.addColorStop(0,wrapped ? '#ab764e' : '#ac5427');
    light.addColorStop(.4,wrapped ? '#f7d5a6' : near ? '#ffa458' : '#e78b4e');
    light.addColorStop(1,wrapped ? '#a96c4a' : '#903c1f');
    g.strokeStyle = light;
    g.lineWidth = width;
    g.stroke();
    g.translate(x-ax,y-ay);
    pivot(ax,ay,.44*lift*Math.cos(2*Math.PI*u));
    layer(part.edge);
    g.restore();
  }
  leg(rig.far,false);
  leg(rig.near,true);
  g.save();
  g.translate(0,bob);
  pivot(hipX,hipY, .025 * Math.sin(phase) + .025 * swing);
  const coat = new Path2D([rig.hem+' V-1 H-1 Z',rig.arm,rig.blade].filter(Boolean).join(' '));
  g.save();
  g.clip(coat, 'evenodd');
  g.drawImage(art,0,0);
  g.restore();

  if (rig.arm) {
    // The weapon and hand share one pivot. Keep a continuous sleeve and
    // fabric behind the arm when the elbow moves away from the body.
    g.save();
    g.clip(new Path2D(rig.arm));
    if (rig.art === 'mg-kan') {
      g.drawImage(art,53,96,23,69,38,96,23,69);
    } else {
      g.drawImage(art,60,108,33,30,20,100,49,74);
      g.drawImage(art,62,117,52,24,42,142,76,62);
    }
    g.restore();
    g.save();
    pivot(...rig.shoulder,rig.swing*swing);
    layer(rig.arm);
    g.restore();
  }
  if (rig.blade) {
    pivot(...rig.grip,-.12*swing);
    layer(rig.blade);
  }
  g.restore();
}

(async () => {
  for (const [id,rig] of Object.entries(rigs)) {
    const art = await loadImage(path.join(assets,rig.art+'.webp'));
    const sheet = createCanvas(size*(steps+1),size);
    const g = sheet.getContext('2d');
    for (let i = 0; i <= steps; i++) {
      g.save();
      g.translate(i*size+(size-art.width)/2,size-art.height);
      drawPose(g,art,rig,i/steps);
      g.restore();
    }
    fs.writeFileSync(path.join(assets,'model-'+id+'-walk.webp'),sheet.toBuffer('image/webp',96));
  }
})();
