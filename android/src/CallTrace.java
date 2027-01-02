package cn.yuji.field;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Short-lived envelope of the mono PCM used for sound identification.
 * Each bin occupies the same amount of time, even with timestamp gaps.
 * No path, raw audio, recording permission or output file.
 */
final class CallTrace {
    static final int COLUMNS=640;
    final int from,to;
    private final int[] peaks=new int[COLUMNS];
    private int top;
    private long frames;

    CallTrace(int from,int to){
        if(from<0||to<=from||to-from>300000)throw new IllegalArgumentException();
        this.from=from;this.to=to;
    }
    boolean complete(){
        return frames>0;
    }
    // Accepted PCM encodings correspond to Android's PCM_8BIT, PCM_16BIT and PCM_FLOAT.
    void collect(ByteBuffer source,int size,int bytes,int channels,int rate,long pts){
        if(channels<1||channels>8||rate<1000||rate>384000||
                (bytes!=1&&bytes!=2&&bytes!=4)||size<0||size>source.remaining())
            throw new IllegalArgumentException();
        int step=channels*bytes,n=size/step;
        long begin=from*1000L,len=(to-from)*1000L;
        if(pts>=begin+len||pts<begin-n*1000000L/rate-1)return;
        ByteBuffer buf=source.slice().order(ByteOrder.LITTLE_ENDIAN);
        // Accumulate the largest absolute downmixed sample per bin.
        for(int i=0;i<n;i++){
            long us=pts-begin+i*1000000L/rate;
            if(us>=len)break;
            if(us<0)continue;
            int sum=0;
            for(int c=0;c<channels;c++){
                int j=i*step+c*bytes;
                if(bytes==1)sum+=((buf.get(j)&255)-128)<<8;
                else if(bytes==2)sum+=buf.getShort(j);
                else sum+=Math.round(Math.min(1f,Math.max(-1f,buf.getFloat(j)))*32767);
            }
            int col=(int)(us*COLUMNS/len),peak=Math.abs(sum/channels);
            if(peak>peaks[col])peaks[col]=peak;
            if(peak>top)top=peak;
            frames++;
        }
    }
    // Combine bins on narrow screens so short transients are never skipped.
    float height(int start,int end){
        int peak=0;
        for(int i=Math.max(start,0);i<Math.min(end,COLUMNS);i++)peak=Math.max(peak,peaks[i]);
        return (float)Math.sqrt(peak/(double)Math.max(1024,top));
    }
    static int at(int from,int to,float fraction){
        return from+Math.round((to-from)*Math.max(0f,Math.min(1f,fraction)));
    }
    /** Tap for 3 seconds or drag either way, respecting the clip edges. */
    static int[] select(int duration,int anchor,int last,boolean drag){
        if(duration<ClipSelection.MIN_AUDIO_MS)throw new IllegalArgumentException();
        int span=Math.min(duration,drag?Math.max(ClipSelection.MIN_AUDIO_MS,Math.abs(last-anchor)):3000);
        int left=drag?(last<anchor?anchor-span:anchor):anchor-span/2;
        left=Math.max(0,Math.min(left,duration-span));
        return new int[]{left,left+span};
    }
}
