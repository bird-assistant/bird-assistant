package cn.yuji.field;

import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import java.io.*;
import java.util.*;
import org.json.*;

/** User-selected documents only. One decoder and one inference at a time on the model worker. */
final class ReviewBatch {
    static final int REQUEST=142, MAX=8;
    private final Main host;
    private volatile int job;
    private int pickerJob, limit;
    ReviewBatch(Main host){this.host=host;}

    void open(int ticket,int remaining){
        if(ticket<=0)return;
        job=pickerJob=ticket;
        limit=Math.min(MAX,remaining);
        try{MediaPicker.multiple(host,REQUEST);}
        catch(RuntimeException e){finish(ticket,"unavailable");}
    }
    void cancel(int ticket){if(ticket==job)job=0;}
    void shutdown(){job=0;}
    private void send(int id,String state,int count,JSONObject item){
        if(job!=id)return;
        try{host.event("reviewBatch",new JSONObject().put("id",id).put("state",state)
            .put("count",count).put("item",item));}
        catch(JSONException ignored){}
    }
    private void finish(int id,String state){send(id,state,0,null);cancel(id);}

    void picked(int result,Intent data){
        final int id=pickerJob;
        pickerJob=0;
        if(id<=0||id!=job)return;
        if(result!=Activity.RESULT_OK||data==null){finish(id,"cancel");return;}
        LinkedHashSet<Uri> uris=new LinkedHashSet<>();
        try{
            ClipData clips=data.getClipData();
            if(clips!=null&&clips.getItemCount()>limit){finish(id,"limit");return;}
            if(data.getData()!=null)uris.add(data.getData());
            if(clips!=null)for(int i=0;i<clips.getItemCount();i++)uris.add(clips.getItemAt(i).getUri());
            if(uris.size()>limit){finish(id,"limit");return;}
            if(uris.isEmpty())throw new IllegalArgumentException();
            for(Uri uri:uris)if(!MediaReview.valid(uri))throw new IllegalArgumentException();
        }catch(RuntimeException e){finish(id,"invalid");return;}
        send(id,"start",uris.size(),null);
        host.worker.execute(()->{
            for(Uri uri:uris){
                if(job!=id)return;
                inspect(id,uri,null);
            }
            finish(id,"done");
        });
    }
    void revisit(String path,int id){
        if(id<=0)return;
        job=id;
        host.worker.execute(()->{
            if(job==id)inspect(id,null,path);
            finish(id,"done");
        });
    }
    private void inspect(int id,Uri uri,String path){
        Bitmap image=null;
        File pending=null;
        try{
            ImageDecoder.Source src;
            if(uri!=null)src=ImageDecoder.createSource(host.getContentResolver(),uri);
            else if(path!=null&&path.matches("local/"+Main.PHOTO))
                src=ImageDecoder.createSource(new File(host.getFilesDir(),path.substring(6)));
            else if("mandarin-water.jpg".equals(path)||"common-kingfisher.jpg".equals(path))
                src=ImageDecoder.createSource(host.getAssets(),path);
            else throw new IOException();
            image=host.decode(src);
            if(job!=id)return;
            if(uri!=null){
                pending=new File(host.getFilesDir(),UUID.randomUUID()+".jpg");
                path="local/"+pending.getName();
                try(FileOutputStream out=new FileOutputStream(pending)){
                    if(!image.compress(Bitmap.CompressFormat.JPEG,90,out))throw new IOException();
                }
            }
            JSONObject item=host.analysis.inspect(host.getAssets(),image,path);
            if(job==id){
                send(id,"item",0,item);
                pending=null;
            }
        }catch(Exception|OutOfMemoryError e){send(id,"failed",0,null);}
        finally{
            if(image!=null)image.recycle();
            if(pending!=null)pending.delete();
        }
    }
}
