package cn.yuji.field;

import android.app.Activity;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.hardware.camera2.*;
import android.hardware.camera2.params.*;
import android.media.*;
import android.os.*;
import android.util.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.nio.*;
import java.util.*;

/** Camera2 lenses exposed to this app. Local by default. Cloud review requires separate per-visit consent. */
public final class Viewfinder extends Activity {
    static final int SYSTEM=RESULT_FIRST_USER, PICKER=RESULT_FIRST_USER+1, ROUTE=RESULT_FIRST_USER+2,
        USE=RESULT_FIRST_USER+3, SAVE=12;
    CameraUi field;
    CameraTray tray;
    FieldRecorder recorder;
    boolean trayOnly,paused,quick,showingTray;
    private String lastLens;
    boolean modestCamera;
    // Keep preview responsive on legacy Camera2 devices and software cameras.
    float scaleX=1,scaleY=1;
    void disableLive(){
        live=false;main.removeCallbacks(liveTick);overlay.release();liveButton();
    }
    void enableLive(boolean fast){
        if(shooting||session==null)return;
        quick=fast;
        if(fast){
            live=true;overlay.reset();liveButton();armLive();
            message("正在寻找 · 轻点鸟框切换目标");
        }else{
            disableLive();message("拍照后自动进入确认鸟种");
        }
    }
    void suspendView(){
        if(shooting||broken||saving)return;
        if(paused){resumeView();}
        else{
            paused=true;disableLive();closeCamera();preview.setVisibility(View.INVISIBLE);
            field.sleep();
        }
    }
    void resumeView(){
        paused=false;preview.setVisibility(View.VISIBLE);open();
    }
    @Override public void finish(){
        super.finish();
        if(field!=null&&!trayOnly)overridePendingTransition(0,0);
    }
    void route(String key){
        if(shooting||saving)return;
        setResult(ROUTE,new Intent().putExtra("route",key));finish();
    }
    void use(File item){
        setResult(USE,new Intent().putExtra("item",item.getName()));finish();
    }
    static final int INK=0xff0c1d1b, SOFT=0xff203632, GOLD=0xffffd57d, WHITE=0xfff9faf3;
    final Handler main=new Handler(Looper.getMainLooper());
    HandlerThread thread;
    Handler io;
    CameraManager manager;
    CameraDevice device;
    CameraCaptureSession session;
    ImageReader reader;
    Surface surface;
    TextureView preview;
    LiveOverlay overlay;
    private boolean attachment;
    LiveReview assist;
    boolean live, roi;
    TextView toggle, regionBtn;
    private long liveUntil;
    private final Runnable liveTick=new Runnable(){
        @Override public void run(){
            if(!live||!foreground||session==null||(field==null&&toggle==null))return;
            int seconds=(int)((liveUntil-SystemClock.elapsedRealtime()+999)/1000);
            if(seconds<=0){
                if(shooting)return;
                live=false;overlay.release();liveButton();
                message("实时识别已暂停，仍可拍照");
                return;
            }
            if(field!=null)field.counter(seconds);
            else toggle.setText("实时 "+seconds+"s");
            main.postDelayed(this,1000);
        }
    };
    void armLive(){
        main.removeCallbacks(liveTick);
        if(!live||session==null)return;
        liveUntil=SystemClock.elapsedRealtime()+60000L;
        main.post(liveTick);
    }
    void liveButton(){
        assist.reset();
        if(field!=null){field.state();return;}
        toggle.setText(live?"实时 · 开":"实时 · 关");
        toggle.setTextColor(live?GOLD:WHITE);
        toggle.setContentDescription(live?"关闭实时识别":"打开实时识别");
        if(regionBtn!=null){
            regionBtn.setVisibility(live?View.VISIBLE:View.GONE);
            regionBtn.setText(roi?"关注区":"全画幅");
            regionBtn.setTextColor(roi?GOLD:WHITE);
            regionBtn.setContentDescription(roi?"切换为全画幅识别":"切换为中央关注区筛选");
        }
    }
    FrameLayout frame;
    LinearLayout controls,toolbar,root;
    FrameLayout host;
    ScrollView dock;
    TextView lens,size,shutter,exposure,hint,reticle,zoomValue;
    SeekBar ev;
    ImageView review;
    Bitmap thumb;
    File photo;
    final ArrayList<String> lenses=new ArrayList<>();
    CameraCharacteristics info;
    boolean front;
    String consentedLens;
    String lensName;
    Rect active;
    Size stream,jpeg,standard,maximum;
    int generation,index,rotation,display,af,evStep,lowEv,highEv;
    float evUnit,zoom=1,min=1,max=1;
    boolean foreground,shooting,ratio,full,waiting,focused,auto,hasAF,hasAE,broken,saving;
    MeteringRectangle[] region;
    final Runnable resetFocus=()->{focused=false;region=null;reticle.setVisibility(View.GONE);update();};
    final Runnable timedOut=()->fail("相机响应超时，请重试或换用系统相机");
    boolean changeQueued,standardFallback;
    final Runnable change=()->{changeQueued=false;update();};
    final Runnable captureNow=this::still;
    int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    void pill(View v,int color){
        GradientDrawable d=new GradientDrawable();d.setCornerRadius(dp(28));d.setColor(color);
        v.setBackground(d);
    }
    LinearLayout line(){
        LinearLayout l=new LinearLayout(this);l.setGravity(Gravity.CENTER);return l;
    }
    TextView label(String s,int sp,int color){
        TextView t=new TextView(this);t.setText(s);t.setTextColor(color);t.setTextSize(sp);
        t.setGravity(Gravity.CENTER);t.setIncludeFontPadding(false);return t;
    }
    TextView button(String s,View.OnClickListener action){
        TextView t=label(s,15,WHITE);t.setMinHeight(dp(44));t.setMinWidth(dp(56));
        t.setPadding(dp(11),0,dp(11),0);pill(t,SOFT);t.setOnClickListener(action);t.setFocusable(true);
        t.setOnTouchListener((v,e)->{v.setAlpha(e.getAction()==MotionEvent.ACTION_DOWN?.65f:1f);return false;});
        return t;
    }
    void spread(LinearLayout l,View v){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);
        lp.setMargins(dp(3),dp(1),dp(3),dp(1));l.addView(v,lp);
    }
    void message(String s){
        if(field!=null&&!broken){field.status(s);return;}
        hint.setText(s);hint.announceForAccessibility(s);
    }
    @Override public void onCreate(Bundle state){
        boolean only=getIntent().getBooleanExtra("tray",false);
        if(only)setTheme(android.R.style.Theme_Translucent_NoTitleBar);
        super.onCreate(state);
        manager=getSystemService(CameraManager.class);
        thread=new HandlerThread("yuji-jpeg");thread.start();io=new Handler(thread.getLooper());
        attachment=getIntent().getBooleanExtra("attachment",false);
        photo=new File(getCacheDir(),getIntent().getStringExtra("dest"));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(INK);getWindow().setNavigationBarColor(INK);
        getWindow().getDecorView().setSystemUiVisibility(0);
        root=line();root.setBackgroundColor(INK);
        if(Build.VERSION.SDK_INT>=35)root.setOnApplyWindowInsetsListener((v,in)->{
            Insets p=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            v.setPadding(p.left,p.top,p.right,p.bottom);return WindowInsets.CONSUMED;
        });
        host=new FrameLayout(this);
        frame=new FrameLayout(this);host.addView(frame);
        preview=new TextureView(this);
        frame.addView(preview,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        live=state!=null?state.getBoolean("live"):getIntent().getBooleanExtra("live",false);
        roi=state!=null&&state.getBoolean("roi");
        quick=state==null?getIntent().getBooleanExtra("quick",true):state.getBoolean("quick",true);
        if(getIntent().getBooleanExtra("field",false)&&!attachment){
            trayOnly=getIntent().getBooleanExtra("tray",false);
            tray=new CameraTray(getFilesDir());io.post(tray::clearInterrupted);
            field=new CameraUi(this);
            recorder=new FieldRecorder(this);
        }
        overlay=new LiveOverlay(this);overlay.roi=roi;frame.addView(overlay);
        reticle=label("",1,GOLD);reticle.setVisibility(View.GONE);
        GradientDrawable ring=new GradientDrawable();ring.setStroke(dp(2),GOLD);
        ring.setCornerRadius(dp(14));reticle.setBackground(ring);
        frame.addView(reticle,new FrameLayout.LayoutParams(dp(62),dp(62)));
        assist=new LiveReview(this);
        review=new ImageView(this);review.setBackgroundColor(INK);review.setScaleType(ImageView.ScaleType.FIT_CENTER);
        review.setVisibility(View.GONE);host.addView(review);
        toolbar=line();toolbar.setOrientation(LinearLayout.VERTICAL);toolbar.setPadding(dp(9),dp(6),dp(9),dp(8));
        hint=label("正在打开相机…",13,WHITE);hint.setPadding(dp(4),dp(6),dp(4),dp(6));toolbar.addView(hint);
        controls=line();controls.setOrientation(LinearLayout.VERTICAL);toolbar.addView(controls);
        dock=new ScrollView(this);dock.addView(toolbar);dock.setFillViewport(true);
        root.addView(host);
        root.addView(dock);
        if(field!=null){
            dock.setVisibility(View.GONE);
            field.mount();
            if(trayOnly){
                root.removeAllViews();root.setBackgroundColor(Color.TRANSPARENT);
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                setContentView(root);root.post(()->field.openTray());return;
            }
        }
        arrange(getResources().getConfiguration());
        setContentView(root);
        preview.setSurfaceTextureListener(new TextureView.SurfaceTextureListener(){
            public void onSurfaceTextureAvailable(SurfaceTexture t,int w,int h){open();}
            public void onSurfaceTextureSizeChanged(SurfaceTexture t,int w,int h){transform();}
            public boolean onSurfaceTextureDestroyed(SurfaceTexture t){if(recorder!=null&&recorder.active())recorder.finish(true,false);
                if(surface!=null)closeCamera();return true;}
            public void onSurfaceTextureUpdated(SurfaceTexture t){
                if(field!=null&&!broken&&session!=null)field.firstFrame();
                // A 180-degree change can leave both orientation and surface size unchanged.
                if(session!=null&&!shooting&&display!=getWindowManager().getDefaultDisplay().getRotation()*90){
                    restart();return;
                }
                overlay.updated();
            }
        });
        host.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(r-l!=or-ol||b-t!=ob-ot)fit();
        });
        if(state!=null&&state.getBoolean("review")&&photo.isFile()){
            saving=state.getBoolean("saving");
            showReview();
        }
    }
    void arrange(Configuration config){
        if(field!=null){if(!trayOnly)field.arrange(config);return;}
        boolean wide=config.orientation==Configuration.ORIENTATION_LANDSCAPE;
        root.setOrientation(wide?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
        host.setLayoutParams(new LinearLayout.LayoutParams(wide?0:-1,wide?-1:0,1));
        dock.setLayoutParams(new LinearLayout.LayoutParams(wide?dp(268):-1,wide?-1:-2));
    }
    void setup(){
        controls.removeAllViews();
        if(field!=null){
            dock.setVisibility(View.GONE);
            field.loading();
            field.setup();gestures();return;
        }
        LinearLayout top=line();
        lens=button(lensName+" "+(index+1),v->{if(!shooting){index=(index+1)%lenses.size();full=false;restart();}});
        lens.setContentDescription("切换镜头，当前为"+lensName);if(lenses.size()>1)spread(top,lens);
        size=button(String.format(Locale.US,"%.1f MP",area(jpeg)/1000000.0),v->{
            if(!shooting){full=!full;restart();}
        });
        size.setContentDescription("拍摄分辨率 "+jpeg.getWidth()+" × "+jpeg.getHeight());
        if(standard.equals(maximum)){size.setEnabled(false);size.setBackground(null);}
        else size.setText((full?"高清 ":"标准 ")+size.getText());
        spread(top,size);
        toggle=button("",v->{
            if(shooting)return;
            live=!live;
            if(live)overlay.reset();
            else overlay.release();
            liveButton();armLive();
            message(live?"实时识别中 · 靠近鸟儿，稍作停留":attachment?"轻点画面对焦，拍照后可预览":"轻点画面对焦，拍照后识别");
        });
        regionBtn=button("",v->{
            if(shooting||!live)return;
            roi=!roi;overlay.setRoi(roi);liveButton();
            message(roi?"关注区筛选已开 · 只识别中央框内鸟类":"已切回全画幅多目标追踪");
        });
        liveButton();spread(top,toggle);spread(top,regionBtn);
        zoomValue=label("",15,GOLD);zoomValue.setMinWidth(dp(50));

        controls.addView(top);
        LinearLayout adjustments=line();
        if(max>min){
            TextView minus=button("缩小",v->setZoom(zoom/1.4f));
            TextView plus=button("放大",v->setZoom(zoom*1.4f));
            LinearLayout zoomRow=line();
            spread(zoomRow,minus);spread(zoomRow,zoomValue);spread(zoomRow,plus);
            controls.addView(zoomRow);
        }
        zoomValue.setText(multiple());
        if(highEv>lowEv){
            exposure=button("",v->ev.setProgress(-lowEv));
            exposure.setTextColor(GOLD);exposure.setMinWidth(dp(85));exposure.setBackground(null);
            ev=new SeekBar(this);ev.setMax(highEv-lowEv);ev.setProgress(-lowEv);
            exposure.setText("EV 0.0");exposure.setContentDescription("重置曝光补偿");
            ev.setContentDescription("曝光补偿");
            ev.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
                public void onStartTrackingTouch(SeekBar s){}
                public void onStopTrackingTouch(SeekBar s){}
                public void onProgressChanged(SeekBar s,int p,boolean user){
                    if(shooting)return;
                    overlay.reset();evStep=p+lowEv;exposure.setText(String.format(Locale.US,"EV %+.1f",evStep*evUnit));schedule();
                }
            });
            adjustments.addView(exposure);adjustments.addView(ev,new LinearLayout.LayoutParams(0,dp(44),1));
            controls.addView(adjustments);
        }
        LinearLayout bottom=line();bottom.setPadding(0,dp(7),0,dp(4));
        spread(bottom,button("返回",v->finish()));
        shutter=button("",v->shoot());shutter.setContentDescription(attachment?"拍照添加到草稿":"拍照识别");
        GradientDrawable d=new GradientDrawable();d.setShape(GradientDrawable.OVAL);
        d.setStroke(dp(4),0xff8aab9f);d.setColor(WHITE);shutter.setBackground(d);shutter.setEnabled(false);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(dp(66),dp(66));lp.setMargins(dp(12),0,dp(12),0);
        bottom.addView(shutter,lp);
        spread(bottom,button("系统相机",v->leave(SYSTEM)));controls.addView(bottom);
        gestures();
    }
    void gestures(){
        ScaleGestureDetector pinch=new ScaleGestureDetector(this,new ScaleGestureDetector.SimpleOnScaleGestureListener(){
            public boolean onScaleBegin(ScaleGestureDetector d){
                if(field!=null)field.interruptGlide();
                return true;
            }
            public boolean onScale(ScaleGestureDetector d){setZoom(zoom*d.getScaleFactor());return true;}
        });
        GestureDetector tap=new GestureDetector(this,new GestureDetector.SimpleOnGestureListener(){
            public boolean onDown(MotionEvent e){return true;}
            public boolean onSingleTapUp(MotionEvent e){
                if(field!=null&&field.collapse())return true;
                if(live)overlay.tap(e.getX(),e.getY());
                focus(e.getX(),e.getY());return true;
            }
        });
        preview.setOnTouchListener((v,e)->{pinch.onTouchEvent(e);tap.onTouchEvent(e);return true;});
    }
    void leave(int code){if(!shooting&&!saving){setResult(code);finish();}}
    void restart(){closeCamera();broken=false;live=false;open();}
    @Override protected void onSaveInstanceState(Bundle b){
        b.putBoolean("live",live);b.putBoolean("quick",quick);
        b.putBoolean("roi",roi);
        b.putBoolean("review",review.getVisibility()==View.VISIBLE);b.putBoolean("saving",saving);
        super.onSaveInstanceState(b);
    }
    @Override protected void onResume(){super.onResume();foreground=true;open();}
    @Override protected void onPause(){
        foreground=false;
        if(recorder!=null&&recorder.active())recorder.finish(true,false);
        if(field!=null){field.pause();live=false;}
        if(review.getVisibility()!=View.VISIBLE)closeCamera();
        super.onPause();
    }
    @Override public void onConfigurationChanged(Configuration configuration){
        super.onConfigurationChanged(configuration);
        overlay.reset();
        arrange(configuration);
        if(trayOnly){field.resizeSheet();return;}
        if(review.getVisibility()==View.VISIBLE||broken)return;
        // Do not abandon an in-flight JPEG when the user rotates the phone.
        if(!shooting&&surface!=null&&display!=getWindowManager().getDefaultDisplay().getRotation()*90)
            restart();
        else fit();
    }
    @Override protected void onDestroy(){if(field!=null)field.dispose();if(assist!=null)assist.destroy();if(overlay!=null)overlay.destroy();if(thumb!=null){thumb.recycle();thumb=null;}thread.quitSafely();main.removeCallbacksAndMessages(null);super.onDestroy();}
    void closeCamera(){
        if(field!=null)field.stopZoom();
        main.removeCallbacks(liveTick);
        if(assist!=null)assist.stop();
        if(overlay!=null)overlay.release();
        ++generation;shooting=false;waiting=false;focused=false;region=null;
        main.removeCallbacks(timedOut);main.removeCallbacks(captureNow);
        main.removeCallbacks(resetFocus);main.removeCallbacks(change);changeQueued=false;
        reticle.setVisibility(View.GONE);
        if(session!=null){session.close();session=null;}
        if(device!=null){device.close();device=null;}
        if(reader!=null){reader.close();reader=null;}
        if(surface!=null){surface.release();surface=null;}
    }
    void fail(String reason){
        if(recorder!=null&&recorder.active())recorder.finish(false,false);
        closeCamera();broken=true;
        if(field!=null){
            // A disconnected preview can retain the last private frame indefinitely.
            live=false;
            field.failed();dock.setVisibility(View.VISIBLE);
            dock.setBackgroundColor(INK);
            dock.setLayoutParams(new LinearLayout.LayoutParams(-1,-2));
        }
        message(reason);
        controls.removeAllViews();LinearLayout row=line();
        spread(row,button("返回",v->finish()));spread(row,button("重试",v->restart()));
        controls.addView(row);row=line();controls.addView(row);
        spread(row,button("系统相机",v->leave(SYSTEM)));
        spread(row,button("从相册选择",v->leave(PICKER)));
        if(field!=null){
            TextView saved=field.action("复核素材",true,v->field.openTray());
            LinearLayout.LayoutParams card=CameraUi.lp(-1,dp(46));card.setMargins(dp(3),dp(7),dp(3),dp(10));
            controls.addView(saved,card);
        }
    }
    static long area(Size s){return (long)s.getWidth()*s.getHeight();}
    static boolean supports(int[] a,int n){if(a!=null)for(int v:a)if(v==n)return true;return false;}
    static int value(Integer n,int d){return n==null?d:n;}
    static final class NoLens extends IOException {}
    void discover() throws Exception {
        lenses.clear();
        ArrayList<String> external=new ArrayList<>(),selfie=new ArrayList<>();
        for(String id:manager.getCameraIdList()){
            try{
                CameraCharacteristics c=manager.getCameraCharacteristics(id);
                StreamConfigurationMap m=c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                if(m==null)continue;
                Size[] jpg=m.getOutputSizes(ImageFormat.JPEG),surfaceSizes=m.getOutputSizes(SurfaceTexture.class);
                int facing=value(c.get(CameraCharacteristics.LENS_FACING),-1);
                int group=Optics.lensGroup(facing==CameraCharacteristics.LENS_FACING_BACK,
                    facing==CameraCharacteristics.LENS_FACING_EXTERNAL,jpg==null?0:jpg.length,
                    surfaceSizes==null?0:surfaceSizes.length);
                if(group==0)lenses.add(id);
                else if(group==1)external.add(id);
                else if(group==2&&facing==CameraCharacteristics.LENS_FACING_FRONT)selfie.add(id);
            }catch(CameraAccessException|IllegalArgumentException ignored){
                // External devices can disappear between enumeration and discovery.
            }
        }
        if(lenses.isEmpty()){lenses.addAll(external);lenses.addAll(selfie);}
        if(lenses.isEmpty())throw new NoLens();
        index=index%lenses.size();info=manager.getCameraCharacteristics(lenses.get(index));
        StreamConfigurationMap m=info.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
        Size[] sizes=m.getOutputSizes(ImageFormat.JPEG);
        maximum=standard=sizes[0];
        for(Size s:sizes){
            if(area(s)>area(maximum))maximum=s;
            if(Math.abs(area(s)-12000000L)<Math.abs(area(standard)-12000000L))standard=s;
        }
        Size[] extra=null;
        try{extra=m.getHighResolutionOutputSizes(ImageFormat.JPEG);}
        catch(UnsupportedOperationException ignored){ /* Regular JPEG sizes are still usable. */ }
        if(extra!=null)for(Size s:extra)if(area(s)>area(maximum))maximum=s;
        jpeg=full?maximum:standard;
        int level=value(info.get(CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL),-1);
        modestCamera=field!=null&&(level==CameraCharacteristics.INFO_SUPPORTED_HARDWARE_LEVEL_LEGACY||
            Build.HARDWARE.startsWith("ranchu")||Build.HARDWARE.startsWith("goldfish"));
        double cost=Double.MAX_VALUE;stream=null;
        for(Size s:m.getOutputSizes(SurfaceTexture.class)){
            double score=Optics.previewCost(s.getWidth(),s.getHeight(),jpeg.getWidth(),jpeg.getHeight());
            if(s.getWidth()>1920||s.getHeight()>1080)score+=30;
            if(modestCamera)score+=2*Math.abs(Math.log(area(s)/307200.0));
            if(score<cost){cost=score;stream=s;}
        }
        if(stream==null)throw new IOException();
        display=getWindowManager().getDefaultDisplay().getRotation()*90;
        int facing=value(info.get(CameraCharacteristics.LENS_FACING),-1);
        front=facing==CameraCharacteristics.LENS_FACING_FRONT;
        lensName=front?"前置":facing==CameraCharacteristics.LENS_FACING_EXTERNAL?"外接":"后置";
        rotation=Optics.facingRotation(value(info.get(CameraCharacteristics.SENSOR_ORIENTATION),0),display,front);
        active=info.get(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE);
        boolean same=field!=null&&lenses.get(index).equals(lastLens);
        lastLens=lenses.get(index);
        min=1;ratio=false;
        Float digital=info.get(CameraCharacteristics.SCALER_AVAILABLE_MAX_DIGITAL_ZOOM);
        max=digital==null?1:Math.max(1,digital);
        if(Build.VERSION.SDK_INT>=30){
            Range<Float> r=info.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE);
            if(r!=null){ratio=true;min=r.getLower();max=r.getUpper();}
        }
        if(active==null&&!ratio)max=1;
        zoom=Optics.clamp(same?zoom:1,min,max);
        Range<Integer> evs=info.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_RANGE);
        Rational step=info.get(CameraCharacteristics.CONTROL_AE_COMPENSATION_STEP);
        evUnit=step==null?0:step.floatValue();
        lowEv=evs==null||!(evUnit>0)?0:evs.getLower();
        highEv=evs==null||!(evUnit>0)?0:evs.getUpper();
        evStep=same?Math.max(lowEv,Math.min(highEv,evStep)):0;
        int[] modes=info.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
        auto=supports(modes,CaptureRequest.CONTROL_AF_MODE_AUTO);
        af=supports(modes,CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)?
            CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE:auto?CaptureRequest.CONTROL_AF_MODE_AUTO:-1;
        hasAF=active!=null&&auto&&value(info.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AF),0)>0;
        hasAE=active!=null&&value(info.get(CameraCharacteristics.CONTROL_MAX_REGIONS_AE),0)>0;
    }
    void fit(){
        if(stream==null)return;
        int width=frame.getWidth(),height=frame.getHeight();
        if(width<1||height<1)return;
        float aspect=rotation%180==0?(float)stream.getWidth()/stream.getHeight():(float)stream.getHeight()/stream.getWidth();
        if(field!=null){
            transform();return;
        }
        int w=Math.min(width,Math.round(height*aspect)),h=Math.min(height,Math.round(width/aspect));
        if(w!=preview.getWidth()||h!=preview.getHeight())
            preview.setLayoutParams(new FrameLayout.LayoutParams(w,h,Gravity.CENTER));
    }
    void transform(){
        overlay.reset();
        int w=preview.getWidth(),h=preview.getHeight();
        if(w==0||h==0)return;
        Matrix t=new Matrix();
        if(display%180!=0)t.setScale((float)h/w,(float)w/h,w*.5f,h*.5f);
        t.postRotate(-display,w*.5f,h*.5f);
        if(field!=null&&stream!=null){
            float aspect=rotation%180==0?(float)stream.getWidth()/stream.getHeight():(float)stream.getHeight()/stream.getWidth();
            float[] scale=LensScale.fill(w,h,aspect);
            scaleX=scale[0];scaleY=scale[1];
            t.postScale(scaleX,scaleY,w*.5f,h*.5f);
        }
        preview.setTransform(t);
    }
    @android.annotation.SuppressLint("MissingPermission")
    void open(){
        if(trayOnly||paused||showingTray||!foreground||broken||surface!=null||!preview.isAvailable()||review.getVisibility()==View.VISIBLE)return;
        int g=++generation;
        try{
            discover();
            String id=lenses.get(index);
            if(!"后置".equals(lensName)&&!id.equals(consentedLens)){
                fail("没有可用的后置镜头。可选择"+lensName+"相机，或从相册导入。");
                controls.addView(button("使用"+lensName+"相机",v->{consentedLens=id;restart();}),0);
                return;
            }
            setup();fit();transform();
            message("正在打开相机…");
            SurfaceTexture tex=preview.getSurfaceTexture();tex.setDefaultBufferSize(stream.getWidth(),stream.getHeight());
            surface=new Surface(tex);
            reader=ImageReader.newInstance(jpeg.getWidth(),jpeg.getHeight(),ImageFormat.JPEG,2);
            reader.setOnImageAvailableListener(r->writePhoto(r,g),io);
            main.postDelayed(timedOut,15000);
            manager.openCamera(lenses.get(index),new CameraDevice.StateCallback(){
                public void onOpened(CameraDevice d){
                    if(g!=generation){d.close();return;}
                    device=d;
                    try{
                        d.createCaptureSession(Arrays.asList(surface,reader.getSurface()),new CameraCaptureSession.StateCallback(){
                            public void onConfigured(CameraCaptureSession s){
                                if(g!=generation){s.close();return;}
                                session=s;main.removeCallbacks(timedOut);armLive();
                                message(standardFallback?"高清不可用，已切回标准拍摄":live?"实时识别中 · 靠近鸟儿，稍作停留":hasAF?"轻点画面，对焦到鸟儿身上":hasAE?"轻点画面调整测光":"将鸟儿放在画面中央");
                                standardFallback=false;
                                shutter.setEnabled(true);update();if(field!=null&&session!=null)field.ready();
                            }
                            public void onConfigureFailed(CameraCaptureSession s){
                                if(g!=generation)return;
                                if(full){full=false;standardFallback=true;restart();}
                                else fail("当前相机无法预览，请换用系统相机");
                            }
                        },main);
                    }catch(Exception e){fail("无法建立预览，请换用系统相机");}
                }
                public void onDisconnected(CameraDevice d){d.close();if(g==generation)fail("相机已断开");}
                public void onError(CameraDevice d,int code){d.close();if(g==generation)fail("相机暂不可用，请关闭其他拍摄应用");}
            },main);
        }catch(NoLens e){fail("未检测到支持拍照的镜头，请检查设备或使用相册。");}
        catch(SecurityException e){fail("请允许相机权限，或从相册选择。");}
        catch(Exception|OutOfMemoryError e){fail("无法打开相机，可改用相册");}
    }
    String multiple(){return String.format(Locale.US,"%.1f×",zoom);}
    void setZoom(float z){
        if(session==null||shooting||max==min)return;
        float next=Optics.clamp(z,min,max);
        if(!Float.isFinite(next)||Math.abs(zoom-next)<.0001f)return;
        overlay.zoom(next/zoom);zoom=next;zoomValue.setText(multiple());
        if(field!=null)field.zoomChanged();
        focused=false;region=null;reticle.setVisibility(View.GONE);schedule();
    }
    void schedule(){
        // Deliver the latest value each frame even during a long pinch or EV drag.
        if(!changeQueued){changeQueued=true;main.postDelayed(change,16);}
    }
    void apply(CaptureRequest.Builder b){
        if(Build.VERSION.SDK_INT>=30&&ratio)b.set(CaptureRequest.CONTROL_ZOOM_RATIO,zoom);
        else if(zoom>1&&active!=null){
            int[] c=Optics.crop(active.left,active.top,active.width(),active.height(),zoom);
            b.set(CaptureRequest.SCALER_CROP_REGION,new Rect(c[0],c[1],c[2],c[3]));
        }
        if(af>=0)b.set(CaptureRequest.CONTROL_AF_MODE,focused&&auto?CaptureRequest.CONTROL_AF_MODE_AUTO:af);
        if(highEv>lowEv)b.set(CaptureRequest.CONTROL_AE_EXPOSURE_COMPENSATION,evStep);
        if(region!=null){
            if(hasAF)b.set(CaptureRequest.CONTROL_AF_REGIONS,region);
            if(hasAE)b.set(CaptureRequest.CONTROL_AE_REGIONS,region);
        }
    }
    void focus(float x,float y){
        if(shooting||session==null||(!hasAF&&!hasAE))return;
        float sx=LensScale.source(x/preview.getWidth(),scaleX);
        float sy=LensScale.source(y/preview.getHeight(),scaleY);
        int[] m=Optics.meter(front?1-sx:sx,sy,rotation,
                active.left,active.top,active.width(),active.height(),(float)stream.getWidth()/stream.getHeight(),ratio?1:zoom);
        region=new MeteringRectangle[]{new MeteringRectangle(m[0],m[1],m[2],m[2],950)};
        reticle.setX(Optics.clamp(preview.getX()+x-dp(31),0,frame.getWidth()-dp(62)));
        reticle.setY(Optics.clamp(preview.getY()+y-dp(31),0,frame.getHeight()-dp(62)));
        reticle.setVisibility(View.VISIBLE);reticle.setScaleX(1.16f);reticle.setScaleY(1.16f);
        reticle.animate().scaleX(1).scaleY(1).setDuration(180).start();
        focused=hasAF;
        main.removeCallbacks(resetFocus);main.postDelayed(resetFocus,3400);
        update();
        if(hasAF)trigger(false);
    }
    void update(){
        if(session==null||shooting)return;
        try{
            CaptureRequest.Builder b=device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            b.addTarget(surface);apply(b);
            session.setRepeatingRequest(b.build(),null,main);
        }catch(Exception e){fail("预览中断，请重试");}
    }
    void trigger(boolean forCapture){
        try{
            CaptureRequest.Builder b=device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            b.addTarget(surface);apply(b);
            b.set(CaptureRequest.CONTROL_AF_TRIGGER,CaptureRequest.CONTROL_AF_TRIGGER_CANCEL);
            session.capture(b.build(),null,main);
            b.set(CaptureRequest.CONTROL_AF_TRIGGER,CaptureRequest.CONTROL_AF_TRIGGER_START);
            session.capture(b.build(),null,main);
        }catch(Exception e){if(forCapture)still();else message("本次对焦未完成");}
    }
    void shoot(){
        if(session==null||shooting)return;
        if(field!=null)field.beforePhoto();
        main.removeCallbacks(resetFocus);main.removeCallbacks(change);changeQueued=false;
        shooting=true;overlay.reset();waiting=true;shutter.setEnabled(false);message("正在拍摄…");
        main.postDelayed(timedOut,18000);
        if(auto&&!focused&&af==CaptureRequest.CONTROL_AF_MODE_AUTO){
            main.postDelayed(captureNow,460);trigger(true);
        }else still();
    }
    void still(){
        if(!waiting||session==null)return;
        waiting=false;int g=generation;
        try{
            CaptureRequest.Builder b=device.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
            b.addTarget(reader.getSurface());apply(b);
            b.set(CaptureRequest.JPEG_ORIENTATION,rotation);b.set(CaptureRequest.JPEG_QUALITY,(byte)96);
            session.capture(b.build(),new CameraCaptureSession.CaptureCallback(){
                public void onCaptureFailed(CameraCaptureSession s,CaptureRequest req,CaptureFailure failure){
                    if(g==generation)fail("这次没有拍成，请重试");
                }
            },main);
        }catch(Exception e){fail("未完成拍摄，请重试");}
    }
    void writePhoto(ImageReader source,int g){
        File tmp;
        try{tmp=field==null?new File(getCacheDir(),"capture-"+UUID.randomUUID()+".jpg"):tray.start("jpg");}
        catch(IOException e){main.post(()->{if(g==generation)fail("无法保存，请检查存储空间");});return;}
        try(Image image=source.acquireNextImage()){
            if(image==null){tmp.delete();return;}
            ByteBuffer bytes=image.getPlanes()[0].getBuffer();
            if(bytes.remaining()<128)throw new IOException();
            try(FileOutputStream out=new FileOutputStream(tmp)){
                while(bytes.hasRemaining())out.getChannel().write(bytes);
                if(field!=null)out.getFD().sync();
            }
            if(field!=null){
                File saved=tray.commit(tmp,"jpg");
                main.post(()->{
                    if(g!=generation||!foreground||isFinishing())return;
                    main.removeCallbacks(timedOut);shooting=false;shutter.setEnabled(true);
                    if(!quick){use(saved);return;}
                    resetFocus.run();assist.reset();
                    field.status(live?"正在寻找 · 试着拉近画面":"实时识别未开启");
                    field.receipt(saved);
                    if(live){main.removeCallbacks(liveTick);main.post(liveTick);}
                });
                return;
            }
            main.post(()->{
                if(g!=generation||!foreground){tmp.delete();return;}
                if(!tmp.renameTo(photo)){tmp.delete();fail("无法保存照片，请检查空间");return;}
                showReview();
            });
        }catch(Exception|OutOfMemoryError e){
            tmp.delete();
            main.post(()->{if(g==generation)fail("未能写入照片，请检查存储空间");});
        }
    }
    void showReview(){
        closeCamera();review.setVisibility(View.VISIBLE);message("正在读取照片…");controls.removeAllViews();
        int g=generation;
        io.post(()->{
            try{
                int[] dims=new int[2];
                Bitmap bm=ImageDecoder.decodeBitmap(ImageDecoder.createSource(photo),(d,i,s)->{
                    dims[0]=i.getSize().getWidth();dims[1]=i.getSize().getHeight();
                    d.setTargetSampleSize(Math.max(1,(int)Math.ceil(Math.max(dims[0],dims[1])/1450f)));
                });
                main.post(()->{
                    if(isDestroyed()||isFinishing()||g!=generation){bm.recycle();return;}
                    thumb=bm;review.setImageBitmap(bm);
                    message(dims[0]+" × "+dims[1]+(attachment?"　·　添加到帖子草稿":"　·　可另存原图"));
                    LinearLayout actions=line();controls.addView(actions);
                    spread(actions,button("重拍",v->{
                        if(saving)return;
                        review.setImageBitmap(null);if(thumb!=null){thumb.recycle();thumb=null;}
                        review.setVisibility(View.GONE);photo.delete();restart();
                    }));
                    spread(actions,button("保存原图",v->saveOriginal()));
                    TextView use=button(attachment?"加入草稿":"识别这张",v->leave(RESULT_OK));
                    use.setTextColor(INK);pill(use,GOLD);spread(actions,use);
                });
            }catch(Exception|OutOfMemoryError e){main.post(()->{
                if(g!=generation)return;
                review.setVisibility(View.GONE);fail("无法读取照片，请重试");
            });}
        });
    }
    void saveOriginal(){
        if(saving)return;
        try{
            saving=true;
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("image/jpeg")
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"羽迹-"+System.currentTimeMillis()+".jpg"),SAVE);
        }catch(Exception e){saving=false;message("无法打开保存位置");}
    }
    @Override public void onBackPressed(){
        if(recorder!=null&&recorder.active()){recorder.finish(true,true);return;}
        if(saving||shooting)return;
        if(field!=null&&field.collapse())return;
        super.onBackPressed();
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] results){
        super.onRequestPermissionsResult(code,names,results);
        if(field!=null&&code==CameraUi.MIC){field.permission(results.length>0&&results[0]==0);}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(field!=null&&request==CameraUi.SAVE){
            field.finishExport(result,data);return;
        }
        if(request!=SAVE)return;
        if(result!=RESULT_OK||data==null||data.getData()==null){saving=false;message("已取消保存原图");return;}
        android.net.Uri dest=data.getData();
        if(!"content".equals(dest.getScheme())||Transfers.AUTH.equals(dest.getAuthority())){
            saving=false;message("请选择其他保存位置");return;
        }
        message("正在保存原图…");
        io.post(()->{
            boolean ok=false;
            try(InputStream in=new FileInputStream(photo);OutputStream out=getContentResolver().openOutputStream(dest,"wt")){
                byte[] buffer=new byte[65536];for(int n;(n=in.read(buffer))!=-1;)out.write(buffer,0,n);
                out.flush();ok=true;
            }catch(Exception e){ok=false;}
            boolean success=ok;
            main.post(()->{saving=false;message(success?"原图已保存，可继续识别":"原图保存失败，请检查存储空间");});
        });
    }
}
