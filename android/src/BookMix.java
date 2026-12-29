package cn.yuji.field;

import android.media.*;
import android.os.*;
import java.io.File;
import java.util.*;
import org.json.*;

/** Activity-scoped player for private, bounded audio ranges. No URI or network data source. */
final class BookMix {
    private final Main host;
    private final BookHub books;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Map<String,Track> tracks=new HashMap<>();
    private final AudioManager audio;
    private final AudioAttributes attributes=new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private final AudioFocusRequest focus;
    private boolean foreground;

    BookMix(Main activity,BookHub source){
        host=activity;books=source;audio=activity.getSystemService(AudioManager.class);
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(attributes).setOnAudioFocusChangeListener(state->{
                if(state<0)clear();
            },main).build();
    }
    void active(boolean value){foreground=value;if(!value)clear();}
    void clear(){
        for(Track t:new ArrayList<>(tracks.values()))t.finish(false);
    }
    void command(String json){
        String key="";
        try{
            JSONObject args=new JSONObject(json);
            String action=args.getString("action");
            if(action.equals("clear")){clear();return;}
            key=Social.segment(args.getString("key"),"mix[0-9]{1,13}");
            Track old=tracks.get(key);
            if(action.equals("stop")){if(old!=null)old.finish(false);return;}
            if(old!=null||!foreground||!action.equals("play")||tracks.size()>=3)throw new IllegalArgumentException();
            String path=args.getString("src");
            File file;
            if(path.matches("local/"+Clips.NAME))file=new File(host.getFilesDir(),path.substring(6));
            else file=books.resource(path,true);
            if(!file.isFile()||!file.getName().matches(".*\\.(aac|ogg|mp3|m4a|wav)"))throw new IllegalArgumentException();
            int start=args.getInt("start"),end=args.getInt("end");
            float volume=(float)args.getDouble("volume");
            if(start<0||end<=start||end>300000||!(volume>=0&&volume<=1))throw new IllegalArgumentException();
            Track t=new Track(key,start,end,args.getBoolean("loop"));
            tracks.put(key,t);
            try{
                if(tracks.size()==1&&audio.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
                    throw new IllegalStateException();
                t.prepare(file,volume);
            }catch(Exception e){t.finish(true);}
        }catch(Exception e){host.event("mixError",key);}
    }

    private final class Track implements Runnable{
        final MediaPlayer player=new MediaPlayer();
        final String key;
        final int start;
        int end;
        final boolean loop;
        Track(String id,int from,int to,boolean repeat){key=id;start=from;end=to;loop=repeat;}
        boolean current(){return tracks.get(key)==this;}
        void prepare(File file,float volume)throws Exception{
            player.setAudioAttributes(attributes);
            player.setVolume(volume,volume);
            player.setOnErrorListener((p,what,extra)->{finish(true);return true;});
            player.setOnPreparedListener(p->{
                if(!current())return;
                try{
                    end=Math.min(end,p.getDuration());
                    if(end<=start){finish(true);return;}
                    if(start==0)begin();else p.seekTo(start,MediaPlayer.SEEK_CLOSEST);
                }catch(Exception e){finish(true);}
            });
            player.setOnSeekCompleteListener(p->begin());
            player.setOnCompletionListener(p->boundary());
            player.setDataSource(file.getAbsolutePath());player.prepareAsync();
        }
        void begin(){
            if(!current())return;
            try{player.start();main.removeCallbacks(this);main.post(this);}
            catch(Exception e){finish(true);}
        }
        @Override public void run(){
            if(!current())return;
            try{
                int left=end-player.getCurrentPosition();
                if(left<=0)boundary();
                else main.postDelayed(this,Math.min(left,70));
            }catch(Exception e){finish(true);}
        }
        void boundary(){
            if(!current())return;
            if(!loop){finish(false);return;}
            try{
                main.removeCallbacks(this);
                if(player.isPlaying())player.pause();
                player.seekTo(start,MediaPlayer.SEEK_CLOSEST);
            }catch(Exception e){finish(true);}
        }
        void finish(boolean failed){
            if(!current())return;
            tracks.remove(key);main.removeCallbacks(this);player.release();
            if(tracks.isEmpty())audio.abandonAudioFocusRequest(focus);
            host.event(failed?"mixError":"mixEnded",key);
        }
    }
}
