package cn.yuji.field;

import java.util.Arrays;

/** Times used by MediaExtractor and MediaMetadataRetriever are in microseconds. */
final class ClipSelection {
    static final int MAX_VIDEO_MS=60000, MIN_AUDIO_MS=250;
    private final long[] times;
    private int revision;
    private int displayed=-1;
    private boolean closed;
    ClipSelection(long[] samples){
        if(samples.length==0)throw new IllegalArgumentException();
        times=samples.clone();
        Arrays.sort(times); // B frames can be delivered out of presentation order.
    }
    long nearest(int ms){
        long t=ms*1000L;
        int i=Arrays.binarySearch(times,t);
        if(i>=0)return times[i];
        i=-i-1;
        if(i==0||i==times.length)return times[i==0?0:i-1];
        return t-times[i-1]<=times[i]-t?times[i-1]:times[i];
    }
    int request(){return ++revision;}
    boolean current(int id){return !closed&&id==revision;}
    boolean display(int id){
        if(!current(id))return false;
        displayed=id;return true;
    }
    boolean canConfirm(){return current(displayed);}
    void close(){closed=true;}
    static boolean needsTurn(int rotation,int width,int height,int decodedWidth,int decodedHeight){
        return rotation%180!=0&&width!=height&&decodedWidth!=decodedHeight&&
            (decodedWidth>decodedHeight)==(width>height);
    }
    static boolean interval(int start,int end,int duration){
        return start>=0&&end<=duration&&end-start>=MIN_AUDIO_MS;
    }
    static boolean black(int[] pixels){
        for(int p:pixels)if((p&255)>16||((p>>8)&255)>16||((p>>16)&255)>16)return false;
        return true;
    }
}
