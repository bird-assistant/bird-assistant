package cn.yuji.field;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** Optional, system-scheduled, one anonymous unread timestamp per check.
 * No boot receiver, persistent process, refresh-token rotation or message cache. */
public final class MessageCheck extends JobService {
    private static final int JOB=51021;
    private static final String CHANNEL="yuji.unread";
    private static volatile int started;
    private static volatile int generation;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private FutureTask<Void> task;
    private JobParameters current;

    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("inbox-reminders",MODE_PRIVATE);}
    private static String enabled(Context c){return prefs(c).getString("member","");}
    private static NotificationManager notices(Context c){return c.getSystemService(NotificationManager.class);}
    static boolean permission(Context c){
        return Build.VERSION.SDK_INT<33||c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
            ==PackageManager.PERMISSION_GRANTED;
    }
    private static boolean allowed(Context c){
        NotificationChannel ch=notices(c).getNotificationChannel(CHANNEL);
        return permission(c)&&notices(c).areNotificationsEnabled()&&
            (ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
    }
    static String state(Context c,String member){
        if(member==null||!member.equals(enabled(c)))return "off";
        if(!allowed(c))return "blocked";
        return c.getSystemService(JobScheduler.class).getPendingJob(JOB)!=null?"on":"paused";
    }
    private static boolean schedule(Context c){
        JobInfo job=new JobInfo.Builder(JOB,new ComponentName(c,MessageCheck.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(30*60*1000L,10*60*1000L).build();
        return c.getSystemService(JobScheduler.class).schedule(job)==JobScheduler.RESULT_SUCCESS;
    }
    static void visible(Context c,boolean showing){
        started=Math.max(0,started+(showing?1:-1));
        generation++;
        if(showing)notices(c).cancel(JOB);
    }
    static synchronized void returned(Context c,String owner){
        if(enabled(c).isEmpty())return;
        if(owner==null||!owner.equals(enabled(c))){clear(c);return;}
        if("paused".equals(state(c,owner)))schedule(c);
    }
    static synchronized boolean enable(Context c,String owner,long baseline){
        if(!allowed(c))return false;
        NotificationChannel ch=new NotificationChannel(CHANNEL,"鸟友消息",NotificationManager.IMPORTANCE_DEFAULT);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        notices(c).createNotificationChannel(ch);
        if(!allowed(c)||!schedule(c))return false;
        generation++;
        prefs(c).edit().putString("member",owner).putLong("last",baseline).apply();
        return true;
    }
    static synchronized void clear(Context c){
        generation++;
        prefs(c).edit().clear().apply();
        c.getSystemService(JobScheduler.class).cancel(JOB);
        notices(c).cancel(JOB);
    }
    private void deliver(String member,long stamp){
        if(!UnreadCursor.fresh(stamp,prefs(this).getLong("last",0),member,enabled(this),started>0))return;
        if(!allowed(this))return;
        Intent open=new Intent(this,Main.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap=PendingIntent.getActivity(this,JOB,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n=new Notification.Builder(this,CHANNEL).setContentTitle("羽迹")
            .setContentText("有新的鸟友消息，打开羽迹查看").setVisibility(Notification.VISIBILITY_PRIVATE)
            .setSmallIcon(getResources().getIdentifier("message_mark","drawable",getPackageName()))
            .setContentIntent(tap).setCategory(Notification.CATEGORY_MESSAGE).setAutoCancel(true).build();
        notices(this).notify(JOB,n);
        prefs(this).edit().putLong("last",stamp).apply();
    }
    private boolean valid(int session){
        return generation==session&&started==0&&!Thread.currentThread().isInterrupted();
    }
    @Override public boolean onStartJob(JobParameters args){
        String owner=enabled(this);
        int session=generation;
        if(started>0||owner.isEmpty()||!allowed(this))return false;
        current=args;
        task=new FutureTask<>(()->{
            long next=0;
            try{
                SessionVault vault=new SessionVault(this);
                if(valid(session)&&vault.exists()){
                    JSONObject grant=vault.load();
                    String access=UnreadCursor.access(grant,owner,System.currentTimeMillis()/1000L);
                    if(access!=null&&valid(session)){
                        String stamp=Social.list("android/unread",access).getString("latest");
                        if(valid(session))next=UnreadCursor.read(stamp);
                    }
                }
            }catch(Exception unavailable){/* Wait for the next scheduled check or foreground login. */}
            final long latest=next;
            ui.post(()->{
                if(current!=args)return;
                try{
                    if(valid(session)&&latest>0)deliver(owner,latest);
                }catch(RuntimeException unavailable){/* Permission or channel changed. */}
                finally{current=null;task=null;jobFinished(args,false);}
            });
            return null;
        });
        new Thread(task,"yuji-unread").start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters args){
        current=null;
        if(task!=null){task.cancel(true);task=null;}
        return false;
    }
}
