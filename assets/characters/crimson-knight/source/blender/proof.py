"""Orthographic toon proofs from Blender's evaluated meshes. Requires moderngl, numpy, Pillow."""
import numpy as np, moderngl as gl,json,tempfile,sys
from pathlib import Path
from PIL import Image,ImageFilter,ImageDraw,ImageFont
from math import *
cache=Path(tempfile.gettempdir())/'crimson_knight_geo'
out=Path(__file__).resolve().parent
clips,pal=json.loads((cache/'meta.json').read_text())
tri=np.load(cache/'tri.npy')
frames=[np.load(cache/(c+'.npy')) for c in clips]
colors=np.array([[int(v[i:i+2],16)/255 for i in (0,2,4)]+[int(k in ('core','eye','fire','blood'))] for k,v in pal.items()])[tri[:,3]]
ctx=gl.create_standalone_context()
ctx.enable(gl.DEPTH_TEST)
p=ctx.program(vertex_shader="""#version 330
in vec3 pos;in vec3 normal;in vec4 col;out vec4 color;
void main(){
gl_Position=vec4(pos,1.);
vec3 n=normal.z>0.?-normal:normal;
float l=dot(n,normalize(vec3(-.5,.8,-.45)));
float spec=pow(max(0.,dot(n,normalize(vec3(-.36,.53,-.76)))),14.);
vec3 c=col.rgb*(.50+.57*max(l,0.)) + vec3(.051,.036,.08)*max(0.,1.-l)+vec3(.38,.26,.22)*spec;
c+=vec3(.53,.18,.13)*pow(max(0.,dot(n,normalize(vec3(.85,.55,.04)))),5.);
color=vec4(mix(c,col.rgb,col.a),1.);
}""",fragment_shader="""#version 330
in vec4 color;out vec4 pixel;
void main(){pixel=color;}""")
buf=ctx.buffer(reserve=len(tri)*120)
vao=ctx.vertex_array(p,[(buf,'3f 3f 4f','pos','normal','col')])
N=768
fb=ctx.simple_framebuffer((N,N),components=4)
fb.use()
def render(i,f,yaw,size,span=6.4,center=(0,0,2.35)):
    a=radians(yaw);b=radians(12)
    mat=np.array([[cos(a),sin(a),0],[-sin(a)*sin(b),cos(a)*sin(b),cos(b)],[-sin(a)*cos(b),cos(a)*cos(b),-sin(b)]])
    pts=((frames[i][f-1]-center)@mat.T)[tri[:,:3]]
    n=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
    length=np.linalg.norm(n,axis=1)
    valid=length>1e-7
    data=np.empty((*pts.shape[:2],10),'f')
    data[:,:,:3]=pts*[2/span,2/span,.1]
    data[:,:,3:6]=(n/np.maximum(length[:,None],1e-9))[:,None]
    data[:,:,6:]=colors[:,None]
    buf.write(data[valid].tobytes())
    fb.clear()
    vao.render(vertices=int(valid.sum())*3)
    im=Image.frombytes('RGBA',(N,N),fb.read(components=4)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    im=im.resize((size*2,size*2),Image.Resampling.LANCZOS)
    edge=Image.new('RGBA',im.size,(14,9,23,255))
    edge.putalpha(im.getchannel('A').filter(ImageFilter.MaxFilter(5)))
    pix=np.asarray(im)
    bright=((pix[:,:,1]>195)&(pix[:,:,0]<134))&(pix[:,:,2]>247)
    halo=Image.new('RGBA',im.size,(24,189,255))
    halo.putalpha(Image.fromarray((bright*255).astype('uint8')).filter(ImageFilter.GaussianBlur(size*.021)).point(lambda a:min(200,a*4)))
    return Image.alpha_composite(Image.alpha_composite(edge,im),halo).resize((size,size),Image.Resampling.LANCZOS)
if __name__=='__main__':
    sheet=Image.new('RGB',(1200,1200),'#262535')
    for j,(i,f,a) in enumerate([(0,1,0),(0,1,45),(0,1,135),(1,7,70),(2,1,25),(3,4,0),(4,4,0),(5,4,65),(6,4,45),(7,4,0),(8,10,70),(9,10,15),(10,10,78),(11,22,55),(12,17,0),(8,6,55)]):
        im=render(i,f,a,300,6.4 if i<8 or i==11 else 8.6,(0,-1.6 if i==10 else 0,2.36))
        sheet.paste(im,(j%4*300,j//4*300),im)
    sheet.save(cache/'test.png')
