"""Bind the three unarmed returning woodcutters to the game's walk/run skeleton."""
import importlib.util
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import binary_erosion, distance_transform_edt
from scipy.spatial import Delaunay

spec = importlib.util.spec_from_file_location('palace_builder', Path(__file__).with_name('build-palace-models.py'))
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
builder.DEST = Path('assets/game/village-opening')
atlas = Image.open(builder.DEST / 'woodcutters.webp').convert('RGBA')
# Authoring coordinates in the 675 x 450 overview of the costume sheet, in pixels.
cast = {
    'general': (0, 229, [(133,166),(131,286),(90,318),(89,353),(91,386),(163,321),(169,357),(171,385),
                         (91,216),(86,261),(91,307),(189,222),(201,263),(205,304)]),
    'tint': (229, 450, [(341,171),(344,288),(310,319),(301,354),(301,386),(383,322),(382,357),(386,385),
                         (303,218),(301,258),(306,307),(400,222),(415,268),(422,304)]),
    'pyae': (450, 675, [(567,178),(577,286),(548,315),(537,352),(532,387),(603,320),(603,359),(604,386),
                         (539,209),(519,265),(520,310),(602,211),(622,261),(633,305)])
}
keys = ['head','body','nearThigh','nearShin','nearFoot','farThigh','farShin','farFoot',
        'nearUpper','nearLower','nearHand','farUpper','farLower','farHand']

def ease(x):
    x = np.clip(x, 0, 1)
    return x*x*(3-2*x)

for actor, (left, right, pivots) in cast.items():
    scale = atlas.width / 675
    cells = atlas.crop((round(left*scale),0,round(right*scale),atlas.height))
    alpha = np.asarray(cells)[:,:,3] > 128
    yy, xx = np.nonzero(alpha)
    x0,y0,x1,y1 = xx.min(),yy.min(),xx.max()+1,yy.max()+1
    im = cells.crop((x0,y0,x1,y1))
    w,h = im.size
    j = {key:[(x-left)*scale-x0,y*scale-y0,0] for key,(x,y) in zip(keys,pivots)}
    j['pelvis'] = list(j['body'])
    parents = {'body':'pelvis','head':'body'}
    for side in ('near','far'):
        for name,parent in [('Thigh','pelvis'),('Shin',side+'Thigh'),('Foot',side+'Shin'),
                            ('Upper','body'),('Lower',side+'Upper')]:
            parents[side+name]=parent
    rgba = np.asarray(im)
    mask = rgba[:,:,3]>128
    yy,xx=np.nonzero(mask & ~binary_erosion(mask))
    gy,gx=np.nonzero(mask[::11,::11])
    pts=np.unique(np.r_[np.c_[xx[::4],yy[::4]],np.c_[gx*11,gy*11]],axis=0)
    tri=Delaunay(pts).simplices
    corners=pts[tri]
    valid=np.ones(len(tri),dtype=bool)
    for point in [corners.mean(axis=1),*(.5*(corners[:,n]+corners[:,(n+1)%3]) for n in range(3))]:
        x,y=np.round(point).astype(int).T
        valid &= mask[y,x]
    tri=tri[valid]
    nearest=distance_transform_edt(~mask,return_distances=False,return_indices=True)
    texture=Image.fromarray(rgba[nearest[0],nearest[1],:3])
    texture.thumbnail((285,440),Image.Resampling.LANCZOS)
    depth=distance_transform_edt(mask)
    xyz=[];uv=[];bones=[];weights=[]
    for x,y in pts:
        point=np.array([x,y])
        mix={'body':1.}
        def layer(bone,gain):
            for key in mix: mix[key]*=1-gain
            mix[bone]=mix.get(bone,0)+gain
        layer('head', 1-ease((y-j['head'][1]+h*.035)/(h*.073)))
        pelvis_y=j['body'][1]
        layer('pelvis',ease((y-pelvis_y+h*.065)/(h*.11)))
        # The central folds follow both hips; the two shoes have separate weights.
        across=ease((x-j['nearFoot'][0])/(j['farFoot'][0]-j['nearFoot'][0])*2-.55)
        leg=ease((y-pelvis_y+h*.01)/(h*.145))
        for key in mix: mix[key]*=1-leg
        for side,amount in [('near',1-across),('far',across)]:
            knee=j[side+'Shin'][1]; ankle=j[side+'Foot'][1]
            shin=ease((y-knee+h*.064)/(h*.128));foot=ease((y-ankle+h*.031)/(h*.062))
            for name,share in [('Thigh',1-shin),('Shin',shin*(1-foot)),('Foot',shin*foot)]:
                mix[side+name]=leg*amount*share
        for side in ('near','far'):
            a,b,c=[np.array(j[side+key][:2]) for key in ('Upper','Lower','Hand')]
            def distance(first,last):
                axis=last-first
                return np.linalg.norm(point-first-np.clip(np.dot(point-first,axis)/np.dot(axis,axis),0,1)*axis)
            d=min(distance(a,b),distance(b,c))
            arm=(1-ease((d-h*.025)/(h*.043)))*ease((y-a[1]+h*.033)/(h*.068))
            elbow=ease((y-b[1]+h*.025)/(h*.05))
            for key in mix:mix[key]*=1-arm
            mix[side+'Upper']=arm*(1-elbow);mix[side+'Lower']=arm*elbow
        best=sorted(mix.items(),key=lambda pair:-pair[1])[:3]
        total=sum(value for _,value in best)
        xyz.append([x,y,.56*np.sqrt(depth[y,x]*h*.16)])
        uv.append((0,x/(w-1),y/(h-1)))
        bones.append([key for key,_ in best]);weights.append([v/total for _,v in best])
    builder.save('wood-'+actor,w,h,j,parents,xyz,uv,bones,weights,tri[:,::-1],[texture])
