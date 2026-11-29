"""Build the Palace cast's skinned glTF meshes from body profiles and costume paint.
Run from the repository root with Python, Pillow, numpy and scipy installed.
Coordinates in the modeling functions follow the costume sheet (Y down).
The exported files use glTF's Y-up convention and contain their own materials.
"""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion, distance_transform_edt, gaussian_filter, label
from scipy.spatial import Delaunay

SOURCE = Path("assets/game/palace-motion")
DEST = Path("assets/game/palace-models")
CAST = json.loads((SOURCE / "cast.json").read_text())
PAINT = Image.open(SOURCE / "cast.webp").convert("RGBA")
RING = 18
CHAIN = ("Thigh", "Shin", "Foot")


def smooth(value):
    t = np.clip(value, 0, 1)
    return t * t * (3 - 2 * t)


def make_character(name):
    rig = CAST[name]
    width, height = rig["size"]
    joint = {k: list(v) + [0] for k, v in rig["joints"].items()}
    textures, xyz, uv, bones, weights, triangles = [], [], [], [], [], []
    parents = {"head": "body", "held": "body", "weapon": "nearLower"}
    for side, depth in [("far", -.055), ("near", .063)]:
        for part in ("Thigh", "Shin", "Foot", "Upper", "Lower", "Hand"):
            if side+part in joint:
                joint[side+part][2] = depth*height
        parents.update({side+"Thigh": "pelvis", side+"Shin": side+"Thigh",
                        side+"Foot": side+"Shin", side+"Upper": "body", side+"Lower": side+"Upper"})
    joint["pelvis"] = joint["body"].copy()
    parents["body"] = "pelvis"
    if "held" in joint:
        joint["held"][2] = height*.12
    if "weapon" in joint:
        joint["weapon"][2] = joint["nearHand"][2]
    original = {k: np.array(v) for k, v in joint.items()}

    def paint(*names):
        image = Image.new("RGBA", (width, height))
        for key in names:
            if key in rig["parts"]:
                x, y, w, h, ox, oy = rig["parts"][key]
                image.alpha_composite(PAINT.crop((x,y,x+w,y+h)), (ox,oy))
        return image

    def sample(image):
        pixels = np.asarray(image)
        mask = pixels[:, :, 3] > 120
        ys, xs = np.nonzero(mask)
        # Fill occluded texels with the nearest opaque paint. The paint never
        # controls mesh visibility; even the back of a bent elbow is solid.
        nearest = distance_transform_edt(~mask, return_distances=False, return_indices=True)
        filled = pixels[nearest[0], nearest[1], :3]
        return filled, (xs.min(),ys.min(),xs.max(),ys.max()), mask

    # Each surface gets a separate patch in the material. Closed rings meet along
    # the length of a limb, and each vertex can follow two neighbouring bones.
    def loft(rows, image, shading=.09):
        if len(rows)<2:
            return
        filled, _, _ = sample(image)
        start = len(xyz)
        patch = []
        retained = set(range(0,len(rows),2)) | {len(rows)-1}
        previous = None
        for i,(cx,cy,cz,rx,rz,source_left,source_right,sy,blend) in enumerate(rows):
            pixels = []
            ring = len(xyz)
            for s in range(RING+1) if i in retained else ():
                angle = np.pi*2*s/RING
                co, si = np.cos(angle), np.sin(angle)
                xyz.append((cx+rx*co, cy, cz+rz*si))
                uv.append((len(textures),s/RING,i/(len(rows)-1)))
                skin = blend
                if "_hem" in blend:
                    w=blend["_hem"]; far=smooth((co+.85)/1.7)
                    skin={"pelvis":1-w,"nearThigh":float(w*(1-far)),"farThigh":float(w*far)}
                bones.append(list(skin)); weights.append(list(skin.values()))
            for t in np.linspace(0,2*np.pi,193):
                sx = int(np.clip((source_left+source_right)/2+(source_right-source_left)*np.cos(t)/2,0,width-1))
                rgb = filled[int(np.clip(sy,0,height-1)),sx]
                pixels.append(np.clip(rgb*(1-shading*(1-np.sin(t))*.5),0,255))
            patch.append(pixels)
            if i in retained and previous is not None:
                prev = previous
                for s in range(RING):
                    a=prev+s; b=a+1; c=a+RING+1
                    triangles.extend([(a,b,c),(b,c+1,c)])
            if i in retained:
                previous = ring
        for end in (start, previous):
            for s in range(1,RING-1):
                triangles.append((end,end+s,end+s+1) if end==start else (end,end+s+1,end+s))
        textures.append(Image.fromarray(np.uint8(patch)))

    def hybrid(a,b,t):
        return {a: float(1-t), b: float(t)}

    def delineate(image, polygon):
        alpha=Image.new("L",image.size)
        ImageDraw.Draw(alpha).polygon(polygon, fill=255)
        result=image.copy()
        result.putalpha(Image.fromarray(np.minimum(np.asarray(image.getchannel("A")),np.asarray(alpha))))
        return result

    def outline(part, bone, z, depth, image=None, skin_at=None):
        # A triangulated front and back shell preserves holes between the head,
        # scarf tails, fingers and hair. Join their perimeter to close the solid.
        if image is None: image=paint(part)
        rgb,bounds,mask=sample(image)
        components,count=label(mask)
        if count:
            mask=components==np.bincount(components.ravel())[1:].argmax()+1
        l,t,r,b=bounds
        edge=mask & ~binary_erosion(mask)
        ey,ex=np.nonzero(edge)
        gy,gx=np.nonzero(mask[::7,::7]); gy*=7;gx*=7
        points=np.unique(np.r_[np.c_[ex[::2],ey[::2]],np.c_[gx,gy]],axis=0)
        faces=Delaunay(points).simplices
        corner=points[faces]
        valid=np.ones(len(faces),dtype=bool)
        for position in [corner.mean(axis=1),*(.5*(corner[:,i]+corner[:,(i+1)%3]) for i in range(3))]:
            xx,yy=np.round(position).astype(int).T
            valid &= mask[yy,xx]
        faces=faces[valid];dist=distance_transform_edt(mask)
        index=len(xyz);patch=len(textures)
        material=Image.fromarray(rgb).crop((l,t,r+1,b+1)).resize((193,max(16,b-t+1)),Image.Resampling.LANCZOS)
        textures.append(material)
        for sign in (1,-1):
            for x,y in points:
                thickness=depth*np.sqrt(max(1,dist[y,x])*max(3,(r-l)*.46))
                xyz.append((x,y,z+sign*thickness))
                uv.append((patch,(x-l)/max(1,r-l),(y-t)/max(1,b-t)))
                bind=skin_at(x,y) if skin_at else {bone:1.}
                if part=="wrap" and y>joint["pelvis"][1]:
                    flex=.25*smooth((y-joint["pelvis"][1])/(height*.13))
                    f=smooth((x-joint["pelvis"][0])/(height*.15)+.5)
                    bind={"pelvis":1-flex,"nearThigh":flex*(1-f),"farThigh":flex*f}
                bones.append(list(bind));weights.append(list(bind.values()))
        rim={}
        offset=len(points)
        for a,b,c in faces:
            triangles.append((index+a,index+c,index+b))
            triangles.append((index+offset+a,index+offset+b,index+offset+c))
            for v,w in ((a,b),(b,c),(c,a)):
                edge=(min(v,w),max(v,w))
                if edge in rim: del rim[edge]
                else:rim[edge]=(v,w)
        for v,w in rim.values():
            a=index+v;b=index+w
            triangles.extend(((a,b,b+offset),(a,b+offset,a+offset)))

    whole=paint(*(n for n in rig["parts"] if n!="weapon"))
    if name in ("saw-reading","saw-throne"):
        # One continuous seated mesh. The chair/cushion stays on the pelvis
        # while the manuscript, hands and head share a band of joint weights.
        channels={key:gaussian_filter(np.asarray(paint(key))[:,:,3].astype(float)/255,4)
                  for key in rig["parts"] if key!="body"}
        def seated_skin(x,y):
            remaining=1.; skin={}
            for key,channel in reversed(channels.items()):
                gain=remaining*channel[y,x]
                if gain>.012:skin[key]=gain;remaining-=gain
            skin["pelvis"]=remaining
            best=sorted(skin.items(),key=lambda s:-s[1])[:3]
            norm=sum(value for _,value in best)
            return {key:value/norm for key,value in best}
        outline("seated","pelvis",0,.54,whole,seated_skin)
        save(name,width,height,joint,parents,xyz,uv,bones,weights,triangles,textures)
        return

    # Actual hems, sash ends and the child's satchel are worn over the hips.
    # They have their own solid surfaces and share the skeleton with the clothes.
    wraps={
        "escort":[(86,257),(174,252),(190,277),(191,332),(157,338),(139,329),(124,352),(83,374),(49,378),(67,321)],
        "saw-speaking":[(70,259),(159,252),(178,278),(197,350),(178,359),(170,377),(124,394),(133,339),(98,365),(56,381),(28,375),(49,318)],
        "palace-guard":[(79,253),(178,249),(184,285),(199,358),(183,364),(177,394),(165,399),(161,410),(149,405),(147,389),(139,388),(142,365),(114,364),(57,355),(67,314)]
    }
    sleeved = "nearUpper" in joint
    robed = "nearShin" not in rig["parts"]
    for side in ["near","far"]:
        # A walking stance puts each foot under its own hip. Both sides now
        # share the same segment lengths and the same ground plane.
        sign=-1 if side=="near" else 1
        pelvis=joint["pelvis"]; hipx=pelvis[0]+sign*height*(.020 if robed else .022)
        top=np.mean([original[s+"Thigh"][1] for s in ("near","far")])
        knee=np.mean([original[s+"Shin"][1] for s in ("near","far")])
        heel=np.mean([original[s+"Foot"][1] for s in ("near","far")])
        depth=height*(.055 if side=="near" else -.045)
        for part,x,y in [("Thigh",hipx,top),("Shin",hipx+height*.009,knee),("Foot",hipx,heel)]:
            joint[side+part]=[x,y,depth]
        # Use the profile-view sandal on both feet. The source's foreshortened
        # front-facing sandal is inappropriate for alternating steps in profile.
        srcside="far"
        image=paint(*(srcside+p for p in CHAIN))
        _,bounds,mask=sample(image)
        y0=bounds[1]; y1=bounds[3]
        low = top-height*.016
        rows=[]
        for t in np.linspace(0,1,100):
            y=low+(height-2-low)*t
            if robed and y<heel-height*.025:
                sy=round(original[srcside+"Foot"][1]+height*.016); sourcex=original[srcside+"Foot"][0]
                l,r=sourcex-8,sourcex+8; radius=height*.021; center=hipx
            else:
                sy=np.interp(y,[low,knee,heel,height-2],
                        [min(y0,original[srcside+"Thigh"][1]),original[srcside+"Shin"][1],original[srcside+"Foot"][1],y1])
                sy=int(np.clip(sy,y0,y1)); xs=np.flatnonzero(mask[sy])
                if not len(xs): continue
                l,r=xs[0],xs[-1]; radius=max(1.3,(r-l)/2)
                refx=np.interp(y,[low,knee,heel],[original[srcside+p][0] for p in CHAIN])
                center=hipx+(l+r)/2-refx
            if name in wraps and y<knee+height*.035:
                # Fit one taper from the thigh through the gathered trouser knee.
                # Keep the cream tunic and waist knot on their own mesh.
                mix=smooth((y-knee+height*.045)/(height*.08))
                leg_radius=height*np.interp(y,[low,(low+knee)/2,knee],[.044,.057,.043])
                radius=(1-mix)*leg_radius+mix*radius
                center=(1-mix)*hipx+mix*center
                paint_y=round(np.interp(y,[low,knee],[knee-height*.088,knee]))
                sy=round((1-mix)*paint_y+mix*sy)
                xs=np.flatnonzero(mask[sy])
                if len(xs):
                    l=xs[len(xs)//3]; r=xs[-1]
            thigh,shin,foot=[side+p for p in CHAIN]
            if y<top+height*.055: blend=hybrid("pelvis",thigh,smooth((y-low)/(height*.071)))
            elif y<knee+height*.04: blend=hybrid(thigh,shin,smooth((y-knee+height*.04)/(height*.08)))
            else: blend=hybrid(shin,foot,smooth((y-heel+height*.022)/(height*.04)))
            rows.append((center,y,depth,radius,max(2,min(radius*.66,height*.039)),l,r,sy,blend))
        loft(rows,image)

    # Model the whole chest under each armhole. Widths are fitted at shoulder,
    # waist, and costume hem independently of any missing pixels in the drawing.
    body=paint("body")
    if name=="mother":
        hair=delineate(body,[(106,176),(121,178),(95,228),(70,275),(54,291),(30,315),(52,339),(45,355),(18,350),(0,323),(0,200)])
        outline("hair","body",-height*.084,.29,hair)
        body=delineate(body,[(119,168),(193,172),(220,235),(242,380),(257,407),(252,438),(180,453),(78,452),(15,422),(12,406),(39,359),(72,313),(97,266),(105,220)])
    _,bb,mask=sample(body)
    throat=joint["head"]; pelvis=joint["pelvis"]
    shoulder=np.mean([original[s+"Upper"][1] for s in ("near","far")]) if sleeved else throat[1]+height*.07
    waist=shoulder+(pelvis[1]-shoulder)*.63
    rows=[]
    for y in range(max(bb[1],round(throat[1]-height*.026)),bb[3]+1,2):
        xs=np.flatnonzero(mask[y]);
        if len(xs)==0: continue
        l,r=xs[0],xs[-1]
        if name=="palace-guard": l=max(l,52)
        mid=(l+r)/2; radius=(r-l)/2
        if sleeved and y<waist+height*.02:
            center=np.interp(y,[throat[1],shoulder,waist],[throat[0],(original["nearUpper"][0]+original["farUpper"][0])/2,pelvis[0]])
            breadth=np.interp(y,[throat[1]-height*.022,throat[1],shoulder,waist],
                [height*.031,height*.038,abs(original["nearUpper"][0]-original["farUpper"][0])*.56,height*.081])
            # Extend the shirt into the shoulders, tapering the extra width at the belt.
            xx=min(l,center-breadth); rr=max(r,center+breadth); mid=(xx+rr)/2;radius=(rr-xx)/2
        if name=="mother" and 245<y<405:
            outline_l=np.interp(y,[245,280,320,360,405],[95,86,68,46,21])
            left=min(mid-radius,outline_l);right=mid+radius
            mid=(left+right)/2; radius=(right-left)/2
        w=smooth((y-waist)/(max(1,pelvis[1]-waist)))
        bind=hybrid("body","pelvis",w)
        if robed and y>pelvis[1]:
            bind={"_hem":float(.27*smooth((y-pelvis[1])/(height*.15)))}
        rows.append((mid,y,0,max(.7,radius),max(2,min(radius*.62,height*.083)),l,r,y,bind))
    loft(rows,body,.06)
    if name in wraps:
        outline("wrap","pelvis",height*.087,.26,delineate(whole,wraps[name]))
    if name=="kan":
        bag=[(51,282),(111,282),(120,273),(129,280),(123,314),(119,345),(116,363),(100,370),(56,367),(36,359),(37,336),(43,319),(46,295)]
        outline("satchel","pelvis",height*.107,.27,delineate(whole,bag))
    head=paint("head")
    # A solid neck runs behind the chin and into the collar; it remains
    # inside both surfaces as the head nods or turns.
    neck=[]
    cx,cy,_=joint["head"]
    for u in np.linspace(0,1,12):
        ny=cy+height*(u*.094-.058)
        neck.append((cx,ny,-height*.014,height*(.039-.006*u),height*.033,
                     cx-height*.014,cx+height*.016,cy-height*.017,hybrid("head","body",u)))
    loft(neck,whole,.12)
    outline("head","head",height*.011,.61,head)
    if "held" in rig["parts"]:
        outline("held","held",height*.121,.42)

    # Each arm is one closed shoulder-to-fingers mesh. The far arm receives a
    # full sleeve, including the fabric that the idle portrait never exposed.
    if sleeved:
        for side in ("far","near"):
            gripping=side=="near" and "weapon" in joint
            source=("far" if name=="palace-guard" else (side if name=="mother" else "near"))
            if gripping: source="near"
            image=paint(source+"Upper",source+"Lower")
            _,bounds,mask=sample(image)
            sh=original[side+"Upper"].copy(); el=original[side+"Lower"].copy(); hand=original[side+"Hand"].copy()
            center=(original["nearUpper"][0]+original["farUpper"][0])/2
            sh[0]=center+(.5 if side=="far" else -.5)*abs(original["farUpper"][0]-original["nearUpper"][0])*.83
            sh[1]=shoulder
            z=height*(.155 if side=="near" else -.05)
            if not gripping:
                el=np.array([sh[0]+(height*.064 if side=="far" else -6),sh[1]+height*.13,z])
                hand=np.array([el[0]+height*(.036 if side=="far" else .016),el[1]+height*.117,z])
            for key,pos in [("Upper",sh),("Lower",el),("Hand",hand)]:
                joint[side+key]=[float(pos[0]),float(pos[1]),z]
            oy0,oy1=bounds[1],bounds[3]
            if gripping:
                # Keep the fist on the shaft; shape offsets are sampled in the grip pose.
                hand=original["nearHand"]; el=original["nearLower"]
            if gripping:
                top=min(sh[1]-height*.032,oy0);bottom=max(oy1,hand[1]+height*.030)
            else:
                top=sh[1]-height*.036;bottom=hand[1]+height*.033
            rows=[]
            for y in np.linspace(top,bottom,72):
                t=(y-top)/(bottom-top)
                sy=round(oy0+(oy1-oy0)*t); xs=np.flatnonzero(mask[min(oy1,sy)])
                if not len(xs): continue
                l,r=xs[0],xs[-1]
                if gripping:
                    cx=(l+r)/2
                    if y<el[1]:
                        cx=np.interp(y,[top,sh[1],el[1]],[sh[0],sh[0],el[0]])
                    rad=min((r-l)/2,height*.045)
                else:
                    cx=np.interp(y,[sh[1],el[1],hand[1]],[sh[0],el[0],hand[0]])
                    rad=np.interp(t,[0,.06,.16,.36,.49,.57,.69,.78,.84,.9,.97,1],
                          [1,height*.035,height*.045,height*.04,height*.034,height*.033,height*.028,height*.022,height*.022,height*.03,height*.024,1])
                    if name=="mother" and t>.60:
                        ref=original[source+"Hand"][0]
                        cx+=((l+r)/2-ref)*smooth((t-.60)/.22)
                        rad=max(1,(r-l)/2)
                    elif name!="palace-guard":
                        rad=max(rad*.75,min((r-l)/2,rad*1.35))
                if y<sh[1]+height*.045: blend=hybrid("body",side+"Upper",smooth((y-top)/(sh[1]+height*.045-top)))
                else: blend=hybrid(side+"Upper",side+"Lower",smooth((y-el[1]+height*.033)/(height*.066)))
                rows.append((cx,y,z,max(.7,rad),max(1,rad*.77),l,r,sy,blend))
            loft(rows,image)
    if "weapon" in joint:
        image=paint("weapon"); _,_,mask=sample(image)
        # The spear is a separate solid object parented to the gripping hand.
        outline("weapon","weapon",joint["nearHand"][2]-3,.82)

    save(name, width, height, joint, parents, xyz, uv, bones, weights, triangles, textures)


def save(name,w,h,joints,parents,xyz,uv,bones,weights,triangles,textures):
    names=[n for n in joints if not n.endswith("Hand")]
    converted=lambda p: [(p[0]-w/2)/h,(h-p[1])/h,p[2]/h]
    binbuf=bytearray();views=[];access=[]
    def buffer(data):
        binbuf.extend(bytes(-len(binbuf)%4)); index=len(views)
        views.append({"buffer":0,"byteOffset":len(binbuf),"byteLength":len(data)})
        binbuf.extend(data);return index
    def attr(data,typ,component,kind,bounds=False):
        arr=np.asarray(data,dtype=typ); index=len(access)
        a={"bufferView":buffer(arr.tobytes()),"componentType":component,"count":len(arr),"type":kind}
        if bounds:a.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
        access.append(a);return index
    atlas=Image.new("RGB",(len(textures)*195,max(t.height for t in textures)+2))
    for i,t in enumerate(textures):atlas.paste(t,(195*i+1,1))
    coords=[((195*i+1.5+s*192)/atlas.width,(1.5+v*(textures[i].height-1))/atlas.height) for i,s,v in uv]
    ids=[[names.index(x) for x in b]+[0]*(4-len(b)) for b in bones]
    ws=[b+[0]*(4-len(b)) for b in weights]
    positions=attr([converted(p) for p in xyz],'<f4',5126,'VEC3',True)
    uvs=attr(coords,'<f4',5126,'VEC2');bs=attr(ids,'u1',5121,'VEC4');ww=attr(ws,'<f4',5126,'VEC4')
    ind=attr(np.asarray(triangles).reshape(-1),'<u2',5123,'SCALAR')
    nodes=[]; inv=[]
    for n in names:
        position=np.array(converted(joints[n]))
        parent=parents.get(n)
        node={"name":n,"translation":(position-np.array(converted(joints[parent])) if parent else position).tolist()}
        children=[i for i,k in enumerate(names) if parents.get(k)==n]
        if children:node['children']=children
        nodes.append(node);m=np.eye(4);m[:3,3]=-position;inv.append(m.T.ravel())
    ib=attr(inv,'<f4',5126,'MAT4')
    png=io.BytesIO();atlas.save(png,format='PNG',optimize=True)
    im=buffer(png.getvalue())
    nodes.append({"name":name,"mesh":0,"skin":0})
    gltf={"asset":{"version":"2.0","generator":"Dynasty of Heroes palace character builder"},
          "scene":0,"scenes":[{"nodes":[names.index("pelvis"),len(names)]}],"nodes":nodes,
          "skins":[{"joints":list(range(len(names))),"inverseBindMatrices":ib,"skeleton":names.index("pelvis")}],
          "images":[{"bufferView":im,"mimeType":"image/png"}],"textures":[{"source":0}],
          "extensionsUsed":["KHR_materials_unlit"],
          "materials":[{"doubleSided":True,"extensions":{"KHR_materials_unlit":{}},"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicFactor":0,"roughnessFactor":1}}],
          "meshes":[{"primitives":[{"attributes":{"POSITION":positions,"TEXCOORD_0":uvs,"JOINTS_0":bs,"WEIGHTS_0":ww},"indices":ind,"material":0}]}],
          "accessors":access,"bufferViews":views,"buffers":[{"byteLength":len(binbuf)}],
          "extras":{"size":[w,h],"pivots":joints}}
    js=json.dumps(gltf,separators=(',',':')).encode();js+=b' '*(-len(js)%4);binbuf.extend(bytes(-len(binbuf)%4))
    (DEST/(name+'.glb')).write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(binbuf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(binbuf),b'BIN\0')+binbuf)


if __name__=="__main__":
    DEST.mkdir(exist_ok=True)
    for actor in ("palace-guard","escort","saw-speaking","mother","maya","kan","pone-nar","saw-reading","saw-throne"):
        make_character(actor)
