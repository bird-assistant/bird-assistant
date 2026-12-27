package cn.yuji.field;

import android.graphics.*;
import android.os.*;
import android.view.View;
import org.json.*;
import java.util.List;
import java.util.concurrent.*;

/** UI owns the displayed box. Never queue frames behind slow inference. */
final class LiveOverlay extends View {
    private final Viewfinder camera;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Recognizer classifier=new Recognizer();
    private final BirdDetector detector=new BirdDetector();
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float dp;
    private Bitmap frame;
    private JSONArray birds;
    private boolean occupied;
    private final LiveTrack track=new LiveTrack();
    private long next;
    private boolean posted;
    private final Runnable inspect=()->{posted=false;sample();};
    // TextureView updates happen during drawing. Read only after that traversal.
    void updated(){
        if(!posted&&camera.live&&!occupied&&SystemClock.elapsedRealtime()>=next){
            posted=true;camera.main.post(inspect);
        }
    }
    private final Runnable timeout=this::timeout;
    private void timeout(){
        long now=SystemClock.elapsedRealtime();
        track.expire(now);
        if(track.box!=null){camera.main.postDelayed(timeout,Math.max(1L,track.until-now));return;}
        invalidate();
        if(camera.foreground&&camera.live&&camera.session!=null&&!camera.shooting)
            status("正在寻找 · 试着拉近画面");
    }
    private void present(int ticket,long at,BirdBoxes.Box box,String name,List<BirdBoxes.Box> found){
        long now=SystemClock.elapsedRealtime();
        if(!camera.foreground||camera.session==null||!camera.live||camera.shooting||
            !track.accept(ticket,at,now,box,name,found))return;
        camera.main.removeCallbacks(timeout);
        if(track.box!=null)camera.main.postDelayed(timeout,Math.max(1L,track.until-now));
        status(now-at>LiveTrack.MAX_AGE?"分析较慢 · 可直接拍照识别":
            track.box==null?"正在寻找 · 试着拉近画面":track.fading?"正在重新定位":
            track.name.isEmpty()?"发现鸟类 · 稳住镜头":"拍下照片，核对鸟种");
        invalidate();
    }

    LiveOverlay(Viewfinder source){
        super(source);camera=source;dp=getResources().getDisplayMetrics().density;
        paint.setTextSize(14*dp);paint.setStrokeWidth(2*dp);
    }
    void reset(){
        track.reset();camera.main.removeCallbacks(inspect);posted=false;
        camera.main.removeCallbacks(timeout);invalidate();next=SystemClock.elapsedRealtime()+150;
        if(camera.live&&camera.session!=null&&!camera.shooting)status("正在寻找 · 试着拉近画面");
    }
    void release(){
        reset();
        if(!worker.isShutdown())worker.execute(()->{detector.close();classifier.close();});
    }
    void destroy(){
        reset();
        Bitmap old=frame;frame=null;
        if(!worker.isShutdown())worker.execute(()->{
            detector.close();classifier.close();
            if(old!=null)old.recycle();
        });
        else if(old!=null)old.recycle();
        worker.shutdown();
    }
    private void unavailable(){
        release();camera.live=false;camera.liveButton();camera.message("实时识别暂不可用，仍可拍照识别");
    }
    private void status(String text){
        if(!text.contentEquals(camera.hint.getText()))camera.hint.setText(text);
    }
    void sample(){
        long now=SystemClock.elapsedRealtime();
        if(!camera.live||occupied||now<next||!camera.foreground||camera.session==null||
            camera.shooting||worker.isShutdown())return;
        int w=camera.preview.getWidth(),h=camera.preview.getHeight();
        if(w<2||h<2)return;
        float factor=Math.min(1f,640f/Math.max(w,h));
        w=Math.max(1,Math.round(w*factor));h=Math.max(1,Math.round(h*factor));
        next=now+LiveTrack.PERIOD;
        try{
            if(frame==null||w!=frame.getWidth()||h!=frame.getHeight()){
                if(frame!=null)frame.recycle();
                frame=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            }
            if(camera.preview.getBitmap(frame)==null){present(track.epoch,now,null,"",java.util.Collections.emptyList());return;}
        }catch(RuntimeException|OutOfMemoryError e){unavailable();return;}
        occupied=true;
        final int ticket=track.epoch;
        track.expire(now);
        final BirdBoxes.Box previous=track.box;
        worker.execute(()->{
            try{
                List<BirdBoxes.Box> found=detector.detect(getResources().getAssets(),frame,3);
                BirdBoxes.Box box=LiveTrack.primary(previous,found);
                String candidate="";
                if(box!=null){
                    JSONArray ranks=classifier.rank(getResources().getAssets(),frame,box.crop(frame.getWidth(),frame.getHeight()));
                    if(ranks.length()>0&&ranks.getJSONArray(0).getInt(1)>=64){
                        if(birds==null)birds=new JSONArray(new String(Main.read(getResources().getAssets().open("birds.json"),4000000),"UTF-8"));
                        candidate=birds.getJSONArray(ranks.getJSONArray(0).getInt(0)).getString(0);
                    }
                }
                final String name=candidate;
                camera.main.post(()->{
                    occupied=false;
                    present(ticket,now,box,name,found);
                });
            }catch(Exception|LinkageError|OutOfMemoryError e){
                camera.main.post(()->{occupied=false;if(ticket==track.epoch&&!camera.shooting&&camera.foreground)unavailable();});
            }
        });
    }
    @Override protected void onDraw(Canvas c){
        BirdBoxes.Box last=track.box;
        if(last==null||SystemClock.elapsedRealtime()>=track.until)return;
        String label=track.name.isEmpty()?"发现鸟类":"可能是 "+track.name;
        float w=camera.preview.getWidth(),h=camera.preview.getHeight();
        c.translate(camera.preview.getLeft(),camera.preview.getTop());
        float x=last.x*w,y=last.y*h;
        paint.setStyle(Paint.Style.STROKE);paint.setColor(Viewfinder.GOLD);
        if(track.fading)paint.setAlpha(135);
        c.drawRoundRect(x,y,x+w*last.w,y+h*last.h,10*dp,10*dp,paint);
        if(track.fading)return;
        paint.setStyle(Paint.Style.FILL);
        String text=android.text.TextUtils.ellipsize(label,new android.text.TextPaint(paint),Math.max(1,w-24*dp),android.text.TextUtils.TruncateAt.END).toString();
        float width=paint.measureText(text)+20*dp,l=Math.max(0,Math.min(x,w-width)),t=Math.max(0,y-32*dp);
        c.drawRoundRect(l,t,l+width,t+28*dp,8*dp,8*dp,paint);
        paint.setColor(Viewfinder.INK);c.drawText(text,l+10*dp,t+19*dp,paint);
    }
}
