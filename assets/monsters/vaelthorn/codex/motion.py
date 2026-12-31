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
        turn=cue([0,-21,-42,-54,28,54,63,38,14,0])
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
        arm,out,elbow,yaw,wrist,curl=1,17,-20,0,0,9
        if act=='A-pose':arm=elbow=curl=0;out=55
        if act=='idle':out+=2*breathe;elbow+=3*wave;curl+=6*wave
        if act=='walk':
            arm=-s*29*cos(phase);elbow=-19+7*s*wave;out=15+3*s*wave
        if act=='attack':
            if s<0:
                arm=cue([1,26,50,65,-97,-102,-91,-54,-22,1])
                out=cue([17,34,52,59,5,-7,-12,1,12,17])
                yaw=cue([0,-5,-9,-12,10,19,22,11,4,0])
                elbow=cue([-20,-23,-28,-34,-21,-22,-20,-25,-21,-20])
                wrist=cue([0,-8,-15,-22,12,20,11,5,2,0])
                curl=cue([9,1,-9,-16,-20,0,18,25,14,9])
            else:
                arm=cue([1,-18,-42,-69,12,18,16,8,4,1])
                elbow=cue([-20,-42,-47,-35,-8,-8,-15,-21,-25,-20])
                out=cue([17,12,9,11,32,41,39,31,23,17])
        if act=='cast':
            arm=cue([1,-40,-91,-141,-61,-59,-36,1])
            out=cue([17,46,42,37,8,9,15,17])
            elbow=cue([-20,-33,-36,-31,-7,-6,-27,-20])
            curl=cue([9,-2,-9,0,68,68,33,9])
            wrist=cue([0,0,-11,-14,19,19,8,0])
        if act=='death':
            arm=cue([-48,-59,-57,-36,-22,-58,-78,-72,-78,-78])
            out=cue([0,0,1,4,19,28,34,33,34,34])
            yaw=-s*cue([28,36,38,29,9,0,0,0,0,0])
            elbow=cue([-51,-57,-43,-30,-22,-12,-4,-9,-4,-4])
        rotate('Arm'+t,arm,-s*out,yaw,move=(0,0,.11*breathe))
        rotate('Elbow'+t,elbow)
        rotate('Fist'+t,wrist,s*4)
        rotate('Talon'+t,-curl)
timings={'idle':[185]*6,'walk':[115,105,105,110]*2,'attack':[100,110,135,80,85,95,115,100,90,100],'cast':[100,115,130,115,115,120,100,100],'death':[95,110,110,125,125,90,130,125,160,0]}

