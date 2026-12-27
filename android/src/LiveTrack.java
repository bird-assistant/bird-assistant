package cn.yuji.field;

import java.util.List;
import cn.yuji.field.BirdBoxes.Box;

/** Presentation only. The UI thread owns this state, never the photo classifier. */
final class LiveTrack {
    static final long PERIOD=500, MAX_AGE=3000;
    private final BirdBoxes.Match match=new BirdBoxes.Match();
    private long latest=-1;
    int epoch;
    long until;
    Box box;
    boolean fading;
    String name="";

    // Prefer the same individual over the highest detector score when scores swap.
    static Box primary(Box previous,List<Box> detections){
        Box best=detections.isEmpty()?null:detections.get(0);
        if(previous!=null){
            float overlap=BirdBoxes.CONTINUITY;
            for(Box b:detections)if(previous.overlap(b)>overlap){
                overlap=previous.overlap(b);best=b;
            }
        }
        return best;
    }
    private void clear(){
        box=null;name="";fading=false;until=0;match.clear();
    }
    void reset(){epoch++;latest=-1;clear();}
    void expire(long now){if(now>=until)clear();}

    boolean accept(int ticket,long at,long now,Box next,String candidate,List<Box> detections){
        if(epoch!=ticket||at<=latest||at>now)return false;
        latest=at;
        expire(now);
        if(now-at>MAX_AGE){clear();return true;}
        if(next==null){
            // Bridge one missing sample plus scheduling jitter. Never extend the original deadline.
            match.clear();name="";
            if(box==null||fading)clear();
            else {fading=true;until=Math.min(until,now+PERIOD+150);}
            return true;
        }
        for(Box other:detections){
            if(other==next)continue;
            if(next.overlap(other)>BirdBoxes.CONTINUITY||
                (box!=null&&box.overlap(other)>BirdBoxes.CONTINUITY)){
                // Crossing birds cannot be disambiguated by the species alone.
                candidate="";break;
            }
        }
        name=match.update(next,candidate,at)?candidate:"";
        box=next;fading=false;
        until=Math.min(now+1800,at+3300);
        return true;
    }
}
