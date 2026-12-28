package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import org.json.*;

// Explicit, private snapshots. Not part of a journal ZIP, account backup, upload or session cache.
// The WebView may refer to staged handles only. Disk paths are generated here.
final class PostShelf {
    private static final int MB=1024*1024, LIMIT=96*MB, MAX=8;
    private static final String ID="[a-f0-9]{32}";
    private static final String[] SPECS={"device","lens","focal","aperture","exposure","iso","focusMode","lighting"};
    private final File root,cache;
    PostShelf(File storage,File cache){
        this.root=new File(storage,"discussion-drafts");
        this.cache=cache;
    }
    private static File[] entries(File dir)throws IOException{
        File[] children=dir.listFiles();
        if(children==null)throw new IOException();
        return children;
    }
    private static void remove(File dir)throws IOException{
        for(File f:entries(dir))if(!f.delete())throw new IOException();
        if(!dir.delete())throw new IOException();
    }
    private static String text(JSONObject source,String name,int max)throws Exception{
        String s=source.optString(name,"");
        if(s.length()>max)throw new Social.Failure(422);
        return s;
    }
    private static JSONObject spec(JSONObject input)throws Exception{
        JSONObject out=new JSONObject();
        if(input!=null)for(String k:SPECS)if(input.has(k))out.put(k,text(input,k,48));
        return out;
    }
    private static JSONArray attachments(JSONObject p)throws Exception{
        JSONArray items=p.getJSONArray("images");
        if(items.length()>9)throw new Social.Failure(422);
        for(int i=0;i<items.length();i++){
            String kind=items.getJSONObject(i).getString("kind");
            if(!kind.equals("photo")&&(items.length()>3||!kind.matches("audio|video")))throw new Social.Failure(422);
        }
        return items;
    }
    private static void write(File file,InputStream input)throws Exception{
        try(InputStream in=input;FileOutputStream out=new FileOutputStream(file)){
            DiscussionMedia.boundedCopy(in,out,16*MB);
            out.getFD().sync();
        }
        if(file.length()==0)throw new IOException();
    }
    private static String ext(String kind,String suffix)throws Exception{
        if(!suffix.matches(kind.equals("audio")?"mp3|m4a|aac|wav|ogg":"mp4|mov"))throw new Social.Failure(422);
        return suffix;
    }
    private static byte[] bytes(File file,int max)throws IOException{
        if(!file.isFile()||file.length()<=0||file.length()>max)throw new IOException();
        return Files.readAllBytes(file.toPath());
    }
    private static JSONObject metadata(File dir)throws Exception{
        return new JSONObject(new String(bytes(new File(dir,"draft.json"),MB),StandardCharsets.UTF_8));
    }
    private static long size(File dir)throws IOException{
        long n=0;
        for(File f:entries(dir))n+=f.length();
        return n;
    }
    private static JSONObject create(File tmp,DiscussionMedia media,JSONObject p)throws Exception{
        JSONArray items=attachments(p),clean=new JSONArray();
        String title=text(p,"title",100),body=text(p,"body",2000);
        if(title.trim().isEmpty()&&body.trim().isEmpty()&&items.length()==0)throw new Social.Failure(422);
        for(int i=0;i<items.length();i++){
            JSONObject a=items.getJSONObject(i);
            String key=a.getString("key"),kind=a.getString("kind");
            JSONObject saved=new JSONObject().put("kind",kind);
            if(kind.equals("photo")){
                write(new File(tmp,i+".jpg"),new ByteArrayInputStream(media.get(key)));
                saved.put("specs",spec(a.optJSONObject("specs")));
                if(!a.optString("source","").isEmpty()){
                    write(new File(tmp,i+"-source.jpg"),new ByteArrayInputStream(media.get(a.getString("source"))));
                    saved.put("shape",a.optInt("shape")).put("crop",a.optJSONObject("crop")).put("original",true);
                }
            }else{
                File clip=media.local(key);
                if(clip==null||!kind.equals(media.kind(key)))throw new Social.Failure(410);
                String suffix=ext(kind,clip.getName().substring(clip.getName().lastIndexOf('.')+1));
                write(new File(tmp,i+"."+suffix),new FileInputStream(clip));
                saved.put("ext",suffix).put("preview",media.preview(key));
            }
            clean.put(saved);
        }
        JSONObject entry=new JSONObject().put("title",title).put("body",body).put("signed",p.optBoolean("signed"))
            .put("images",clean).put("created",System.currentTimeMillis());
        byte[] json=entry.toString().getBytes(StandardCharsets.UTF_8);
        if(json.length>MB)throw new Social.Failure(413);
        write(new File(tmp,"draft.json"),new ByteArrayInputStream(json));
        return entry;
    }
    private JSONObject restore(File dir,DiscussionMedia media)throws Exception{
        JSONObject p=metadata(dir);
        JSONArray items=attachments(p);
        List<String> added=new ArrayList<>();
        try{
            for(int i=0;i<items.length();i++){
                JSONObject a=items.getJSONObject(i);
                String kind=a.getString("kind"),key;
                if(kind.equals("photo")){
                    key=media.add(bytes(new File(dir,i+".jpg"),16*MB));added.add(key);
                    if(a.optBoolean("original")){
                        String original=media.add(bytes(new File(dir,i+"-source.jpg"),16*MB));
                        added.add(original);a.put("source",original);
                    }
                }else{
                    String suffix=ext(kind,a.getString("ext"));
                    File f=File.createTempFile("forum-","."+suffix,cache);
                    try{
                        write(f,new FileInputStream(new File(dir,i+"."+suffix)));
                        key=media.addClip(f,kind,a.optString("preview","{}"));added.add(key);
                    }catch(Exception e){f.delete();throw e;}
                    a.remove("preview");
                }
                a.put("key",key);
            }
            return p;
        }catch(Exception e){
            for(String key:added)media.drop(key);
            throw e;
        }
    }
    // Serialize private storage operations across a recreated activity.
    JSONObject run(String owner,DiscussionMedia media,String op,JSONObject p)throws Exception{
        if(owner==null||!owner.matches(Social.BIRD)||!owner.equals(p.optString("owner")))throw new Social.Failure(403);
        synchronized(PostShelf.class){
            File dir=new File(root,owner);
            if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
            if(op.equals("open")||op.equals("delete")){
                String id=p.getString("id");
                if(!id.matches(ID))throw new Social.Failure(422);
                File saved=new File(dir,id);
                if(!saved.isDirectory())throw new Social.Failure(404);
                if(op.equals("open"))return restore(saved,media);
                remove(saved);
            }else if(!op.equals("list")&&!op.equals("save"))throw new Social.Failure(400);
            JSONArray records=new JSONArray();
            long used=0;
            for(File d:entries(dir)){
                if(!d.isDirectory())continue;
                if(d.getName().equals("pending")){remove(d);continue;}
                if(!d.getName().matches(ID))continue;
                long n=size(d);used+=n;
                JSONObject brief=new JSONObject().put("id",d.getName()).put("bytes",n);
                try{
                    JSONObject entry=metadata(d);
                    brief.put("title",entry.optString("title")).put("created",entry.getLong("created"))
                        .put("count",attachments(entry).length());
                }catch(Exception broken){brief.put("broken",true);}
                records.put(brief);
            }
            if(op.equals("save")){
                if(records.length()>=MAX||used>=LIMIT)throw new Social.Failure(413);
                File pending=new File(dir,"pending");
                if(!pending.mkdir())throw new IOException();
                try{
                    create(pending,media,p);
                    if(used+size(pending)>LIMIT)throw new Social.Failure(413);
                    String id=UUID.randomUUID().toString().replace("-","");
                    if(!pending.renameTo(new File(dir,id)))throw new IOException();
                    return new JSONObject().put("saved",id);
                }finally{if(pending.exists())remove(pending);}
            }
            return new JSONObject().put("items",records).put("used",used).put("limit",LIMIT).put("max",MAX);
        }
    }
}
