package cn.yuji.field;

import android.graphics.Bitmap;
import android.media.*;
import java.io.*;
import java.nio.ByteBuffer;

/**
 * Low-bandwidth fallback for legacy cameras that cannot feed a second recording surface.
 * Only the camera texture is sampled. Never copy the window, reticle, or microphone.
 * All codec, muxer and reusable buffer access is serialized on the camera I/O thread.
 */
final class PreviewMovie {
    private MediaCodec codec;
    private MediaMuxer muxer;
    private final MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
    private int track=-1;
    private long last=-1;
    private int samples;
    private int[] rgb;
    private boolean failed;
    private final File file;
    PreviewMovie(File file){this.file=file;}

    private void open(int w,int h)throws IOException{
        MediaFormat format=MediaFormat.createVideoFormat("video/avc",w,h);
        format.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
        format.setInteger(MediaFormat.KEY_BIT_RATE,1250000);
        format.setInteger(MediaFormat.KEY_FRAME_RATE,12);
        format.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,1);
        codec=MediaCodec.createEncoderByType("video/avc");
        codec.configure(format,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);
        codec.start();
        muxer=new MediaMuxer(file.getAbsolutePath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        rgb=new int[w*h];
    }
    void push(Bitmap bitmap,long timeUs){
        try{
            if(failed)return;
            int w=bitmap.getWidth(),h=bitmap.getHeight();
            if(codec==null)open(w,h);
            drain(false);
            int index=codec.dequeueInputBuffer(20000);
            if(index<0)return;
            Image image=codec.getInputImage(index);
            if(image==null)throw new IOException();
            Image.Plane[] p=image.getPlanes();
            bitmap.getPixels(rgb,0,w,0,0,w,h);
            for(int i=0;i<3;i++){
                Image.Plane plane=p[i];
                PreviewPixels.fill(i,rgb,w,h,plane.getBuffer(),plane.getRowStride(),plane.getPixelStride());
            }
            last=last<0?0:Math.max(last+1,timeUs);
            codec.queueInputBuffer(index,0,w*h*3/2,last,0);
            drain(false);
        }catch(Exception|OutOfMemoryError failure){failed=true;}
        finally{bitmap.recycle();}
    }
    private boolean drain(boolean finalPass)throws IOException{
        for(int attempt=0;attempt<60;attempt++){
            int index=codec.dequeueOutputBuffer(info,finalPass?20000:0);
            if(index==MediaCodec.INFO_TRY_AGAIN_LATER){if(!finalPass)return false;continue;}
            if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                track=muxer.addTrack(codec.getOutputFormat());muxer.start();
            }else if(index>=0){
                try{
                    if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
                        ByteBuffer data=codec.getOutputBuffer(index);
                        if(track<0||data==null)throw new IOException();
                        data.position(info.offset);data.limit(info.offset+info.size);
                        muxer.writeSampleData(track,data,info);samples++;
                    }
                    if((info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0)return true;
                }finally{codec.releaseOutputBuffer(index,false);}
            }
        }
        return false;
    }
    boolean finish(boolean save){
        boolean ok=false;
        try{
            if(save&&!failed&&last>0){
                drain(false);
                int index=codec.dequeueInputBuffer(100000);
                if(index>=0){
                    codec.queueInputBuffer(index,0,0,last+83333,MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                    ok=drain(true)&&samples>1;
                }
            }
        }catch(Exception|OutOfMemoryError ignored){ok=false;}
        finally{
            if(codec!=null)try{codec.release();}catch(RuntimeException ignored){}
            if(muxer!=null){
                if(track>=0)try{muxer.stop();}catch(RuntimeException e){ok=false;}
                try{muxer.release();}catch(RuntimeException e){ok=false;}
            }
        }
        return ok;
    }
}
