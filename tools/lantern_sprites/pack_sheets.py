"""Pack Blender atlases with binary alpha and a one-pixel exterior outline."""
import json
from PIL import Image, ImageChops, ImageFilter

def outlined(src,cut):
    alpha=src.getchannel('A').point(lambda x: 255 if x>=128 else 0)
    src.putalpha(alpha)
    outline=alpha.filter(ImageFilter.MaxFilter(3))
    if cut is not None:
        # Never dilate the holdout seam into the visible character.
        outline=ImageChops.subtract(outline,cut)
    tile=Image.new('RGBA',src.size,'#140d10')
    tile.putalpha(outline)
    tile.alpha_composite(src)
    return tile,alpha

def gif(path,frames,times):
    # Round cumulative times so half ticks never accumulate drift.
    cycles=2 if sum(times)%10 else 1
    elapsed=0
    delays=[]
    for ms in times*cycles:
        delays.append(10*((elapsed+ms+5)//10-(elapsed+5)//10))
        elapsed+=ms
    frames[0].save(path,save_all=True,append_images=(frames*cycles)[1:],
                   duration=delays,loop=0,optimize=False)



def pack(folder,spec,tmp):
    who=spec['id']
    width,height,x,y=spec['size']
    out=folder/'out'
    out.mkdir(exist_ok=True)
    frames,times=[],[]
    layers={'body':who+'-body-{}-4dir.png','preview':who+'-preview-{}-4dir.png'}
    for wid in spec['weapons']:
        prefix='Weapon_'+wid
        dest='' if wid=='default' else 'weapons/'+wid+'/'
        if who=='crusader':
            layers[prefix+'_Main']=dest+who+'-hand-mace-{}-4dir.png'
            layers[prefix+'_Off']=dest+who+'-hand-shield-{}-4dir.png'
        elif wid=='default' or who=='ninja':
            layers[prefix]=dest+who+'-'+spec['layer']+'-{}-4dir.png'
        else:
            suffix={'reaper':'-main','wizard':'-combined','priest':'-combined'}.get(who,'')
            layers[prefix]=dest+'{}'+suffix+'-4dir.png'
    scale=4 if width==48 else 3
    for action,clip in spec['clips'].items():
        src=tmp/action
        data=json.loads((src/'poses.json').read_text())
        n=clip['framesPerDirection']
        assert len(clip['durationMs'])==n
        assert all(data[k]==v for k,v in clip.items())
        assert data['rowOrder']==['se','sw','nw','ne']
        rows=data.get('frames',data.get('grips',data.get('sockets')))
        assert all(len(rows[d])==n for d in data['rowOrder'])
        masks={}
        for key,pattern in layers.items():
            with Image.open(src/(key+'.png')) as atlas:
                assert atlas.mode=='RGBA' and atlas.size==(n*width,4*height)
                sheet=Image.new('RGBA',atlas.size)
                for row,d in enumerate(data['rowOrder']):
                    for i in range(n):
                        a,b=i*width,row*height
                        raw=atlas.crop((a,b,a+width,b+height))
                        tile,alpha=outlined(raw,masks[row,i] if key.startswith('Weapon_') else None)
                        if key=='body': masks[row,i]=alpha
                        bounds=tile.getbbox()
                        # A weapon behind an actor can be completely masked. Preserve
                        # the empty layer, including the Ninja's released projectile.
                        if not bounds and key.startswith('Weapon_'): continue
                        assert bounds and min(bounds[0],bounds[1],width-bounds[2],height-bounds[3])>=1,(who,action,key,d,i,bounds)
                        sheet.paste(tile,(a,b))
            target=out/pattern.format(action)
            target.parent.mkdir(exist_ok=True,parents=True)
            sheet.save(target)
            if key=='body': base=sheet
            if key=='preview': preview=sheet
            if key=='Weapon_default':
                assert Image.alpha_composite(base,sheet).tobytes()==preview.tobytes(),(who,action,'composite')
        (out/f'{action}-poses.json').write_text(json.dumps(data,indent=2)+'\n')
        for i,ms in enumerate(clip['durationMs']):
            grid=Image.new('RGB',(2*width,2*height),'#292737')
            for row in range(4):
                tile=preview.crop((width*i,height*row,width*(i+1),height*(row+1)))
                grid.paste(tile,(width*(row%2),height*(row//2)),tile)
            frames.append(grid.resize((grid.width*scale,grid.height*scale),Image.Resampling.NEAREST))
            times.append(ms or 900)
    gif(out/f'{who}-full-kit-preview.gif',frames,times)
    print(who,len(spec['clips']),'actions',len(layers)*len(spec['clips']),'sheets')
