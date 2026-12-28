package cn.yuji.field;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

/** One synchronous analysis per sample. Never queue or retry a camera frame. */
final class CloudFrame {
    private static final String ROOT=Community.ROOT+"android/recognition/";
    private volatile HttpURLConnection pending;
    private volatile boolean closed;

    void close(){
        closed=true;
        HttpURLConnection c=pending;
        if(c!=null)c.disconnect();
    }
    boolean ready(String token)throws Exception{
        return request(token,null).getBoolean("ready");
    }
    String analyze(String token,byte[] jpeg)throws Exception{
        if(jpeg==null||jpeg.length<16||jpeg.length>512*1024||(jpeg[0]&255)!=255||(jpeg[1]&255)!=216)
            throw new IOException("frame");
        return candidate(request(token,jpeg));
    }
    static String candidate(JSONObject result)throws Exception{
        JSONObject model=result.getJSONObject("model");
        if(!model.getBoolean("ready")||model.getString("backend").equals("mock"))throw new IOException("model");
        String state=result.getString("state");
        if(state.equals("unknown"))return "";
        if(!state.equals("candidate"))throw new IOException("state");
        JSONObject c=result.getJSONArray("candidates").getJSONObject(0);
        if(!"relative_similarity".equals(c.getString("score_type")))throw new IOException("score");
        for(String key:new String[]{"common_name_zh","common_name_en","scientific_name"}){
            if(c.isNull(key))continue;
            String label=c.getString(key).trim();
            if(!label.isEmpty()&&label.length()<=80&&!label.matches("(?s).*\\p{Cntrl}.*"))return label;
        }
        throw new IOException("species");
    }
    private JSONObject request(String token,byte[] jpeg)throws Exception{
        if(closed||token==null)throw new IOException("closed");
        HttpURLConnection c=(HttpURLConnection)new URL(Community.ORIGIN+ROOT+(jpeg==null?"realtime":"live-frame")).openConnection();
        pending=c;
        try{
            if(closed)throw new IOException("closed");
            c.setConnectTimeout(3500);c.setReadTimeout(5500);c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);c.setRequestProperty("Authorization","Bearer "+token);
            if(jpeg!=null){
                c.setRequestMethod("POST");c.setDoOutput(true);
                c.setRequestProperty("Content-Type","image/jpeg");
                c.setFixedLengthStreamingMode(jpeg.length);
                try(OutputStream out=c.getOutputStream()){
                    if(closed)throw new IOException("closed");
                    out.write(jpeg);
                }
            }
            int code=c.getResponseCode();
            if(code!=200)throw new Social.Failure(code);
            return new JSONObject(new String(Main.read(c.getInputStream(),256*1024),StandardCharsets.UTF_8));
        }finally{pending=null;c.disconnect();}
    }
}
