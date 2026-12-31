    reach=2.74
    high=.865+.08*w if act in ['idle','walk'] else .865
    low=.535
    if act=='attack':
        high=f(.865,.87,.99,1.05,.814,.64,.61,.75,.79,.865)
        low=f(.535,.55,.61,.63,.52,.43,.45,.46,.5,.535)
    if free is not None:high=0
    def shoulderAt(s):return pivot+q@V((s*1.256,0,1.58))
    def limit(pt,s):
        vec=pt-shoulderAt(s)
        return shoulderAt(s)+vec.normalized()*reach if vec.length>reach else pt
    if act not in ['death','A']:
        if act=='cast' and i in [2,3,4,5]:high=.82
        elif act!='attack-guillotine' or i not in [2,3,4,5,6,7]:
            origin.z+=rise
        if act=='attack-guillotine' and i in [4,5,6,7]:high=-.05;low=1.04
        if act=='attack-guillotine' and i in [2,3]:origin.y=-1.22
        for _ in range(16):
            origin=limit(origin+direction*high,-1)-direction*high
            if free is None:origin=limit(origin-direction*low,1)+direction*low
        right=origin+direction*high
        left=limit(free+V((0,0,rise)),1) if free is not None else origin-direction*low
    elif act=='death':
        if i<2:origin.z+=rise;right=origin
        else:right=limit(right,-1)
        left=limit(left+V((0,0,rise*max(0,1-i/5))),1)
    else:right=left=origin

