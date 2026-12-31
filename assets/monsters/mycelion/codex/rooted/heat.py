power={
 'idle':[.22,.38,.64,.79,.64,.38],
 'walk':[.32,.44,.59,.72,.78,.67,.51,.37],
 'attack':[.42,.66,1.02,1.41,1.95,1.55,1.1,.77,.54,.39],
 'cast':[.46,.9,1.37,1.87,2.48,1.64,.9,.49],
 'death':[.72,1.05,.74,.43,.22,.07,0,0,0,0]}
for name in ['sun','core']:
    node=mats[name].node_tree.nodes.get('Principled BSDF')
    socket=node.inputs['Emission Strength']
    tint=node.inputs['Emission Color']
    for j,h in enumerate(sum(power.values(),[]),1):
        socket.default_value=(1.5 if name=='sun' else 4)*h**1.45
        socket.keyframe_insert(data_path='default_value',frame=j)
        tint.default_value=(.019+.075*h,1,.72+.11*h,1)
        tint.keyframe_insert(data_path='default_value',frame=j)
        node.inputs['Base Color'].default_value=(.01,.055,.049,1)
tree=b.data.node_groups.new('Solar bloom','CompositorNodeTree')
sc.compositing_node_group=tree
tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
layers=tree.nodes.new('CompositorNodeRLayers')
glare=tree.nodes.new('CompositorNodeGlare')
glare.location=(300,0)
glare.inputs['Type'].default_value='Fog Glow'
glare.inputs['Threshold'].default_value=1.25
glare.inputs['Strength'].default_value=.68
glare.inputs['Size'].default_value=.23
end=tree.nodes.new('NodeGroupOutput')
end.location=(590,0)
tree.links.new(layers.outputs['Image'],glare.inputs['Image'])
tree.links.new(glare.outputs['Image'],end.inputs[0])
sc.render.engine='CYCLES'
sc.cycles.samples=24
sc.cycles.use_denoising=True

gills=mats['lamella'].node_tree.nodes.get('Principled BSDF')
gills.inputs['Emission Color'].default_value=(.04,1,.73,1)
for j,h in enumerate([0,.34,.94,1.9,4.6,2.4,.5,0],25):
    socket=gills.inputs['Emission Strength']
    socket.default_value=h
    socket.keyframe_insert(data_path='default_value',frame=j)
