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

    def paint(*names):
        image = Image.new("RGBA", (width, height))
        for key in names:
            if key in rig["parts"]:
                x, y, w, h, ox, oy, *mirror = rig["parts"][key]
                piece=PAINT.crop((x,y,x+w,y+h))
                if mirror and mirror[0]:
                    piece=piece.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                image.alpha_composite(piece,(ox,oy))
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

    def outline(part, bone, z, depth, image=None, skin_at=None, texture_width=193):
        # A triangulated front and back shell preserves holes between the head,
        # scarf tails, fingers and hair. Join their perimeter to close the solid.
        if image is None: image=paint(part)
        rgb,bounds,mask=sample(image)
        components,count=label(mask)
        if count:
            sizes=np.bincount(components.ravel())
            sizes[0]=0
            mask=sizes[components]>=8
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
        material=Image.fromarray(rgb).crop((l,t,r+1,b+1)).resize((texture_width,max(16,b-t+1)),Image.Resampling.LANCZOS)
        textures.append(material)
        for sign in (1,-1):
            for x,y in points:
                thickness=depth*np.sqrt(max(1,dist[y,x])*max(3,(r-l)*.46))
                xyz.append((x,y,z+sign*thickness))
                uv.append((patch,(x-l)/max(1,r-l),(y-t)/max(1,b-t)))
                bind=skin_at(x,y) if skin_at else {bone:1.}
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

    royal_patrol = name in ("patrol", "trail-guard", "trail-fright")
    whole=paint(*(n for n in rig["parts"] if n!="weapon"))
    if name == "saw-throne":
        # Both feet rest on the stool. The chair, stool and side tables share
        # one fixed ground plane. Only the prince's neck and head move in speech.
        seat = Image.open(SOURCE.parent / "palace-opening" / "saw-throne.webp").convert("RGBA")
        width, height = seat.size
        joint = {"pelvis":[width*.5,height*.79,0], "body":[width*.5,height*.53,0],
                 "head":[width*.49,height*.327,0]}
        def throne_skin(x,y):
            face = smooth((height*.342-y)/(height*.033))
            return {"head":face,"pelvis":1-face}
        outline("audience","pelvis",0,.23,seat,throne_skin,texture_width=width)
        save(name,width,height,joint,parents,xyz,uv,bones,weights,triangles,textures)
        return
    if name == "saw-reading":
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

    # Start in the illustrated standing stance. The visible fingers and sandals
    # retain their original shape on both feet and both hands. Many adjacent
    # vertices share overlapping bone weights across the elbows, knees and neck.
    # A long robe is the outer skin itself, right down to its painted hem.
    # There is no separate shin surface that can pierce it during a step.
    def underpaint(image, polygon):
        pixels=np.asarray(image)
        mask=pixels[:,:,3]>100
        nearest=distance_transform_edt(~mask,return_distances=False,return_indices=True)
        alpha=Image.new("L",image.size)
        ImageDraw.Draw(alpha).polygon(polygon,fill=255)
        union=np.maximum(pixels[:,:,3],np.asarray(alpha))
        rgb=pixels[nearest[0],nearest[1],:3]
        return Image.fromarray(np.dstack([rgb,union]).astype("uint8"))

    # Reconstruct material under overlapping sleeves using the original costume
    # paint. Keep each hand on its own arm so it can pass the hip freely.
    arms=[side for side in ("far","near") if side+"Upper" in rig["parts"]]
    trunk=paint("body")
    continuous_wrap = "nearShin" not in rig["parts"] or name in ("escort","saw-speaking")
    lower_legs = {}
    if continuous_wrap:
        # Trace the visible cloth-to-ankle boundary in the costume sheet.
        # Some atlas rectangles include the other sandal or a strip of hem.
        # Return those texels to their actual surface before the feet separate.
        cutlines = {
            "saw-speaking": {"near":[(3,412),(38,416),(57,422),(72,424),(84,420),(102,411)],
                             "far":[(112,407),(129,417),(146,423),(161,424),(177,416),(228,411)]},
            "escort": {"near":[(10,380),(53,380),(69,378),(84,377),(100,382),(109,387),(119,391)],
                       "far":[(126,387),(145,393),(162,396),(179,394),(194,388),(236,386)]},
            "pone-nar": {"near":[(43,493),(63,499),(83,496),(91,493),(89,503),(94,510),(102,516),(108,521),(114,532)],
                         "far":[(98,483),(112,487),(128,491),(143,493),(148,485),(184,480)]},
            "maya": {"near":[(18,421),(35,427),(49,432),(65,437),(82,438),(95,444),(105,449)],
                     "far":[(138,445),(145,439),(159,438),(174,435),(186,432),(198,434),(223,441)]},
            "mother": {"near":[(57,439),(71,442),(86,446),(105,450),(124,451)],
                       "far":[(169,450),(185,447),(201,444),(213,439),(224,440),(237,445)]}
        }
        base = np.array(paint("farThigh","farShin","farFoot","nearThigh","nearShin","nearFoot","body"))
        assigned = np.zeros((height,width),dtype=bool)
        for side in ("near","far"):
            edge = cutlines[name][side]
            polygon = edge + [(edge[-1][0],height),(edge[0][0],height)]
            region = Image.new("L",(width,height))
            ImageDraw.Draw(region).polygon(polygon,fill=255)
            mask = (np.asarray(region)>0) & ~assigned
            pixels = base.copy()
            pixels[~mask,3] = 0
            lower_legs[side] = Image.fromarray(pixels)
            assigned |= mask
        base[assigned,3] = 0
        trunk = Image.fromarray(base)
    if len(arms)==2:
        sl,sr=[joint[side+"Upper"] for side in ("near","far")]
        cx=(sl[0]+sr[0])/2
        sy=(sl[1]+sr[1])/2
        waist=sy+(joint["pelvis"][1]-sy)*.71
        trunk=underpaint(trunk,[(sl[0]+height*.018,sy-height*.026),
                              (cx,sy-height*.045),(sr[0]-height*.014,sy-height*.022),
                              (cx+height*.072,waist),(cx-height*.070,waist),
                              (sl[0]-height*.003,sy+height*.040)])
    visible_parts=[key for key in rig["parts"] if key not in ("weapon",)
                   and not key.endswith(("Upper","Lower","Thigh","Shin","Foot"))]
    main=Image.new("RGBA",(width,height))
    alpha={}
    for key in visible_parts:
        part=trunk if key=="body" else paint(key)
        main.alpha_composite(part)
        alpha[key]=np.asarray(part.getchannel("A"),dtype=float)/255
    remaining=np.ones((height,width))
    influence={}
    for key in reversed(visible_parts):
        cover=alpha[key]*remaining
        remaining*=1-alpha[key]
        influence[key]=gaussian_filter(cover,4)
    pelvis=joint["pelvis"]

    def pair(a,b,t):
        return {a:1-t,b:t}

    def leg_skin(side,y):
        hip,knee,ankle=[joint[side+suffix][1] for suffix in ("Thigh","Shin","Foot")]
        if y < hip+height*.043:
            return pair("pelvis",side+"Thigh",smooth((y-hip+height*.036)/(height*.079)))
        if y < knee+height*.04:
            return pair(side+"Thigh",side+"Shin",smooth((y-knee+height*.04)/(height*.08)))
        return pair(side+"Shin",side+"Foot",smooth((y-ankle+height*.023)/(height*.046)))

    def standing_skin(x,y):
        skin={}
        def add(key,weight):
            skin[key]=skin.get(key,0)+weight
        def between(a,b,t,weight):
            add(a,(1-t)*weight)
            add(b,t*weight)
        def leg(side,weight):
            for key,value in leg_skin(side,y).items():add(key,weight*value)
        for key,mask in influence.items():
            mass=mask[y,x]
            if mass<.001:continue
            if key in ("head","held"):
                add(key,mass)
            elif key=="body":
                if continuous_wrap and y>pelvis[1]-height*.025:
                    leg_mix=smooth((y-pelvis[1]+height*.025)/(height*.16))
                    # Follow folds broadly across the wrap; give its split hem
                    # the same ankle motion as the sandal directly underneath.
                    left=joint["nearFoot"][0];right=joint["farFoot"][0]
                    across=smooth(((x-left)/(right-left)-.22)/.56)
                    if name in ("escort","saw-speaking"):
                        # Between the two openings the red paso is a single
                        # piece of fabric; its central fold follows both thighs.
                        across=smooth((x-107)/39)
                    add("pelvis",mass*(1-leg_mix))
                    leg("near",mass*leg_mix*(1-across))
                    leg("far",mass*leg_mix*across)
                else:
                    between("body","pelvis",smooth((y-pelvis[1]+height*.13)/(height*.13)),mass)
        best=sorted(((k,v) for k,v in skin.items() if v>.0001), key=lambda pair:-pair[1])[:3]
        norm=sum(v for _,v in best)
        return {k:v/norm for k,v in best} if norm else {"pelvis":1.}

    # The exposed feet and calves sit behind the continuous fabric at its hem.
    for side in ("far","near"):
        limb = lower_legs[side] if continuous_wrap else paint(side+"Thigh",side+"Shin",side+"Foot")
        if royal_patrol and side=="far":
            # The spear hides most of this boot in the original costume atlas.
            # Fit the matching complete boot between the far knee and ankle.
            boot = paint("nearThigh", "nearShin", "nearFoot")
            pixels = np.array(boot)
            yy, xx = np.indices((height, width), dtype=float)
            # Remap hip, knee and ankle independently, preserving the sole
            # below the ankle. The originally occluded thigh needs a back too.
            src=np.array([joint['near'+k][:2] for k in ('Thigh','Shin','Foot')])
            dst=np.array([joint['far'+k][:2] for k in ('Thigh','Shin','Foot')])
            src_y=np.interp(yy,dst[:,1],src[:,1])
            src_y+=np.minimum(yy-dst[0,1],0)+np.maximum(yy-dst[-1,1],0)/.90
            unit_x=xx-np.interp(yy,dst[:,1],dst[:,0])
            src_x=np.interp(src_y,src[:,1],src[:,0])+unit_x/.90
            sy=np.rint(src_y).astype(int);sx=np.rint(src_x).astype(int)
            fitted = pixels[np.clip(sy,0,height-1),np.clip(sx,0,width-1)].copy()
            fitted[(sx<0)|(sx>=width)|(sy<0)|(sy>=height),3]=0
            fitted[:,:,:3]=(fitted[:,:,:3]*.90).astype(np.uint8)
            limb=Image.fromarray(fitted)
        z=(-.135 if side=="far" else -.08)*height
        outline("leg",side+"Foot",z,.21,limb,lambda x,y:leg_skin(side,y))
    outline("character","pelvis",0,.30,main,standing_skin)

    if arms:
        for side in arms:
            arm=paint(side+"Upper",side+"Lower")
            shoulder,elbow,hand=[np.array(joint[side+k][:2]) for k in ("Upper","Lower","Hand")]
            upper=elbow-shoulder;lower=hand-elbow
            axis=upper/np.linalg.norm(upper)+lower/np.linalg.norm(lower)
            axis/=max(.01,np.linalg.norm(axis))
            normal=np.array([-upper[1],upper[0]])/np.linalg.norm(upper)
            cap=shoulder-upper*.10;end=shoulder+upper*.55
            if side=="far":
                arm=underpaint(arm,[tuple(cap+normal*height*.020),tuple(cap-normal*height*.020),
                                    tuple(end-normal*height*.026),tuple(end+normal*height*.026)])
            def arm_skin(x,y):
                pos=np.array([x,y])
                progress=np.dot(pos-shoulder,upper)/np.dot(upper,upper)
                if progress<.28 and np.linalg.norm(pos-shoulder)<height*.068:
                    return pair("body",side+"Upper",smooth((progress+.25)/.53))
                angle_at_elbow=np.dot(pos-elbow,axis)
                return pair(side+"Upper",side+"Lower",smooth(.5+angle_at_elbow/(height*.076)))
            z=(.12 if side=="near" else -.062)*height
            outline("arm",side+"Upper",z,.33,arm,arm_skin)
    if "weapon" in rig["parts"]:
        # The shaft passes behind the gripping fingers.
        weapon = paint("weapon")
        if royal_patrol:
            # Only the wooden shaft belongs to this joint. The adjacent toe in
            # its source rectangle must not travel with the spear.
            rgba = np.array(weapon)
            yy,xx=np.indices((height,width))
            rgba[(yy>=440) & (xx>165-(yy-440)*.195),3]=0
            weapon=Image.fromarray(rgba)
        outline("weapon","weapon",height*.094,.28,weapon)

    save(name, width, height, joint, parents, xyz, uv, bones, weights, triangles, textures)


