package cn.yuji.field;

import java.util.*;
import cn.yuji.field.BirdBoxes.Box;

/** Presentation only. The UI thread owns this state, never the photo classifier. */
final class LiveTrack {
    static final long PERIOD=500, MAX_AGE=3000;
    private final BirdBoxes.Match match=new BirdBoxes.Match();
    private long latest=-1;
    int epoch;
    long until;
    Box box;
    List<Box> others=Collections.emptyList();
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
        box=null;others=Collections.emptyList();name="";fading=false;until=0;match.clear();
    }
    void reset(){epoch++;latest=-1;clear();}
    void expire(long now){if(now>=until)clear();}

    boolean focusAt(float nx,float ny){
        if(others.isEmpty()||Float.isNaN(nx)||Float.isNaN(ny))return false;
        Box chosen=null;
        float bestDist=Float.MAX_VALUE;
        for(Box b:others){
            if(nx>=b.x-.04f&&nx<=b.x+b.w+.04f&&ny>=b.y-.04f&&ny<=b.y+b.h+.04f){
                float dx=nx-(b.x+b.w*.5f),dy=ny-(b.y+b.h*.5f),d=dx*dx+dy*dy;
                if(d<bestDist){bestDist=d;chosen=b;}
            }
        }
        if(chosen==null)return false;
        ArrayList<Box> nextOthers=new ArrayList<>();
        if(box!=null)nextOthers.add(box);
        for(Box b:others)if(b!=chosen&&nextOthers.size()<2)nextOthers.add(b);
        epoch++; // Invalidate in-flight inference for the bird we just left.
        box=chosen;others=nextOthers;fading=false;name="";match.clear();
        return true;
    }

    boolean accept(int ticket,long at,long now,Box next,String candidate,List<Box> detections){
        if(epoch!=ticket||at<=latest||at>now)return false;
        latest=at;
        expire(now);
        if(now-at>MAX_AGE){clear();return true;}
        if(next==null){
            // Bridge one missing sample plus scheduling jitter. Never extend the original deadline.
            match.clear();name="";others=Collections.emptyList();
            if(box==null||fading)clear();
            else {fading=true;until=Math.min(until,now+PERIOD+150);}
            return true;
        }
        ArrayList<Box> secondary=new ArrayList<>();
        for(Box other:detections){
            if(other==next)continue;
            if(secondary.size()<2)secondary.add(other);
            if(next.overlap(other)>BirdBoxes.CONTINUITY||
                (box!=null&&box.overlap(other)>BirdBoxes.CONTINUITY)){
                // Crossing birds cannot be disambiguated by the species alone.
                candidate="";
            }
        }
        name=match.update(next,candidate,at)?candidate:"";
        box=next;others=secondary;fading=false;
        until=Math.min(now+1800,at+3300);
        return true;
    }
}
