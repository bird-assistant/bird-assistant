package cn.yuji.field;

import android.app.Dialog;
import android.content.*;
import android.net.Uri;
import android.view.*;
import android.widget.*;
import android.os.*;

/** Local-only system document picker. Its dialog lives above the unchanged observation draft. */
abstract class MediaReview extends Dialog {
    static final int VIDEO_FRAME=51, SOUND=52;
    final Main host;
    final Handler ui=new Handler(Looper.getMainLooper());
    final LinearLayout layout;
    final TextView status;
    final Button confirm;
    final LinearLayout actions;
    volatile boolean closed;
    boolean accepted;
    private boolean failed;

    static void pick(Main host,boolean video){
        try{
            host.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(video?"video/*":"audio/*")
                .putExtra(Intent.EXTRA_LOCAL_ONLY,true),video?VIDEO_FRAME:SOUND);
        }catch(Exception e){host.event("error","无法打开本机文件选择器");}
    }
    static boolean valid(Uri uri){
        return uri!=null&&"content".equals(uri.getScheme())&&!Transfers.AUTH.equals(uri.getAuthority());
    }
    int dp(int x){return Math.round(host.getResources().getDisplayMetrics().density*x);}
    MediaReview(Main owner,String title,String accept){
        super(owner,android.R.style.Theme_Material_NoActionBar);
        host=owner;
        layout=new LinearLayout(host);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(dp(12),dp(8),dp(12),dp(8));
        layout.setBackgroundColor(Viewfinder.INK);
        layout.setFitsSystemWindows(true);
        layout.addView(label(title));
        status=label("正在读取本机文件…");
        status.setTextSize(14);
        status.setTextColor(Viewfinder.GOLD);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        actions=new LinearLayout(host);
        actions.addView(button("取消",v->dismiss()),new LinearLayout.LayoutParams(0,-2,1));
        confirm=button(accept,v->accept());confirm.setEnabled(false);
        actions.addView(confirm,new LinearLayout.LayoutParams(0,-2,1));
        setContentView(layout);
        setCanceledOnTouchOutside(false);
    }
    TextView label(String s){
        TextView t=new TextView(host);t.setText(s);t.setGravity(Gravity.CENTER);
        t.setTextSize(16);t.setTextColor(Viewfinder.WHITE);t.setMinHeight(dp(36));return t;
    }
    Button button(String title,View.OnClickListener click){
        Button b=new Button(host);b.setText(title);b.setMinHeight(dp(48));b.setOnClickListener(click);return b;
    }
    SeekBar slider(String label,Runnable changed){
        SeekBar bar=new SeekBar(host);bar.setContentDescription(label);bar.setEnabled(false);
        bar.setMinimumHeight(dp(48));
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onStartTrackingTouch(SeekBar b){}
            public void onStopTrackingTouch(SeekBar b){}
            public void onProgressChanged(SeekBar b,int p,boolean user){if(user)changed.run();}
        });
        return bar;
    }
    static String clock(int ms){
        return String.format(java.util.Locale.US,"%d:%02d.%03d",ms/60000,ms/1000%60,ms%1000);
    }
    abstract void accept();
    abstract void release();
    void pause(){}
    void fail(String error){
        if(closed)return;
        failed=true;dismiss();host.event("error",error);
    }
    @Override public void dismiss(){
        if(closed)return;
        closed=true;
        ui.removeCallbacksAndMessages(null);
        release();
        super.dismiss();
        if(!accepted&&!failed)host.event("cancel","");
    }
}
