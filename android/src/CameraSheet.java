package cn.yuji.field;

import android.app.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.view.*;
import android.widget.*;
import java.io.File;
import java.text.SimpleDateFormat;
import java.util.*;
import static cn.yuji.field.CameraUi.*;

/** A modal window owns all gestures. Scrolling never reaches the live camera behind it. */
final class CameraSheet extends Dialog {
    private final CameraUi ui;
    private final Viewfinder a;
    private final ScrollView scroll;
    private final LinearLayout card;
    final LinearLayout body;
    private volatile int batch;
    private final SimpleDateFormat stamp=new SimpleDateFormat("M 月 d 日  HH:mm:ss",Locale.CHINA);
    private int d(int px){return a.dp(px);}
    CameraSheet(CameraUi camera,String title){
        super(camera.a,android.R.style.Theme_Material_Light_Dialog_NoActionBar);
        a=camera.a;ui=camera;
        Window window=getWindow();
        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        window.setGravity(Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        window.setDimAmount(.36f);
        card=ui.stack();card.setPadding(d(16),d(10),d(16),d(14));
        GradientDrawable bg=ui.bg(ui.paper,0);
        float r=d(23);bg.setCornerRadii(new float[]{r,r,r,r,0,0,0,0});card.setBackground(bg);
        LinearLayout header=a.line();
        TextView label=ui.one(title,19,ui.ink,true);label.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        ui.flex(header,label,d(48));
        ImageView close=ui.icon("close",ui.green);close.setPadding(d(12),d(12),d(12),d(12));
        header.addView(ui.press(close,"关闭",v->dismiss()),lp(d(44),d(44)));card.addView(header,lp(-1,-2));
        scroll=new ScrollView(a);
        body=ui.stack();scroll.addView(body);card.addView(scroll,lp(-1,-2));
        setContentView(card);setCanceledOnTouchOutside(true);
        header.setOnTouchListener(new View.OnTouchListener(){
            float from;
            public boolean onTouch(View v,MotionEvent e){
                if(e.getActionMasked()==MotionEvent.ACTION_DOWN)from=e.getRawY();
                if(e.getActionMasked()==MotionEvent.ACTION_UP&&e.getRawY()-from>d(48))dismiss();
                return true;
            }
        });
    }
    @Override public void show(){super.show();resize();}
    void resize(){
        int w=Math.min(d(540),a.root.getWidth()-a.root.getPaddingLeft()-a.root.getPaddingRight());
        int h=a.root.getHeight()-a.root.getPaddingTop()-a.root.getPaddingBottom();
        if(w<1||h<1)return;
        body.measure(View.MeasureSpec.makeMeasureSpec(Math.max(1,w-d(32)),View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
        scroll.setLayoutParams(lp(-1,Math.min(body.getMeasuredHeight(),Math.max(d(60),(int)(h*.73f)-d(72)))));
        getWindow().setLayout(w,-2);
    }
    void item(String title,String detail,String art,Runnable action){
        LinearLayout line=row(title,detail,ui.icon(art,ui.green));
        if(action!=null)ui.press(line,title,v->{dismiss();action.run();});
    }
    private LinearLayout row(String title,String detail,View glyph){
        LinearLayout line=a.line();line.setPadding(d(10),d(6),d(9),d(6));
        line.setBackground(ui.bg(ui.tile,13));
        LinearLayout.LayoutParams p=lp(-1,d(56));p.topMargin=d(5);
        body.addView(line,p);
        line.addView(glyph,lp(d(23),d(23)));
        TextView titleView=ui.one(title,14,ui.ink,true);
        titleView.setGravity(Gravity.CENTER_VERTICAL|Gravity.START);titleView.setPadding(d(9),0,0,0);
        ui.flex(line,titleView,-1);
        if(!detail.isEmpty()){
            TextView aside=ui.one(detail,12,ui.muted,false);aside.setMaxWidth(d(115));line.addView(aside);
        }
        return line;
    }
    void tray(){
        int id=++batch;
        body.removeAllViews();
        TextView loading=ui.text("正在读取本机原件…",14,ui.muted,false);
        body.addView(loading,lp(-1,d(85)));
        a.io.post(()->{
            java.util.List<File> files=a.tray.files();
            a.main.post(()->{
                if(!isShowing()||id!=batch)return;
                body.removeAllViews();
                TextView desc=ui.text(files.isEmpty()?"还没有素材。拍照或录制后在这里复核。":
                    "本机原件 · "+files.size()+" 份。点素材开始复核。原件不随观察备份，可单独另存。",13,ui.muted,false);
                desc.setGravity(Gravity.START);desc.setPadding(d(4),d(2),0,d(9));
                body.addView(desc,lp(-1,-2));
                next(files,0,id);scroll.scrollTo(0,0);resize();
            });
        });
    }
    private void next(java.util.List<File> files,int first,int id){
        int end=Math.min(files.size(),first+10);
        for(int i=first;i<end;i++){
            File f=files.get(i);String name=f.getName();
            boolean photo=name.endsWith(".jpg"),movie=name.endsWith(".mp4");
            LinearLayout line=a.line();line.setBackground(ui.bg(ui.tile,14));line.setPadding(d(9),0,d(4),0);
            LinearLayout.LayoutParams p=lp(-1,d(69));p.topMargin=d(6);
            body.addView(line,p);
            LinearLayout open=a.line();
            ImageView img=ui.icon(photo?"image":movie?"video":"mic",ui.green);
            img.setClipToOutline(true);img.setBackground(ui.bg(ui.soft,9));
            img.setPadding(d(11),d(11),d(11),d(11));open.addView(img,lp(d(44),d(44)));
            if(photo)a.io.post(()->{
                if(id!=batch)return;
                Bitmap b=ui.miniature(f);
                if(b!=null)a.main.post(()->{
                    if(!isShowing()||id!=batch)return;
                    img.clearColorFilter();img.setPadding(0,0,0,0);
                    img.setScaleType(ImageView.ScaleType.CENTER_CROP);img.setImageBitmap(b);
                });
            });
            String title=photo?"照片识别":movie?"视频选帧":"鸟鸣选段";
            LinearLayout names=ui.stack();names.setPadding(d(9),0,0,0);
            TextView titleView=ui.one(title,14,ui.ink,true);titleView.setGravity(Gravity.START);
            names.addView(titleView,lp(-1,-2));
            TextView subtitle=ui.one(stamp.format(new Date(f.lastModified())),11,ui.muted,false);subtitle.setGravity(Gravity.START);subtitle.setPadding(0,d(3),0,0);
            names.addView(subtitle,lp(-1,-2));
            ui.flex(open,names,-2);ui.flex(line,ui.press(open,title+" "+subtitle.getText(),v->{
                if(!a.saving){a.use(f);dismiss();}
            }),-1);
            line.addView(ui.action("另存",false,v->ui.export(f)),lp(-2,d(44)));
            TextView remove=ui.one("移除",12,ui.night?0xffffb4aa:0xff983831,false);
            line.addView(ui.press(remove,"移除"+title,v->{
                if(a.saving)return;
                new AlertDialog.Builder(a).setTitle("删除这份本机原件？")
                    .setMessage("这可能是唯一的原件。删除后不可恢复。已加入观察的副本不会受影响。")
                    .setNegativeButton("保留",null).setPositiveButton("删除原件",(dlg,which)->{
                        if(!f.delete())Toast.makeText(a,"未能删除，请重试",Toast.LENGTH_SHORT).show();
                        tray();ui.refreshCount();
                    }).show();
            }),lp(d(46),d(44)));
        }
        if(end<files.size())body.addView(ui.action("再看 10 份",false,v->{
            body.removeView(v);next(files,end,id);resize();
        }),lp(-1,d(48)));
    }
}
