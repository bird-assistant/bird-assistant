package cn.yuji.field;

import java.nio.*;
import java.util.*;

/** Local waveform math, independent of Android MediaCodec. No recording or network. */
public final class CallTraceProbe {
    private static void check(boolean b){
        if(!b)throw new AssertionError();
    }
    public static void main(String[] args){
        check(Arrays.equals(CallTrace.select(5000,0,0,false),new int[]{0,3000}));
        check(Arrays.equals(CallTrace.select(5000,4999,4999,false),new int[]{2000,5000}));
        check(Arrays.equals(CallTrace.select(520,340,340,false),new int[]{0,520}));
        check(Arrays.equals(CallTrace.select(5000,4950,25,true),new int[]{25,4950}));
        Random rng=new Random(10533);
        for(int i=0;i<50000;i++){
            int d=250+rng.nextInt(299751),a=rng.nextInt(d+1),b=rng.nextInt(d+1);
            int[] range=CallTrace.select(d,a,b,true);
            check(ClipSelection.interval(range[0],range[1],d));
            check(range[0]<=Math.min(a,b)&&range[1]>=Math.max(a,b));
            check(CallTrace.at(0,d,1.02f)==d&&CallTrace.at(0,d,-1f)==0);
        }
        // Offset buffer. Both stereo channels must have the transient. Clipped
        // samples outside the requested [1s, 3s) must not bleed into the drawing.
        CallTrace t=new CallTrace(1000,3000);
        ByteBuffer s=ByteBuffer.allocate(16+4*4*16000).order(ByteOrder.LITTLE_ENDIAN);
        for(int i=0;i<4*16000;i++){
            int v=(i<16000||i>=48000||i==32000)?-32768:0;
            s.putShort(16+4*i,(short)v);s.putShort(18+4*i,(short)v);
        }
        s.position(16);
        t.collect(s,s.remaining(),2,2,16000,0);
        check(s.position()==16&&t.complete());
        for(int i=0;i<640;i++)check(t.height(i,i+1)==(i==320?1f:0f));
        check(t.height(250,330)==1f);
        CallTrace gap=new CallTrace(0,5000);
        gap.collect(ByteBuffer.wrap(new byte[]{(byte)128}),1,1,1,16000,0);
        check(gap.complete()&&gap.height(0,640)==0f);
        gap.collect(ByteBuffer.wrap(new byte[]{(byte)255}),1,1,1,16000,4000000);
        check(gap.height(511,513)==1&&gap.height(0,511)==0f);
        CallTrace fl=new CallTrace(0,250);
        fl.collect(ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN).putFloat(0,.75f).putFloat(4,-.75f),8,4,2,48000,0);
        check(fl.height(0,640)==0f);
        fl.collect(ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putFloat(0,-1f),4,4,1,48000,2000);
        check(fl.height(0,640)==1f);
        try{fl.collect(s,1,3,1,48000,0);throw new AssertionError();}catch(IllegalArgumentException expected){}
        System.out.println("50,000 range checks, channel downmix, gaps, PCM8/16/float and clip boundaries passed");
    }
}
