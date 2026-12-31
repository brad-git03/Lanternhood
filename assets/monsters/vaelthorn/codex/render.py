import bpy as b
s=b.context.scene
s.frame_set(4)
s.render.engine='CYCLES'
s.cycles.samples=5
s.cycles.use_denoising=True
s.render.resolution_percentage=65
s.render.filepath='//detail.png'
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGBA'
b.ops.render.render(write_still=True)
result=dict(nodes=sum(len(m.node_tree.nodes) for m in b.data.materials if m.node_tree))



