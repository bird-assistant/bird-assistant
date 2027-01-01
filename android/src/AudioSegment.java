package cn.yuji.field;

import android.media.*;
import java.io.*;
import java.nio.*;
import java.util.Arrays;

/** A local decoder with separate sinks for clip export and the transient amplitude preview. */
final class AudioSegment {
    private static final long DECODE_TIMEOUT_MS=20000L;

    private static final class ShortBuffer {
        short[] data=new short[16384];
        int length;
        void append(short sample){
            if(length==data.length)data=Arrays.copyOf(data,Math.min(data.length*2,length+131072));
            data[length++]=sample;
        }
        short[] toArray(){return Arrays.copyOf(data,length);}
    }

    static byte[] exportWav(File source,int startMs,int endMs,int maxBytes)throws Exception{
        if(source==null||!source.isFile())throw new OnlineRecognition.LocalFailure(422,"未找到本机录音文件");
        int span=endMs-startMs;
        if(startMs<0||span<WavSegment.MIN_MS||span>WavSegment.MAX_MS)
            throw new OnlineRecognition.LocalFailure(422,"在线鸟鸣识别需要 1 至 60 秒的选段");
        return decode(source,startMs,endMs,maxBytes,null);
    }

    static CallTrace preview(File source,int startMs,int endMs)throws Exception{
        CallTrace trace=new CallTrace(startMs,endMs);
        decode(source,startMs,endMs,0,trace);
        return trace.complete()?trace:null;
    }
    private static byte[] decode(File source,int startMs,int endMs,int maxBytes,CallTrace trace)throws Exception{
        MediaExtractor extractor=new MediaExtractor();
        MediaCodec codec=null;
        try{
            extractor.setDataSource(source.getAbsolutePath());
            int track=-1;
            MediaFormat format=null;
            String mime=null;
            for(int i=0;i<extractor.getTrackCount();i++){
                MediaFormat f=extractor.getTrackFormat(i);
                String m=f.getString(MediaFormat.KEY_MIME);
                if(m!=null&&m.startsWith("audio/")){track=i;format=f;mime=m;break;}
            }
            if(track<0||format==null)throw new OnlineRecognition.LocalFailure(422,"未找到可解码的音频轨");
            extractor.selectTrack(track);
            int sampleRate=format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels=format.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            int encoding=format.containsKey(MediaFormat.KEY_PCM_ENCODING)
                ?format.getInteger(MediaFormat.KEY_PCM_ENCODING):AudioFormat.ENCODING_PCM_16BIT;
            long startUs=startMs*1000L,endUs=endMs*1000L;
            extractor.seekTo(Math.max(0L,startUs-250_000L),MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            ShortBuffer out=trace==null?new ShortBuffer():null;
            long deadline=System.currentTimeMillis()+DECODE_TIMEOUT_MS;
            if("audio/raw".equals(mime)){
                ByteBuffer raw=ByteBuffer.allocate(65536);
                while(true){
                    if(trace!=null&&Thread.currentThread().isInterrupted())return null;
                    if(System.currentTimeMillis()>deadline)throw new OnlineRecognition.LocalFailure(408,"音频切片超时");
                    long ptsUs=extractor.getSampleTime();
                    if(ptsUs<0||ptsUs>=endUs)break;
                    raw.clear();
                    int read=extractor.readSampleData(raw,0);
                    if(read<0)break;
                    raw.limit(read);
                    collectWindow(raw,read,encoding,channels,sampleRate,ptsUs,startUs,endUs,out,trace);
                    if((out!=null&&out.length>=60*sampleRate)||!extractor.advance())break;
                }
            }else{
                codec=MediaCodec.createDecoderByType(mime);
                codec.configure(format,null,null,0);
                codec.start();
                MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
                boolean inputDone=false,needEos=false,outputDone=false;
                while(!outputDone){
                    if(trace!=null&&Thread.currentThread().isInterrupted())return null;
                    if(System.currentTimeMillis()>deadline)throw new OnlineRecognition.LocalFailure(408,"音频解码超时");
                    if(!inputDone){
                        int inIdx=codec.dequeueInputBuffer(10000);
                        if(inIdx>=0){
                            if(needEos){
                                codec.queueInputBuffer(inIdx,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                inputDone=true;
                            }else{
                                ByteBuffer inBuf=codec.getInputBuffer(inIdx);
                                int read=inBuf==null?-1:extractor.readSampleData(inBuf,0);
                                if(read<0){
                                    codec.queueInputBuffer(inIdx,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                    inputDone=true;
                                }else{
                                    long pts=extractor.getSampleTime();
                                    codec.queueInputBuffer(inIdx,0,read,Math.max(0L,pts),0);
                                    if(pts>endUs+500_000L||!extractor.advance())needEos=true;
                                }
                            }
                        }
                    }
                    int outIdx=codec.dequeueOutputBuffer(info,10000);
                    if(outIdx==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                        MediaFormat of=codec.getOutputFormat();
                        if(of.containsKey(MediaFormat.KEY_SAMPLE_RATE))sampleRate=of.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                        if(of.containsKey(MediaFormat.KEY_CHANNEL_COUNT))channels=of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                        if(of.containsKey(MediaFormat.KEY_PCM_ENCODING))encoding=of.getInteger(MediaFormat.KEY_PCM_ENCODING);
                    }else if(outIdx>=0){
                        try{
                            if(info.size>0){
                                ByteBuffer outBuf=codec.getOutputBuffer(outIdx);
                                if(outBuf!=null){
                                    outBuf.position(info.offset);
                                    outBuf.limit(info.offset+info.size);
                                    if(info.presentationTimeUs>=endUs)outputDone=true;
                                    else collectWindow(outBuf,info.size,encoding,channels,sampleRate,
                                        info.presentationTimeUs,startUs,endUs,out,trace);
                                }
                            }
                        }finally{codec.releaseOutputBuffer(outIdx,false);}
                        if((info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0||(out!=null&&out.length>=60*sampleRate))
                            outputDone=true;
                    }
                }
            }
            if(trace!=null)return null;
            if(sampleRate<=0||channels<=0)throw new OnlineRecognition.LocalFailure(422,"音频参数无效");
            int minAcceptable=(int)(sampleRate*0.92);
            if(out.length<minAcceptable)
                throw new OnlineRecognition.LocalFailure(422,"所选音频片段不足 1 秒或未能解码");
            short[] mono=out.toArray();
            if(mono.length<sampleRate)mono=Arrays.copyOf(mono,sampleRate);
            if(mono.length>60*sampleRate)mono=Arrays.copyOf(mono,60*sampleRate);
            byte[] wav=WavSegment.fitAndEncode(mono,sampleRate,maxBytes);
            if(wav.length>maxBytes||!WavSegment.isCanonical(wav))
                throw new OnlineRecognition.LocalFailure(413,"所选音频片段超出服务端大小限制，请缩短选段");
            return wav;
        }catch(OnlineRecognition.LocalFailure e){throw e;}
        catch(IllegalArgumentException e){throw new OnlineRecognition.LocalFailure(422,"所选音频片段超出范围或无法转换");}
        finally{
            if(codec!=null){
                try{codec.stop();}catch(Exception ignored){}
                try{codec.release();}catch(Exception ignored){}
            }
            try{extractor.release();}catch(Exception ignored){}
        }
    }

    private static void collectWindow(ByteBuffer buf,int bytes,int encoding,int channels,int sampleRate,
            long ptsUs,long startUs,long endUs,ShortBuffer out,CallTrace trace){
        if(channels<=0||sampleRate<=0||bytes<=0)return;
        int bytesPerSample=encoding==AudioFormat.ENCODING_PCM_FLOAT?4:encoding==AudioFormat.ENCODING_PCM_8BIT?1:2;
        if(trace!=null){
            if(encoding!=AudioFormat.ENCODING_PCM_8BIT&&encoding!=AudioFormat.ENCODING_PCM_16BIT&&
                    encoding!=AudioFormat.ENCODING_PCM_FLOAT)throw new IllegalArgumentException();
            trace.collect(buf,bytes,bytesPerSample,channels,sampleRate,ptsUs);
            return;
        }
        int frameBytes=bytesPerSample*channels;
        int frames=bytes/frameBytes;
        if(frames<=0)return;
        long durUs=frames*1_000_000L/sampleRate;
        long bufEndUs=ptsUs+durUs;
        if(bufEndUs<=startUs||ptsUs>=endUs)return;
        int firstFrame=ptsUs<startUs?(int)Math.max(0,Math.min(frames,(startUs-ptsUs)*sampleRate/1_000_000L)):0;
        int lastFrame=bufEndUs>endUs?(int)Math.max(firstFrame,Math.min(frames,(endUs-ptsUs)*sampleRate/1_000_000L)):frames;
        ByteBuffer slice=buf.slice().order(ByteOrder.LITTLE_ENDIAN);
        int maxSamples=60*sampleRate;
        for(int f=firstFrame;f<lastFrame&&out.length<maxSamples;f++){
            int base=f*frameBytes;
            int sum=0;
            for(int c=0;c<channels;c++){
                int pos=base+c*bytesPerSample;
                int sample;
                if(encoding==AudioFormat.ENCODING_PCM_FLOAT){
                    float fv=slice.getFloat(pos);
                    sample=Math.round(Math.max(-1f,Math.min(1f,fv))*32767f);
                }else if(encoding==AudioFormat.ENCODING_PCM_8BIT){
                    sample=((slice.get(pos)&0xff)-128)<<8;
                }else{
                    sample=slice.getShort(pos);
                }
                sum+=sample;
            }
            int avg=sum/channels;
            out.append((short)Math.max(Short.MIN_VALUE,Math.min(Short.MAX_VALUE,avg)));
        }
    }
}
