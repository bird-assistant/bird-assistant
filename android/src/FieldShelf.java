package cn.yuji.field;

import android.graphics.BitmapFactory;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;
import org.json.*;

// Original media are immutable UUID files. Both indexes own references until explicitly released.
final class FieldShelf {
    final File folder;
    final AtomicFile snapshot;
    FieldShelf(File dir){
        folder=dir;
        snapshot=new AtomicFile(new File(dir,"shelf-v1.json"));
    }
    JSONObject load()throws Exception{
        final byte[] bytes;
        try{bytes=snapshot.readFully();}
        catch(FileNotFoundException e){
            if(snapshot.getBaseFile().exists())throw e;
            return null;
        }
        JSONObject value=new JSONObject(new String(bytes,StandardCharsets.UTF_8));
        if(value.getInt("format")!=1)throw new IOException();
        value.getJSONArray("records");
        value.getJSONArray("books");
        value.getJSONArray("memos");
        return value;
    }
    void retain(Set<String> used)throws Exception{
        JSONObject prior=load();
        if(prior!=null)Main.references(prior,used);
    }
    private File file(String path)throws IOException{
        if(!path.startsWith("local/")||!Main.privateMedia(path.substring(6)))throw new IOException();
        return new File(folder,path.substring(6));
    }
    void save(String text)throws Exception{
        if(text.length()>4000000)throw new IOException();
        JSONObject value=new JSONObject(text);
        if(value.getInt("format")!=1)throw new IOException();
        Set<String> paths=new HashSet<>();
        Main.references(value,paths);
        for(String name:paths)if(!file(name).isFile())throw new IOException();
        FileOutputStream out=snapshot.startWrite();
        try{out.write(text.getBytes(StandardCharsets.UTF_8));snapshot.finishWrite(out);}
        catch(Exception e){snapshot.failWrite(out);throw e;}
    }
    JSONObject audit(JSONObject state)throws Exception{
        Set<String> used=new HashSet<>();
        Main.references(state,used);retain(used);
        JSONArray lost=new JSONArray(),photos=new JSONArray();
        for(String key:used)if(!file(key).isFile()||file(key).length()==0)lost.put(key);
        File[] files=folder.listFiles();
        if(files==null)throw new IOException();
        Arrays.sort(files,(a,b)->Long.compare(b.lastModified(),a.lastModified()));
        for(File f:files){
            if(photos.length()>=24)break;
            if(!f.getName().matches(Main.PHOTO)||used.contains("local/"+f.getName())||!f.isFile())continue;
            BitmapFactory.Options opt=new BitmapFactory.Options();opt.inJustDecodeBounds=true;
            BitmapFactory.decodeFile(f.getAbsolutePath(),opt);
            if(opt.outWidth>0&&opt.outHeight>0)
                photos.put(new JSONObject().put("photo","local/"+f.getName()).put("time",f.lastModified())
                    .put("width",opt.outWidth).put("height",opt.outHeight));
        }
        return new JSONObject().put("missing",lost).put("photos",photos);
    }
    void export(OutputStream stream)throws Exception{
        if(stream==null)throw new IOException();
        JSONObject data=load();
        if(data==null)throw new IOException();
        Set<String> used=new TreeSet<>();Main.references(data,used);
        try(ZipOutputStream zip=new ZipOutputStream(new BufferedOutputStream(stream))){
            zip.setLevel(1);
            zip.putNextEntry(new ZipEntry("shelf.json"));zip.write(data.toString().getBytes(StandardCharsets.UTF_8));zip.closeEntry();
            byte[] buffer=new byte[65536];
            for(String name:used){
                try(InputStream in=new FileInputStream(file(name))){
                    zip.putNextEntry(new ZipEntry(name));
                    for(int n;(n=in.read(buffer))!=-1;)zip.write(buffer,0,n);
                    zip.closeEntry();
                }
            }
        }
    }
}
