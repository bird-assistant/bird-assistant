package cn.yuji.field;

import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.*;
import android.os.*;
import java.io.*;
import java.util.*;
import static android.Manifest.permission.*;

// Foreground fixes. Retain cleanup for the old street cache during upgrades.
final class MapAccess implements LocationListener {
    static final int PERMISSION=58;
    final Activity activity;
    final LocationManager manager;
    final Handler handler=new Handler(Looper.getMainLooper());
    interface Listener {void result(String message);}
    final Listener listener;
    boolean locating=false,precise;
    final Runnable deadline=()->finish("timeout");
    volatile boolean enabled;
    private final File directory;
    MapAccess(Activity screen,Listener callback){
        activity=screen;listener=callback;
        manager=(LocationManager)screen.getSystemService(Context.LOCATION_SERVICE);
        directory=new File(screen.getCacheDir(),"street-v1");
    }
    boolean allowed(String p){return activity.checkSelfPermission(p)==PackageManager.PERMISSION_GRANTED;}
    void start(boolean exact){
        if(locating||activity.isFinishing())return;
        precise=exact;locating=true;
        if(!allowed(exact?ACCESS_FINE_LOCATION:ACCESS_COARSE_LOCATION)){
            activity.requestPermissions(exact?new String[]{ACCESS_COARSE_LOCATION,ACCESS_FINE_LOCATION}:new String[]{ACCESS_COARSE_LOCATION},PERMISSION);
        }else listen();
    }
    void listen(){
        if(!locating)return;
        if(!allowed(ACCESS_COARSE_LOCATION)){finish("denied");return;}
        boolean active=false;
        Location recent=null;
        if(manager!=null)for(String source:new String[]{LocationManager.NETWORK_PROVIDER,LocationManager.GPS_PROVIDER}){
            if(source.equals(LocationManager.GPS_PROVIDER)&&(!precise||!allowed(ACCESS_FINE_LOCATION)))continue;
            try{
                if(!manager.isProviderEnabled(source))continue;
                Location last=manager.getLastKnownLocation(source);
                if(last!=null&&SystemClock.elapsedRealtimeNanos()-last.getElapsedRealtimeNanos()<30000000000L&&
                   (!precise||last.getAccuracy()<=80f)&&
                   (recent==null||last.getAccuracy()<recent.getAccuracy()))recent=last;
                manager.requestSingleUpdate(source,this,Looper.getMainLooper());
                active=true;
            }catch(SecurityException|IllegalArgumentException ignored){}
        }
        if(recent!=null){onLocationChanged(recent);return;}
        if(active)handler.postDelayed(deadline,18000);else finish("off");
    }
    void finish(String message){
        if(!locating)return;
        locating=false;handler.removeCallbacks(deadline);
        try{if(manager!=null)manager.removeUpdates(this);}catch(SecurityException ignored){}
        if(message!=null)listener.result(message);
    }
    @Override public void onLocationChanged(Location l){
        if(!locating||l==null)return;
        if(SystemClock.elapsedRealtimeNanos()-l.getElapsedRealtimeNanos()>120000000000L){finish("timeout");return;}
        boolean coarse=!precise||!allowed(ACCESS_FINE_LOCATION);
        double n=coarse?100:100000;
        finish(String.format(Locale.US,"[%.5f,%.5f,%d]",Math.round(l.getLatitude()*n)/n,
                Math.round(l.getLongitude()*n)/n,Math.max(coarse?1000:1,Math.round(l.getAccuracy()))));
    }
    @Override public void onStatusChanged(String provider,int status,Bundle extras){}
    @Override public void onProviderEnabled(String provider){}
    @Override public void onProviderDisabled(String provider){}
    synchronized void clear(){
        File[] files=directory.listFiles();
        if(files!=null)for(File f:files)f.delete();
    }
}
