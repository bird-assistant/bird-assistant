package cn.yuji.field;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

// Only photos explicitly selected by the user in this session can be attached.
// Drafts have no path on disk. Never interpret a WebView argument as a file or a URL.
final class DiscussionMedia {
    private final Map<String,byte[]> staged=new HashMap<>();
    synchronized void clear(){staged.clear();}
    synchronized void drop(String key){staged.remove(key);}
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
    JSONObject upload(String id,String ticket)throws Exception{
        byte[] photo=get(id);
        String boundary="Yuji"+UUID.randomUUID().toString();
        byte[] start=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\"field.jpg\"\r\n"
          +"Content-Type: image/jpeg\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
        byte[] end=("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.US_ASCII);
        HttpURLConnection http=(HttpURLConnection)new URL(Community.ORIGIN+Community.ROOT+"media").openConnection();
        try{
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(8000);http.setReadTimeout(15000);
            http.setRequestMethod("POST");http.setUseCaches(false);
            http.setRequestProperty("Authorization","Bearer "+ticket);
            http.setRequestProperty("Content-Type","multipart/form-data; boundary="+boundary);
            http.setDoOutput(true);http.setFixedLengthStreamingMode(start.length+photo.length+end.length);
            try(OutputStream stream=http.getOutputStream()){
                stream.write(start);stream.write(photo);stream.write(end);
            }
            int code=http.getResponseCode();
            if(code!=201)throw new Social.Failure(code);
            JSONObject obj=new JSONObject(new String(Main.read(http.getInputStream(),24000),StandardCharsets.UTF_8));
            return new JSONObject().put("id",Social.segment(obj.getString("id"),"[0-9a-f]{64}"));
        }finally{http.disconnect();}
    }
    static JSONArray photos(JSONObject payload,int limit)throws Exception{
        JSONArray ids=payload.optJSONArray("media");
        if(ids==null)return new JSONArray();
        if(ids.length()>limit)throw new Social.Failure(400);
        for(int i=0;i<ids.length();i++)Social.segment(ids.getString(i),"[0-9a-f]{64}");
        return ids;
    }
}
