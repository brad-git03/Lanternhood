# Generated coordinates stay attached to the unposed mesh.
for key,mat in mats.items():
    if key in ('core','sun'):continue
    metal=key in ('edge','bronze')
    mat.use_nodes=True
    tree=mat.node_tree
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=.42 if metal else .81
    bs.inputs['Metallic'].default_value=.54 if metal else .03
    def add(kind,x,y):
        nd=tree.nodes.new('ShaderNode'+kind);nd.location=(x,y)
        return nd
    link=tree.links.new
    tc=add('TexCoord',-1320,0)
    scale=add('VectorMath',-1110,50);scale.operation='MULTIPLY'
    scale.inputs[1].default_value=(9,6,1.9) if key in ('peat','root','bark') else (5,2,7)
    link(tc.outputs['Generated'],scale.inputs[0])
    grain=add('TexNoise',-900,240)
    grain.inputs['Scale'].default_value=8 if metal else 3.7
    grain.inputs['Detail'].default_value=4
    grain.inputs['Roughness'].default_value=.63
    link(scale.outputs[0],grain.inputs['Vector'])
    cells=add('TexVoronoi',-900,-180)
    cells.feature='DISTANCE_TO_EDGE'
    cells.inputs['Scale'].default_value=1.72
    link(scale.outputs[0],cells.inputs['Vector'])
    vein=add('Math',-675,-190);vein.operation='LESS_THAN'
    vein.inputs[1].default_value=.006 if metal else .014
    link(cells.outputs['Distance'],vein.inputs[0])
    mix=add('Math',-495,15);mix.operation='MULTIPLY_ADD'
    mix.inputs[1].default_value=-.085 if metal else -.19
    link(vein.outputs[0],mix.inputs[0]);link(grain.outputs['Fac'],mix.inputs[2])
    ramp=add('ValToRGB',-295,285)
    base=mat.diffuse_color[:3]
    ramp.color_ramp.elements[0].position=.23
    ramp.color_ramp.elements[0].color=[v*.28 for v in base]+[1]
    ramp.color_ramp.elements[1].position=.77
    ramp.color_ramp.elements[1].color=[v*1.62+.025 for v in base]+[1]
    ramp.color_ramp.elements.new(.51).color=[*base,1]
    link(mix.outputs[0],ramp.inputs[0]);link(ramp.outputs[0],bs.inputs['Base Color'])
    bump=add('Bump',-250,-115)
    bump.inputs['Strength'].default_value=.19 if metal else .38
    bump.inputs['Distance'].default_value=.046
    link(mix.outputs[0],bump.inputs['Height']);link(bump.outputs[0],bs.inputs['Normal'])
