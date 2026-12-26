package cn.yuji.field;

import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.*;
import android.net.Uri;
import android.os.*;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.Semaphore;
import static android.Manifest.permission.*;

// Foreground, one-shot fixes and visible XYZ tiles only. No account cookie or bearer token.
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
    private final Semaphore slots=new Semaphore(2,true);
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
        if(manager!=null)for(String source:new String[]{LocationManager.NETWORK_PROVIDER,LocationManager.GPS_PROVIDER}){
            if(source.equals(LocationManager.GPS_PROVIDER)&&(!precise||!allowed(ACCESS_FINE_LOCATION)))continue;
            try{
                if(!manager.isProviderEnabled(source))continue;
                manager.requestSingleUpdate(source,this,Looper.getMainLooper());
                active=true;
            }catch(SecurityException|IllegalArgumentException ignored){}
        }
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
    void attribution(){
        try{activity.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.openstreetmap.org/copyright")));}
        catch(ActivityNotFoundException ignored){}
    }
    byte[] tile(String path)throws Exception{
        if(!enabled||!path.matches("tiles/[0-9]{1,2}/[0-9]{1,6}/[0-9]{1,6}\\.png"))throw new IOException();
        String[] xyz=path.substring(6,path.length()-4).split("/");
        int z=Integer.parseInt(xyz[0]);
        if(z<2||z>18||Integer.parseInt(xyz[1])>=1<<z||Integer.parseInt(xyz[2])>=1<<z)throw new IOException();
        slots.acquire();
        try{
            if(!enabled)throw new IOException();
            File file=new File(directory,path.substring(6).replace('/','_'));
            if(file.isFile()&&file.lastModified()>System.currentTimeMillis())return Main.read(new FileInputStream(file),600000);
            HttpURLConnection c=(HttpURLConnection)new URL("https://tile.openstreetmap.org/"+path.substring(6)).openConnection();
            c.setRequestProperty("User-Agent","YujiField/0.5.2 (cn.yuji.field.studio; +https://github.com/bird-assistant/bird-assistant)");
            c.setConnectTimeout(4500);c.setReadTimeout(6500);c.setInstanceFollowRedirects(false);
            try{
                if(c.getResponseCode()!=200||!"image/png".equalsIgnoreCase(c.getContentType()))throw new IOException();
                byte[] bytes=Main.read(c.getInputStream(),600000);
                if(bytes.length<8||bytes[0]!=(byte)137||!enabled)throw new IOException();
                cache(file,bytes,c.getExpiration());
                return bytes;
            }finally{c.disconnect();}
        }finally{slots.release();}
    }
    private synchronized void cache(File file,byte[] bytes,long expiry){
        if(!enabled)return;
        directory.mkdirs();
        File[] files=directory.listFiles();
        if(files==null)return;
        if(files.length>=560){
            Arrays.sort(files,Comparator.comparingLong(File::lastModified));
            for(int i=0;i<files.length-500;i++)files[i].delete();
        }
        try{
            File temp=File.createTempFile("new","tmp",directory);
            try(FileOutputStream out=new FileOutputStream(temp)){out.write(bytes);}
            temp.setLastModified(Math.max(expiry,System.currentTimeMillis()+604800000L));
            if(!temp.renameTo(file))temp.delete();
        }catch(IOException ignored){}
    }
    synchronized void clear(){
        File[] files=directory.listFiles();
        if(files!=null)for(File f:files)f.delete();
    }
}
