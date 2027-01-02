package cn.yuji.field;
import java.util.*;

/** One stop (e.g. 2x to 4x) occupies the same finger distance at every zoom level. */
final class LensScale {
    static float step(float from,float dx,float density,float min,float max){
        return Optics.clamp((float)(from*Math.pow(2,dx/(132*density))),min,max);
    }
    static float offset(float from,float to,float density){
        return (float)(132*density*Math.log(to/from)/Math.log(2));
    }
    static List<Float> stops(float min,float max){
        List<Float> result=new ArrayList<>();
        result.add(min);
        for(float v:new float[]{1,2,3.5f,5,10})
            if(v>min&&v<max)result.add(v);
        if(max>min)result.add(max);
        return result;
    }
    static float[] fill(int w,int h,float aspect){
        float sx=(float)h*aspect/w;
        return new float[]{Math.max(1,sx),Math.max(1,1/sx)};
    }
    static float source(float point,float scale){
        return .5f+(point-.5f)/scale;
    }
}
