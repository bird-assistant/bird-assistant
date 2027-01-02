package cn.yuji.field;

import android.media.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import org.json.*;

/** Native mono PCM16 bird sound recorder (48 kHz / 16 kHz) writing canonical WAV for local review or BirdNET. */
final class SoundRecorder extends MediaReview {
    private final Button toggle, retry, listen;
    private final ProgressBar meter;
    private final String eventName;
    private final boolean speech;
    private volatile boolean recording;
    private AudioRecord recorder;
    private int sampleRate=48000;
    private short[] captured;
    private int capturedLen;
    private Thread thread;

    SoundRecorder(Main owner){this(owner,"sound");}

    SoundRecorder(Main owner,String event){
        super(owner,event.equals("insert")?"手帐旁白 · 最长 60 秒":event.startsWith("speech:")?"听写 · 最长 30 秒":event.equals("attachment")?"录音附件 · 最长 60 秒":"现场录音 · 鸟鸣采集",
                event.equals("insert")?"加入这一页":event.startsWith("speech:")?"上传并转写":event.equals("attachment")?"加入草稿":"保留录音");
        speech=event.startsWith("speech:");
        this.eventName=event;
        LinearLayout body=new LinearLayout(host);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setGravity(android.view.Gravity.CENTER);
        body.setPadding(dp(8),dp(16),dp(8),dp(16));
        status.setText(speech?"准备听写…":"0:00.000 / 1:00.000 · 准备录音");
        body.addView(status);
        meter=new ProgressBar(host,null,android.R.attr.progressBarStyleHorizontal);
        meter.setMax(100);meter.setProgress(0);
        LinearLayout.LayoutParams mp=new LinearLayout.LayoutParams(-1,dp(20));
        mp.setMargins(dp(12),dp(18),dp(12),dp(18));
        body.addView(meter,mp);
        toggle=button("停止录音",v->{if(recording)stopRecording();else startRecording();});
        body.addView(toggle);
        listen=button("试听录音",v->preview());
        listen.setVisibility(android.view.View.GONE);
        body.addView(listen);
        retry=button("重新录制",v->{if(!recording)startRecording();});
        retry.setVisibility(android.view.View.GONE);
        body.addView(retry);
        TextView hint=label(event.equals("insert")?"录制 1 至 60 秒，试听满意再加入这一页。保存在本机，分享整本时会包含完整录音。":speech?"停止后点「上传并转写」才会将这段录音交给云端语音服务。文字可先修改，消息不会自动发送。":
            event.equals("attachment")?"仅加入当前草稿，可试听。确认发送或发布后才上传录音。":
            "录制 1 至 60 秒单声道无损音频，仅保存在本机，可试听选段或手动发往 BirdNET 识别。");
        hint.setTextSize(14);hint.setPadding(dp(8),dp(16),dp(8),dp(8));
        body.addView(hint);
        ScrollView scroll=new ScrollView(host);
        scroll.addView(body);scroll.setFillViewport(true);
        layout.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        layout.addView(actions);
        startRecording();
    }

