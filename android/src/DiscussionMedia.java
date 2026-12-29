package cn.yuji.field;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

// Only user-selected files or explicitly restored private snapshots can be attached.
// Photos stay in memory, clips use short-lived cache files. Never interpret a WebView argument as a file or a URL.
final class DiscussionMedia {
    private final Map<String,byte[]> staged=new HashMap<>();
    private final Map<String,File> clips=new HashMap<>();
    private final Map<String,String> previews=new HashMap<>();
    private final Map<String,String> types=new HashMap<>();
    synchronized String inventory(){
        JSONObject sizes=new JSONObject();
        try{
            for(Map.Entry<String,byte[]> item:staged.entrySet())sizes.put(item.getKey(),item.getValue().length);
            for(Map.Entry<String,File> item:clips.entrySet()){
                File f=item.getValue();
                sizes.put(item.getKey(),f.isFile()?f.length():0);
            }
            return sizes.toString();
        }catch(Exception e){return "null";}
    }
    synchronized void clear(){
        staged.clear();types.clear();previews.clear();
        for(File f:clips.values())f.delete();
        clips.clear();
    }
    synchronized void drop(String key){
        staged.remove(key);types.remove(key);previews.remove(key);
        File f=clips.remove(key);
        if(f!=null)f.delete();
    }
    synchronized String kind(String key){return types.get(key);}
    synchronized String preview(String key){return previews.get(key);}
    synchronized String addClip(File path,String kind,String preview)throws IOException{
        if(clips.size()>=6)throw new IOException();
        String key=UUID.randomUUID().toString();
        clips.put(key,path);types.put(key,kind);previews.put(key,preview);
        return key;
    }
    synchronized File local(String key){return clips.get(key);}
    static void boundedCopy(InputStream input,OutputStream output,long max)throws IOException{
        byte[] buffer=new byte[32768];
        long sum=0;
        for(int n;(n=input.read(buffer))!=-1;){
            sum+=n;
            if(sum>max)throw new IOException();
            output.write(buffer,0,n);
        }
        if(sum<16)throw new IOException();
    }
    static File readClip(Main owner,android.net.Uri uri,String kind,JSONObject preview)throws Exception{
        boolean video=kind.equals("video");
        String ext=Clips.format(owner.getContentResolver().getType(uri),video);
        return copyClip(owner,uri,null,kind,preview,ext);
    }
    static File copyClip(Main owner,android.net.Uri uri,File local,String kind,JSONObject preview,String ext)throws Exception{
        boolean video=kind.equals("video");
        File path=File.createTempFile("forum-","."+ext,owner.getCacheDir());
        try{
            try(InputStream in=local==null?owner.getContentResolver().openInputStream(uri):new FileInputStream(local);
                OutputStream out=new FileOutputStream(path)){
                boundedCopy(in,out,16*1024*1024);
            }
            android.media.MediaMetadataRetriever info=new android.media.MediaMetadataRetriever();
            try{
                info.setDataSource(path.getAbsolutePath());
                long duration=Long.parseLong(info.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION));
                if(video!="yes".equals(info.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO))||
                    (!video&&!"yes".equals(info.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO))))throw new IOException();
                if(duration<250||duration>(video?10000:60000))throw new IOException();
                preview.put("ms",duration);
                if(video){
                    // A thumbnail is optional. Decode it once here, on the picker worker.
                    android.graphics.Bitmap cover=null;
                    try{
                        cover=info.getScaledFrameAtTime(Math.min(duration*500,600000L),
                            android.media.MediaMetadataRetriever.OPTION_CLOSEST_SYNC,340,340);
                        if(cover!=null){
                            ByteArrayOutputStream out=new ByteArrayOutputStream();
                            if(cover.compress(android.graphics.Bitmap.CompressFormat.JPEG,78,out)&&out.size()<=96000)
                                preview.put("jpeg",android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP));
                        }
                    }catch(RuntimeException ignored){}finally{if(cover!=null)cover.recycle();}
                }
            }finally{info.release();}
            return path;
        }catch(Exception e){path.delete();throw e;}
    }
    synchronized String add(byte[] bytes)throws IOException {
        int size=bytes.length;
        for(byte[] img:staged.values())size+=img.length;
        if(staged.size()>=18||size>16*1024*1024)throw new IOException();
        String key=UUID.randomUUID().toString();
        staged.put(key,bytes);
        return key;
    }
    synchronized byte[] get(String id)throws IOException{
        byte[] bytes=staged.get(id);
        if(bytes==null)throw new Social.Failure(410);
        return bytes;
    }
    JSONObject upload(String id,String ticket)throws Exception{return send(id,ticket,null);}
    JSONObject cover(String id,String ticket,JSONObject settings)throws Exception{
        String layout=settings.toString();
        if(layout.length()>8192)throw new Social.Failure(422);
        return send(id,ticket,layout);
    }
    private JSONObject send(String id,String ticket,String layout)throws Exception{
        File file;
        String kind;
        synchronized(this){file=clips.get(id);kind=types.get(id);}
        byte[] photo=file==null?get(id):null;
        if(layout!=null&&photo==null)throw new Social.Failure(422);
        String target=layout!=null?"account/showcase/cover":file==null?"media":"clips/"+kind;
        String name=file==null?"field.jpg":"field"+file.getName().substring(file.getName().lastIndexOf('.'));
        String mime=file==null?"image/jpeg":"application/octet-stream";
        String boundary="Yuji"+UUID.randomUUID().toString();
        String fields=layout==null?"":"--"+boundary+"\r\nContent-Disposition: form-data; name=\"layout\"\r\n"
            +"Content-Type: application/json; charset=utf-8\r\n\r\n"+layout+"\r\n";
        byte[] start=(fields+"--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\""+name+"\"\r\n"
          +"Content-Type: "+mime+"\r\n\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] end=("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.US_ASCII);
        HttpURLConnection http=(HttpURLConnection)new URL(Community.ORIGIN+Community.ROOT+target).openConnection();
        try{
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(8000);http.setReadTimeout(55000);
            http.setRequestMethod("POST");http.setUseCaches(false);
            http.setRequestProperty("Authorization","Bearer "+ticket);
            http.setRequestProperty("Content-Type","multipart/form-data; boundary="+boundary);
            http.setDoOutput(true);http.setFixedLengthStreamingMode(start.length+(photo!=null?photo.length:file.length())+end.length);
            try(OutputStream stream=http.getOutputStream()){
                stream.write(start);
                if(file==null)stream.write(photo);
                else try(InputStream in=new FileInputStream(file)){boundedCopy(in,stream,16*1024*1024);}
                stream.write(end);
            }
            int code=http.getResponseCode();
            if(code!=201)throw new Social.Failure(code);
            JSONObject obj=new JSONObject(new String(Main.read(http.getInputStream(),24000),StandardCharsets.UTF_8));
            if(layout!=null)return obj;
            return new JSONObject().put("id",Social.segment(obj.getString("id"),file==null?"[0-9a-f]{64}":"clip_[0-9a-f]{32}"));
        }finally{http.disconnect();}
    }
    static int clips(JSONObject input,JSONObject out,String member)throws Exception{
        JSONArray ids=input.optJSONArray("clips");
        if(ids==null||ids.length()==0)return 0;
        if(ids.length()>3||!input.optBoolean("clip_consent")||!member.equals(input.getString("media_owner")))
            throw new Social.Failure(400);
        for(int i=0;i<ids.length();i++)Social.segment(ids.getString(i),"clip_[0-9a-f]{32}");
        out.put("clips",ids).put("clip_consent",true).put("media_owner",member);
        return ids.length();
    }
    static JSONArray photos(JSONObject payload,int limit)throws Exception{
        JSONArray ids=payload.optJSONArray("media");
        if(ids==null)return new JSONArray();
        if(ids.length()>limit)throw new Social.Failure(400);
        for(int i=0;i<ids.length();i++)Social.segment(ids.getString(i),"[0-9a-f]{64}");
        return ids;
    }
}
