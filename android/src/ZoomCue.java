package cn.yuji.field;

/** One entrance per gesture sequence. New samples only extend the hold time. */
final class ZoomCue {
    static final long IN=115,HOLD=620,OUT=205;
    private long start,last;
    private float from;
    private boolean motion;
    boolean active;

    void update(long now,boolean animate){
        if(!active||expired(now)){
            from=0;start=now;
        }else if(now-last>HOLD){
            // Catch a fading value without a flash or a second scale animation.
            from=opacity(now);start=now;
        }
        active=true;motion=animate;last=now;
    }
    boolean expired(long now){return now-last>=HOLD+(motion?OUT:0);}
    boolean animating(long now){return motion&&(now-start<IN||now-last>=HOLD);}
    private float entrance(long now){
        float remaining=1-Math.min(1,(now-start)/(float)IN);
        return 1-remaining*remaining;
    }
    float opacity(long now){
        if(!active||expired(now))return 0;
        if(!motion)return 1;
        if(now-last<=HOLD)return from+(1-from)*entrance(now);
        float t=(now-last-HOLD)/(float)OUT;
        return 1-t*t*(3-2*t);
    }
    float scale(long now){
        return !motion||from>0?1:.90f+.1f*entrance(now);
    }
}