def fit_patrol_trousers(xyz, joints, bones, weights):
    """Give each trouser leg room under the tunic, tapering into its own boot."""
    points = np.asarray(xyz, dtype=float).copy()
    for side in ("near", "far"):
        thigh, shin = side + "Thigh", side + "Shin"
        hip, knee = joints[thigh], joints[shin]
        length = knee[1] - hip[1]
        along = (points[:, 1] - hip[1]) / length
        influence = np.array([sum(w for joint, w in zip(js, ws) if joint in (thigh, shin))
                              for js, ws in zip(bones, weights)])
        fullness = influence * smooth(along / .30) * (1 - smooth((along - .74) / .54))
        axis = hip[0] + along * (knee[0] - hip[0])
        points[:, 0] += .33 * fullness * (points[:, 0] - axis)
        points[:, 1] += .12 * length * fullness
    return points


def save(name,w,h,joints,parents,xyz,uv,bones,weights,triangles,textures):
    if name in ("patrol", "trail-guard", "trail-fright"):
        xyz = fit_patrol_trousers(xyz, joints, bones, weights)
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
    atlas=Image.new("RGB",(sum(t.width+2 for t in textures),max(t.height for t in textures)+2))
    offsets=[]
    offset=1
    for texture in textures:
        offsets.append(offset)
        atlas.paste(texture,(offset,1))
        offset+=texture.width+2
    coords=[((offsets[i]+.5+s*(textures[i].width-1))/atlas.width,
             (1.5+v*(textures[i].height-1))/atlas.height) for i,s,v in uv]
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
    for actor in ("palace-guard","patrol","escort","saw-speaking","mother","maya","kan","pone-nar","saw-reading","saw-throne"):
        make_character(actor)
