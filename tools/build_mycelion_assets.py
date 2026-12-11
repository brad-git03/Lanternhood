"""Build Mycelion's boss animation and standalone Sporefall Bloom effects."""

import json
import math
import random
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import ImageDraw

from build_kharok_assets import (
    CLIPS, PRE_ROLL_MS, WARNING_MS, WINDUP_MS, boss_preview, effect_preview,
    export_effect, facing_points, iso, make_body, pack,
)
from build_ninja_assets import DIRECTIONS, ROOT, canvas, xy

KIT=ROOT/"assets/monsters/mycelion"
SOURCE=KIT/"source"
CELL=144
GROUND=(72,135)
CELLS=tuple(sorted(((u,v) for u in (-1,0,1) for v in (-1,0,1)),key=sum))


def gill_light(sprite,amount):
    out=sprite.copy()
    px=out.load()
    for y in range(out.height):
        for x in range(out.width):
            r,g,b,a=px[x,y]
            cyan=g>=95 and b>=91 and g-r>=18
            amber=r>=146 and g>=102 and r-b>=65 and abs(r-g)<=70
            if a and (cyan or amber):
                bump=(amount//3,amount,amount) if cyan else (amount,amount//2,amount//5)
                px[x,y]=tuple(max(8,min(255,v+t)) for v,t in zip((r,g,b),bump))+(a,)
    return out


def mushroom(d,x,y,scale,a):
    w=2+scale
    d.line((x,y-2-scale,x,y+2),fill=(162,204,174,a),width=1+(scale>=3))
    d.ellipse((x-w,y-4-scale,x+w,y-1),fill=(122,74,170,a))
    d.arc((x-w,y-4-scale,x+w,y-1),183,339,fill=(197,132,230,a))
    d.line((x-w+1,y-2,x+w-1,y-2),fill=(132,214,200,a))
    d.point((x-1,y-3-scale),fill=(226,201,240,a))


def telegraph(i):
    frame=canvas(192,96)
    d=ImageDraw.Draw(frame)
    alpha=(145,179,217,251)[i]
    edge=[(96,0),(191,48),(96,95),(0,48),(96,0)]
    d.polygon(edge,fill=(65,43,104,31+i*8))
    d.line(edge,fill=(158,101,206,alpha),width=2)
    d.ellipse((25,12,167,84),outline=(91,175,177,alpha),width=1)
    for k in range(16):
        theta=k*math.tau/16
        x,y=96+round(71*math.cos(theta)),48+round(36*math.sin(theta))
        d.line((x-2,y,x,y-2,x+2,y),fill=(151,234,208,alpha),width=1)
    for idx,(u,v) in enumerate(CELLS):
        x,y=iso(u,v,48)
        rng=random.Random(4479+idx*11)
        for du,dv in ((1,0),(0,1),(-1,0),(0,-1)):
            end_x,end_y=iso(u+.48*du,v+.48*dv,48)
            q=(round((x+end_x)/2)+rng.randint(-3,3),round((y+end_y)/2)+rng.randint(-2,2))
            d.line(((x,y),q,(end_x,end_y)),fill=(94,61,151,alpha),width=2)
            d.line(((x,y),q,(end_x,end_y)),fill=(111,195+i*13,176+i*15,alpha))
            if i>=1:
                d.line((q,(q[0]+rng.randint(-5,5),q[1]+rng.choice((-4,4)))),fill=(173,113,207,alpha))
        mushroom(d,x-6,y+4,min(3,i+idx%2),alpha)
        if i>=2 and idx%2==0:
            mushroom(d,x+7,y+6,i-1,alpha)
    return frame


def tendril(d,x,y,height,side,width,alpha):
    pts=[(x,y),(x-side*3,y-height//3),(x+side*2,y-(height*2)//3),
         (x+side*9,y-height),(x+side*13,y-height+5)]
    d.line(pts,fill=(27,79,75,alpha),width=width+2)
    d.line(pts,fill=(99,172,128,alpha),width=width)
    d.line(pts[2:],fill=(167,216,135,alpha),width=1)
    for xx,yy in pts[1:3]:
        d.point((xx-1,yy-1),fill=(199,246,164,alpha))


def eruption(i):
    frame=canvas(192,128)
    d=ImageDraw.Draw(frame)
    alpha=(224,250,212,146,71)[i]
    rx=(40,57,73,86,94)[i]
    ry=round(rx*.5)
    d.ellipse((96-rx,80-ry,96+rx,80+ry),outline=(135,211,171,alpha),width=2 if i<2 else 1)
    for k,(u,v) in enumerate(CELLS):
        x,y=iso(u,v,80)
        rng=random.Random(8431+k*23)
        rise=min(y-9,(17,41,35,23,12)[i]+rng.randrange(7))
        side=rng.choice((-1,1))
        tendril(d,x-4,y,rise,side,4-(i>2),alpha)
        tendril(d,x+5,y-1,min(y-8,rise+6),-side,3-(i>2),alpha)
        head_y=y-rise+4
        for j in range(5):
            cx=x+(j-2)*(4+i//2)+rng.randrange(-1,2)
            cy=head_y+(j%2)*4
            r=(3,6,7,7,6)[i]+rng.randrange(2)
            d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=(63,132,108,alpha))
            d.ellipse((cx-r+1,cy-r+1,cx+r-1,cy+r-2),fill=(117,191,134,alpha))
            d.arc((cx-r+1,cy-r+1,cx+r-1,cy+r-1),174,335,
                  fill=(241,200,106,alpha),width=2 if i in (1,2) else 1)
            if j%2==0:
                d.point((cx+1,cy-3),fill=(249,226,149,alpha))
        if i in (0,1,2):
            d.line((x,y-3,x+side*2,y-rise+6),fill=(192,227,139,alpha),width=2)
        for j in range(5):
            sx=x+(j-2)*(3+i)+rng.randrange(-2,3)
            sy=head_y-3-i*(j%3)+rng.randrange(-3,4)
            d.point((sx,sy),fill=(250,220,132,alpha))
            if j%2==0:
                d.point((sx+1,sy+1),fill=(162,246,194,alpha//2))
    return frame


def mud_ring(i,slam):
    w,h=(112,68) if slam else (34,23)
    frame=canvas(w,h)
    d=ImageDraw.Draw(frame)
    x,y=(56,37) if slam else (17,15)
    rx=(15+i*7) if slam else 4+i
    ry=round(rx*.5)
    a=(225,207,169,116,75,34)[i]
    d.ellipse((x-rx,y-ry,x+rx,y+ry),outline=(106,134,95,a),width=2 if slam else 1)
    for k in range(9):
        theta=k*math.tau/9+i*.11
        px=x+round(rx*math.cos(theta))
        py=y+round(ry*math.sin(theta))-i
        d.line((px-1,py+2,px,py-1,px+2,py),fill=(100,75,56,a))
        d.point((px,py-3),fill=(173,211,121,a))
        if slam and k%2==0:
            d.point((px+2,py-4),fill=(168,230,171,a))
    return frame


def canopy_spores(i):
    frame=canvas(56,74)
    d=ImageDraw.Draw(frame)
    for j in range(12):
        x=8+j*3+round(2*math.sin(j+i*.8))
        y=8+(j*7)%18+5*i
        a=max(15,184-22*i-(j%3)*22)
        d.point((x,y-2),fill=(92,177,169,a//2))
        d.line((x,y-1,x,y),fill=(151,231,194,a))
        if j%4==0:
            d.point((x+1,y),fill=(221,172,235,a))
    return frame


def main():
    spec=json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    sheets=make_body(spec,KIT,gill_light,cell=CELL,ground=GROUND)
    clips={name:{**definition,"framesPerDirection":len(definition["durationMs"])}
           for name,definition in CLIPS.items()}
    clips["attack"].update({"impactOrigins":facing_points(*spec["slamOrigins"],cell=CELL),
                            "impactFx":"slam-shockwave","isHeavy":True})
    clips["cast"].update({"skillId":"sporefall-bloom","releaseIndex":3})
    feet=[facing_points(*pair,cell=CELL) for pair in spec["footfallOrigins"]]
    clips["walk"]["footfallOrigins"]={d:{"0":feet[0][d],"3":feet[1][d]} for d in DIRECTIONS}
    clips["walk"]["footfallFx"]="footfall-dust"
    for action in ("walk","cast"):
        clips[action]["bodyFx"]={"name":"canopy-spores","cueIndices":[0,3] if action=="walk" else [1],
                                 "origins":facing_points(*spec["canopyOrigins"][action],cell=CELL)}
    files=[]
    for action,rows in sheets.items():
        file=f"mycelion-{action}-4dir.png"
        pack(rows).save(KIT/file)
        files.append(file)
    definitions={
        "sporefall-bloom-telegraph":([telegraph(i) for i in range(4)],(96,48),[120,130,120,130]),
        "sporefall-bloom-eruption":([eruption(i) for i in range(5)],(96,80),[60,85,90,95,100]),
        "slam-shockwave":([mud_ring(i,True) for i in range(6)],(56,37),[45,50,60,70,80,85]),
        "footfall-dust":([mud_ring(i,False) for i in range(6)],(17,15),[38,42,48,55,65,75]),
        "canopy-spores":([canopy_spores(i) for i in range(6)],(28,8),[55]*6),
    }
    effects={name:export_effect(name,*args,kit=KIT) for name,args in definitions.items()}
    manifest={
        "id":"mycelion","name":"Mycelion, the Bog Sovereign","isBoss":True,
        "combatRole":"swamp-anchor-heavy-slam","frameSize":{"width":CELL,"height":CELL},
        "rowOrder":DIRECTIONS,"groundAnchor":xy(GROUND),"sheetPattern":"mycelion-{action}-4dir.png",
        "clips":clips,"effects":effects,
        "skills":{"sporefall-bloom":{
            "name":"Sporefall Bloom","clip":"cast","openingPriority":"first-action-before-basic-attacks",
            "repeat":"whenever-cooldown-ready","area":{"widthTiles":3,"heightTiles":3,"tileShapePx":[64,32]},
            "centerPriority":["largest-party-cluster","primary-target"],"lockCenterAtTelegraphStart":True,
            "warningMs":WARNING_MS,"anticipationHoldMs":PRE_ROLL_MS,"clipWindupMs":WINDUP_MS,
            "impactIndex":3,"hits":"every-party-member-in-mark-at-impact","isHeavy":True,
            "telegraphFx":"sporefall-bloom-telegraph","eruptionFx":"sporefall-bloom-eruption",
        }},
        "drops":[
            {"itemId":"ancient-mycelium-bark","name":"Ancient Mycelium Bark","rarity":"uncommon"},
            {"itemId":"sovereign-spore-heart","name":"Sovereign Spore Heart","rarity":"rare"},
            {"itemId":"crown-of-mirewood","name":"Crown of Mirewood","rarity":"epic"},
        ],
    }
    name="mycelion-animation.json"
    (KIT/name).write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    sprites={k:v[0] for k,v in definitions.items()}
    opts={"kit":KIT,"skill_id":"sporefall-bloom","skill_name":"Sporefall Bloom"}
    boss_preview(sheets,sprites,effects,clips,attack_name="Vine-Club Slam",ground=GROUND,**opts)
    effect_preview(sprites,effects,**opts)
    files.extend([name,"mycelion-preview.gif","mycelion-sporefall-bloom-effects-preview.gif",
                  *(e["file"] for e in effects.values())])
    with ZipFile(KIT/"mycelion-kit.zip","w",ZIP_DEFLATED) as z:
        for file in files:
            z.write(KIT/file,f"mycelion/{file}")


if __name__=="__main__":
    main()
