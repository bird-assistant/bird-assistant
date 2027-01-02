package cn.yuji.field;

import android.app.AlertDialog;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.lang.ref.WeakReference;
import java.util.Locale;
import java.util.ArrayList;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Optional camera review. The local detector always owns boxes, focus and shutter timing. */
final class LiveReview {
    private static WeakReference<Social> session=new WeakReference<>(null);
    private static String capture;
    private static int epoch;
    // Activities share only an in-process grant, never a bearer token in an intent.
    static void allow(Social social,String dest){
        session=new WeakReference<>(social);capture=dest;epoch=social==null?-1:social.epoch();
    }
    private final Viewfinder camera;
    private final TextView chip;
    private final int generation;
    private final Social account;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean();
    private volatile CloudFrame stream;
    private volatile boolean enabled;
    private volatile int revision;
    private volatile long next;
    private final Runnable clearLabel=()->label("辅助中");
    LiveReview(Viewfinder host){
        camera=host;generation=epoch;
        account=capture!=null&&capture.equals(host.getIntent().getStringExtra("dest"))?session.get():null;
        chip=host.button("云端辅助",v->toggle());
        chip.setMaxWidth(host.dp(host.field==null?215:145));chip.setSingleLine(true);chip.setEllipsize(TextUtils.TruncateAt.END);
        chip.setTextSize(13);
        FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.END);
        p.setMargins(host.dp(8),host.dp(host.field==null?8:65),host.dp(12),0);
        host.frame.addView(chip,p);
        label("");
    }
    void position(int inset,boolean wide){
        FrameLayout.LayoutParams p=(FrameLayout.LayoutParams)chip.getLayoutParams();
        p.gravity=Gravity.TOP|(wide?Gravity.START:Gravity.END);
        p.setMargins(camera.dp(12),inset+camera.dp(wide?102:65),camera.dp(12),0);
        chip.setLayoutParams(p);
    }
    private boolean allowed(){return account!=null&&account.epoch()==generation&&account.token()!=null;}
    private boolean current(CloudFrame s){return s!=null&&s==stream&&allowed();}
    private void label(String name){
        boolean on=stream!=null;
        chip.setVisibility(allowed()&&camera.live&&!camera.shooting?View.VISIBLE:View.GONE);
        chip.setText(on?"云端 · "+name+"  ×":"云端辅助");
        chip.setContentDescription(on?"云端参考，"+name+"，轻点停止上传":"开启云端辅助识别");
        chip.setTextColor(on?Viewfinder.GOLD:Viewfinder.WHITE);
        camera.pill(chip,on?0xe3265347:0xc2162c28);
    }
    private void toggle(){
        if(stream!=null){stop();camera.message("云端辅助已关闭");return;}
        if(!allowed()||!camera.live||!camera.foreground||camera.shooting)return;
        ArrayList<String> codes=new ArrayList<>(),titles=new ArrayList<>();
        codes.add(null);titles.add("不使用地区提示");
        for(String code:Locale.getISOCountries()){
            codes.add(code);titles.add(new Locale("",code).getDisplayCountry(Locale.CHINESE)+"  ·  "+code);
        }
        Spinner region=new Spinner(camera,Spinner.MODE_DIALOG);
        region.setContentDescription("可选，观鸟所在国家或地区");
        region.setPrompt("选择国家或地区");
        ArrayAdapter<String> options=new ArrayAdapter<>(camera,android.R.layout.simple_spinner_item,titles);
        options.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        region.setAdapter(options);
        region.setMinimumHeight(camera.dp(48));
        FrameLayout field=new FrameLayout(camera);
        field.setPadding(camera.dp(16),0,camera.dp(16),0);
        field.addView(region,new FrameLayout.LayoutParams(-1,-2));
        new AlertDialog.Builder(camera).setTitle("开启本次云端辅助？")
            .setMessage("发现鸟时最多每两秒发送一张目标附近的裁剪图，可能含周围景物。可手动选择地区辅助识别。无声音、GPS 或相机参数。拍照、切到后台或点右上角即停止。")
            .setView(field).setNegativeButton("仅用本机",null)
            .setPositiveButton("本次开启",(dialog,which)->start(codes.get(Math.max(0,region.getSelectedItemPosition())))).show();
    }
    private void start(String region){
        if(!allowed()||!camera.live||!camera.foreground||camera.shooting||worker.isShutdown()||stream!=null)return;
        final CloudFrame s=new CloudFrame();stream=s;label("检查服务");
        worker.execute(()->{
            try{
                if(!current(s)||!s.ready(account.token(),region))throw new IOException();
                camera.main.post(()->{
                    if(!current(s))return;
                    revision++;next=0;enabled=true;
                    label(s.tracking()?"连续辅助":"单帧辅助");
                    if(region!=null&&!s.tracking())camera.message("当前服务仅支持单帧辅助，未发送地区");
                });
            }catch(Exception e){fail(s);}
        });
    }
    private void fail(CloudFrame s){
        camera.main.post(()->{
            if(s!=stream)return;
            stop();camera.message("云端暂不可用，继续本机识别");
        });
    }
    void reset(){
        revision++;
        camera.main.removeCallbacks(clearLabel);
        if(!camera.live||camera.shooting||!camera.foreground||!allowed())stop();
        else label(enabled?"寻找目标":"检查服务");
    }
    void stop(){
        CloudFrame old=stream;stream=null;enabled=false;revision++;
        camera.main.removeCallbacks(clearLabel);label("");
        if(old!=null){
            old.close();
            if(!worker.isShutdown())worker.execute(()->old.retire(allowed()?account.token():null));
        }
    }
    void destroy(){stop();worker.shutdown();}
    // Called on the local detector worker while the preview buffer still belongs to this frame.
    void sample(Bitmap frame,BirdBoxes.Box target,long at,int scene){
        CloudFrame s=stream;
        if(!enabled||!current(s)||scene!=revision||target==null||at<next||
            SystemClock.elapsedRealtime()-at>1000||!busy.compareAndSet(false,true))return;
        next=at+s.interval();
        Bitmap copy=null;
        try{
            int[] a=target.crop(frame.getWidth(),frame.getHeight());
            if(a[2]-a[0]<48){busy.set(false);return;}
            // Near the edge of the preview the square crop is clamped. Its centre
            // can be far from the bird the user actually selected.
            final double aimX=((target.x+target.w*.5)*frame.getWidth()-a[0])/(a[2]-a[0]);
            final double aimY=((target.y+target.h*.5)*frame.getHeight()-a[1])/(a[3]-a[1]);
            Bitmap part=Bitmap.createBitmap(frame,a[0],a[1],a[2]-a[0],a[3]-a[1]);
            copy=part==frame?frame.copy(Bitmap.Config.ARGB_8888,false):part;
            final Bitmap sample=copy;
            worker.execute(()->{
                try{
                    if(!current(s)||revision!=scene)return;
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                    if(!sample.compress(Bitmap.CompressFormat.JPEG,84,bytes))throw new IOException();
                    if(!current(s)||revision!=scene)return;
                    String name=s.analyze(account.token(),bytes.toByteArray(),scene,aimX,aimY);
                    next=at+s.interval();
                    camera.main.post(()->{
                        long remaining=4500-(SystemClock.elapsedRealtime()-at);
                        if(!current(s)||scene!=revision||remaining<=0)return;
                        camera.main.removeCallbacks(clearLabel);
                        label(name.isEmpty()?"暂未确认":"可能是"+name);
                        camera.main.postDelayed(clearLabel,remaining);
                    });
                }catch(Exception|OutOfMemoryError failure){fail(s);}
                finally{if(sample!=null)sample.recycle();busy.set(false);}
            });
        }catch(RuntimeException|OutOfMemoryError e){
            if(copy!=null)copy.recycle();
            busy.set(false);fail(s);
        }
    }
    int scene(){return revision;}
}
