package cn.yuji.field;

import android.media.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import org.json.*;

/** Native mono PCM16 bird sound recorder (48 kHz / 16 kHz) writing canonical WAV for local review or BirdNET. */
final class SoundRecorder extends MediaReview {
    private final Button toggle, retry;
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
        super(owner,event.startsWith("speech:")?"听写 · 最长 30 秒":event.equals("attachment")?"录音附件 · 最长 60 秒":"现场录音 · 鸟鸣采集",
                event.startsWith("speech:")?"上传并转写":event.equals("attachment")?"加入草稿":"保留录音");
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
        retry=button("重新录制",v->{if(!recording)startRecording();});
        retry.setVisibility(android.view.View.GONE);
        body.addView(retry);
        TextView hint=label(speech?"停止后点「上传并转写」才会将这段录音交给云端语音服务。文字可先修改，消息不会自动发送。":
            event.equals("attachment")?"仅加入当前草稿，可试听。确认发送或发布后才上传录音。":
            "录制 1 至 60 秒单声道无损音频，仅保存在本机，可试听选段或手动发往 BirdNET 识别。");
        hint.setTextSize(14);hint.setPadding(dp(8),dp(16),dp(8),dp(8));
        body.addView(hint);
        layout.addView(body,new LinearLayout.LayoutParams(-1,0,1));
        layout.addView(actions);
        startRecording();
    }

    @android.annotation.SuppressLint("MissingPermission")
    private void startRecording(){
        if(closed||recording||recorder!=null)return;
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

    private void stopRecording(){
        recording=false;
        AudioRecord ar=recorder;
        if(ar!=null){try{ar.stop();}catch(Exception ignored){}}
    }

    @Override void pause(){
        if(recording)stopRecording();
    }

    @Override void accept(){
        if(recording||captured==null||capturedLen<sampleRate)return;
        confirm.setEnabled(false);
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
        if(!accepted&&"attachment".equals(eventName))host.draftRecording(null,0);
        if(speech&&!accepted)host.cancelSpeech(eventName.substring(7));
        recording=false;
        AudioRecord ar=recorder;
        if(ar!=null){try{ar.stop();}catch(Exception ignored){}}
        captured=null;capturedLen=0;
    }
}
