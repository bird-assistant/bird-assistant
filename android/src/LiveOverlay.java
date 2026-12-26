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
    private int epoch;
    private long next;
    private boolean posted;
    private final Runnable inspect=()->{posted=false;sample();};
    // TextureView updates happen during drawing. Read only after that traversal.
    void updated(){
        if(!posted&&camera.live&&!occupied&&SystemClock.elapsedRealtime()>=next){
            posted=true;camera.main.post(inspect);
        }
    }
    private BirdBoxes.Box last;
    private String label="";
    private final BirdBoxes.Match match=new BirdBoxes.Match();
    private final Runnable expire=()->{last=null;invalidate();};
    private final Runnable timeout=this::timeout;
    private void timeout(){
        expire.run();
        if(camera.foreground&&camera.live&&camera.session!=null&&!camera.shooting)
            status("正在寻找 · 试着拉近画面");
    }

    LiveOverlay(Viewfinder source){
        super(source);camera=source;dp=getResources().getDisplayMetrics().density;
        paint.setTextSize(14*dp);paint.setStrokeWidth(2*dp);
    }
    void reset(){
        epoch++;match.clear();camera.main.removeCallbacks(inspect);posted=false;removeCallbacks(timeout);expire.run();next=SystemClock.elapsedRealtime()+150;
    }
    void release(){
        reset();
        if(!worker.isShutdown())worker.execute(()->{detector.close();classifier.close();});
    }
    void destroy(){release();worker.shutdown();}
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
        next=now+500;
        try{
            if(frame==null||w!=frame.getWidth()||h!=frame.getHeight()){
                if(frame!=null)frame.recycle();
                frame=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            }
            if(camera.preview.getBitmap(frame)==null){match.clear();return;}
        }catch(RuntimeException|OutOfMemoryError e){unavailable();return;}
        occupied=true;
        final int ticket=epoch;
        worker.execute(()->{
            try{
                List<BirdBoxes.Box> found=detector.detect(getResources().getAssets(),frame,1);
                BirdBoxes.Box box=found.isEmpty()?null:found.get(0);
                String candidate="";
                if(box!=null){
                    JSONArray ranks=classifier.rank(getResources().getAssets(),frame,box.crop(frame.getWidth(),frame.getHeight()));
                    if(ranks.length()>0&&ranks.getJSONArray(0).getInt(1)>=64){
                        if(birds==null)birds=new JSONArray(new String(Main.read(getResources().getAssets().open("birds.json"),1000000),"UTF-8"));
                        candidate=birds.getJSONArray(ranks.getJSONArray(0).getInt(0)).getString(0);
                    }
                }
                final String name=candidate;
                camera.main.post(()->{
                    occupied=false;
                    if(ticket!=epoch||!camera.live||camera.shooting)return;
                    removeCallbacks(timeout);
                    long age=SystemClock.elapsedRealtime()-now;
                    if(age>3000){
                        match.clear();expire.run();status("分析较慢 · 可直接拍照识别");return;
                    }
                    boolean stable=match.update(box,name,now);
                    if(box==null){expire.run();status("正在寻找 · 试着拉近画面");return;}
                    label=stable?"可能是 "+name:"发现鸟类";
                    status(stable?"拍下照片，核对鸟种":"发现鸟类 · 稳住镜头");
                    last=box;
                    postDelayed(timeout,Math.min(1800,3300-age));invalidate();
                });
            }catch(Exception|LinkageError|OutOfMemoryError e){
                camera.main.post(()->{occupied=false;if(ticket==epoch)unavailable();});
            }
        });
    }
    @Override protected void onDraw(Canvas c){
        if(last==null)return;
        float w=camera.preview.getWidth(),h=camera.preview.getHeight();
        c.translate(camera.preview.getLeft(),camera.preview.getTop());
        float x=last.x*w,y=last.y*h;
        paint.setStyle(Paint.Style.STROKE);paint.setColor(Viewfinder.GOLD);
        c.drawRoundRect(x,y,x+w*last.w,y+h*last.h,10*dp,10*dp,paint);
        paint.setStyle(Paint.Style.FILL);
        String text=android.text.TextUtils.ellipsize(label,new android.text.TextPaint(paint),Math.max(1,w-24*dp),android.text.TextUtils.TruncateAt.END).toString();
        float width=paint.measureText(text)+20*dp,l=Math.max(0,Math.min(x,w-width)),t=Math.max(0,y-32*dp);
        c.drawRoundRect(l,t,l+width,t+28*dp,8*dp,8*dp,paint);
        paint.setColor(Viewfinder.INK);c.drawText(text,l+10*dp,t+19*dp,paint);
    }
}
