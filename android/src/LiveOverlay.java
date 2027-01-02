package cn.yuji.field;

import android.graphics.*;
import android.os.*;
import android.view.View;
import org.json.*;
import java.util.List;
import java.util.concurrent.*;

/** UI owns the displayed box. Never queue frames behind slow inference. */
final class LiveOverlay extends View {
    static final float ROI_X=.20f, ROI_Y=.20f, ROI_W=.60f, ROI_H=.60f;
    private final Viewfinder camera;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final Recognizer classifier=new Recognizer();
    private final BirdDetector detector=new BirdDetector();
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float dp;
    private Bitmap frame;
    private int[] sceneSample;
    private int sampleEpoch=-1;
    private int[] signature(){
        int[] sample=new int[12*12];
        for(int i=0;i<sample.length;i++)
            sample[i]=frame.getPixel((2*(i%12)+1)*frame.getWidth()/24,(2*(i/12)+1)*frame.getHeight()/24);
        return sample;
    }
    private JSONArray birds;
    private boolean occupied;
    boolean roi;
    private final LiveTrack track=new LiveTrack();
    private long next,recentMillis;
    private boolean posted;
    private final Runnable inspect=()->{posted=false;sample();};
    // TextureView updates happen during drawing. Read only after that traversal.
    void updated(){
        if(!posted&&camera.live&&!occupied&&SystemClock.elapsedRealtime()>=next){
            posted=true;camera.main.post(inspect);
        }
    }
    void setRoi(boolean enabled){
        roi=enabled;
        reset();
    }
    boolean tap(float px,float py){
        if(!camera.live||camera.shooting)return false;
        int w=camera.preview.getWidth(),h=camera.preview.getHeight();
        if(w<2||h<2)return false;
        track.expire(SystemClock.elapsedRealtime());
        if(track.focusAt(px/w,py/h)){
            camera.assist.reset();
            status("已切换追踪目标 · 稳住镜头");
            invalidate();
            return true;
        }
        return false;
    }
    private final Runnable timeout=this::timeout;
    private void timeout(){
        long now=SystemClock.elapsedRealtime();
        track.expire(now);
        if(track.box!=null){camera.main.postDelayed(timeout,Math.max(1L,track.until-now));return;}
        camera.assist.reset();invalidate();
        if(camera.foreground&&camera.live&&camera.session!=null&&!camera.shooting)
            status(roi?"关注区内暂无鸟类 · 移入中央框":"正在寻找 · 试着拉近画面");
    }
    private void present(int ticket,long at,BirdBoxes.Box box,String name,int score,int margin,
                         List<BirdBoxes.Box> found,boolean changed){
        long now=SystemClock.elapsedRealtime();
        BirdBoxes.Box prior=track.box;
        if(!camera.foreground||camera.session==null||!camera.live||camera.shooting||
            !track.accept(ticket,at,now,box,name,score,margin,found,changed))return;
        if(prior!=null&&(changed||track.fading||track.box==null||prior.overlap(track.box)<=BirdBoxes.CONTINUITY))
            camera.assist.reset();
        camera.main.removeCallbacks(timeout);
        if(track.box!=null)camera.main.postDelayed(timeout,Math.max(1L,track.until-now));
        int total=(track.box!=null?1:0)+track.others.size();
        status(now-at>LiveTrack.MAX_AGE?"分析较慢 · 可直接拍照识别":
            track.box==null?(roi?"关注区内暂无鸟类 · 移入中央框":"正在寻找 · 试着拉近画面"):track.fading?"跟踪中 · 等待清晰画面":
            track.needsPhoto(now)?"鸟种待确认 · 请拍照复核":
            track.name.isEmpty()?(total>1?"发现 "+total+" 只鸟 · 轻点框可切换主目标":"核对鸟种中 · 可拍照复核"):
            (total>1?"追踪 "+total+" 只 · 拍下照片核对":"拍下照片，核对鸟种"));
        invalidate();
    }

