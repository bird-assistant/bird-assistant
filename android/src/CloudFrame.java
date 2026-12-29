package cn.yuji.field;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.*;

/** One outstanding crop. No video queue, no replay, no session on older servers. */
final class CloudFrame {
    private static final String ROOT=Community.ROOT+"android/recognition/";
    private volatile HttpURLConnection pending;
    private volatile boolean closed;
    private boolean tracking;
    private int scene;
    private String session,region;
    private volatile long interval=2000;

    void close(){
        closed=true;
        HttpURLConnection c=pending;
        if(c!=null)c.disconnect();
    }
    // Called on the serial camera worker, after canceling any in-flight upload.
    void retire(String token){
        String sid=session;session=null;
        if(sid==null||token==null)return;
        try{request(token,"sessions/"+sid,null,null,204);}
        catch(Exception ignored){} // The service also closes idle sessions.
    }
    long interval(){return interval;}
    boolean tracking(){return tracking;}
    boolean ready(String token)throws Exception{return ready(token,null);}
    boolean ready(String token,String selected)throws Exception{
        if(selected!=null&&!selected.matches("[A-Z]{2}"))throw new IOException("region");
        JSONObject status=request(token,"realtime",null,null,200);
        tracking=status.optBoolean("frame_result_v1",false);
        region=selected;
        return status.getBoolean("ready");
    }
    private void open(String token,int revision)throws Exception{
        JSONObject body=new JSONObject().put("observation_mode","live");
        if(region!=null)body.put("region_code",region);
        JSONObject obj=request(token,"sessions",body.toString().getBytes(StandardCharsets.UTF_8),null,201);
        String sid=obj.getString("session_id");
        if(!sid.matches("vs_[a-f0-9]{32}"))throw new IOException("session");
        session=sid;scene=revision;
        interval=Math.max(2000,obj.optInt("recommended_frame_interval_ms",2000));
        if(region!=null&&!region.equals(obj.optString("region_code")))throw new IOException("region");
    }
    String analyze(String token,byte[] jpeg)throws Exception{return analyze(token,jpeg,0);}
    String analyze(String token,byte[] jpeg,int revision)throws Exception{
        return analyze(token,jpeg,revision,.5,.5);
    }
    String analyze(String token,byte[] jpeg,int revision,double aimX,double aimY)throws Exception{
        if(closed||jpeg==null||jpeg.length<16||jpeg.length>512*1024||(jpeg[0]&255)!=255||(jpeg[1]&255)!=216)
            throw new IOException("frame");
        if(!tracking)return candidate(request(token,"live-frame",jpeg,null,200));
        if(session!=null&&scene!=revision)retire(token);
        if(session==null)open(token,revision);
        String id=UUID.randomUUID().toString();
        try{
            JSONObject data=request(token,"sessions/"+session+"/frames?wait_for_result=true",jpeg,id,200);
            return tracked(data,session,id,aimX,aimY);
        }catch(Social.Failure e){
            // A long pause between birds can exceed the idle TTL. Start fresh
            // with the next sample, never re-submit a camera frame.
            if(e.status!=404)throw e;
            session=null;return "";
        }
    }
    static String tracked(JSONObject data,String sid,String id)throws Exception{
        return tracked(data,sid,id,.5,.5);
    }
    static String tracked(JSONObject data,String sid,String id,double aimX,double aimY)throws Exception{
        if(!"vision.frame.result".equals(data.getString("type"))||!sid.equals(data.getString("session_id"))
                ||!id.equals(data.getString("frame_id")))throw new IOException("correlation");
        JSONArray tracks=data.getJSONArray("tracks");
        // Decide by geometry BEFORE reading a name. A confident bird near the
        // edge must never stand in for an unidentified bird at the crosshair.
        JSONObject target=null;double area=-1;
        for(int i=0;i<tracks.length();i++){
            JSONObject t=tracks.getJSONObject(i);
            if(!"detected".equals(t.getString("visibility")))continue;
            JSONObject box=t.getJSONObject("bbox");
            double l=box.getDouble("x1"),r=box.getDouble("x2"),top=box.getDouble("y1"),b=box.getDouble("y2");
            if(!(l>=0&&l<=aimX&&r>=aimX&&r<=1&&top>=0&&top<=aimY&&b>=aimY&&b<=1&&l<r&&top<b))continue;
            double size=(r-l)*(b-top);
            if(size>area){target=t;area=size;}
        }
        if(target==null||!target.getBoolean("recognizable"))return "";
        JSONObject species=target.getJSONObject("species");
        if(!"candidate".equals(species.getString("state"))||"held".equals(species.optString("stability"))
                ||"switch_pending".equals(species.optString("stability")))return "";
        return label(species);
    }
    static String candidate(JSONObject result)throws Exception{
        JSONObject model=result.getJSONObject("model");
        if(!model.getBoolean("ready")||model.getString("backend").equals("mock"))throw new IOException("model");
        String state=result.getString("state");
        if(state.equals("unknown"))return "";
        if(!state.equals("candidate"))throw new IOException("state");
        return label(result);
    }
    private static String label(JSONObject result)throws Exception{
        JSONObject c=result.getJSONArray("candidates").getJSONObject(0);
        if(!"relative_similarity".equals(c.getString("score_type")))throw new IOException("score");
        for(String key:new String[]{"common_name_zh","common_name_en","scientific_name"}){
            if(c.isNull(key))continue;
            String name=c.getString(key).trim();
            if(!name.isEmpty()&&name.length()<=80&&!name.matches("(?s).*\\p{Cntrl}.*"))return name;
        }
        throw new IOException("species");
    }
    private JSONObject request(String token,String path,byte[] body,String frame,int expected)throws Exception{
        boolean retiring=expected==204;
        if((closed&&!retiring)||token==null)throw new IOException("closed");
        HttpURLConnection c=(HttpURLConnection)new URL(Community.ORIGIN+ROOT+path).openConnection();
        pending=c;
        try{
            if(closed&&!retiring)throw new IOException("closed");
            c.setConnectTimeout(retiring?1400:3500);c.setReadTimeout(retiring?1400:5500);c.setUseCaches(false);
            c.setInstanceFollowRedirects(false);c.setRequestProperty("Authorization","Bearer "+token);
            if(retiring)c.setRequestMethod("DELETE");
            if(frame!=null)c.setRequestProperty("X-Frame-Id",frame);
            if(body!=null){
                c.setRequestMethod("POST");c.setDoOutput(true);
                c.setRequestProperty("Content-Type",expected==201?"application/json":"image/jpeg");
                c.setFixedLengthStreamingMode(body.length);
                try(OutputStream out=c.getOutputStream()){
                    if(closed)throw new IOException("closed");
                    out.write(body);
                }
            }
            int code=c.getResponseCode();
            if(code!=expected)throw new Social.Failure(code);
            if(retiring)return null;
            return new JSONObject(new String(Main.read(c.getInputStream(),256*1024),StandardCharsets.UTF_8));
        }finally{pending=null;c.disconnect();}
    }
}
