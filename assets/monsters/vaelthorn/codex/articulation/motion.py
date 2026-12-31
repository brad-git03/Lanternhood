def pose(act,i,N):
    phase=2*pi*i/N
    wave=sin(phase)
    def cue(values):return values[i]
    breathe=0;lean=8;pitch=-9;turn=bank=drop=side=0
    fall=0;shift=0
    if act=='A-pose':lean=pitch=0
    if act=='idle':
        breathe=(1-cos(phase))*.5
        lean-=3*breathe;pitch+=5*wave;drop=.085*(1-breathe)
    if act=='walk':
        side=-.128*wave;drop=.17+.087*sin(2*phase)
        lean=13;pitch=-11+3*sin(phase*2);turn=12*cos(phase);bank=-3*wave
    if act=='attack':
        lean=cue([8,12,16,21,39,43,40,26,14,8])
        turn=cue([0,-22,-48,-31,25,51,60,34,12,0])
        pitch=cue([-9,0,7,12,26,18,7,-1,-6,-9])
        drop=cue([.08,.2,.36,.49,.46,.58,.54,.38,.21,.08])
        bank=cue([0,-3,-6,-9,10,13,9,5,2,0])
    if act=='cast':
        lean=cue([8,0,-10,-16,54,53,30,8])
        pitch=cue([-9,-21,-29,-34,3,4,-4,-9])
        drop=cue([.08,.24,.12,0,1.53,1.49,.66,.08])
    if act=='death':
        lean=cue([-8,-19,-5,18,32,69,84,78,84,84])
        pitch=cue([-11,-18,3,15,19,3,-6,-5,-6,-6])
        bank=cue([4,-5,-8,-6,5,6,1,3,1,1])
        drop=cue([0,.03,.43,.86,1.42,1.93,2.28,2.19,2.29,2.29])
        fall=cue([0,0,.02,.1,.22,.7,.96,.94,1,1]);shift=1.74*fall
    rotate('Root',move=(side,shift,-drop))
    rotate('Hip')
    rotate('Chest',lean,bank,turn,move=(0,0,.29*fall))
    rotate('Mask',pitch,-bank*.6,-turn*.77,move=(0,-.1*fall,0))
    for s,t in [(1,'.L'),(-1,'.R')]:
        stride=lift=0
        if act=='walk':
            stride=s*19*cos(phase)
            lift=max(0,s*wave)*.426
        bend=math.degrees(math.acos(max(0,min(1,(2.6-drop-lift)/(2.6*cos(rad(stride)))))))
        rotate('Thigh'+t,stride-bend,s*(7*fall-2))
        rotate('Shin'+t,2*bend,-s*fall*28)
        rotate('Boot'+t,-stride-bend+lift*23,0,s*8)
        # Let the shoulder lead, with independent forearm roll and wrist follow-through.
        arm,out,elbow,yaw,wrist,curl=12,21,-42,0,14,14
        roll=13*s
        if act=='A-pose':arm=elbow=curl=wrist=roll=0;out=55
        if act=='idle':
            arm+=4*sin(phase+.4*s)
            out+=4*breathe
            elbow-=9*sin(phase-.8+.4*s)
            wrist+=8*sin(phase-1.4+.3*s)
            curl+=11*sin(phase-1.9+.3*s)
        if act=='walk':
            arm=8-s*33*cos(phase+.35)
            elbow=-39-s*18*cos(phase-.95)
            out=20+4*s*wave
            wrist=11+11*s*sin(phase-.92)
            curl=14+10*s*sin(phase-1.4)
            roll=15*s+9*wave
        if act=='attack':
            if s<0:
                arm=cue([12,31,51,-12,-90,-92,-66,-26,5,12])
                out=cue([21,37,59,58,10,3,5,16,23,21])
                yaw=cue([0,-11,-18,-4,15,21,18,7,-2,0])
                elbow=cue([-42,-54,-69,-81,-32,-21,-54,-67,-52,-42])
                wrist=cue([14,9,18,23,-1,-13,-22,6,24,14])
                curl=cue([14,8,2,-14,-18,-9,28,36,23,14])
                roll=cue([-13,-24,-41,-45,-20,-6,24,15,-7,-13])
            else:
                arm=cue([12,-4,-22,-41,23,33,27,13,8,12])
                elbow=cue([-42,-54,-72,-65,-32,-24,-31,-47,-53,-42])
                out=cue([21,18,14,16,36,46,38,31,25,21])
                wrist=cue([14,10,0,-16,22,28,15,6,8,14])
                curl=cue([14,9,1,-7,5,21,27,19,13,14])
        if act=='cast':
            arm=cue([12,-9,-66,-127,-51,-48,-19,12])
            out=cue([21,42,52,39,10,12,21,21])
            elbow=cue([-42,-72,-65,-43,-23,-27,-59,-42])
            curl=cue([14,1,-9,14,71,71,35,14])
            wrist=cue([14,26,9,-13,21,24,15,14])
            roll=s*cue([13,29,41,23,0,0,8,13])
        if act=='death':
            arm=cue([-48,-59,-57,-36,-22,-58,-78,-72,-78,-78])
            out=cue([0,0,1,4,19,28,34,33,34,34])
            yaw=-s*cue([28,36,38,29,9,0,0,0,0,0])
            elbow=cue([-51,-57,-43,-30,-22,-12,-4,-9,-4,-4])
            wrist=cue([0,-5,-11,7,13,9,0,5,0,0])
            roll=0
        # Turn the palm toward the inner leg. Separate wrist pitch from forearm twist.
        rest=1 if act in ('idle','walk') else 0
        if act=='attack':rest=cue([1,.84,.46,.19,0,0,.13,.5,.88,1])
        if act=='cast':rest=cue([1,.71,.27,.08,0,0,.41,1])
        rotate('Arm'+t,arm,-s*(out+7*rest),yaw,move=(0,0,.11*breathe))
        rotate('Elbow'+t,elbow,0,roll*.35*(1-rest)-s*22*rest)
        rotate('Fist'+t,wrist,s*4,roll)
        if rest:
            hand=rig.pose.bones['Fist'+t]
            def rotation(name):
                basis=rig.data.bones[name].matrix_local.to_quaternion()
                return basis@rig.pose.bones[name].rotation_quaternion@basis.inverted()
            swing=sin(phase-.5)*s if act=='walk' else wave*.21
            target=Q((1,0,0),rad(-lean+9*swing))@Q((0,1,0),rad(-s*8))@Q((0,0,1),rad(-s*(77+6*swing)))
            local=(rotation('Arm'+t)@rotation('Elbow'+t)).inverted()@target
            basis=hand.bone.matrix_local.to_quaternion()
            hand.rotation_quaternion=hand.rotation_quaternion.slerp(basis.inverted()@local@basis,rest)
            hand.keyframe_insert(data_path='rotation_quaternion',frame=frame)
        rotate('Talon'+t,-curl*(1-rest)+rest*(13+4*wave if act in ('idle','walk') else 13))


timings={'idle':[185]*6,'walk':[115,105,105,110]*2,'attack':[100,110,135,80,85,95,115,100,90,100],'cast':[100,115,130,115,115,120,100,100],'death':[95,110,110,125,125,90,130,125,160,0]}

