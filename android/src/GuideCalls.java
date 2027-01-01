package cn.yuji.field;

import android.media.AudioAttributes;
import android.media.MediaPlayer;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Collections;
import org.json.JSONObject;

/** Only packaged catalogue keys cross the bridge. All player access is on the UI thread. */
final class GuideCalls {
    private final Main host;
    private JSONObject catalogue;
    private MediaPlayer player;
    private boolean foreground,playing;
    private int generation, token;

    GuideCalls(Main activity){host=activity;}
    void resume(){foreground=true;}
    void pause(){foreground=false;stop();}
    void stop(){
        generation++;playing=false;
        if(player!=null){
            player.release();
            player=null;
        }
        if(token!=0)host.event("guideAudio",token+"|done");
        token=0;
    }
    private void failed(){
        host.event("guideAudio",token+"|fail");
        token=0;
        stop();
    }
    private synchronized String recording(String key,int index) throws Exception {
        if(catalogue==null){
            try(InputStream in=host.getAssets().open("calls.json")){
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                byte[] buf=new byte[8192];
                for(int n;(n=in.read(buf))!=-1;)bytes.write(buf,0,n);
                catalogue=new JSONObject(bytes.toString("UTF-8"));
            }
        }
        String url=catalogue.getJSONArray(key).getJSONObject(index).getString("u");
        if(!url.startsWith("https://"))throw new IllegalArgumentException();
        return url;
    }
    void play(String key,int index,int request){
        stop();token=request;
        if(!foreground||key==null||!key.matches("avibase-[0-9A-F]{8}")||index<0){failed();return;}
        final int current=generation;
        host.worker.execute(()->{
            try{
                String url=recording(key,index);
                host.runOnUiThread(()->{if(current==generation)start(url,current);});
            }catch(Exception e){host.runOnUiThread(()->{if(current==generation)failed();});}
        });
    }
    private void start(String url,int current){
        try{
            player=new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            player.setOnPreparedListener(p->{
                if(current!=generation)return;
                try{p.start();playing=true;host.event("guideAudio",token+"|playing");}
                catch(RuntimeException e){failed();}
            });
            player.setOnCompletionListener(p->{if(current==generation)stop();});
            player.setOnErrorListener((p,a,b)->{if(current==generation)failed();return true;});
            player.setDataSource(host,android.net.Uri.parse(url),Collections.singletonMap("android-allow-cross-domain-redirect","0"));
            player.prepareAsync();
            host.getWindow().getDecorView().postDelayed(()->{
                if(current==generation&&player!=null&&!playing)failed();
            },20000);
        }catch(Exception e){failed();}
    }
}
