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


