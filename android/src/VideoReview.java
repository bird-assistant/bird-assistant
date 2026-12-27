package cn.yuji.field;

import android.graphics.*;
import android.media.*;
import android.net.Uri;
import android.widget.*;
import java.io.*;
import java.util.Arrays;
import java.util.function.BiConsumer;
import org.json.*;

/** No video copy, poster or temporary JPEG. Only the confirmed preview goes to PhotoAnalysis. */
final class VideoReview extends MediaReview {
    private final ImageView preview;
    private final SeekBar seek;
    private final BiConsumer<Bitmap,JSONObject> use;
    private final Runnable decode=this::decode;
    private final Runnable timeout=()->fail("视频读取超时，请换一个本机短视频");
    private final MediaMetadataRetriever reader=new MediaMetadataRetriever();
    private ClipSelection selection;
    private int duration,rotation,width,height,revision;
    private long timeUs;
    private boolean decoding;
    private Bitmap shown;

    VideoReview(Main host,Uri uri,BiConsumer<Bitmap,JSONObject> use){
        super(host,"选帧识别 · 仅保留所选画面","识别此帧");
        this.use=use;
        preview=new ImageView(host);
        preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
        preview.setContentDescription("所选视频帧");
        seek=slider("拖动选择要识别的一帧",this::seek);
        layout.addView(preview,new LinearLayout.LayoutParams(-1,0,1));
        layout.addView(status);layout.addView(seek);layout.addView(actions);
        ui.postDelayed(timeout,30000);
        host.worker.execute(()->open(uri));
    }
    private int number(int key){
        String v=reader.extractMetadata(key);
        return v==null?0:Integer.parseInt(v);
    }
    private void open(Uri uri){
        MediaExtractor extractor=new MediaExtractor();
        try{
            reader.setDataSource(host,uri);
            duration=number(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if(duration>ClipSelection.MAX_VIDEO_MS){ui.post(()->fail("请选择不超过 60 秒的短视频"));return;}
            width=number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH);
            height=number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT);
            rotation=number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
            if(duration<=0||width<=0||height<=0||Math.max(width,height)>16384)throw new IOException();
            extractor.setDataSource(host,uri,null);
            int video=-1;
            for(int n=0;n<extractor.getTrackCount();n++){
                MediaFormat track=extractor.getTrackFormat(n);
                String mime=track.getString(MediaFormat.KEY_MIME);
                if(mime!=null&&mime.startsWith("video/")){video=n;break;}
            }
            if(video<0)throw new IOException();
            extractor.selectTrack(video);
            // Index presentation times, including variable frame rate and non-keyframes.
            long[] times=new long[60*480];int count=0;
            do{
                if(closed)return;
                long at=extractor.getSampleTime();
                if(at<0)break;
                if(count==times.length||at>ClipSelection.MAX_VIDEO_MS*1000L)throw new IOException();
                times[count++]=at;
            }while(extractor.advance());
            ClipSelection timeline=new ClipSelection(Arrays.copyOf(times,count));
            ui.post(()->{
                if(closed)return;
                ui.removeCallbacks(timeout);
                selection=timeline;
                seek.setMax(duration);seek.setProgress(duration/2);seek.setEnabled(true);seek();
            });
        }catch(Exception|OutOfMemoryError e){ui.post(()->fail("视频为空、权限中断或无法解码，请换一个短视频"));}
        finally{extractor.release();}
    }
    private void seek(){
        revision=selection.request();
        confirm.setEnabled(false);
        status.setText(clock(seek.getProgress())+" / "+clock(duration)+" · 正在取帧");
        ui.removeCallbacks(decode);
        if(!decoding)ui.postDelayed(decode,90);
    }
    private Bitmap frame(long at){
        float scale=Math.min(1f,1800f/Math.max(width,height));
        Bitmap frame=reader.getScaledFrameAtTime(at,MediaMetadataRetriever.OPTION_CLOSEST,
            Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
        if(frame==null)return null;
        try{
            // Android normally delivers an upright bitmap. Only rotate when the axes are still encoded.
            if(ClipSelection.needsTurn(rotation,width,height,frame.getWidth(),frame.getHeight())){
                Matrix m=new Matrix();m.setRotate(rotation);
                Bitmap upright=Bitmap.createBitmap(frame,0,0,frame.getWidth(),frame.getHeight(),m,true);
                if(upright!=frame)frame.recycle();
                frame=upright;
            }
            int[] row=new int[frame.getWidth()];
            for(int y=0;y<frame.getHeight();y+=Math.max(1,frame.getHeight()/60)){
                frame.getPixels(row,0,row.length,0,y,row.length,1);
                if(!ClipSelection.black(row))return frame;
            }
            frame.recycle();return null;
        }catch(RuntimeException|OutOfMemoryError e){frame.recycle();throw e;}
    }
    private void decode(){
        if(closed||decoding)return;
        decoding=true;ui.postDelayed(timeout,15000);
        final int id=revision;
        final long at=selection.nearest(seek.getProgress());
        host.worker.execute(()->{
            Bitmap bm=null;
            try{if(!closed)bm=frame(at);}
            catch(RuntimeException|OutOfMemoryError ignored){ /* Leave seek and cancel available. */ }
            final Bitmap result=bm;
            host.runOnUiThread(()->display(id,at,result));
        });
    }
    private void display(int id,long at,Bitmap result){
        decoding=false;ui.removeCallbacks(timeout);
        if(closed||!selection.current(id)){
            if(result!=null)result.recycle();
            if(!closed)ui.post(decode);
            return;
        }
        preview.setImageBitmap(result);
        if(shown!=null)shown.recycle();
        shown=result;
        if(result==null){status.setText("黑帧或解码失败，请拖动到其他位置");return;}
        timeUs=at;
        status.setText(clock((int)(at/1000))+" / "+clock(duration));
        confirm.setEnabled(selection.display(id));
    }
    @Override void accept(){
        if(shown==null||!selection.canConfirm())return;
        try{
            JSONObject detail=new JSONObject().put("timeUs",timeUs).put("durationMs",duration).put("rotation",rotation);
            Bitmap frame=shown;shown=null;
            accepted=true;dismiss();use.accept(frame,detail);
        }catch(JSONException e){fail("无法确认此帧");}
    }
    @Override void release(){
        if(selection!=null)selection.close();
        preview.setImageDrawable(null);
        if(shown!=null)shown.recycle();
        if(!host.worker.isShutdown())host.worker.execute(()->{try{reader.release();}catch(Exception ignored){}});
    }
}
