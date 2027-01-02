package cn.yuji.field;

import java.util.*;
import cn.yuji.field.BirdBoxes.Box;

/** Presentation only. The UI thread owns this state, never the photo classifier. */
final class LiveTrack {
    static final long PERIOD=500, MAX_AGE=3000;
    // Scores are quantized in 1/256 units. Only the same target can accumulate votes.
    private String proposal="";
    private int votes,strong;
    private long lastVote,acquired;
    boolean needsPhoto(long now){return box!=null&&name.isEmpty()&&now-acquired>=2000;}
    private float projectedScale=1;
    private void forget(){
        name=proposal="";votes=strong=0;lastVote=0;
    }
    private void vote(String label,int score,int margin,long at){
        if(at-lastVote>1500)forget();
        if(label.isEmpty()||score<36||margin<10)return;
        if(!proposal.equals(label)){
            forget();proposal=label;
        }
        lastVote=at;votes++;
        if(score>=64)strong++;
        if(strong>=2||votes>=3)name=label;
    }
    boolean tentative(){return strong<2;}
    private static Box smooth(Box a,Box b){
        if(a==b||a.overlap(b)<.5f)return b;
        float p=a.overlap(b)>.75f?.42f:.72f;
        float x=a.x+(b.x-a.x)*p,y=a.y+(b.y-a.y)*p;
        return new Box(x,y,x+a.w+(b.w-a.w)*p,y+a.h+(b.h-a.h)*p,b.score);
    }
    // Carry only a small centred zoom across the capture-request delay.
    void zoom(float delta,long now){
        expire(now);
        epoch++;others=ambiguous=Collections.emptyList();
        projectedScale*=delta;
        if(box==null||!(projectedScale>=.73f&&projectedScale<=1.37f)){clear();return;}
        float x=.5f+(box.x-.5f)*delta,y=.5f+(box.y-.5f)*delta;
        float r=Math.min(1,x+box.w*delta),b=Math.min(1,y+box.h*delta);
        x=Math.max(0,x);y=Math.max(0,y);
        if(r-x<.02f||b-y<.02f){clear();return;}
        box=new Box(x,y,r,b,box.score);
    }
    private long latest=-1;
    private List<Box> ambiguous=Collections.emptyList();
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
        box=null;others=ambiguous=Collections.emptyList();fading=false;until=0;projectedScale=1;forget();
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
        ambiguous=Collections.emptyList();box=chosen;acquired=latest;others=nextOthers;fading=false;projectedScale=1;forget();
        return true;
    }

    private static boolean seen(Box hit,List<Box> previous){
        for(Box b:previous)if(b.overlap(hit)>.45f)return true;
        return false;
    }
    boolean accept(int ticket,long at,long now,Box next,String candidate,int score,int margin,
                   List<Box> detections,boolean changed){
        if(epoch!=ticket||at<=latest||at>now)return false;
        latest=at;
        expire(now);
        if(now-at>MAX_AGE){clear();return true;}
        if(changed)clear();
        if(next==null){
            // Deadlines are tied to the last actual sighting, never refreshed by misses.
            others=ambiguous=Collections.emptyList();
            if(box!=null){
                fading=true;
                if(at-lastVote>1500)forget();
            }
            return true;
        }
        boolean same=box!=null&&box.overlap(next)>BirdBoxes.CONTINUITY;
        boolean crossing=false;
        // A second box that crosses the primary may be a partial detection.
        // Require another sighting before assigning it a separate number.
        ArrayList<Box> secondary=new ArrayList<>(),uncertain=new ArrayList<>();
        for(Box other:detections){
            if(other==next)continue;
            boolean overlaps=next.overlap(other)>BirdBoxes.CONTINUITY;
            if(overlaps||box!=null&&box.overlap(other)>BirdBoxes.CONTINUITY)crossing=true;
            if(overlaps){
                uncertain.add(other);
                if(!same||!seen(other,ambiguous)&&!seen(other,others))continue;
            }
            if(secondary.size()<2)secondary.add(other);
        }
        ambiguous=uncertain;
        if(!same)acquired=at;
        if(!same||crossing)forget();
        if(!crossing)vote(candidate,score,margin,at);
        box=same&&!crossing?smooth(box,next):next;
        projectedScale=1;others=secondary;fading=false;
        until=Math.min(now+1800,at+3300);
        return true;
    }
}
