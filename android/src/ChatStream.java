package cn.yuji.field;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.*;

// An SSE event is only a cache invalidation. Chat content and read receipts still
// go through the authenticated thread endpoint, including after a reconnect.
final class ChatStream {
    interface Sink { void publish(int stamp, JSONObject event); }
    private final Social social;
    private final Sink sink;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final ExecutorService closer=Executors.newSingleThreadExecutor();
    private volatile int serial;
    private volatile boolean visible;
    private boolean wanted;
    private String credential;
    private HttpURLConnection connection;
    private Future<?> job;
    ChatStream(Social social,Sink sink){this.social=social;this.sink=sink;}

    synchronized void visible(boolean value){visible=value;restart();}
    synchronized void enable(boolean value){wanted=value;restart();}
    synchronized void destroy(){visible=wanted=false;restart();worker.shutdownNow();closer.shutdown();}
    boolean current(int stamp){return stamp==serial&&visible;}

    private void restart(){
        String token=wanted&&visible?social.token():null;
        if(worker.isShutdown()||java.util.Objects.equals(credential,token))return;
        int stamp=++serial;
        credential=token;
        if(job!=null)job.cancel(true);
        HttpURLConnection old=connection;
        connection=null;
        if(old!=null)closer.execute(old::disconnect);
        if(token!=null){
            String owner=social.member();
            job=worker.submit(()->listen(stamp,token,owner));
        }
    }
    private boolean valid(int stamp,String token){
        return current(stamp)&&token.equals(social.token())&&!Thread.currentThread().isInterrupted();
    }
    private void listen(int stamp,String token,String owner){
        int delay=2;
        while(valid(stamp,token)){
            HttpURLConnection http=null;
            try{
                http=(HttpURLConnection)new URL(Community.ORIGIN+Community.ROOT+"realtime/events").openConnection();
                http.setConnectTimeout(8000);http.setReadTimeout(45000);
                http.setInstanceFollowRedirects(false);http.setUseCaches(false);
                http.setRequestProperty("Authorization","Bearer "+token);
                http.setRequestProperty("Accept","text/event-stream");
                http.setRequestProperty("Accept-Encoding","identity");
                synchronized(this){if(!valid(stamp,token))return;connection=http;}
                if(http.getResponseCode()!=200||!"text/event-stream".equalsIgnoreCase(
                    String.valueOf(http.getContentType()).split(";",2)[0].trim()))throw new IOException();
                try(InputStream input=new BufferedInputStream(http.getInputStream())){
                    boolean ready=false;
                    while(valid(stamp,token)){
                        String data=readEvent(input);
                        if(data.isEmpty())continue;
                        JSONObject value=new JSONObject(data);
                        if(!ready){
                            if(!"ready".equals(value.optString("type"))||!owner.equals(value.optString("member")))throw new IOException();
                            ready=true;delay=2;
                            sink.publish(stamp,notice(owner,"ready"));
                        }else{
                            String id=room(value,owner);
                            if(id!=null)sink.publish(stamp,notice(owner,"changed").put("room",id));
                        }
                    }
                }
            }catch(Exception disconnected){
                if(!valid(stamp,token))return;
                try{sink.publish(stamp,notice(owner,"down"));}catch(JSONException ignored){}
            }finally{
                synchronized(this){if(connection==http)connection=null;}
                if(http!=null)http.disconnect();
            }
            try{Thread.sleep(1000L*delay);}catch(InterruptedException stopped){return;}
            delay=Math.min(60,delay*2);
        }
    }
    private static JSONObject notice(String id,String type)throws JSONException{
        return new JSONObject().put("owner",id).put("type",type);
    }
    static String room(JSONObject value,String owner){
        if(!"chat.message".equals(value.optString("type")))return null;
        if("group".equals(value.optString("kind"))){
            String room=value.optString("room");
            return room.matches(Social.GROUP)?room:null;
        }
        if(!"dm".equals(value.optString("kind")))return null;
        String from=value.optString("sender"),to=value.optString("peer");
        String peer=owner.equals(from)?to:owner.equals(to)?from:"";
        return peer.matches(Social.BIRD)?peer:null;
    }
    static String readEvent(InputStream stream)throws IOException{
        ByteArrayOutputStream line=new ByteArrayOutputStream();
        StringBuilder data=new StringBuilder();
        for(int i=0;i<8192;i++){
            int c=stream.read();
            if(c<0)throw new EOFException();
            if(c=='\r')continue;
            if(c!='\n'){line.write(c);continue;}
            if(line.size()==0)return data.toString();
            String s=new String(line.toByteArray(),StandardCharsets.UTF_8);
            line.reset();
            if(s.startsWith("data:"))data.append(s.substring(5).trim()).append('\n');
        }
        throw new IOException("Oversized event");
    }
}
