package cn.yuji.field;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.io.*;

import java.util.*;

/** Live camera reached from the identification hub. Attachment cameras keep their explicit confirmation step. */
final class CameraUi {
    static final int MIC=81,SAVE=82;
    static final int INK=0xff163d33, GREEN=0xff065b47, MUTED=0xff536f64, SOFT=0xffe7efe7,
        GLASS=0xd20a241f, WHITE=0xfffbfcf4, LIME=0xffe0f59f;
    final Viewfinder a;
    private final Map<String,Bitmap> icons=new HashMap<>();
    private FrameLayout ui;
    private TextView curtain;
    private LinearLayout nav,bottom,handle,shutterRow,modeBar,clues;
    private TextView quick,single,time,readout,caption,count,clueStatus,receipt;
    final boolean night;
    final int ink,paper,green,soft,muted,tile;
    private ImageView clueArrow,zoomArrow;
    private View tool;
    private ZoomPanel panelZoom;
    private ZoomReadout magnification;
    private int topInset;
    private final ArrayList<FrameLayout> tabs=new ArrayList<>();
    private CameraSheet sheet;
    private boolean shortView,wide;
    private Boolean micGranted;
    private File lastSaved;
    private int panel;
    private String last="";
    private File export;
    private final Runnable hide=()->{if(receipt!=null)receipt.setVisibility(View.GONE);};
    CameraUi(Viewfinder owner){
        a=owner;night=a.getIntent().getBooleanExtra("night",false);
        ink=night?0xfff6f2df:INK;paper=night?0xff101f1d:0xfff8f8f1;
        green=night?0xff91d9ba:GREEN;soft=night?0xff25463d:SOFT;
        muted=night?0xffbdd0c8:MUTED;tile=night?0xff1a302d:Color.WHITE;
    }
    int d(int px){return a.dp(px);}
    static LinearLayout.LayoutParams lp(int w,int h){return new LinearLayout.LayoutParams(w,h);}
    static FrameLayout.LayoutParams at(int w,int h,int pos){return new FrameLayout.LayoutParams(w,h,pos);}
    LinearLayout stack(){
        LinearLayout box=a.line();box.setOrientation(LinearLayout.VERTICAL);return box;
    }
    void flex(LinearLayout parent,View v,int height){
        parent.addView(v,new LinearLayout.LayoutParams(0,height,1));
    }
    GradientDrawable bg(int color,int radius){
        GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(d(radius));return g;
    }
    TextView text(String label,int size,int color,boolean bold){
        TextView t=a.label(label,size,color);
        if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    TextView one(String label,int size,int color,boolean bold){
        TextView t=text(label,size,color,bold);t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }
    <T extends View>T press(T v,String desc,View.OnClickListener fn){
        v.setClickable(true);v.setFocusable(true);v.setContentDescription(desc);
        v.setOnClickListener(fn);
        v.setOnTouchListener((btn,e)->{
            btn.setAlpha(e.getActionMasked()==MotionEvent.ACTION_DOWN?.7f:1f);
            return false;
        });
        return v;
    }
    Bitmap asset(String name){
        if(!icons.containsKey(name)){
            String file="mini-"+name+".png";
            try(InputStream in=a.getAssets().open(file)){icons.put(name,BitmapFactory.decodeStream(in));}
            catch(IOException ignored){}
        }
        return icons.get(name);
    }
    ImageView icon(String name,int tint){
        ImageView i=new ImageView(a);i.setImageBitmap(asset(name));
        if(tint!=0)i.setColorFilter(tint);i.setScaleType(ImageView.ScaleType.FIT_CENTER);return i;
    }
    TextView action(String title,boolean primary,View.OnClickListener fn){
        TextView v=one(title,14,primary?WHITE:green,true);v.setMinHeight(d(44));
        v.setPadding(d(10),0,d(10),0);v.setBackground(bg(primary?GREEN:soft,13));
        return press(v,title,fn);
    }
    private void gap(LinearLayout row,int w,int h){row.addView(new View(a),lp(d(w),d(h)));}
    void mount(){
        a.root.setOrientation(LinearLayout.VERTICAL);
        a.root.setBackgroundColor(paper);
        a.host.setBackgroundColor(Viewfinder.INK);
        if(!a.trayOnly)edgePreview();
        a.host.setLayoutParams(new LinearLayout.LayoutParams(-1,0,1));
        nav=a.line();nav.setClipChildren(false);nav.setClipToPadding(false);
        // The raised Identify button straddles the top edge. Paint the rule behind it.
        LayerDrawable surface=new LayerDrawable(new Drawable[]{
            new ColorDrawable(tile),new ColorDrawable(night?0xff37574e:0xffdfe6db)
        });
        surface.setLayerHeight(1,d(1));
        surface.setLayerGravity(1,Gravity.TOP|Gravity.FILL_HORIZONTAL);
        nav.setBackground(surface);
        String[] labels={"首页","手帐","识别","鸟友","我的"};
        String[] ids={"home","journal","focus","chat","user"};
        for(int i=0;i<ids.length;i++){
            final int k=i;
            FrameLayout tab=new FrameLayout(a);tabs.add(tab);tab.setClipChildren(false);
            ImageView glyph=new ImageView(a);
            glyph.setImageResource(a.getResources().getIdentifier("tab_"+ids[k],"drawable",a.getPackageName()));
            int sub=night?0xffbdd0c8:0xff57716a;
            glyph.setColorFilter(i==2?Color.WHITE:sub);
            if(i==2){
                GradientDrawable back=bg(night?0xff137558:0xff075943,32);
                back.setStroke(d(3),tile);glyph.setBackground(back);
                glyph.setElevation(d(5));glyph.setOutlineSpotShadowColor(0xff093322);
            }
            tab.addView(glyph);
            TextView title=one(labels[i],12,i==2?(night?0xff91d9ba:0xff07654e):sub,i==2);
            tab.addView(title);
            tab.setSelected(i==2);
            press(tab,i==2?"返回识别首页":labels[i],v->a.route(k==2?"tools":ids[k]));
            if(i==2)tab.setOnLongClickListener(v->{a.route("trail:open");return true;});
            flex(nav,tab,-1);
        }
        a.root.setClipChildren(false);
        a.root.addView(nav,lp(-1,d(67)));
        View topShade=new View(a);
        topShade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{0x88041512,0x33041512,0x00041512}));
        a.host.addView(topShade,at(-1,d(122),Gravity.TOP));
        curtain=text("正在打开相机…",14,0xffd9eae0,false);
        curtain.setBackgroundColor(Viewfinder.INK);
        curtain.setCompoundDrawablePadding(d(14));
        Bitmap markImage=asset("scan");
        if(markImage!=null){
            BitmapDrawable scan=new BitmapDrawable(a.getResources(),markImage);
            scan.setTint(LIME);scan.setBounds(0,0,d(34),d(34));
            curtain.setCompoundDrawables(null,scan,null,null);
        }
        a.host.addView(curtain,at(-1,-1,Gravity.CENTER));
        ui=new FrameLayout(a);a.host.addView(ui);
        a.host.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(r-l!=or-ol||b-t!=ob-ot)layout();
        });
    }
    // The image may run behind the clock. Controls always clear system bars and cutouts.
    private void edgePreview(){
        Window window=a.getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);window.setNavigationBarColor(tile);
        int flags=View.SYSTEM_UI_FLAG_LAYOUT_STABLE|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
        if(!night)flags|=View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        window.getDecorView().setSystemUiVisibility(flags);
        if(Build.VERSION.SDK_INT>=30)window.setDecorFitsSystemWindows(false);
        a.root.setOnApplyWindowInsetsListener((v,in)->{
            if(Build.VERSION.SDK_INT>=30){
                Insets p=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                topInset=p.top;
                v.setPadding(p.left,0,p.right,p.bottom);
            }else{
                topInset=in.getSystemWindowInsetTop();
                DisplayCutout cut=in.getDisplayCutout();
                if(cut!=null)topInset=Math.max(topInset,cut.getSafeInsetTop());
            }
            if(ui!=null){ui.setPadding(0,topInset,0,0);ui.post(this::layout);}
            return Build.VERSION.SDK_INT>=30?WindowInsets.CONSUMED:in.consumeSystemWindowInsets();
        });
    }
    void arrange(Configuration c){
        if(nav==null)return;
        boolean compact=c.screenHeightDp<=504&&c.screenWidthDp>=540;
        // Match web/style.css. The active icon overhangs without shrinking its hit area.
        nav.setLayoutParams(lp(-1,d(compact?55:67)));
        for(int i=0;i<tabs.size();i++){
            FrameLayout tab=tabs.get(i);
            boolean active=i==2;
            int size=d(active?(compact?43:54):20);
            FrameLayout.LayoutParams g=at(size,size,Gravity.TOP|Gravity.CENTER_HORIZONTAL);
            g.topMargin=d(active?(compact?-10:-16):(compact?7:13));
            View glyph=tab.getChildAt(0);
            glyph.setLayoutParams(g);
            if(active){
                int inset=d(compact?10:13);
                glyph.setPadding(inset,inset,inset,inset);
            }
            FrameLayout.LayoutParams label=at(-1,d(18),Gravity.TOP|Gravity.CENTER_HORIZONTAL);
            label.topMargin=g.topMargin+size+d(4);
            tab.getChildAt(1).setLayoutParams(label);
        }
        if(ui!=null)ui.post(this::layout);
    }
    private void layout(){
        if(sheet!=null&&sheet.isShowing())sheet.resize();
        if(bottom==null||ui.getWidth()==0||a.paused)return;
        int w=ui.getWidth(),h=ui.getHeight()-topInset;
        boolean shrunk=h<d(455),horizontal=w>h&&w>=d(490);
        boolean changed=shortView!=shrunk||wide!=horizontal;
        shortView=shrunk;wide=horizontal;
        int pos=Gravity.BOTTOM|(wide?Gravity.END:Gravity.CENTER_HORIZONTAL);
        int controlsWidth=wide?Math.min(d(340),w/2):Math.min(w,d(535));
        bottom.setLayoutParams(at(controlsWidth,-2,pos));
        int topWidth=wide?Math.min(d(350),w-controlsWidth):Math.min(d(420),w);
        int sp=topWidth<d(285)?12:14;
        quick.setTextSize(sp);single.setTextSize(sp);
        modeBar.setLayoutParams(at(topWidth,-2,Gravity.TOP|(wide?Gravity.START:Gravity.CENTER_HORIZONTAL)));
        modeBar.setPadding(d(12),d(wide?6:12),d(12),0);
        FrameLayout.LayoutParams clock=at(-2,d(36),Gravity.TOP|Gravity.START);
        clock.setMargins((wide?0:(w-topWidth)/2)+d(12),d(wide?60:69),0,0);
        time.setLayoutParams(clock);
        time.setMaxWidth(Math.min(d(152),w-d(175)));
        a.assist.position(topInset,wide);
        caption.setVisibility(shortView?View.GONE:View.VISIBLE);
        time.setVisibility(h<d(230)&&!wide?View.GONE:View.VISIBLE);
        int edge=d(controlsWidth<d(334)?6:16);
        bottom.setPadding(edge,0,edge,d(shortView?7:23));
        if(changed)fold();
    }
    void setup(){
        ui.removeAllViews();ui.setVisibility(View.VISIBLE);lastSaved=null;
        a.main.removeCallbacks(hide);
        if(panelZoom!=null)panelZoom.stop();panelZoom=null;panel=0;tool=null;clueStatus=null;last="";
        View shade=new View(a);
        shade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x00061f1a,0x6308211c,0xd707211c}));
        ui.addView(shade,at(-1,d(shortView?238:320),Gravity.BOTTOM));
        LinearLayout row=modeBar=a.line();
        row.setPadding(d(12),d(10),d(12),0);
        LinearLayout modes=a.line();modes.setBackground(bg(0xdde7efe4,16));
        modes.setPadding(d(4),d(4),d(4),d(4));
        quick=one("快速识别",14,GREEN,true);single=one("单张识别",14,INK,false);
        press(quick,"快速识别，开始本机追踪",v->{if(!a.live)a.enableLive(true);else toggle(2);});
        press(single,"单张识别，拍照后确认鸟种",v->{fold();a.enableLive(false);});
        flex(modes,quick,-1);flex(modes,single,-1);
        row.addView(modes,new LinearLayout.LayoutParams(0,d(48),1));
        modes.setMinimumWidth(0);
        gap(row,12,0);
        row.addView(press(new CameraButtons(a,true),"相机设置",v->settings()),lp(d(44),d(44)));
        gap(row,7,0);
        row.addView(press(new CameraButtons(a,false),"暂停取景",v->a.suspendView()),lp(d(44),d(44)));
        ui.addView(row,at(Math.min(d(350),a.host.getWidth()>0?a.host.getWidth():d(350)),-2,Gravity.TOP|Gravity.CENTER_HORIZONTAL));
        time=one("",12,WHITE,true);
        time.setPadding(d(10),0,d(10),0);time.setBackground(bg(GLASS,11));
        time.setMaxWidth(d(154));
        press(time,"开始或暂停本机追踪",v->{if(a.shooting)return;if(a.live){a.disableLive();status("已暂停 · 点上方继续");}else if(a.quick)a.enableLive(true);});
        FrameLayout.LayoutParams timeBox=at(-2,d(36),Gravity.TOP|Gravity.START);
        timeBox.setMargins(d(13),d(67),0,0);ui.addView(time,timeBox);
        bottom=stack();
        receipt=one("",13,INK,true);
        receipt.setPadding(d(14),0,d(14),0);
        receipt.setBackground(bg(0xf3f8f8ef,14));
        receipt.setVisibility(View.GONE);press(receipt,"复核刚拍的素材",v->{if(!a.shooting&&lastSaved!=null)a.use(lastSaved);});
        LinearLayout.LayoutParams rp=lp(-2,d(44));rp.bottomMargin=d(7);bottom.addView(receipt,rp);
        handle=a.line();
        a.zoomValue=one(a.multiple(),16,LIME,true);
        LinearLayout zoom=a.line();zoom.setBackground(bg(GLASS,24));
        zoom.addView(a.zoomValue);zoomArrow=arrow(zoom);
        press(zoom,"变焦刻度尺",v->{if(a.max>a.min)toggle(1);else note("当前镜头不支持变焦");});
        if(a.max<=a.min)zoomArrow.setVisibility(View.GONE);
        handle.addView(zoom,lp(d(78),d(43)));gap(handle,8,0);
        LinearLayout bar=clues=a.line();bar.setBackground(bg(GLASS,24));bar.setPadding(d(11),0,d(10),0);
        bar.addView(icon("scan",WHITE),lp(d(17),d(17)));gap(bar,5,0);
        bar.addView(one("画面线索",12,WHITE,true));gap(bar,5,0);
        readout=one("",12,0xffe5eee3,false);readout.setGravity(Gravity.END|Gravity.CENTER_VERTICAL);
        flex(bar,readout,-1);clueArrow=arrow(bar);
        press(bar,"展开画面线索与声音线索",v->toggle(2));flex(handle,bar,d(43));
        bottom.addView(handle,lp(-1,-2));
        shutterRow=a.line();shutterRow.setPadding(0,d(9),0,d(3));
        LinearLayout albums=stack();
        albums.addView(icon("image",WHITE),lp(d(24),d(24)));gap(albums,0,3);
        albums.addView(one("相册 / 文件",12,WHITE,false));
        press(albums,"相册和文件",v->imports());flex(shutterRow,albums,d(60));
        a.shutter=one("",12,WHITE,true);a.shutter.setEnabled(false);
        a.shutter.setBackground(shutter(false));
        press(a.shutter,"拍照，长按录制最长 10 秒无声视频",v->{
            if(a.recorder.active()){a.recorder.finish(true,true);return;}
            a.shoot();
        });
        a.shutter.setOnLongClickListener(v->{
            if(a.shooting)return true;
            a.recorder.start(true);return true;
        });
        a.shutter.setOnTouchListener((v,e)->{
            int action=e.getActionMasked();
            if(action==MotionEvent.ACTION_DOWN)v.animate().scaleX(.91f).scaleY(.91f).setDuration(85).start();
            if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){
                v.animate().scaleX(1).scaleY(1).setDuration(120).start();
                if(a.recorder.filming())a.recorder.releaseFinger();
            }
            return false;
        });
        shutterRow.addView(a.shutter,lp(d(61),d(61)));
        LinearLayout tray=stack();count=one("",13,GREEN,true);
        count.setMinWidth(d(32));count.setBackground(bg(0xffdfebd2,18));count.setPadding(d(7),0,d(7),0);
        tray.addView(count,lp(-2,d(23)));gap(tray,0,4);
        tray.addView(one("复核素材",12,WHITE,false));press(tray,"复核素材",v->openTray());flex(shutterRow,tray,d(60));
        bottom.addView(shutterRow,lp(-1,-2));
        caption=one("轻触拍照，长按录制无声短片",11,0xdff7f9ed,false);bottom.addView(caption,lp(-1,d(18)));
        magnification=new ZoomReadout(a);
        ui.addView(magnification,at(-1,-1,Gravity.CENTER));
        bottom.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            if(v==bottom)magnification.place(l,t,wide);
        });
        ui.addView(bottom);layout();refreshCount();a.liveButton();
    }
    private ImageView arrow(LinearLayout l){
        ImageView arrow=icon("chevron",WHITE);arrow.setRotation(180);gap(l,5,0);l.addView(arrow,lp(d(12),d(12)));return arrow;
    }
    private Drawable shutter(boolean recording){
        GradientDrawable rim=bg(0x40172c24,40);rim.setStroke(d(2),WHITE);
        GradientDrawable core=bg(recording?0xffed6b52:0xfff3f6e6,recording?8:40);
        LayerDrawable out=new LayerDrawable(new Drawable[]{rim,core});int pad=d(recording?17:6);
        out.setLayerInset(1,pad,pad,pad,pad);
        return out;
    }
    void state(){
        if(quick==null)return;
        for(TextView t:new TextView[]{quick,single}){
            boolean chosen=(t==quick)==a.quick;
            t.setBackground(chosen?bg(WHITE,12):null);t.setSelected(chosen);
            t.setTextColor(chosen?GREEN:MUTED);t.setTypeface(chosen?Typeface.DEFAULT_BOLD:Typeface.DEFAULT);
        }
        time.setEnabled(a.quick);
        time.setContentDescription(a.quick?"开始或暂停本机追踪":"单张识别，拍照后确认鸟种");
        if(!a.live)time.setText(a.quick?"开启实时识别":"单张 · 拍后识别");
        else time.setText("本机追踪 · 60 秒");
        if(!a.live)status(a.quick?"实时识别未开启":"快门前不取样");
        if(panel==2)rebuild(2);
    }
    void counter(int seconds){if(time!=null)time.setText("本机追踪 · "+seconds+" 秒");}
    void status(String label){
        last=label;
        if(readout==null)return;
        String bird=a.live?a.overlay.target():"";
        String line=!bird.isEmpty()?bird:
            !a.live&&!a.shooting?(a.quick?"实时未开启":"拍后识别"):
            label.startsWith("正在寻找")||label.startsWith("实时识别中")?"正在寻找":
            label.startsWith("关注区")?"关注区":label.split(" · ")[0];
        if(!line.contentEquals(readout.getText())){
            readout.setText(line);
            clues.setContentDescription("画面线索，"+line+"，点按展开");
        }
        if(panel==2&&clueStatus!=null)clueStatus.setText(bird.isEmpty()?label:bird+" · 拍照核对");
        if(label.contains("暂不可用")||label.contains("已暂停")||label.contains("未完成")||label.contains("不可用"))note(label);
    }
    void zoomChanged(){
        if(panelZoom!=null)panelZoom.sync();
        if(magnification!=null)magnification.showRatio(a.zoom);
    }
    void interruptGlide(){if(panelZoom!=null)panelZoom.stop();}
    void stopZoom(){
        interruptGlide();
        if(magnification!=null)magnification.clear();
    }
    void fold(){
        if(tool!=null){bottom.removeView(tool);tool=null;}
        if(clueArrow!=null){clueArrow.setRotation(180);zoomArrow.setRotation(180);}
        stopZoom();panelZoom=null;clueStatus=null;panel=0;
    }
    boolean collapse(){if(panel==0)return false;fold();return true;}
    private void toggle(int n){
        if(a.shooting||a.paused||a.session==null)return;
        if(panel==n||n==2&&panel==3)fold();else rebuild(n);
    }
    private void rebuild(int n){
        fold();hide.run();panel=n;
        if(n==1)zoomArrow.setRotation(0);else clueArrow.setRotation(0);
        LinearLayout box=stack();box.setClickable(true);
        if(n==1){
            panelZoom=new ZoomPanel(a,this::fold);
            box.addView(panelZoom,lp(-1,-2));
        }else{
            boolean sound=n==3;
            box.setBackground(bg(night?0xf5101f1d:0xf4f4f7ef,17));box.setPadding(d(7),d(6),d(7),d(6));
            LinearLayout seg=a.line();
            for(int i=0;i<2;i++){
                boolean mic=i==1;
                String label=mic?"声音线索":"画面线索";
                LinearLayout v=a.line();
                v.addView(icon(mic?"mic":"scan",green),lp(d(17),d(17)));gap(v,5,0);
                v.addView(one(label,13,green,sound==mic));
                if(mic==sound)v.setBackground(bg(tile,12));
                press(v,label,b->{if(mic!=sound)rebuild(mic?3:2);});
                flex(seg,v,d(39));
            }
            box.addView(seg,lp(-1,-2));gap(box,0,5);
            LinearLayout info=a.line();info.setPadding(d(6),0,0,0);
            String target=a.live?a.overlay.target():"";
            clueStatus=text(sound?"仅本机保存 · 最长 60 秒":target.isEmpty()?last:target+" · 拍照核对",12,ink,false);
            clueStatus.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
            clueStatus.setMaxLines(2);clueStatus.setEllipsize(TextUtils.TruncateAt.END);
            flex(info,clueStatus,d(44));gap(info,5,0);
            if(sound){
                info.addView(action("导入",false,v->a.route("audio")));
                gap(info,5,0);
                info.addView(action("录音",true,v->microphone()));
            }else{
                info.addView(action(a.live?"停止":"开启",true,v->{
                    if(a.live)a.disableLive();else a.enableLive(true);
                }));
            }
            box.addView(info,lp(-1,-2));
        }
        tool=box;LinearLayout.LayoutParams p=lp(-1,-2);p.bottomMargin=d(8);
        bottom.addView(tool,bottom.indexOfChild(handle),p);
        if(android.animation.ValueAnimator.areAnimatorsEnabled()){
            tool.setAlpha(.3f);tool.setTranslationY(d(6));
            tool.animate().alpha(1).translationY(0).setDuration(155).start();
        }
    }
    void note(String message){
        if(receipt==null||a.broken||a.paused)return;
        lastSaved=null;receipt.setClickable(false);receipt.setFocusable(false);receipt.setContentDescription(message);
        receipt.setText(message);receipt.setVisibility(View.VISIBLE);receipt.setCompoundDrawables(null,null,null,null);
        a.main.removeCallbacks(hide);a.main.postDelayed(hide,4100);
    }
    void refreshCount(){
        a.io.post(()->{
            int n=a.tray.count();
            a.main.post(()->{if(count!=null){count.setText(""+n);((View)count.getParent()).setContentDescription("复核素材，"+n+" 份");}});
        });
    }
    void beforePhoto(){
        hide.run();stopZoom();
        if(panel!=1||shortView)fold();
    }
    void receipt(File file){
        refreshCount();
        boolean photo=file.getName().endsWith(".jpg");
        note((photo?"照片":file.getName().endsWith(".mp4")?"短片":"鸟鸣")+"已保存　·　点此复核  ›");
        if(receipt==null||!a.foreground||receipt.getVisibility()!=View.VISIBLE)return;
        lastSaved=file;receipt.setClickable(true);receipt.setFocusable(true);
        if(photo){
            TextView target=receipt;
            a.io.post(()->{
                Bitmap b=miniature(file);
                if(b!=null)a.main.post(()->{
                    if(receipt!=target||lastSaved!=file||target.getVisibility()!=View.VISIBLE)return;
                    BitmapDrawable thumb=new BitmapDrawable(a.getResources(),b);
                    thumb.setBounds(0,0,Math.max(1,d(30)*b.getWidth()/Math.max(b.getWidth(),b.getHeight())),Math.max(1,d(30)*b.getHeight()/Math.max(b.getWidth(),b.getHeight())));target.setCompoundDrawablePadding(d(9));
                    target.setCompoundDrawables(thumb,null,null,null);
                });
            });
        }
    }
    Bitmap miniature(File file){
        try{
            return ImageDecoder.decodeBitmap(ImageDecoder.createSource(file),(decoder,info,source)->{
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                decoder.setTargetSampleSize(Math.max(1,Math.max(w,h)/160));
            });
        }catch(Exception|OutOfMemoryError unavailable){
            BitmapFactory.Options options=new BitmapFactory.Options();
            options.inSampleSize=16;
            try{return BitmapFactory.decodeFile(file.getPath(),options);}
            catch(RuntimeException|OutOfMemoryError failure){return null;}
        }
    }
    void permission(boolean granted){
        micGranted=granted;
        if(a.foreground&&a.session!=null)ready();
    }
    void ready(){
        state();
        if(micGranted==null)return;
        boolean ok=micGranted;micGranted=null;
        rebuild(3);
        if(ok)microphone();else note("未授权麦克风，可导入已有录音");
    }
    void microphone(){
        if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            a.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC);
            return;
        }
        a.recorder.start(false);
    }
    void recording(String line){
        boolean active=line!=null;
        if(active&&handle.getVisibility()==View.VISIBLE){
            hide.run();handle.setVisibility(View.GONE);
            a.shutter.setBackground(shutter(true));
            a.shutter.setContentDescription("停止录制");
            time.setEnabled(false);quick.setEnabled(false);single.setEnabled(false);
        }else if(!active){
            handle.setVisibility(View.VISIBLE);
            a.shutter.setBackground(shutter(false));
            a.shutter.setContentDescription("拍照，长按录制最长 10 秒无声视频");
            time.setEnabled(true);quick.setEnabled(true);single.setEnabled(true);
        }
        caption.setVisibility(active||!shortView?View.VISIBLE:View.GONE);
        caption.setText(active?line:"轻触拍照，长按录制无声短片");
        caption.setTextColor(active?WHITE:0xdff7f9ed);
        if(!active)state();
    }
    void sleep(){
        fold();bottom.setVisibility(View.INVISIBLE);time.setVisibility(View.INVISIBLE);
        curtain.setVisibility(View.GONE);
        modeBar.setVisibility(View.INVISIBLE);
        TextView sleep=action("继续取景",true,v->a.suspendView());
        ui.addView(sleep,at(d(135),d(48),Gravity.CENTER));
    }
    void resizeSheet(){a.root.post(()->{if(sheet!=null&&sheet.isShowing())sheet.resize();});}
    void loading(){
        curtain.setText("正在打开相机…");curtain.setVisibility(View.VISIBLE);
    }
    void firstFrame(){
        if(curtain.getVisibility()==View.VISIBLE)curtain.setVisibility(View.GONE);
    }
    void failed(){
        if(sheet!=null&&!a.showingTray)sheet.dismiss();
        fold();ui.setVisibility(View.GONE);
        curtain.setText("取景已中断");curtain.setVisibility(View.VISIBLE);
    }
    void pause(){
        stopZoom();
        if(a.shutter!=null)a.shutter.cancelLongPress();
        if(sheet!=null&&!a.showingTray)sheet.dismiss();
    }
    void dispose(){
        stopZoom();
        if(sheet!=null){sheet.setOnDismissListener(null);sheet.dismiss();}
        a.main.removeCallbacks(hide);
    }
    void settings(){
        if(a.shooting||a.session==null||a.paused)return;
        fold();CameraSheet s=dialog("相机设置");
        if(a.lenses.size()>1)s.item("切换镜头",a.lensName+" "+(a.index+1),"scan",()->{
            a.index=(a.index+1)%a.lenses.size();a.full=false;a.restart();
        });
        String pixels=a.jpeg.getWidth()+" × "+a.jpeg.getHeight();
        s.item(a.standard.equals(a.maximum)?"拍摄尺寸":a.full?"高清 · 切回标准":"标准 · 切换高清",pixels,"image",
            a.standard.equals(a.maximum)?null:()->{a.full=!a.full;a.restart();});
        s.item(a.roi?"关注区 · 切回全画幅":"全画幅 · 只看中央",a.roi?"开启":"关闭","scan",()->{
            a.roi=!a.roi;a.overlay.setRoi(a.roi);note(a.roi?"追踪时只筛选中央区域":"已切回全画幅");
        });
        if(a.highEv>a.lowEv){
            LinearLayout row=a.line();
            TextView reset=action("",false,v->{});reset.setMinWidth(d(89));
            SeekBar bar=new SeekBar(a);bar.setMax(a.highEv-a.lowEv);bar.setProgress(a.evStep-a.lowEv);
            reset.setText(String.format(Locale.US,"EV %+.1f",a.evStep*a.evUnit));
            reset.setContentDescription("重置曝光补偿");reset.setOnClickListener(v->bar.setProgress(-a.lowEv));
            bar.setContentDescription("曝光补偿");
            bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
                public void onStartTrackingTouch(SeekBar b){}
                public void onStopTrackingTouch(SeekBar b){}
                public void onProgressChanged(SeekBar b,int p,boolean user){
                    a.evStep=p+a.lowEv;reset.setText(String.format(Locale.US,"EV %+.1f",a.evStep*a.evUnit));
                    a.overlay.reset();a.schedule();
                }
            });
            row.addView(reset);flex(row,bar,d(52));s.body.addView(row,lp(-1,d(56)));
        }
        s.item("使用系统相机","","image",()->a.leave(Viewfinder.SYSTEM));
        s.show();
    }
    private void imports(){
        if(a.shooting)return;
        fold();CameraSheet s=dialog("相册与文件");
        s.item("相册选图","照片识别","image",()->a.route("album"));
        s.item("视频选帧","选择清晰的一帧","video",()->a.route("video"));
        s.item("导入录音","选择鸟鸣片段","mic",()->a.route("audio"));
        s.item("批量识别","最多 8 张","journal",()->a.route("fs:tray"));
        s.show();
    }
    CameraSheet dialog(String title){
        if(sheet!=null)sheet.dismiss();
        return sheet=new CameraSheet(this,title);
    }
    void openTray(){
        if(a.shooting||a.showingTray||a.isFinishing())return;
        hide.run();fold();a.showingTray=true;
        if(!a.trayOnly&&!a.broken){a.live=false;state();a.closeCamera();}
        CameraSheet s=dialog("复核素材");
        s.setOnDismissListener(d->{
            a.showingTray=false;
            if(a.isFinishing()||a.isDestroyed())return;
            if(a.trayOnly)a.finish();else if(a.foreground&&!a.paused&&!a.broken)a.open();
        });
        s.tray();s.show();
    }
    void export(File item){
        if(a.saving)return;
        String name=item.getName();
        String type=name.endsWith(".jpg")?"image/jpeg":name.endsWith(".mp4")?"video/mp4":"audio/mp4";
        try{
            a.saving=true;export=item;
            a.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(type)
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"羽迹-"+item.lastModified()+name.substring(name.lastIndexOf('.'))),SAVE);
        }catch(Exception e){a.saving=false;export=null;result("无法打开保存位置");}
    }
    private void result(String message){Toast.makeText(a,message,Toast.LENGTH_SHORT).show();}
    void finishExport(int code,Intent data){
        File src=export;export=null;
        android.net.Uri target=data==null?null:data.getData();
        if(!a.saving||src==null||code!=Activity.RESULT_OK||!MediaReview.valid(target)){
            a.saving=false;result("已取消，原件仍在复核素材");return;
        }
        a.io.post(()->{
            try(InputStream in=new FileInputStream(src);OutputStream out=a.getContentResolver().openOutputStream(target,"wt")){
                byte[] buffer=new byte[65536];
                for(int n;(n=in.read(buffer))!=-1;)out.write(buffer,0,n);
                out.flush();
            }catch(Exception error){
                a.main.post(()->{a.saving=false;result("另存失败，原件仍在复核素材");});return;
            }
            a.main.post(()->{a.saving=false;result("已另存原件");});
        });
    }
}
