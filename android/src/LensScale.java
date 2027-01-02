package cn.yuji.field;
import java.util.*;

/** Ruler positions are logarithmic. One octave always travels the same distance. */
final class LensScale {
    static final float OCTAVE=144;
    static float step(float from,float dx,float density,float min,float max){
        return Optics.clamp((float)(from*Math.pow(2,dx/(OCTAVE*density))),min,max);
    }
    static float offset(float from,float to,float density){
        return (float)(OCTAVE*density*Math.log(to/from)/Math.log(2));
    }
    static float tenth(float zoom,float min,float max){
        if(zoom<=min||zoom>=max)return Optics.clamp(zoom,min,max);
        return Optics.clamp(Math.round(zoom*10)/10f,min,max);
    }
    static float nudge(float zoom,int direction,float min,float max){
        // Step to a legal tenth even when the lens has a fractional endpoint.
        int tick=direction>0?(int)Math.floor(zoom*10+.0001f)+1:(int)Math.ceil(zoom*10-.0001f)-1;
        return Optics.clamp(tick/10f,min,max);
    }
    static String label(float z){
        int tenths=Math.round(z*10);
        return (tenths%10==0?Integer.toString(tenths/10):tenths/10+"."+tenths%10)+"×";
    }
    static List<Float> stops(float min,float max){
        List<Float> result=new ArrayList<>();
        result.add(min);
        for(float v:new float[]{1,2,3.5f,5,10,20,50}){
            if(v>min&&v<max&&!label(min).equals(label(v))&&!label(max).equals(label(v)))
                result.add(v);
        }
        if(max>min)result.add(max);
        return result;
    }
    static int closest(List<Float> stops,float z){
        int i=0;
        while(i<stops.size()-1&&z*z>stops.get(i)*stops.get(i+1))i++;
        return i;
    }
    // Ring only a displayed preset. The nearest stop still guides scrolling between presets.
    static int active(List<Float> stops,float zoom){
        int nearest=closest(stops,zoom);
        return Math.round(zoom*10)==Math.round(stops.get(nearest)*10)?nearest:-1;
    }
    static int adjacent(List<Float> stops,float zoom,boolean higher){
        int n=closest(stops,zoom);
        int current=Math.round(zoom*10),preset=Math.round(stops.get(n)*10);
        if(higher&&preset<=current)n++;
        if(!higher&&preset>=current)n--;
        return n>=0&&n<stops.size()?n:-1;
    }
    // Fit complete, square touch targets. A long row scrolls in the remaining space.
    static int presetSize(int available,int count,int minimum,int preferred){
        int slots=Math.max(1,Math.min(count,available/minimum));
        return Math.max(minimum,Math.min(preferred,available/slots));
    }
    static int scrollTarget(int childCenter,int viewport,int content){
        return Math.max(0,Math.min(content-viewport,childCenter-viewport/2));
    }
    static class Tick {
        final float value;
        final String text;
        Tick(float v,boolean major){
            value=v;
            String z=label(v);
            text=major?z.substring(0,z.length()-1):null;
        }
    }
    static List<Tick> ticks(float min,float max){
        // Build once per lens. Tick positions stay fixed while the ruler moves.
        TreeMap<Float,Tick> ticks=new TreeMap<>();
        for(float unit=.1f;unit<=max&&Float.isFinite(unit);unit*=10){
            for(int n=10;n<100;n+=n<20?1:n<50?2:5){
                float v=n*unit/10f;
                if(v<min||v>max)continue;
                ticks.put(v,new Tick(v,n==10||n==15||n==20||n==30||n==50));
            }
        }
        for(float stop:stops(min,max))ticks.put(stop,new Tick(stop,true));
        return new ArrayList<>(ticks.values());
    }
    static float[] fill(int w,int h,float aspect){
        float sx=(float)h*aspect/w;
        return new float[]{Math.max(1,sx),Math.max(1,1/sx)};
    }
    static float source(float point,float scale){
        return .5f+(point-.5f)/scale;
    }
}
