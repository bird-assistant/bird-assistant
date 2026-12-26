package cn.yuji.field;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

// Only these commands may carry a session. No caller-supplied URL, headers or method.
final class Social {
    private static final String HEX="[0-9a-f]{32}";
    static final String BIRD="bird_"+HEX, GROUP="group_"+HEX, MSG="(?:gmsg|msg)_"+HEX;
    final DiscussionMedia media=new DiscussionMedia();
    private volatile String ticket;
    private volatile int epoch;
    int epoch(){return epoch;}
    String token(){return ticket;}
    synchronized void forget(){ticket=null;epoch++;media.clear();}
    static final class Failure extends IOException {
        final int status;
        Failure(int code){status=code;}
    }
    static String segment(String id,String pattern)throws IOException{
        if(!id.matches(pattern))throw new Failure(400);
        return id;
    }
    static JSONObject request(String method,String path,String token,JSONObject payload)throws Exception{
        HttpURLConnection http=(HttpURLConnection)new URL(Community.ORIGIN+Community.ROOT+path).openConnection();
        http.setConnectTimeout(8000);http.setReadTimeout(10000);
        http.setUseCaches(false);http.setInstanceFollowRedirects(false);
        try{
            http.setRequestMethod(method);
            if(token!=null)http.setRequestProperty("Authorization","Bearer "+token);
            if(payload!=null){
                byte[] bytes=payload.toString().getBytes(StandardCharsets.UTF_8);
                http.setRequestProperty("Content-Type","application/json; charset=utf-8");
                http.setDoOutput(true);http.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=http.getOutputStream()){out.write(bytes);}
            }else if(method.equals("PUT")){
                http.setDoOutput(true);http.setFixedLengthStreamingMode(0);
                http.getOutputStream().close();
            }
            int code=http.getResponseCode();
            if(code<200||code>=300)throw new Failure(code);
            return new JSONObject(new String(Main.read(http.getInputStream(),2000000),StandardCharsets.UTF_8));
        }finally{http.disconnect();}
    }
    static JSONObject list(String path,String secret)throws Exception{return request("GET",path,secret,null);}
    JSONObject call(String op,String json,int generation)throws Exception{
        if(json.length()>16000||generation!=epoch)throw new Failure(400);
        JSONObject p=new JSONObject(json);
        if(op.equals("pair")){
            String code=segment(p.getString("code"),"[A-Z2-9]{12}");
            String secret=request("POST","android/session",null,new JSONObject().put("code",code)).getString("token");
            segment(secret,"ya1\\.[A-Za-z0-9_-]{43}");
            JSONObject account=list("account",secret);
            segment(account.getString("id"),BIRD);
            synchronized(this){
                if(generation!=epoch)throw new Failure(401);
                ticket=secret;
            }
            return account;
        }
        String secret=ticket;
        if(secret==null||generation!=epoch)throw new Failure(401);
        switch(op){
            case "upload":return media.upload(p.getString("key"),secret);
            case "appearance":return request("PUT","android/appearance",secret,p);
            case "account":return list("account",secret);
            case "mine":case "bookmarks":case "inbox":case "groups":case "friends":
                String suffix=op.equals("bookmarks")?"?limit=100&offset="+Math.min(10000,Math.max(0,p.optInt("offset"))):"";
                return list(op+suffix,secret);
            case "bookmark":case "like":{
                String target="publications/"+segment(p.getString("id"),Community.ID)+"/";
                boolean on=p.getBoolean("on");
                return request(on?"PUT":"DELETE",target+(on?"":"reactions/")+op,secret,null);
            }
            case "preview":{
                String title=p.getString("title").trim(),body=p.getString("body").trim();
                if(title.length()>100||body.isEmpty()||body.length()>2000)throw new Failure(400);
                return request("POST","android/post-preview",secret,
                        new JSONObject().put("title",title).put("body",body)
                        .put("anonymous",p.optBoolean("anonymous",true)).put("media",DiscussionMedia.photos(p,9)));
            }
            case "publish":
                return request("POST","android/post",secret,
                        new JSONObject().put("preview",segment(p.getString("preview"),"preview_"+HEX)));
            case "report":{
                String reason=p.getString("reason").trim();
                if(reason.isEmpty()||reason.length()>500)throw new Failure(400);
                String id=segment(p.getString("id"),"(?:msg|gmsg|post)_"+HEX);
                return request("POST","reports/"+id,secret,new JSONObject().put("reason",reason));
            }
            case "replyLike":{
                String path="publications/"+segment(p.getString("id"),"post_"+HEX)
                    +"/replies/"+segment(p.getString("reply"),"reply_"+HEX)+"/like";
                return request(p.getBoolean("on")?"PUT":"DELETE",path,secret,null);
            }
            case "read":{
                String id=p.getString("id");
                String room=id.matches(GROUP)?"groups/"+id:"messages/"+segment(id,BIRD);
                return request("PUT",room+"/read/"+segment(p.getString("message"),MSG),secret,null);
            }
            case "react":{
                String target="chat-messages/"+segment(p.getString("id"),MSG)+"/reaction";
                String emoji=p.getString("emoji");
                if(emoji.isEmpty())return request("DELETE",target,secret,null);
                return request("PUT",target,secret,new JSONObject().put("emoji",segment(emoji,"like|love|laugh|wow|sad|bird")));
            }
            case "thread":case "send":case "reply":{
                String id=p.getString("id");
                boolean group=id.matches(GROUP);
                String target=op.equals("reply")?"publications/"+segment(id,Community.ID)+"/replies":
                        group?"groups/"+id:"messages/"+segment(id,BIRD);
                if(op.equals("thread")){
                    if(p.has("before"))target+="?before="+URLEncoder.encode(p.getString("before"),"UTF-8")+
                        "&before_id="+segment(p.getString("before_id"),MSG);
                    return list(target,secret);
                }
                String body=p.getString("body").trim();
                JSONArray photos=DiscussionMedia.photos(p,op.equals("reply")?3:0);
                if((body.isEmpty()&&photos.length()==0)||body.length()>2000)throw new Failure(400);
                JSONObject post=new JSONObject().put("body",body).put("reference",segment(p.getString("reference"),"[a-zA-Z0-9_-]{8,100}"));
                if(photos.length()>0)post.put("media",photos);
                if(op.equals("send")){
                    if(group)target+="/messages";
                    if(p.has("replyTo"))post.put("replyTo",segment(p.getString("replyTo"),MSG));
                    if(p.has("post"))post.put("card",new JSONObject().put("kind","post")
                            .put("id",segment(p.getString("post"),"post_"+HEX)));
                }else if(p.has("parentId"))post.put("parentId",segment(p.getString("parentId"),"reply_"+HEX));
                return request("POST",target,secret,post);
            }
            default:throw new Failure(400);
        }
    }
}
