package cn.yuji.field;

import java.util.*;
import cn.yuji.field.BirdBoxes.Box;

/** Geometry for the extra live pass. All returned boxes use the ENTIRE preview's coordinates. */
final class LiveFrame {
    private LiveFrame(){}
    static int[] square(int w,int h,Box previous){
        int s=Math.min(w,h);
        float cx=previous==null?.5f:previous.x+previous.w*.5f;
        float cy=previous==null?.5f:previous.y+previous.h*.5f;
        int l=Math.max(0,Math.min(w-s,Math.round(w*cx-s*.5f)));
        int t=Math.max(0,Math.min(h-s,Math.round(h*cy-s*.5f)));
        return new int[]{l,t,l+s,t+s};
    }
    static Box map(Box b,int[] rect,int w,int h){
        float sx=(rect[2]-rect[0])/(float)w,sy=(rect[3]-rect[1])/(float)h;
        float x=rect[0]/(float)w+b.x*sx,y=rect[1]/(float)h+b.y*sy;
        return new Box(x,y,x+b.w*sx,y+b.h*sy,b.score);
    }
    // A torso inside a whole-bird box can pass ordinary IoU suppression.
    // Keep adjacent or only partially overlapping birds separately selectable.
    static boolean nested(Box a,Box b){
        float w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
        float h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
        return w>0&&h>0&&w*h>=.88f*Math.min(a.w*a.h,b.w*b.h)
            &&Math.min(a.w*a.h,b.w*b.h)>=.24f*Math.max(a.w*a.h,b.w*b.h);
    }
    static List<Box> distinct(List<Box> hits){
        List<Box> keep=new ArrayList<>();
        outer:for(Box b:hits){
            for(int i=0;i<keep.size();i++){
                Box a=keep.get(i);
                if(nested(a,b)){
                    if(b.w*b.h>a.w*a.h&&b.score>=a.score-.22f)keep.set(i,b);
                    continue outer;
                }
                if(a.overlap(b)>.45f)continue outer;
            }
            keep.add(b);
        }
        return keep.size()<=3?keep:new ArrayList<>(keep.subList(0,3));
    }
    // Compare small, unpersisted RGB samples. An abrupt cut must bypass the miss grace period.
    static boolean changed(int[] before,int[] after){
        if(before==null||after==null||before.length!=after.length||after.length==0)return false;
        long diff=0;
        for(int i=0;i<before.length;i++){
            int a=before[i],b=after[i];
            for(int shift=0;shift<=16;shift+=8)diff+=Math.abs((a>>shift&255)-(b>>shift&255));
        }
        return diff>after.length*3*52L;
    }
}
