package cn.yuji.field;

import android.hardware.camera2.*;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.*;
import android.graphics.Bitmap;
import android.os.*;
import android.util.Size;
import android.view.Surface;
import java.io.*;
import java.util.*;

/** Live photography uses a dedicated recording session. Never request a mic for a video. */
final class FieldRecorder {
    private final Viewfinder a;
    private MediaRecorder recorder;
    private File part;
    private Surface encoder;
    private long started;
    private boolean video,stopRequested;
    private int received;
    private PreviewMovie preview;
    private boolean legacy,encoding;
    private long nextFrame;
    private int width,height;
    private final Runnable capturePreview=new Runnable(){
        @Override public void run(){
            PreviewMovie take=preview;
            if(take==null||!a.foreground||a.session==null)return;
            long now=SystemClock.elapsedRealtime();
            if(now>=started+10000){finish(true,true);return;}
            if(!encoding&&now>=nextFrame){
                nextFrame=now+83;
                try{
                    Bitmap b=a.preview.getBitmap(width,height);
                    if(b!=null){
                        encoding=true;
                        final long time=(now-started)*1000;
                        a.io.post(()->{
                            take.push(b,time);
                            a.main.post(()->{if(preview==take)encoding=false;});
                        });
                    }
                }catch(RuntimeException|OutOfMemoryError error){finish(false,true);return;}
            }
            a.main.postDelayed(this,Math.max(24,nextFrame-SystemClock.elapsedRealtime()));
        }
    };
    private final Runnable timeout=()->{if(active())finish(false,true);};
    private final Runnable tick=new Runnable(){
        @Override public void run(){
            if(!active()||started==0)return;
            long ms=SystemClock.elapsedRealtime()-started;
            int limit=video?10:60;
            if(ms>=limit*1000){finish(true,true);return;}
            if(!stopRequested)a.field.recording((video?"录像":"录音")+"   "+String.format(Locale.US,"00:%02d",ms/1000)+"  /  "+limit+" 秒"+(video?" · 松手结束":" · 点快门结束"));
            a.main.postDelayed(this,200);
        }
    };
    FieldRecorder(Viewfinder host){a=host;}
    boolean active(){return recorder!=null||preview!=null;}
    boolean filming(){return active()&&video;}
    void start(boolean movie){
        if(active()||a.shooting||a.session==null||!a.foreground||a.broken)return;
        a.disableLive();
        a.field.fold();
        video=movie;stopRequested=false;received=0;
        a.shooting=true;
        a.main.removeCallbacks(a.captureNow);
        a.main.removeCallbacks(a.resetFocus);
        a.field.recording(movie?"准备录像 · 松手结束":"正在打开麦克风");
        try{
            part=a.tray.start(movie?"mp4":"m4a");
            if(movie&&(a.modestCamera||legacy)){
                int w=a.preview.getWidth(),h=a.preview.getHeight(),longest=Math.max(w,h);
                if(w<=0||h<=0)throw new IOException();
                width=PreviewPixels.size(w,longest);height=PreviewPixels.size(h,longest);
                preview=new PreviewMovie(part);encoding=false;nextFrame=0;
                started=SystemClock.elapsedRealtime();tick.run();capturePreview.run();return;
            }
            recorder=new MediaRecorder();
            final MediaRecorder r=recorder;
            if(movie)r.setVideoSource(MediaRecorder.VideoSource.SURFACE);
            else r.setAudioSource(MediaRecorder.AudioSource.MIC);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            if(movie){
                Size choice=videoSize();
                r.setVideoSize(choice.getWidth(),choice.getHeight());
                r.setVideoFrameRate(a.modestCamera?15:30);
                r.setVideoEncodingBitRate(a.modestCamera?2000000:5000000);
                r.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
                r.setOrientationHint(a.rotation);
            }else{
                r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                r.setAudioChannels(1);r.setAudioSamplingRate(44100);r.setAudioEncodingBitRate(128000);
            }
            r.setOutputFile(part.getPath());
            r.setMaxDuration(movie?10000:60000);
            r.setOnErrorListener((who,what,extra)->{if(who==recorder)finish(false,true);});
            r.setOnInfoListener((who,what,extra)->{
                if(who==recorder&&what==MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED)finish(true,true);
            });
            r.prepare();
            if(!movie){begin();return;}
            encoder=r.getSurface();
            a.session.close();a.session=null;
            a.main.postDelayed(timeout,6000);
            a.device.createCaptureSession(Arrays.asList(a.surface,encoder),new CameraCaptureSession.StateCallback(){
                public void onConfigured(CameraCaptureSession s){
                    if(r!=recorder||!a.foreground){s.close();return;}
                    try{
                        a.session=s;
                        CaptureRequest.Builder b=a.device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
                        b.addTarget(a.surface);b.addTarget(encoder);a.apply(b);
                        s.setRepeatingRequest(b.build(),new CameraCaptureSession.CaptureCallback(){
                            @Override public void onCaptureCompleted(CameraCaptureSession session,CaptureRequest request,TotalCaptureResult frame){
                                if(recorder==r)received++;
                            }
                        },a.main);
                        begin();
                    }catch(Exception e){finish(false,true);}
                }
                public void onConfigureFailed(CameraCaptureSession s){
                    if(r==recorder)finish(false,true);
                }
            },a.main);
        }catch(Exception|OutOfMemoryError e){
            if(!active()){if(part!=null)part.delete();part=null;a.shooting=false;a.field.recording(null);a.field.note("设备无法录制");}
            else finish(false,true);
        }
    }
    private Size videoSize()throws IOException{
        StreamConfigurationMap map=a.info.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size[] choices=map==null?null:map.getOutputSizes(MediaRecorder.class);
        Size result=null;double min=Double.MAX_VALUE;
        if(choices!=null)for(Size s:choices){
            if(s.getWidth()>1920||s.getHeight()>1080)continue;
            double cost=Math.abs(Math.log((double)s.getWidth()*a.stream.getHeight()/s.getHeight()/a.stream.getWidth()))*5+
                Math.abs(Math.log(Viewfinder.area(s)/(a.modestCamera?307200.0:921600.0)));
            if(cost<min){min=cost;result=s;}
        }
        if(result==null)throw new IOException();
        return result;
    }
    private void begin(){
        a.main.removeCallbacks(timeout);
        recorder.start();started=SystemClock.elapsedRealtime();
        tick.run();
        if(stopRequested)releaseFinger();
    }
    void releaseFinger(){
        if(!filming())return;
        stopRequested=true;
        if(preview!=null){finish(true,true);return;}
        if(started>0)endMovie(recorder);
    }
    // MediaRecorder.start() can return before Camera2 delivers a single frame.
    // Bound the grace period, cancel on backgrounding and never publish an empty take.
    private void endMovie(MediaRecorder current){
        if(recorder!=current)return;
        long elapsed=SystemClock.elapsedRealtime()-started;
        if(elapsed<550||received<3&&elapsed<2400){
            a.field.recording("正在保存短片…");
            a.main.postDelayed(()->endMovie(current),90);return;
        }
        finish(true,true);
    }
    void finish(boolean save,boolean resume){
        if(preview!=null){
            final PreviewMovie take=preview;
            final File target=part;
            preview=null;part=null;started=0;
            a.main.removeCallbacks(capturePreview);a.main.removeCallbacks(tick);
            if(resume)a.field.recording("正在保存短片…");
            final int generation=a.generation;
            a.io.post(()->{
                File item=null;
                if(take.finish(save))try{item=a.tray.commit(target,"mp4");}catch(IOException ignored){}
                final File saved=item;
                if(saved==null)target.delete();
                a.main.post(()->{
                    if(generation!=a.generation||!a.foreground||a.isDestroyed())return;
                    a.shooting=false;a.field.recording(null);a.resetFocus.run();
                    if(saved!=null)a.field.receipt(saved);
                    else if(resume)a.field.note("短片未保存，请长按稍久或导入视频");
                });
            });
            return;
        }
        MediaRecorder r=recorder;if(r==null)return;
        recorder=null;
        a.main.removeCallbacks(timeout);a.main.removeCallbacks(tick);
        boolean ok=save&&started>0;
        if(video&&a.session!=null){
            try{a.session.stopRepeating();}catch(Exception ignored){}
            a.session.close();a.session=null;
        }
        if(started>0)try{r.stop();}catch(RuntimeException bad){ok=false;}
        started=0;
        try{r.release();}catch(RuntimeException ignored){}
        if(encoder!=null){encoder.release();encoder=null;}
        File saved=null;
        if(ok)try{saved=a.tray.commit(part,video?"mp4":"m4a");}catch(IOException ignored){}
        if(part!=null&&saved==null)part.delete();part=null;
        a.shooting=false;a.field.recording(null);
        if(video&&saved==null)legacy=true;
        if(resume&&a.foreground&&video)a.restart();
        if(saved!=null)a.field.receipt(saved);
        else if(resume)a.field.note(video?"未能录制，再次长按将用兼容模式":"录音未保存，请检查麦克风和存储空间");
    }
}
