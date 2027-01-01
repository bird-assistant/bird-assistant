"""Run the actual ReviewBatch worker against deterministic Android, picker and decoder doubles.
No device, user media, network or model required. Set JSON_JAR to the org.json test jar.
"""
import os
from pathlib import Path
import subprocess
import tempfile

sources = {
    'android/app/Activity.java': 'package android.app; public class Activity { public static final int RESULT_OK=-1; }',
    'android/net/Uri.java': '''package android.net;
public class Uri {
  public final String id;
  public Uri(String s){id=s;}
  public int hashCode(){return id.hashCode();}
  public boolean equals(Object o){return o instanceof Uri&&id.equals(((Uri)o).id);}
}''',
    'android/content/ClipData.java': '''package android.content;
import android.net.Uri;
public class ClipData {
  Uri[] items;
  public ClipData(Uri... uris){items=uris;}
  public int getItemCount(){return items.length;}
  public ClipData getItemAt(int n){return new ClipData(items[n]);}
  public Uri getUri(){return items[0];}
}''',
    'android/content/Intent.java': '''package android.content;
import android.net.Uri;
public class Intent {
  private final Uri first;
  private final ClipData clips;
  public Intent(Uri a,ClipData b){first=a;clips=b;}
  public Uri getData(){return first;}
  public ClipData getClipData(){return clips;}
}''',
    'android/graphics/ImageDecoder.java': '''package android.graphics;
import android.net.Uri;
public class ImageDecoder {
  public static class Source {public String name; Source(String s){name=s;}}
  public static Source createSource(Object resolver,Uri uri){return new Source(uri.id);}
  public static Source createSource(Object assets,String name){return new Source(name);}
  public static Source createSource(java.io.File file){return new Source(file.getName());}
}''',
    'android/graphics/Bitmap.java': '''package android.graphics;
import java.io.*;
public class Bitmap {
  public enum CompressFormat {JPEG}
  public static int live;
  public final String name;
  public Bitmap(String name){this.name=name;assert ++live==1;}
  public boolean compress(CompressFormat c,int q,OutputStream out)throws IOException{
    out.write(42);return !name.equals("quota");
  }
  public void recycle(){assert --live==0;}
}''',
    'cn/yuji/field/ReviewTest.java': r'''package cn.yuji.field;
import android.net.Uri;
import android.content.*;
import android.graphics.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.Executor;
import org.json.*;

class MediaPicker {
    static boolean available=true;
    static void multiple(Main h,int id){assert id==142;if(!available)throw new IllegalStateException();}
}
class MediaReview {static boolean valid(Uri uri){return uri!=null&&!uri.id.equals("invalid");}}
class Main {
    static final String PHOTO="[a-f0-9-]{36}\\.(jpg|png|webp)";
    File root;
    Main analysis=this;
    ArrayList<String> events=new ArrayList<>();
    ArrayList<Runnable> jobs=new ArrayList<>();
    Executor worker=jobs::add;
    ReviewBatch batch=new ReviewBatch(this);
    JSONObject inspect(Object assets,Bitmap image,String path)throws Exception{
        if(image.name.equals("modelError"))throw new IOException();
        if(image.name.equals("stop"))batch.cancel(7);
        return new JSONObject().put("photo",path);
    }
    Bitmap decode(ImageDecoder.Source src)throws Exception{
        if(src.name.equals("missing"))throw new IOException();
        return new Bitmap(src.name);
    }
    File getFilesDir(){return root;}
    Object getAssets(){return this;}
    Object getContentResolver(){return this;}
    void event(String type,JSONObject value){
        assert type.equals("reviewBatch");
        events.add(value.optString("state")+value.optInt("count"));
    }
    void run(String expected,int files){
        for(Runnable r:jobs)r.run();
        jobs.clear();
        assert Bitmap.live==0;
        assert String.join(" ",events).equals(expected):events;
        assert root.list().length==files:Arrays.toString(root.list());
        events.clear();
    }
}
public class ReviewTest {
    public static void main(String[] argv){
        Main host=new Main();host.root=new File(argv[0]);
        ReviewBatch b=host.batch;
        Uri a=new Uri("a"),other=new Uri("b");
        b.open(1,8);b.picked(0,null);host.run("cancel0",0);
        b.open(2,1);b.picked(-1,new Intent(a,new ClipData(other)));host.run("limit0",0);
        b.open(3,8);b.picked(-1,new Intent(null,new ClipData(a,new Uri("invalid"))));host.run("invalid0",0);
        b.open(4,8);b.picked(-1,new Intent(a,new ClipData(new Uri("a"),other)));
        b.picked(-1,new Intent(a,null));host.run("start2 item0 item0 done0",2);
        b.open(5,8);b.picked(-1,new Intent(null,new ClipData(new Uri("missing"),new Uri("quota"),new Uri("modelError"),a)));
        host.run("start4 failed0 failed0 failed0 item0 done0",3);
        b.open(6,8);b.picked(-1,new Intent(a,null));b.cancel(6);host.run("start1",3);
        b.open(7,8);b.picked(-1,new Intent(null,new ClipData(new Uri("stop"),a)));host.run("start2",3);
        b.revisit("local/../unrelated",8);host.run("failed0 done0",3);
        b.revisit("local/"+host.root.list()[0],9);host.run("item0 done0",3);
        b.open(10,8);b.picked(-1,new Intent(a,null));b.shutdown();host.run("start1",3);
        MediaPicker.available=false;b.open(11,8);host.run("unavailable0",3);
        System.out.println("Batch cancellation, limits, deduplication, partial failure cleanup, local revisit and shutdown passed.");
    }
}''',
}

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    files=[]
    for path,source in sources.items():
        f=root/path
        f.parent.mkdir(parents=True,exist_ok=True)
        f.write_text(source,encoding='utf-8')
        files.append(str(f))
    jar=os.environ['JSON_JAR']
    batch=Path(__file__).resolve().parents[1]/'src/ReviewBatch.java'
    subprocess.run(['javac','-cp',jar,'-d',tmp,*files,str(batch)],check=True)
    media=root/'test-photos'
    media.mkdir()
    subprocess.run(['java','-ea','-cp',os.pathsep.join([tmp,jar]),'cn.yuji.field.ReviewTest',str(media)],check=True)
