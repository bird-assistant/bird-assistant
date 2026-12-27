package cn.yuji.field;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Pure-Java verification for canonical mono PCM16 WAV segment encoding and fitting. */
public final class WavSegmentTest {
    private static void check(boolean ok,String message){
        if(!ok)throw new AssertionError(message);
    }

    public static void main(String[] args){
        // 1. Interval bounds matching backend (1s..60s).
        check(WavSegment.interval(0,1000,1000),"exact 1s");
        check(WavSegment.interval(500,60500,90000),"exact 60s");
        check(!WavSegment.interval(0,999,5000),"too short");
        check(!WavSegment.interval(0,60001,90000),"too long");
        check(!WavSegment.interval(-1,2000,5000),"negative start");
        check(!WavSegment.interval(1000,5001,5000),"past end");

        // 2. Canonical 44-byte RIFF/WAVE header matches backend struct.pack exactly.
        short[] tone=new short[16000];
        for(int i=0;i<tone.length;i++)tone[i]=(short)Math.round(Math.sin(2*Math.PI*1000*i/16000.0)*12000);
        byte[] wav=WavSegment.encode(tone,16000);
        check(wav.length==44+32000,"size");
        check(WavSegment.isCanonical(wav),"canonical");
        ByteBuffer hdr=ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
        check(hdr.getInt(4)==32036,"riff size");
        check(hdr.getInt(16)==16&&hdr.getShort(20)==1&&hdr.getShort(22)==1,"pcm mono");
        check(hdr.getInt(24)==16000&&hdr.getInt(28)==32000&&hdr.getShort(32)==2&&hdr.getShort(34)==16,"rate fields");
        check(hdr.getInt(40)==32000,"data chunk size");
        check(hdr.getShort(44)==tone[0]&&hdr.getShort(46)==tone[1],"pcm samples");

        // Corrupted header must fail canonical verification.
        byte[] bad=wav.clone();
        bad[22]=2; // stereo
        check(!WavSegment.isCanonical(bad),"reject stereo");

        // 3. Stereo downmix without short overflow.
        short[] stereo=new short[]{30000,30000,-30000,-30000,1000,-1000};
        short[] mono=WavSegment.downmix(stereo,stereo.length,2);
        check(mono.length==3&&mono[0]==30000&&mono[1]==-30000&&mono[2]==0,"downmix no overflow");

        // 4. Anti-aliased downsampling & upsampling preserve DC & duration.
        short[] dc96k=new short[96000];
        for(int i=0;i<dc96k.length;i++)dc96k[i]=4321;
        short[] down48k=WavSegment.resample(dc96k,96000,48000);
        check(down48k.length==48000&&down48k[0]==4321&&down48k[47999]==4321,"downsample 96k->48k");

        short[] dc4k=new short[4000];
        for(int i=0;i<dc4k.length;i++)dc4k[i]=-1234;
        short[] up8k=WavSegment.resample(dc4k,4000,8000);
        check(up8k.length==8000&&up8k[0]==-1234&&up8k[7999]==-1234,"upsample 4k->8k");

        // 5. Budget-constrained fitting: 60s at 48kHz fits in 6 MiB, and tighter budget lowers rate.
        short[] full60=new short[60*48000];
        byte[] fit6m=WavSegment.fitAndEncode(full60,48000,WavSegment.DEFAULT_MAX_BYTES);
        check(WavSegment.isCanonical(fit6m)&&fit6m.length<=WavSegment.DEFAULT_MAX_BYTES,"60s fits 6 MiB");
        check(ByteBuffer.wrap(fit6m).order(ByteOrder.LITTLE_ENDIAN).getInt(24)==48000,"keeps 48kHz under 6 MiB");

        int tight=2*1024*1024;
        byte[] fit2m=WavSegment.fitAndEncode(full60,48000,tight);
        check(WavSegment.isCanonical(fit2m)&&fit2m.length<=tight,"60s fits tight 2 MiB budget");
        int lowered=ByteBuffer.wrap(fit2m).order(ByteOrder.LITTLE_ENDIAN).getInt(24);
        check(lowered>=8000&&lowered<48000,"lowered sample rate for 2 MiB budget");

        // 6. Rejects out-of-range duration on encode.
        boolean rejected=false;
        try{WavSegment.encode(new short[7999],8000);}catch(IllegalArgumentException e){rejected=true;}
        check(rejected,"reject <1s encode");
        rejected=false;
        try{WavSegment.encode(new short[60*8000+1],8000);}catch(IllegalArgumentException e){rejected=true;}
        check(rejected,"reject >60s encode");

        System.out.println("WavSegment tests passed");
    }
}
