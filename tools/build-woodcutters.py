"""Bind the three unarmed returning woodcutters to the game's walk/run skeleton."""
import argparse
import importlib.util
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_erosion, binary_opening, distance_transform_edt, label
from scipy.spatial import Delaunay

spec = importlib.util.spec_from_file_location('palace_builder', Path(__file__).with_name('build-palace-models.py'))
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
builder.DEST = Path('assets/game/village-opening')
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--work-wrap', action='store_true', help='Build bridge costumes for the return from cutting timber.')
work_wrap = parser.parse_args().work_wrap
sheet = 'woodcutters-work.webp' if work_wrap else 'woodcutters.webp'
prefix = 'wood-work-' if work_wrap else 'wood-'
atlas = Image.open(builder.DEST / sheet).convert('RGBA')
# Authoring coordinates in the 675 x 450 overview of the costume sheet, in pixels.
cast = {
    'general': (0, 229, [(133,166),(131,286),(101,280),(89,353),(91,386),(161,283),(169,357),(171,385),
                         (91,216),(86,261),(91,307),(189,222),(201,263),(205,304)]),
    'tint': (229, 450, [(341,171),(344,288),(312,280),(301,354),(301,386),(377,283),(382,357),(386,385),
                         (303,218),(301,258),(306,307),(400,222),(415,268),(422,304)]),
    'pyae': (450, 675, [(567,178),(577,286),(548,275),(537,352),(532,387),(598,280),(603,359),(604,386),
                         (539,209),(519,265),(520,310),(602,211),(622,261),(633,305)])
}
# A tucked pasoe has one continuous hem. The knee and ankle positions
# describe the legs underneath it, including the parts hidden by the folds.
if work_wrap:
    cast = {
        'general': (0,229, [(126,151),(132,252),(103,267),(95,332),(89,382),(161,267),(166,336),(165,380),
                            (89,202),(86,249),(89,292),(191,209),(203,250),(209,289)]),
        'tint': (229,450, [(344,153),(346,252),(316,267),(307,333),(302,382),(376,269),(379,334),(379,380),
                            (302,202),(301,250),(305,292),(403,209),(413,253),(421,288)]),
        'pyae': (450,675, [(566,160),(568,255),(545,271),(539,332),(532,382),(596,272),(601,335),(600,380),
                            (541,198),(520,250),(522,292),(604,203),(620,250),(635,292)])
    }
    # Boundaries are traced at the cloth/skin edge. Shin samples are taken
    # below the longest fold so the concealed leg has skin behind the hem.
    work_hems = {
        'general': ([(0,341),(75,336),(82,337),(99,341),(118,337),(130,343),(147,348),(163,356),(180,358),(201,355),(229,356)],130,365),
        'tint': ([(229,350),(290,345),(297,342),(312,343),(329,340),(341,345),(352,351),(366,358),(385,358),(399,355),(450,354)],346,365),
        'pyae': ([(450,348),(524,341),(534,340),(552,335),(560,340),(575,348),(591,353),(610,354),(622,351),(675,351)],565,362)
    }
    work_near_arms = {
        'general': [(76,211),(99,211),(104,218),(100,236),(99,255),(97,262),(104,274),(107,290),(101,292),(100,299),(89,303),(78,297),(74,284),(73,264),(70,246),(71,224)],
        'tint': [(290,211),(315,213),(319,220),(313,239),(311,257),(309,265),(317,276),(321,289),(317,293),(314,299),(303,303),(292,299),(289,289),(289,271),(287,254),(287,234)],
        'pyae': [(530,187),(545,188),(553,198),(553,205),(542,223),(534,239),(534,248),(531,263),(532,269),(539,280),(539,294),(534,299),(530,299),(528,305),(516,303),(508,295),(507,277),(510,257),(510,243),(518,221)]
    }
    # The outer arm borders empty space. Include the entire exterior so a
    # narrow strip of wrist paint cannot be left behind on the torso.
    work_far_edges = {
        'general': [(190,213),(186,218),(187,230),(192,243),(194,256),(198,263),(199,272),(197,284),(198,303)],
        'tint': [(401,213),(396,218),(398,231),(401,240),(404,253),(410,267),(413,276),(410,305)],
        'pyae': [(610,193),(607,201),(606,213),(608,223),(606,230),(609,246),(614,256),(619,269),(623,277),(623,303)]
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
    # The trouser legs overlap in the source. Give each its own surface and
    # follow the actual crotch/hem, so one shin never stretches the other shoe.
    hems = {
        'general': ([(17,348),(67,349),(78,300),(101,293),(139,303),
                     (142,322),(182,313),(197,300),(211,320),(226,320)], (137,304)),
        'tint': ([(230,342),(279,346),(290,300),(314,303),(341,310),
                  (347,339),(382,322),(403,310),(412,305),(445,321)], (347,315)),
        'pyae': ([(451,320),(511,320),(531,295),(561,307),(575,293),
                  (577,341),(607,336),(614,303),(625,296),(647,309)], (570,301))
    }
    boundary, seam = hems[actor]
    if work_wrap:
        boundary, seam_at, shin_sample = work_hems[actor]
        seam = (seam_at, shin_sample)
    def author(x,y):
        return ((x-left)*scale-x0,y*scale-y0)
    region = Image.new('L',(w,h))
    outline=[author(x,y) for x,y in boundary]
    ImageDraw.Draw(region).polygon(outline+[(w,h),(0,h)],fill=255)
    pixels=np.array(im)
    leg_region=np.asarray(region)>0
    yy,xx=np.indices((h,w))
    seam_x=author(*seam)[0]
    sleeves={
        'general': [[(80,213),(105,212),(110,223),(105,245),(101,265),(97,279),(105,287),(107,302),(101,306),(100,314),(97,318),(80,320),(74,307),(70,284),(69,261),(68,237)],
                    [(184,222),(199,221),(206,242),(207,261),(212,278),(218,291),(216,303),(210,315),(202,321),(198,316),(201,305),(197,297),(195,281),(188,269),(184,247)]],
        'tint': [[(295,213),(321,218),(323,232),(316,246),(313,266),(309,280),(317,288),(320,302),(315,308),(313,318),(296,321),(289,311),(288,287),(284,267),(285,236)],
                 [(395,223),(407,222),(417,243),(419,262),(424,278),(431,290),(432,303),(423,319),(414,321),(411,315),(415,304),(411,290),(405,279),(399,259),(395,242)]],
        'pyae': [[(531,203),(546,209),(553,218),(551,229),(541,247),(532,263),(533,273),(529,287),(536,299),(535,312),(529,319),(530,324),(516,323),(508,316),(507,298),(506,280),(507,258),(512,239)],
                 [(598,218),(612,218),(617,242),(625,255),(630,271),(634,280),(640,291),(645,301),(638,318),(631,324),(624,320),(626,308),(623,297),(616,286),(612,272),(607,256)]]
    }
    arm_outlines = sleeves[actor]
    if work_wrap:
        edge = work_far_edges[actor]
        outer_arm = edge + [(right,edge[-1][1]+2),(right,edge[0][1])]
        arm_outlines = [work_near_arms[actor],outer_arm]
    arms={}
    for side,points in zip(('near','far'),arm_outlines):
        region_arm=Image.new('L',(w,h))
        ImageDraw.Draw(region_arm).polygon([author(x,y) for x,y in points],fill=255)
        arms[side]=np.asarray(region_arm)>0
    both_arms=arms['near']|arms['far']
    solid=pixels[:,:,3]>112
    # Restore the tunic and trousers behind the forward arm using neighboring
    # costume paint. Keep the outside edge of the far arm free to swing.
    ny,nx=distance_transform_edt(~(solid & ~both_arms),return_distances=False,return_indices=True)
    clothing=pixels.copy()
    clothing[both_arms,:3]=pixels[ny[both_arms],nx[both_arms],:3]
    inside=(xx>j['nearUpper'][0]) & (xx<j['farUpper'][0]-2)
    clothing[both_arms & ~inside & (yy>j['nearUpper'][1]+h*.04),3]=0
    # Leave a short overlap beneath the hem for a turning hip. Each foot,
    # including the toe beyond the ankle pivot, belongs to one leg only.
    overlapped=np.asarray(region.transform((w,h),Image.Transform.AFFINE,(1,0,0,0,1,48)))>0
    xyz=[];uv=[];bones=[];weights=[];triangles=[];textures=[]

    def shell(mask,part,source=None):
        if source is None:
            source = pixels if part.endswith('Arm') else clothing
        mask = mask & (source[:,:,3]>112)
        # Pins of original costume color outside a sleeve must not hang in
        # mid-air as the adjacent arm moves away.
        islands,count=label(binary_opening(mask, structure=np.ones((2,2))))
        if not count:return
        sizes=np.bincount(islands.ravel());sizes[0]=0
        mask=islands==np.argmax(sizes)
        top,leftmost=np.min(np.argwhere(mask),axis=0);bottom,rightmost=np.max(np.argwhere(mask),axis=0)
        ey,ex=np.nonzero(mask & ~binary_erosion(mask))
        gy,gx=np.nonzero(mask[::9,::9]); pts=np.unique(np.r_[np.c_[ex[::3],ey[::3]],np.c_[gx*9,gy*9]],axis=0)
        faces=Delaunay(pts).simplices
        corners=pts[faces]; keep=np.ones(len(faces),dtype=bool)
        for q in [corners.mean(axis=1),*(.5*(corners[:,n]+corners[:,(n+1)%3]) for n in range(3))]:
            x,y=np.rint(q).astype(int).T;keep &= mask[y,x]
        nearest=distance_transform_edt(~mask,return_distances=False,return_indices=True)
        tex=Image.fromarray(source[nearest[0],nearest[1],:3]).crop((leftmost,top,rightmost+1,bottom+1))
        depth=distance_transform_edt(mask)
        surface=len(textures);offset=len(xyz);textures.append(tex)
        if part=='far':z=-h*.09
        elif part=='near':z=-h*.035
        elif part=='nearArm':z=h*.085
        elif part=='farArm':z=-h*.020
        else:z=0
        for x,y in pts:
            mix={'body':1.}
            def layer(bone,gain):
                for key in mix:mix[key]*=1-gain
                mix[bone]=mix.get(bone,0)+gain
            if part in ('near','far'):
                mix={'pelvis':1.}
                layer(part+'Thigh',ease((y-j['body'][1]+h*.04)/(h*.12)))
                layer(part+'Shin',ease((y-j[part+'Shin'][1]+h*.046)/(h*.092)))
                layer(part+'Foot',ease((y-j[part+'Foot'][1]+h*.025)/(h*.05)))
            elif part.endswith('Arm'):
                side=part[:-3]; shoulder,elbow=[j[side+k][1] for k in ('Upper','Lower')]
                layer(side+'Upper',ease((y-shoulder+h*.034)/(h*.07)))
                layer(side+'Lower',ease((y-elbow+h*.036)/(h*.072)))
            else:
                layer('head',1-ease((y-j['head'][1]+h*.035)/(h*.073)))
                layer('pelvis',ease((y-j['body'][1]+h*.065)/(h*.11)))
                if work_wrap and y > j['body'][1]:
                    # Keep the tuck anchored, and carry the lower folds with
                    # both thighs. This surface never splits at the crotch.
                    hem_follow = .66 * ease((y-j['body'][1])/(h*.23))
                    near_share = 1-ease((x-seam_x+h*.075)/(h*.15))
                    for key in mix:
                        mix[key] *= 1-hem_follow
                    mix['nearThigh'] = hem_follow*near_share
                    mix['farThigh'] = hem_follow*(1-near_share)
            best=sorted(mix.items(),key=lambda pair:-pair[1])[:3]
            total=sum(value for _,value in best)
            xyz.append([x,y,z+.26*np.sqrt(depth[y,x]*h*.12)])
            uv.append((surface,(x-leftmost)/max(1,rightmost-leftmost),(y-top)/max(1,bottom-top)))
            bones.append([key for key,_ in best]);weights.append([v/total for _,v in best])
        triangles.extend(faces[keep,::-1]+offset)
    overlapped |= leg_region
    shell(arms['far'],'farArm')
    for side,half in [('far',xx>=seam_x),('near',xx<seam_x)]:
        if not work_wrap:
            shell(overlapped & half,side)
            continue
        sample_y = round(author(0,shin_sample)[1])
        exposed = leg_region & half & solid
        row = np.flatnonzero(exposed[sample_y])
        sample_start, sample_end = row[0]+2, row[-1]-2
        # Extend each painted shin behind the wrap. With the knee flexed the
        # visible overlap is skin, without a second copy of the fabric edge.
        drift = (j[side+'Thigh'][0]-j[side+'Shin'][0])*ease((sample_y-yy)/(h*.26))
        sample_x = np.rint(xx-drift).astype(int)
        backing = (~leg_region & half & (yy>j[side+'Thigh'][1]) &
                   (sample_x>=sample_start) & (sample_x<=sample_end))
        # Above the exposed shin sample, keep the leg inside its calf contour.
        # The broad, overhanging fabric belongs only to the cloth mesh.
        inset = (sample_x>=sample_start-5) & (sample_x<=sample_end+5)
        exposed &= (yy>=sample_y) | inset
        source = clothing.copy()
        source[backing] = pixels[sample_y,sample_x[backing]]
        shell(exposed|backing,side,source)
    shell(~leg_region,'body')
    shell(arms['near'],'nearArm')
    if work_wrap:
        im.save(builder.DEST / (prefix+actor+'-fallback.webp'),quality=90)
    builder.save(prefix+actor,w,h,j,parents,xyz,uv,bones,weights,triangles,textures)