    @android.annotation.SuppressLint("MissingPermission")
    private void startRecording(){
        if(closed||recording||recorder!=null)return;
        stopPreview();listen.setVisibility(android.view.View.GONE);
        captured=null;capturedLen=0;
        confirm.setEnabled(false);
        retry.setVisibility(android.view.View.GONE);
        toggle.setVisibility(android.view.View.VISIBLE);
        toggle.setText("停止录音");
        meter.setProgress(0);
        int chosenRate=48000;
        int minBuf=AudioRecord.getMinBufferSize(chosenRate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        if(minBuf<=0){
            chosenRate=16000;
            minBuf=AudioRecord.getMinBufferSize(chosenRate,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        }
        if(minBuf<=0){fail("此设备暂不支持本机录音");return;}
        sampleRate=chosenRate;
        int bufSize=Math.max(minBuf*2,chosenRate/5*2);
        AudioRecord ar;
        try{
            ar=new AudioRecord(MediaRecorder.AudioSource.MIC,sampleRate,
                AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,bufSize);
            if(ar.getState()!=AudioRecord.STATE_INITIALIZED){ar.release();fail("无法打开麦克风，请检查权限");return;}
            ar.startRecording();
        }catch(Exception|OutOfMemoryError e){
            fail("无法启动麦克风录音，请检查权限");return;
        }
        recorder=ar;
        recording=true;
        final int rate=sampleRate;
        final int maxSamples=rate*(speech?30:60);
        thread=new Thread(()->{
            short[] pcm=new short[Math.min(rate*10,maxSamples)];
            int len=0;
            short[] chunk=new short[Math.max(1024,rate/20)];
            long lastUi=0;
            try{
                while(recording&&!closed&&len<maxSamples){
                    int want=Math.min(chunk.length,maxSamples-len);
                    int n=ar.read(chunk,0,want);
                    if(n<0)break;
                    if(n==0)continue;
                    if(len+n>pcm.length){
                        int next=Math.min(maxSamples,Math.max(pcm.length*2,len+n));
                        pcm=Arrays.copyOf(pcm,next);
                    }
                    System.arraycopy(chunk,0,pcm,len,n);
                    len+=n;
                    long now=android.os.SystemClock.elapsedRealtime();
                    if(now-lastUi>=80){
                        lastUi=now;
                        double sum=0;
                        for(int i=0;i<n;i++)sum+=chunk[i]*(double)chunk[i];
                        int level=Math.min(100,(int)Math.round(Math.sqrt(sum/n)/180.0));
                        int ms=(int)(len*1000L/rate);
                        ui.post(()->{
                            if(closed||!recording)return;
                            meter.setProgress(level);
                            status.setText(clock(ms)+(speech?" / 0:30 · 听写中":" / 1:00.000 · 录音中"));
                        });
                    }
                }
            }catch(Exception|OutOfMemoryError ignored){
                len=0;
            }finally{
                recording=false;
                try{ar.stop();}catch(Exception ignored){}
                try{ar.release();}catch(Exception ignored){}
                final short[] result=len>0?Arrays.copyOf(pcm,len):null;
                final int finalLen=len;
                ui.post(()->{
                    recorder=null;
                    if(closed)return;
                    captured=result;capturedLen=finalLen;
                    meter.setProgress(0);
                    int ms=(int)(finalLen*1000L/rate);
                    toggle.setText("重新开始");
                    if(finalLen>=rate){
                        status.setText(clock(ms)+" · 已完成录音");
                        listen.setVisibility(android.view.View.VISIBLE);
                        confirm.setEnabled(true);
                        retry.setVisibility(android.view.View.VISIBLE);
                        toggle.setVisibility(android.view.View.GONE);
                    }else{
                        status.setText("录音不足 1 秒，请重新录制");
                        confirm.setEnabled(false);
                        toggle.setVisibility(android.view.View.VISIBLE);
                        retry.setVisibility(android.view.View.GONE);
                    }
                });
            }
        },"yuji-mic");
        thread.start();
    }

    // Play the in-memory PCM in small blocks. Stop on dismiss, app pause, save or a new take.
    private volatile int previewSession;
    private volatile boolean previewing;
    private void stopPreview(){
        previewSession++;previewing=false;
        if(listen!=null)listen.setText("试听录音");
    }
    private void preview(){
        if(previewing){stopPreview();return;}
        if(closed||captured==null||recording||!confirm.isEnabled())return;
        final int ticket=++previewSession,rate=sampleRate;
        final short[] samples=captured;
        previewing=true;listen.setText("停止试听");
        new Thread(()->{
            AudioTrack speaker=null;
            boolean error=false;
            try{
                int size=AudioTrack.getMinBufferSize(rate,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT);
                if(size<=0)throw new IOException();
                speaker=new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                    .setTransferMode(AudioTrack.MODE_STREAM).setBufferSizeInBytes(Math.max(size,rate/5)).build();
                if(ticket!=previewSession)return;
                speaker.play();
                int written=0;
                while(ticket==previewSession&&written<samples.length){
                    int n=speaker.write(samples,written,Math.min(rate/20,samples.length-written),AudioTrack.WRITE_BLOCKING);
                    if(n<=0)throw new IOException();
                    written+=n;
                }
                long until=android.os.SystemClock.elapsedRealtime()+2000;
                while(ticket==previewSession&&speaker.getPlaybackHeadPosition()<written&&android.os.SystemClock.elapsedRealtime()<until)
                    Thread.sleep(20);
            }catch(Exception|OutOfMemoryError e){error=true;}
            finally{
                if(speaker!=null){
                    try{speaker.pause();speaker.flush();}catch(Exception ignored){}
                    speaker.release();
                }
                final boolean failed=error;
                ui.post(()->{
                    if(closed||ticket!=previewSession)return;
                    stopPreview();
                    if(failed)status.setText("试听失败，录音仍可保存或重录");
                });
            }
        },"yuji-local-preview").start();
    }

    private void stopRecording(){
        recording=false;
        AudioRecord ar=recorder;
        if(ar!=null){try{ar.stop();}catch(Exception ignored){}}
    }

    @Override void pause(){
        stopPreview();
        if(recording)stopRecording();
    }

    @Override void accept(){
        if(recording||captured==null||capturedLen<sampleRate)return;
        confirm.setEnabled(false);
        stopPreview();retry.setEnabled(false);listen.setEnabled(false);
        final short[] samples=captured;
        final int rate=sampleRate;
        if("attachment".equals(eventName)){
            accepted=true;dismiss();
            host.draftRecording(samples,rate);return;
        }
        if(speech){
            accepted=true;dismiss();
            host.transcribe(eventName.substring(7),samples,rate);
            return;
        }
        final int durationMs=Math.min(WavSegment.MAX_MS,(int)(samples.length*1000L/rate));
        host.worker.execute(()->{
            File out=new File(host.getFilesDir(),UUID.randomUUID()+".wav");
            try{
                byte[] wav=WavSegment.encode(samples,rate);
                try(FileOutputStream stream=new FileOutputStream(out)){stream.write(wav);}
                JSONObject result=new JSONObject()
                    .put("src","local/"+out.getName())
                    .put("startMs",0)
                    .put("endMs",durationMs)
                    .put("durationMs",durationMs)
                    .put("imported",true);
                if("insert".equals(eventName)){
                    double seconds=durationMs/1000.0;
                    result.put("type","audio").put("media",new JSONObject().put("version",1)
                        .put("start",0).put("end",seconds).put("duration",seconds).put("loop",false)
                        .put("muted",false).put("format","wav").put("title","手帐旁白"));
                }
                ui.post(()->{
                    if(closed){out.delete();return;}
                    accepted=true;dismiss();host.event(eventName,result);
                });
            }catch(Exception|OutOfMemoryError e){
                out.delete();
                ui.post(()->fail("保存录音失败，请检查存储空间"));
            }
        });
    }

    @Override void release(){
        stopPreview();
        if(!accepted&&"attachment".equals(eventName))host.draftRecording(null,0);
        if(speech&&!accepted)host.cancelSpeech(eventName.substring(7));
        recording=false;
        AudioRecord ar=recorder;
        if(ar!=null){try{ar.stop();}catch(Exception ignored){}}
        captured=null;capturedLen=0;
    }
}
