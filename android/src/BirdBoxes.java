package cn.yuji.field;

import java.util.*;

final class BirdBoxes {
    static final int BIRD=15;
    static final float CONTINUITY=.27f;
    static final class Box {
        final float x,y,w,h,score;
        Box(float l,float t,float r,float b,float score){
            x=l;y=t;w=r-l;h=b-t;this.score=score;
        }
        float overlap(Box other){
            float dx=Math.min(x+w,other.x+other.w)-Math.max(x,other.x);
            float dy=Math.min(y+h,other.y+other.h)-Math.max(y,other.y);
            return dx<=0||dy<=0?0:dx*dy/(w*h+other.w*other.h-dx*dy);
        }
        int[] crop(int width,int height){
            int s=Math.min(Math.min(width,height),Math.max(1,Math.round(1.15f*Math.max(w*width,h*height))));
            int l=Math.max(0,Math.min(width-s,Math.round((x+w/2)*width-s*.5f)));
            int t=Math.max(0,Math.min(height-s,Math.round((y+h/2)*height-s*.5f)));
            return new int[]{l,t,l+s,t+s};
        }
    }
    // Unlike the display timeout, continuity is based on the time between frames.
    static final class Match {
        private Box last;
        private String previous="";
        private long at;
        void clear(){last=null;previous="";}
        boolean update(Box box,String name,long time){
            if(box==null){clear();return false;}
            boolean stable=last!=null&&time>at&&time-at<=3500&&last.overlap(box)>CONTINUITY
              &&!name.isEmpty()&&previous.equals(name);
            previous=name;last=box;at=time;
            return stable;
        }
    }
    static List<Box> filter(float[][] coords,float[] classes,float[] scores,int count,int limit){
        List<Box> boxes=new ArrayList<>();
        for(int i=0;i<Math.min(coords.length,count);i++){
            if(classes[i]!=BIRD||!(scores[i]>=.5f))continue;
            float[] a=coords[i];
            Box box=new Box(Math.max(0,a[1]),Math.max(0,a[0]),Math.min(1,a[3]),Math.min(1,a[2]),scores[i]);
            if(box.w>.02f&&box.h>.02f)boxes.add(box);
        }
        boxes.sort((a,b)->Float.compare(b.score,a.score));
        List<Box> keep=new ArrayList<>();
        outer:for(Box box:boxes){
            for(Box other:keep)if(box.overlap(other)>.45f)continue outer;
            keep.add(box);
            if(keep.size()>=limit)break;
        }
        return keep;
    }
    static boolean inRegion(Box b,float rx,float ry,float rw,float rh){
        if(b==null||Float.isNaN(b.x)||Float.isNaN(b.y))return false;
        float cx=b.x+b.w*.5f,cy=b.y+b.h*.5f;
        return cx>=rx&&cx<=rx+rw&&cy>=ry&&cy<=ry+rh;
    }
    static List<Box> filterRegion(List<Box> boxes,float rx,float ry,float rw,float rh){
        List<Box> keep=new ArrayList<>();
        if(boxes==null)return keep;
        for(Box b:boxes)if(inRegion(b,rx,ry,rw,rh))keep.add(b);
        return keep;
    }
}