    LiveOverlay(Viewfinder source){
        super(source);camera=source;dp=getResources().getDisplayMetrics().density;
        paint.setTextSize(14*dp);paint.setStrokeWidth(2*dp);
    }
    void reset(){
        camera.assist.reset();
        track.reset();camera.main.removeCallbacks(inspect);posted=false;
        camera.main.removeCallbacks(timeout);invalidate();next=SystemClock.elapsedRealtime()+150;
        if(camera.live&&camera.session!=null&&!camera.shooting)
            status(roi?"关注区筛选已开 · 对准中央框":"正在寻找 · 试着拉近画面");
    }
    void zoom(float factor){
        long now=SystemClock.elapsedRealtime();
        boolean held=track.box!=null;
        track.zoom(factor,now);
        if(held&&track.box==null){
            camera.assist.reset();camera.main.removeCallbacks(timeout);
            if(camera.live)status("正在寻找 · 稳住镜头");
        }
        // Keep the original sample cadence while dragging, without rescheduling
        // a fresh debounce delay on every frame. Old results fail the epoch check.
        invalidate();
    }
    void release(){
        reset();
        if(!worker.isShutdown())worker.execute(()->{sceneSample=null;detector.close();classifier.close();});
    }
    void destroy(){
        reset();
        Bitmap old=frame;frame=null;
        if(!worker.isShutdown())worker.execute(()->{
            sceneSample=null;detector.close();classifier.close();
            if(old!=null)old.recycle();
        });
        else if(old!=null)old.recycle();
        worker.shutdown();
    }
    private void unavailable(){
        release();camera.live=false;camera.liveButton();camera.message("实时识别暂不可用，仍可拍照识别");
    }
    String target(){
        if(track.box==null||track.name.isEmpty())return "";
        return (track.fading?"上次 · ":track.tentative()?"可能是 · ":"候选 · ")+track.name;
    }
    private void status(String text){
        if(camera.field!=null)camera.field.status(text);
        else if(!text.contentEquals(camera.hint.getText()))camera.hint.setText(text);
    }
    void sample(){
        long now=SystemClock.elapsedRealtime();
        if(!camera.live||occupied||now<next||!camera.foreground||camera.session==null||
            camera.shooting||worker.isShutdown())return;
        int w=camera.preview.getWidth(),h=camera.preview.getHeight();
        if(w<2||h<2)return;
        float factor=Math.min(1f,640f/Math.max(w,h));
        w=Math.max(1,Math.round(w*factor));h=Math.max(1,Math.round(h*factor));
        // Back off repeated TextureView readbacks on devices with slow inference.
        next=now+Math.max(LiveTrack.PERIOD,Math.min(1500,recentMillis+120));
        try{
            if(frame==null||w!=frame.getWidth()||h!=frame.getHeight()){
                if(frame!=null)frame.recycle();
                frame=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
            }
            if(camera.preview.getBitmap(frame)==null){present(track.epoch,now,null,"",0,0,java.util.Collections.emptyList(),false);return;}
        }catch(RuntimeException|OutOfMemoryError e){unavailable();return;}
        occupied=true;
        final int ticket=track.epoch;
        final boolean useRoi=roi;
        if(track.box!=null&&now>=track.until)camera.assist.reset();
        track.expire(now);
        final int scene=camera.assist.scene();
        final BirdBoxes.Box previous=track.box;
        worker.execute(()->{
            try{
                int[] current=signature();
                boolean changed=ticket==sampleEpoch&&LiveFrame.changed(sceneSample,current);
                sceneSample=current;sampleEpoch=ticket;
                BirdBoxes.Box anchor=changed?null:previous;
                List<BirdBoxes.Box> found=detect(anchor,useRoi);
                BirdBoxes.Box box=LiveTrack.primary(anchor,found);
                String candidate="";
                int first=0,second=0;
                if(box!=null){
                    int[] vote=classifier.live(getResources().getAssets(),frame,box.crop(frame.getWidth(),frame.getHeight()));
                    first=vote[1];second=vote[2];
                    if(first>0){
                        if(birds==null)birds=new JSONArray(new String(Main.read(getResources().getAssets().open("birds.json"),4000000),"UTF-8"));
                        candidate=birds.getJSONArray(vote[0]).getString(0);
                    }
                }
                if(!changed&&(previous==null||box!=null&&previous.overlap(box)>BirdBoxes.CONTINUITY))
                    camera.assist.sample(frame,box,now,scene);
                final String name=candidate;
                final int score=first,margin=first-second;
                camera.main.post(()->{
                    occupied=false;
                    if(ticket==track.epoch){
                        long elapsed=SystemClock.elapsedRealtime()-now;
                        recentMillis=(recentMillis*2+elapsed)/3;
                        next=Math.max(next,SystemClock.elapsedRealtime()+Math.min(320,elapsed/4));
                    }
                    present(ticket,now,box,name,score,margin,found,changed);
                });
            }catch(Exception|LinkageError|OutOfMemoryError e){
                camera.main.post(()->{occupied=false;if(ticket==track.epoch&&!camera.shooting&&camera.foreground)unavailable();});
            }
        });
    }
    private List<BirdBoxes.Box> detect(BirdBoxes.Box anchor,boolean useRoi)throws Exception{
        List<BirdBoxes.Box> found=detector.detect(getResources().getAssets(),frame,6);
        if(useRoi)found=BirdBoxes.filterRegion(found,ROI_X,ROI_Y,ROI_W,ROI_H);
        int w=frame.getWidth(),h=frame.getHeight();
        BirdBoxes.Box best=LiveTrack.primary(anchor,found);
        // Full field first. Rescue a missing centre or selected subject without
        // stretching a tall preview into 300x300. No second bitmap or frame queue.
        if(Math.max(w,h)>1.15f*Math.min(w,h)&&
            (best==null||anchor!=null&&anchor.overlap(best)<=BirdBoxes.CONTINUITY)){
            int[] r=LiveFrame.square(w,h,anchor);
            Rect rect=new Rect(r[0],r[1],r[2],r[3]);
            for(BirdBoxes.Box hit:detector.detect(getResources().getAssets(),frame,4,rect)){
                BirdBoxes.Box b=LiveFrame.map(hit,r,w,h);
                if(!useRoi||BirdBoxes.inRegion(b,ROI_X,ROI_Y,ROI_W,ROI_H))found.add(b);
            }
        }
        return LiveFrame.distinct(found);
    }
    @Override protected void onDraw(Canvas c){
        float w=camera.preview.getWidth(),h=camera.preview.getHeight();
        if(w<2||h<2)return;
        c.translate(camera.preview.getLeft(),camera.preview.getTop());
        if(camera.live&&roi){
            float rx=ROI_X*w,ry=ROI_Y*h,rw=ROI_W*w,rh=ROI_H*h,arm=Math.min(22*dp,Math.min(rw,rh)*.22f);
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2*dp);
            paint.setColor(0xaaffd57d);
            // Corner brackets for the central ROI region
            c.drawLine(rx,ry,rx+arm,ry,paint);c.drawLine(rx,ry,rx,ry+arm,paint);
            c.drawLine(rx+rw,ry,rx+rw-arm,ry,paint);c.drawLine(rx+rw,ry,rx+rw,ry+arm,paint);
            c.drawLine(rx,ry+rh,rx+arm,ry+rh,paint);c.drawLine(rx,ry+rh,rx,ry+rh-arm,paint);
            c.drawLine(rx+rw,ry+rh,rx+rw-arm,ry+rh,paint);c.drawLine(rx+rw,ry+rh,rx+rw,ry+rh-arm,paint);
        }
        BirdBoxes.Box last=track.box;
        if(last==null||SystemClock.elapsedRealtime()>=track.until)return;
        // Secondary tracked birds (tap any box to lock primary species analysis onto it)
        if(!track.fading&&!track.others.isEmpty()){
            int idx=2;
            for(BirdBoxes.Box other:track.others){
                float ox=other.x*w,oy=other.y*h;
                paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.15f*dp);
                paint.setColor(0xd6f9faf3);
                c.drawRoundRect(ox,oy,ox+w*other.w,oy+h*other.h,9*dp,9*dp,paint);
                paint.setStyle(Paint.Style.FILL);paint.setColor(0xcc203632);
                drawLabel(c,String.valueOf(idx++),other,w,h,20*dp);
            }
        }
        String label=track.name.isEmpty()?(track.fading?"跟踪中":track.needsPhoto(SystemClock.elapsedRealtime())?"请拍照复核":track.others.isEmpty()?"核对鸟种中":"主目标 1"):target();
        float x=last.x*w,y=last.y*h;
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.5f*dp);paint.setColor(0xffd9f6a6);
        if(track.fading)paint.setAlpha(135);
        c.drawRoundRect(x,y,x+w*last.w,y+h*last.h,10*dp,10*dp,paint);

        paint.setStyle(Paint.Style.FILL);paint.setColor(track.fading?0xa80b4436:0xec0b4436);
        String text=android.text.TextUtils.ellipsize(label,new android.text.TextPaint(paint),Math.max(1,w-24*dp),android.text.TextUtils.TruncateAt.END).toString();
        drawLabel(c,text,last,w,h,28*dp);
    }
    private void drawLabel(Canvas c,String text,BirdBoxes.Box box,float w,float h,float height){
        float textWidth=paint.measureText(text);
        float width=Math.max(height,textWidth+(height<24*dp?9:20)*dp);
        float gap=3*dp,x=box.x*w,y=box.y*h,bottom=y+h*box.h,right=x+w*box.w;
        float l=x,t=y-height-gap;
        if(t<gap){
            if(bottom+height+2*gap<=h)t=bottom+gap;
            else if(right+width+2*gap<=w){l=right+gap;t=y;}
            else if(x>=width+2*gap){l=x-width-gap;t=y;}
            else t=gap;
        }
        l=Math.max(gap,Math.min(w-width-gap,l));
        t=Math.max(gap,Math.min(h-height-gap,t));
        c.drawRoundRect(l,t,l+width,t+height,7*dp,7*dp,paint);
        paint.setColor(Viewfinder.WHITE);
        c.drawText(text,l+(width-textWidth)/2,t+(height-paint.ascent()-paint.descent())/2,paint);
    }
}
