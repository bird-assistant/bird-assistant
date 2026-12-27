package cn.yuji.field;

import android.media.*;
import android.net.Uri;
import android.widget.*;
import java.io.*;
import org.json.*;

/** The private file is only retained after the user explicitly keeps a time range. */
final class SoundReview extends MediaReview {
    private final SeekBar start,end;
    private final Button play;
    private final CheckBox loop;
    private final AudioManager manager;
    private final AudioFocusRequest focus;
    private MediaPlayer player;
    private final boolean importing,readonly;
    private boolean ready,playing,seeking;
    private File file;
    private String resultPrefix="local/";
    private String eventName="sound";
    private int duration;
    private final Runnable tick=this::progress;
    private final Runnable timeout=()->fail("录音读取超时，请换一个文件");

    SoundReview(Main owner,Uri uri,String local,int from,int to,boolean readonly){
        this(owner,uri,local,from,to,readonly,"sound");
    }

    SoundReview(Main owner,Uri uri,String local,int from,int to,boolean readonly,String event){
        super(owner,"鸟鸣选段 · 本机试听","保留选段");
        importing=uri!=null;this.readonly=readonly;this.eventName=event;
        if(readonly)confirm.setVisibility(android.view.View.GONE);
        manager=owner.getSystemService(AudioManager.class);
        AudioAttributes attributes=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(attributes).setOnAudioFocusChangeListener(change->{if(change<0)pause();},ui).build();
        ScrollView scroll=new ScrollView(host);
        LinearLayout form=new LinearLayout(host);form.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(form);
        layout.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        form.addView(label("起点"));
        start=slider("起点",()->adjust(true));form.addView(start);
        form.addView(label("终点"));
        end=slider("终点",()->adjust(false));form.addView(end);
        form.addView(status);
        play=button("试听所选片段",v->{if(playing||seeking)pause();else listen();});
        play.setEnabled(false);form.addView(play);
        loop=new CheckBox(owner);loop.setText("循环试听");loop.setMinHeight(dp(48));form.addView(loop);
        TextView hint=label("确认后在本机保留录音副本和所选范围，不会自动上传。如需在线鸟鸣识别（1–60 秒），可在「图声对照」中手动发起。");
        if(readonly)hint.setText("本机试听 · 原记录保持不变");
        hint.setTextSize(14);form.addView(hint);
        layout.addView(actions);
        ui.postDelayed(timeout,30000);
        host.worker.execute(()->{
            try{
                String path=importing?Clips.copy(host,uri,false).getString("src"):local;
                final File chosen;
                if(path!=null&&path.startsWith("encounter/")&&path.substring(10).matches(EncounterStore.AUDIO_SOURCE)){
                    resultPrefix="encounter/";
                    chosen=new File(new File(host.getFilesDir(),"encounters/sources"),path.substring(10));
                }else if(path!=null&&path.startsWith("local/")&&path.substring(6).matches(Clips.NAME)&&
                   !path.endsWith(".mp4")&&!path.endsWith(".mov")){
                    resultPrefix="local/";
                    chosen=new File(host.getFilesDir(),path.substring(6));
                }else{
                    throw new IOException();
                }
                if(!chosen.isFile())throw new IOException();
                host.runOnUiThread(()->{
                    if(closed){if(importing)chosen.delete();return;}
                    file=chosen;
                    prepare(attributes,from,to);
                });
            }catch(Exception|OutOfMemoryError e){
                ui.post(()->fail("录音无法读取，请检查权限与格式，选择 48 MB 以内、最长 5 分钟的录音"));
            }
        });
    }
    private void prepare(AudioAttributes attributes,int from,int to){
        try{
            player=new MediaPlayer();
            player.setAudioAttributes(attributes);
            player.setDataSource(file.getAbsolutePath());
            player.setOnErrorListener((mp,a,b)->{fail("无法解码录音，请换一个文件");return true;});
            player.setOnPreparedListener(mp->{
                if(closed)return;
                ui.removeCallbacks(timeout);
                duration=mp.getDuration();
                if(duration<ClipSelection.MIN_AUDIO_MS){fail("录音为空或太短");return;}
                if(!importing&&!ClipSelection.interval(from,to,duration)){fail("原选段已超出录音范围");return;}
                ready=true;
                start.setMax(duration-ClipSelection.MIN_AUDIO_MS);end.setMax(duration);
                int clampedStart=Math.max(0,Math.min(from,duration-ClipSelection.MIN_AUDIO_MS));
                int clampedEnd=to>0?Math.min(duration,Math.max(to,clampedStart+ClipSelection.MIN_AUDIO_MS)):duration;
                start.setProgress(clampedStart);end.setProgress(clampedEnd);
                start.setEnabled(!readonly);end.setEnabled(!readonly);play.setEnabled(true);
                adjust(false);
            });
            player.setOnSeekCompleteListener(mp->{
                if(!seeking||closed)return;
                seeking=false;
                try{mp.start();playing=true;progress();}
                catch(IllegalStateException e){fail("无法开始播放");}
            });
            player.setOnCompletionListener(mp->{if(!closed&&playing)complete();});
            player.prepareAsync();
        }catch(Exception e){fail("无法打开录音，请重新选择");}
    }
    private String range(){return clock(start.getProgress())+" — "+clock(end.getProgress());}
    private void adjust(boolean first){
        pause();
        if(first)start.setProgress(Math.min(start.getProgress(),end.getProgress()-ClipSelection.MIN_AUDIO_MS));
        else end.setProgress(Math.max(end.getProgress(),start.getProgress()+ClipSelection.MIN_AUDIO_MS));
        status.setText(range());
        confirm.setEnabled(ClipSelection.interval(start.getProgress(),end.getProgress(),duration));
    }
    private void listen(){
        if(!ready||closed)return;
        if(manager==null||manager.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){
            status.setText("暂时无法播放，请稍后重试");return;
        }
        try{
            play.setText("停止试听");seeking=true;
            player.seekTo(start.getProgress(),MediaPlayer.SEEK_CLOSEST);
        }catch(IllegalStateException e){fail("无法定位到这个时间段");}
    }
    private void progress(){
        if(!playing||closed)return;
        try{
            int now=player.getCurrentPosition(),left=end.getProgress()-now;
            if(left<=0){complete();return;}
            status.setText(clock(now)+" / "+clock(end.getProgress()));
            ui.postDelayed(tick,Math.min(90,left));
        }catch(IllegalStateException e){fail("录音播放中断");}
    }
    private void complete(){
        pause();if(loop.isChecked())listen();
    }
    @Override void pause(){
        ui.removeCallbacks(tick);
        seeking=false;
        if(playing){
            try{player.pause();}catch(IllegalStateException ignored){}
        }
        playing=false;if(manager!=null)manager.abandonAudioFocusRequest(focus);
        if(ready){play.setText("试听所选片段");status.setText(range());}
    }
    @Override void accept(){
        if(readonly||!ready||!ClipSelection.interval(start.getProgress(),end.getProgress(),duration))return;
        try{
            JSONObject result=new JSONObject().put("src",resultPrefix+file.getName())
              .put("startMs",start.getProgress()).put("endMs",end.getProgress()).put("durationMs",duration)
              .put("imported",importing);
            accepted=true;dismiss();host.event(eventName,result);
        }catch(JSONException e){fail("选段未能保存");}
    }
    @Override void release(){
        pause();
        if(player!=null){player.release();player=null;}
        if(importing&&!accepted&&file!=null)file.delete();
    }
}
