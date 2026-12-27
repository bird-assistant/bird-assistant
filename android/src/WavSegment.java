package cn.yuji.field;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

/** Pure-Java canonical mono PCM16 WAV builder matching backend android_recognition.py. */
final class WavSegment {
    static final int HEADER_BYTES=44;
    static final int MIN_RATE=8000, MAX_RATE=48000;
    static final int MIN_MS=1000, MAX_MS=60000;
    static final int DEFAULT_MAX_BYTES=6*1024*1024;

    static boolean interval(int startMs,int endMs,int durationMs){
        return startMs>=0&&endMs<=durationMs&&endMs-startMs>=MIN_MS&&endMs-startMs<=MAX_MS;
    }

    static int chooseRate(int sampleCount,int srcRate,int maxBytes){
        if(srcRate<=0||sampleCount<=0||maxBytes<=HEADER_BYTES)throw new IllegalArgumentException("input");
        double seconds=sampleCount/(double)srcRate;
        if(seconds<1.0||seconds>60.0)throw new IllegalArgumentException("duration");
        int maxSamples=(maxBytes-HEADER_BYTES)/2;
        int rate=Math.max(MIN_RATE,Math.min(MAX_RATE,srcRate));
        int budgetRate=(int)Math.floor(maxSamples/seconds);
        if(budgetRate<rate)rate=budgetRate;
        while(rate>=MIN_RATE&&Math.round(sampleCount*(double)rate/srcRate)>maxSamples)rate--;
        if(rate<MIN_RATE)throw new IllegalArgumentException("budget");
        return rate;
    }

    static short[] downmix(short[] interleaved,int count,int channels){
        if(channels<=0)throw new IllegalArgumentException("channels");
        int usable=Math.min(interleaved.length,Math.max(0,count));
        if(channels==1)return Arrays.copyOf(interleaved,usable);
        int frames=usable/channels;
        short[] mono=new short[frames];
        for(int f=0;f<frames;f++){
            int sum=0,base=f*channels;
            for(int c=0;c<channels;c++)sum+=interleaved[base+c];
            int avg=sum/channels;
            mono[f]=(short)Math.max(Short.MIN_VALUE,Math.min(Short.MAX_VALUE,avg));
        }
        return mono;
    }

    static short[] resample(short[] mono,int srcRate,int dstRate){
        if(srcRate<=0||dstRate<=0)throw new IllegalArgumentException("rate");
        if(mono.length==0||srcRate==dstRate)return mono.clone();
        int outLen=Math.max(1,(int)Math.round(mono.length*(double)dstRate/srcRate));
        short[] out=new short[outLen];
        if(dstRate<srcRate){
            double ratio=(double)srcRate/dstRate;
            for(int i=0;i<outLen;i++){
                double a=i*ratio,b=Math.min(mono.length,(i+1)*ratio);
                int start=(int)Math.floor(a),end=(int)Math.ceil(b);
                double sum=0,weight=0;
                for(int j=start;j<end&&j<mono.length;j++){
                    double w=Math.min(b,j+1)-Math.max(a,j);
                    if(w>0){sum+=mono[j]*w;weight+=w;}
                }
                int v=weight>0?(int)Math.round(sum/weight):0;
                out[i]=(short)Math.max(Short.MIN_VALUE,Math.min(Short.MAX_VALUE,v));
            }
        }else{
            double step=(double)srcRate/dstRate;
            for(int i=0;i<outLen;i++){
                double pos=i*step;
                int idx=(int)pos;
                if(idx>=mono.length-1){out[i]=mono[mono.length-1];}
                else{
                    double frac=pos-idx;
                    int v=(int)Math.round(mono[idx]+(mono[idx+1]-mono[idx])*frac);
                    out[i]=(short)Math.max(Short.MIN_VALUE,Math.min(Short.MAX_VALUE,v));
                }
            }
        }
        return out;
    }

    static byte[] encode(short[] mono,int sampleRate){
        if(sampleRate<MIN_RATE||sampleRate>MAX_RATE)throw new IllegalArgumentException("rate");
        int samples=mono.length;
        if(samples<sampleRate||samples>60*sampleRate)throw new IllegalArgumentException("duration");
        int size=samples*2;
        ByteBuffer buf=ByteBuffer.allocate(HEADER_BYTES+size).order(ByteOrder.LITTLE_ENDIAN);
        buf.put((byte)'R').put((byte)'I').put((byte)'F').put((byte)'F');
        buf.putInt(size+36);
        buf.put((byte)'W').put((byte)'A').put((byte)'V').put((byte)'E');
        buf.put((byte)'f').put((byte)'m').put((byte)'t').put((byte)' ');
        buf.putInt(16);
        buf.putShort((short)1);
        buf.putShort((short)1);
        buf.putInt(sampleRate);
        buf.putInt(sampleRate*2);
        buf.putShort((short)2);
        buf.putShort((short)16);
        buf.put((byte)'d').put((byte)'a').put((byte)'t').put((byte)'a');
        buf.putInt(size);
        for(short s:mono)buf.putShort(s);
        return buf.array();
    }

    static byte[] fitAndEncode(short[] mono,int srcRate,int maxBytes){
        int rate=chooseRate(mono.length,srcRate,maxBytes);
        short[] fitted=resample(mono,srcRate,rate);
        int maxSamples=Math.min(60*rate,(maxBytes-HEADER_BYTES)/2);
        if(fitted.length>maxSamples)fitted=Arrays.copyOf(fitted,maxSamples);
        if(fitted.length<rate)fitted=Arrays.copyOf(fitted,rate);
        return encode(fitted,rate);
    }

    static boolean isCanonical(byte[] data){
        if(data==null||data.length<HEADER_BYTES)return false;
        ByteBuffer buf=ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        int size=data.length-HEADER_BYTES;
        if(size%2!=0)return false;
        if(data[0]!='R'||data[1]!='I'||data[2]!='F'||data[3]!='F')return false;
        if(buf.getInt(4)!=size+36)return false;
        if(data[8]!='W'||data[9]!='A'||data[10]!='V'||data[11]!='E'||
           data[12]!='f'||data[13]!='m'||data[14]!='t'||data[15]!=' ')return false;
        if(buf.getInt(16)!=16||buf.getShort(20)!=1||buf.getShort(22)!=1)return false;
        int rate=buf.getInt(24);
        if(rate<MIN_RATE||rate>MAX_RATE)return false;
        if(size<2*rate||size>120*rate)return false;
        if(buf.getInt(28)!=rate*2||buf.getShort(32)!=2||buf.getShort(34)!=16)return false;
        if(data[36]!='d'||data[37]!='a'||data[38]!='t'||data[39]!='a')return false;
        return buf.getInt(40)==size;
    }
}
