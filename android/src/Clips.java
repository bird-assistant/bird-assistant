package cn.yuji.field;

import android.app.*;
import android.graphics.*;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;

/** Read a single chosen file into app-private storage. Never persist a provider URI. */
final class Clips {
    static final String NAME="[a-f0-9-]{36}\\.(mp4|mov|mp3|m4a|aac|wav|ogg)";
    static String format(String mime,boolean video)throws IOException{
        if(video){
            if("video/mp4".equals(mime))return "mp4";
            if("video/quicktime".equals(mime))return "mov";
        }else{
            if("audio/mpeg".equals(mime)||"audio/mp3".equals(mime))return "mp3";
            if("audio/mp4".equals(mime)||"audio/x-m4a".equals(mime)||"audio/m4a".equals(mime))return "m4a";
            if("audio/aac".equals(mime)||"audio/aac-adts".equals(mime))return "aac";
            if("audio/x-wav".equals(mime)||"audio/wav".equals(mime))return "wav";
            if("application/ogg".equals(mime)||"audio/ogg".equals(mime))return "ogg";
        }
        throw new IOException();
    }
    static JSONObject copy(Activity owner,Uri uri,boolean video)throws Exception{
        String format=format(owner.getContentResolver().getType(uri),video);
        File dir=owner.getFilesDir(),out=new File(dir,UUID.randomUUID()+"."+format);
        File poster=new File(dir,UUID.randomUUID()+".jpg");
        boolean success=false;
        MediaMetadataRetriever meta=new MediaMetadataRetriever();
        try{
            try(InputStream input=owner.getContentResolver().openInputStream(uri);FileOutputStream file=new FileOutputStream(out)){
                if(input==null)throw new IOException();
                int left=48*1024*1024;
                byte[] block=new byte[65536];
                for(int n;(n=input.read(block))!=-1;){
                    left-=n;
                    if(left<0)throw new IOException();
                    file.write(block,0,n);
                }
            }
            meta.setDataSource(out.getAbsolutePath());
            double duration=Long.parseLong(meta.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION))/1000.0;
            if(duration<.25||duration>(video?60:300))throw new IOException();
            if(video!="yes".equals(meta.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO))||
              (!video&&!"yes".equals(meta.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO))))throw new IOException();
            JSONObject media=new JSONObject().put("version",1).put("start",0).put("end",duration).put("duration",duration)
                .put("loop",false).put("muted",false).put("format",format).put("title",video?"现场视频":"现场声音");
            if(video){
                Bitmap still=meta.getScaledFrameAtTime(0,MediaMetadataRetriever.OPTION_CLOSEST_SYNC,900,900);
                if(still!=null){
                    try(FileOutputStream file=new FileOutputStream(poster)){
                        if(!still.compress(Bitmap.CompressFormat.JPEG,88,file))throw new IOException();
                    }finally{still.recycle();}
                    media.put("poster","local/"+poster.getName()).put("posterPersisted",true);
                }
            }
            JSONObject result=new JSONObject().put("type",video?"video":"audio").put("src","local/"+out.getName()).put("media",media);
            success=true;
            return result;
        }finally{
            if(!success){out.delete();poster.delete();}
            try{meta.release();}catch(Exception ignored){}
        }
    }
    // A playback surface inside the field journal. Keep the page mounted underneath.
    static final class Player extends LinearLayout {
        final VideoView player;
        final SeekBar seek;
        final TextView toggle,time;
        final View previous;
        boolean prepared,dragging,closed;
        final Runnable tick=new Runnable(){
            public void run(){
                if(closed||!prepared||dragging)return;
                int position=player.getCurrentPosition();
                seek.setProgress(position);
                progress(position);
                if(player.isPlaying())postDelayed(this,250);
            }
        };
        int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
        String clock(int ms){return String.format(Locale.US,"%d:%02d",ms/60000,ms/1000%60);}
        void progress(int pos){time.setText(clock(pos)+" / "+clock(seek.getMax()));}
        TextView label(String s){
            TextView t=new TextView(getContext());t.setText(s);t.setTextColor(Viewfinder.WHITE);
            t.setTextSize(15);t.setGravity(Gravity.CENTER);t.setMinHeight(dp(46));return t;
        }
        TextView button(String s,OnClickListener click){
            TextView t=label(s);t.setMinWidth(dp(76));t.setOnClickListener(click);t.setFocusable(true);
            android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();
            bg.setColor(0xff205747);bg.setCornerRadius(dp(22));
            t.setBackground(new android.graphics.drawable.RippleDrawable(
              android.content.res.ColorStateList.valueOf(0x35ffffff),bg,null));return t;
        }
        void dismiss(){
            if(closed)return;
            closed=true;removeCallbacks(tick);player.stopPlayback();
            previous.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_AUTO);
            ((Main)getContext()).closedPlayer(this);
            if(getParent()!=null)((ViewGroup)getParent()).removeView(this);
        }
        Player(Activity owner,View old,boolean video,boolean community){
            super(owner);previous=old;setOrientation(VERTICAL);setBackgroundColor(Viewfinder.INK);
            setClickable(true);setPadding(dp(16),dp(8),dp(16),dp(12));
            LinearLayout top=new LinearLayout(owner);
            TextView title=label(video?"现场视频":"现场声音");
            title.setGravity(Gravity.CENTER_VERTICAL);title.setTextSize(18);
            top.addView(title,new LayoutParams(0,-2,1));top.addView(button(community?"返回":"返回手帐",v->dismiss()));
            addView(top,new LayoutParams(-1,-2));
            FrameLayout well=new FrameLayout(owner);
            player=new VideoView(owner);well.addView(player,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
            if(!video)well.addView(label(community?"声音附件":"手帐录音"),new FrameLayout.LayoutParams(-1,-2,Gravity.CENTER));
            addView(well,new LayoutParams(-1,0,1));
            seek=new SeekBar(owner);seek.setEnabled(false);seek.setContentDescription("播放进度");
            android.content.res.ColorStateList gold=android.content.res.ColorStateList.valueOf(Viewfinder.GOLD);
            seek.setThumbTintList(gold);seek.setProgressTintList(gold);addView(seek,new LayoutParams(-1,dp(44)));
            LinearLayout bottom=new LinearLayout(owner);
            time=label("正在读取…");bottom.addView(time,new LayoutParams(0,-2,1));
            toggle=button("播放",v->{
                if(player.isPlaying()){player.pause();((TextView)v).setText("播放");removeCallbacks(tick);}
                else play();
            });
            toggle.setEnabled(false);bottom.addView(toggle);addView(bottom,new LayoutParams(-1,-2));
            seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
                public void onStartTrackingTouch(SeekBar s){dragging=true;removeCallbacks(tick);}
                public void onProgressChanged(SeekBar s,int p,boolean user){
                    if(user){progress(p);if(!dragging)player.seekTo(p);}
                }
                public void onStopTrackingTouch(SeekBar s){
                    player.seekTo(s.getProgress());dragging=false;postDelayed(tick,250);
                }
            });
            player.setOnPreparedListener(mp->{
                if(closed)return;
                prepared=true;seek.setMax(Math.max(1,mp.getDuration()));seek.setEnabled(true);toggle.setEnabled(true);play();
            });
            player.setOnCompletionListener(mp->{
                if(closed)return;
                removeCallbacks(tick);player.seekTo(0);seek.setProgress(0);progress(0);toggle.setText("重播");
            });
            player.setOnErrorListener((mp,a,b)->{
                if(!closed){dismiss();Toast.makeText(owner,"本机无法播放此片段",Toast.LENGTH_SHORT).show();}
                return true;
            });
        }
        void play(){
            player.start();toggle.setText("暂停");removeCallbacks(tick);postDelayed(tick,200);
        }
    }
    static Player show(Activity owner,File file,boolean video){
        return show(owner,file,video,false);
    }
    static Player show(Activity owner,File file,boolean video,boolean community){
        FrameLayout content=owner.findViewById(android.R.id.content);
        FrameLayout root=(FrameLayout)content.getChildAt(0);
        View previous=root.getChildAt(0);
        Player layer=new Player(owner,previous,video,community);
        root.addView(layer,new FrameLayout.LayoutParams(-1,-1));
        previous.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        try{layer.player.setVideoPath(file.getAbsolutePath());}
        catch(RuntimeException e){layer.dismiss();throw e;}
        return layer;
    }
}
