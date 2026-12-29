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
    private volatile String ticket,member;
    private volatile int epoch;
    // Native accounts have access to their own observation library. A WeChat
    // pairing continues to use only the explicitly permitted map read routes.
    private final LinkedHashSet<String> fieldPreviews=new LinkedHashSet<>();

    private static void putObservationText(JSONObject data,JSONObject p)throws Exception{
        for(String key:new String[]{"place","note"}){
            String text=p.optString(key,"").trim();
            if(text.length()>(key.equals("place")?100:2000))throw new Failure(422);
            data.put(key,text);
        }
    }

    // Re-read ownership and the exact position. Never accept a URL from the page
    // or save a replacement that arrived after the user saw the preview.
    byte[] sentAttachment(JSONObject p,int generation)throws Exception{
        String secret=token(),owner=member();
        if(generation!=epoch||secret==null||!secret.startsWith("yn1.")||owner==null||
                !owner.equals(p.optString("owner")))throw new Failure(403);
        String id=segment(p.getString("id"),MSG);
        String kind=segment(p.getString("kind"),"photo|audio|video");
        int pos=p.getInt("position");
        if(pos<0||pos>2)throw new Failure(400);
        String expected=segment(p.getString("sha256"),"[a-f0-9]{64}");
        String root="media-studio/messages/"+id;
        JSONObject info=list(root,secret);
        if(!info.getBoolean("owned"))throw new Failure(403);
        JSONArray parts=info.getJSONArray("items");
        String path=Community.ROOT+root+"/items/"+pos+"/media";
        for(int i=0;i<parts.length();i++){
            JSONObject part=parts.getJSONObject(i);
            if(pos!=part.getInt("position"))continue;
            if(!path.equals(part.getString("path"))||!kind.equals(part.getString("kind"))||
                    !expected.equals(part.getString("sha256"))||generation!=epoch)throw new Failure(409);
            byte[] bytes="photo".equals(kind)?Community.picture(path,secret):Community.clip(path,secret);
            java.security.MessageDigest h=java.security.MessageDigest.getInstance("SHA-256");
            StringBuilder actual=new StringBuilder();
            for(byte x:h.digest(bytes))actual.append(String.format(Locale.ROOT,"%02x",x&255));
            if(generation!=epoch||bytes.length==0||bytes.length!=part.getLong("bytes")||
                    !expected.equals(actual.toString()))throw new Failure(409);
            return bytes;
        }
        throw new Failure(404);
    }

    byte[] privateObservation(JSONObject p,int generation)throws Exception{
        String secret=token(),owner=member();
        if(generation!=epoch||secret==null||!secret.startsWith("yn1.")||owner==null||
                !owner.equals(p.optString("owner")))throw new Failure(403);
        String id=segment(p.getString("id"),"obs_"+HEX);
        String expected=segment(p.getString("media"),"[a-f0-9]{64}");
        byte[] bytes=Community.picture("/api/v2/observations/"+id+"/photo",secret);
        // The private photo identifier is SHA-256(owner UTF-8 || normalized bytes).
        // Detect a replacement between listing the record and collecting its picture.
        java.security.MessageDigest hash=java.security.MessageDigest.getInstance("SHA-256");
        hash.update(owner.getBytes(StandardCharsets.UTF_8));
        StringBuilder actual=new StringBuilder();
        for(byte x:hash.digest(bytes))actual.append(String.format(Locale.ROOT,"%02x",x&255));
        if(generation!=epoch||!expected.equals(actual.toString()))throw new Failure(409);
        return bytes;
    }
    private JSONObject fieldAction(String op, JSONObject p, String secret, int generation)throws Exception{
        if(!secret.startsWith("yn1.")||!p.optString("owner").equals(member))throw new Failure(403);
        if(op.equals("observationLibrary")){
            int offset=p.getInt("offset");
            if(offset<0)throw new Failure(400);
            return exchange("GET","/api/v2/observations?versions=true&limit=40&offset="+offset,secret,null,null);
        }
        if(op.equals("removeObservation")||op.equals("editObservation")&&p.has("editVersion")){
            String id=segment(p.getString("id"),"obs_"+HEX);
            String version=segment(p.getString("editVersion"),"[0-9a-f]{64}");
            String path="/api/v2/observations/"+id;
            if(generation!=epoch)throw new Failure(401);
            if(op.equals("removeObservation"))return exchange("DELETE",path+"?revision="+version,secret,null,null);
            JSONObject change=new JSONObject().put("revision",version);
            putObservationText(change,p);
            JSONObject result=exchange("PUT",path+"/text",secret,change,null);
            if(!id.equals(result.optString("id")))throw new Failure(409);
            segment(result.getString("editVersion"),"[0-9a-f]{64}");
            return result;
        }
        if(op.equals("editObservation")){
            String ref=segment(p.getString("reference"),"android-"+HEX);
            String id=segment(p.getString("id"),"obs_"+HEX);
            int offset=p.getInt("offset");
            if(offset<0)throw new Failure(400);
            // Re-read the owning page rather than trusting a partial WebView model.
            // A by-reference PUT is an upsert. Never use it against a missing row.
            JSONArray rows=exchange("GET","/api/v2/observations?versions=true&limit=40&offset="+offset,secret,null,null)
                    .getJSONArray("items");
            for(int i=0;i<rows.length();i++){
                JSONObject row=rows.getJSONObject(i);
                if(!id.equals(row.getString("id"))||!ref.equals(row.getString("reference")))continue;
                if(!p.getString("beforeNote").equals(row.optString("note",""))||
                   !p.getString("beforePlace").equals(row.optString("place","")))throw new Failure(409);
                JSONObject data=new JSONObject();
                for(String key:new String[]{"reference","species","analysis","target","media","date","time","point","camera"})
                    if(!row.isNull(key))data.put(key,row.get(key));
                putObservationText(data,p);
                if(generation!=epoch)throw new Failure(401);
                JSONObject saved=exchange("PUT","/api/v2/observations/by-reference/"+ref,secret,data,null);
                if(!id.equals(saved.optString("id")))throw new Failure(409);
                return saved;
            }
            throw new Failure(409);
        }
        if(op.equals("saveObservation")||op.equals("batchObservation")){
            boolean batch=op.equals("batchObservation");
            String date=segment(p.getString("date"),"[0-9]{4}-[0-9]{2}-[0-9]{2}");
            JSONObject data=new JSONObject().put("date",date);
            if(p.has("species"))data.put("species",segment(p.getString("species"),Community.SPECIES));
            if(batch){
                String local=segment(p.getString("localId"),"[A-Za-z0-9_.:-]{1,120}");
                String key=p.getString("owner")+"|"+local+"|"+date+"|"+data.optString("species","");
                String ref=UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8)).toString().replace("-","");
                // Bulk import has no attachment, location, or memo path. Retry is idempotent.
                data.put("reference","android-"+ref);
                return exchange("POST","/api/v2/observations",secret,data,null);
            }
            data.put("reference","android-"+segment(p.getString("reference"),HEX));
            if(p.has("media"))data.put("media",segment(p.getString("media"),"[a-f0-9]{64}"));
            putObservationText(data,p);
            if(p.has("point")){
                JSONArray coords=p.getJSONArray("point");
                double lat=coords.getDouble(0),lon=coords.getDouble(1);
                if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw new Failure(422);
                data.put("point",new JSONObject().put("latitude",lat).put("longitude",lon).put("system","WGS84"));
            }
            // POST never overwrites a different payload for the same reference.
            return exchange("POST","/api/v2/observations",secret,data,null);
        }
        if(op.equals("publishObservation")){
            String preview=segment(p.getString("preview"),"preview_"+HEX);
            synchronized(this){
                if(generation!=epoch||!fieldPreviews.contains(preview))throw new Failure(403);
            }
            JSONObject result=request("POST","publications",secret,new JSONObject().put("preview",preview));
            synchronized(this){fieldPreviews.remove(preview);}
            return result;
        }
        boolean map=p.optBoolean("map"),post=p.optBoolean("post"),linked=p.has("sighting");
        if(!(post||map)||map&&!linked)throw new Failure(422);
        JSONArray channels=new JSONArray();
        if(map)channels.put("map");
        if(post)channels.put("post");
        JSONObject body=new JSONObject().put("title",p.optString("title","")).put("body",p.optString("body",""))
                .put("anonymous",!p.optBoolean("signed")).put("channels",channels);
        if(linked){
            body.put("sighting",segment(p.getString("sighting"),"obs_"+HEX));
            body.put("location_precision",map&&p.optBoolean("exact")?"selected":"approximate");
            body.put("share_date",p.optBoolean("date"));
            body.put("share_photo",p.optBoolean("photo"));
            body.put("share_camera",p.optBoolean("photo")&&p.optBoolean("camera"));
            if(post&&!map&&p.optBoolean("help"))body.put("identification_help",true);
        }else if(p.has("external")){
            body.put("external",segment(p.getString("external"),"gbif_[0-9]{1,20}"));
        }else if(p.optBoolean("help")){
            body.put("identification_help",true);
        }else if(p.has("species")){
            body.put("species",segment(p.getString("species"),Community.SPECIES));
        }
        if(post&&p.has("tags")){
            JSONArray tags=p.getJSONArray("tags"),valid=new JSONArray();
            if(tags.length()>5)throw new Failure(422);
            for(int i=0;i<tags.length();i++)valid.put(segment(tags.getString(i),Community.SPECIES));
            body.put("species_tags",valid);
        }
        JSONObject result=request("POST","previews",secret,body);
        String id=segment(result.getString("id"),"preview_"+HEX);
        synchronized(this){
            if(generation!=epoch)throw new Failure(401);
            if(fieldPreviews.size()>=16)fieldPreviews.remove(fieldPreviews.iterator().next());
            fieldPreviews.add(id);
        }
        return result;
    }


    int epoch(){return epoch;}
    String member(){return member;}
    String token(){return ticket;}
    interface Storage {
        boolean exists();
        JSONObject load() throws Exception;
        void save(JSONObject record) throws Exception;
        void clear();
    }
    private final Storage storage;
    private JSONObject grant;
    private boolean remember;
    // A rotating refresh grant may be used only once, even during Activity recreation.
    private static final Object rotation=new Object();
    Social(){this(null);}
    Social(Storage storage){this.storage=storage;}
    boolean saved(){return storage!=null&&storage.exists();}
    synchronized void detach(){
        grant=null;remember=false;ticket=null;member=null;epoch++;fieldPreviews.clear();media.clear();photos.evictAll();
    }
    synchronized void forget(){
        detach();
        if(storage!=null)storage.clear();
    }
    private static final String ACCESS="yn1\\.[A-Za-z0-9_-]{43}", RENEW="yr1\\.[A-Za-z0-9_-]{43}";
    private static long now(){return System.currentTimeMillis()/1000L;}
    private static JSONObject record(JSONObject reply,long start)throws Exception{
        String id=segment(reply.getJSONObject("account").getString("id"),BIRD);
        long ttl=Math.min(86400,reply.getLong("expiresIn"));
        long life=Math.min(90L*86400,reply.getLong("refreshExpiresIn"));
        if(ttl<=15||life<ttl)throw new Failure(401);
        return new JSONObject().put("id",id).put("expires",start+ttl).put("until",start+life)
                .put("access",segment(reply.getString("accessToken"),ACCESS))
                .put("refresh",segment(reply.getString("refreshToken"),RENEW));
    }
    private void retain(JSONObject next,boolean keep){
        grant=next;remember=keep&&storage!=null;
        if(storage==null)return;
        if(remember){
            try{storage.save(next);return;}
            catch(Exception unavailable){remember=false;}
        }
        storage.clear();
    }
    private JSONObject status(JSONObject result)throws Exception{
        return result.put("sessionSeconds",Math.max(1,grant.getLong("expires")-now()))
                .put("remembered",remember).put("renewable",true);
    }
    private JSONObject renew(int generation,boolean startup)throws Exception{
        synchronized(rotation){
            JSONObject current;
            boolean keep;
            synchronized(this){
                if(epoch!=generation||startup!=(ticket==null))throw new Failure(409);
                if(startup&&grant==null){
                    if(!saved())throw new Failure(401);
                    try{grant=storage.load();remember=true;}
                    catch(Exception invalid){storage.clear();throw new Failure(401);}
                }
                current=grant;keep=remember;
            }
            if(current==null||now()>=current.getLong("until"))throw new Failure(401);
            String id=segment(current.getString("id"),BIRD);
            String secret=segment(current.getString("access"),ACCESS);
            if(now()+300>=current.getLong("expires")){
                JSONObject body=new JSONObject().put("refreshToken",segment(current.getString("refresh"),RENEW));
                long started=now();
                // A lost response is ambiguous. Once the socket is connected, retire
                // the old single-use value before writing. A replay revokes other devices.
                Runnable spend=()->{
                    synchronized(this){
                        if(generation!=epoch||grant!=current)throw new IllegalStateException();
                        if(keep)storage.clear();
                        grant=null;
                    }
                };
                JSONObject reply=exchange("POST",Community.ROOT+"android/auth/refresh",null,body,null,spend);
                JSONObject next=record(reply,started);
                secret=next.getString("access");
                boolean accept;
                synchronized(this){
                    accept=epoch==generation&&id.equals(next.getString("id"));
                    if(accept){
                        retain(next,keep);
                        if(!startup)ticket=secret;
                    }
                }
                if(!accept){revoke(secret);throw new Failure(401);}
            }
            // Startup verifies server revocation before showing any account UI.
            JSONObject result=startup?list("account",secret):new JSONObject();
            synchronized(this){
                if(generation!=epoch||grant==null)throw new Failure(401);
                if(startup){
                    if(!id.equals(result.optString("id")))throw new Failure(401);
                    ticket=secret;member=id;
                }
                return status(result);
            }
        }
    }
    // Share approved photo bytes across feed, detail and zoom. Never cache private media.
    private static final class Photo {
        final long at=android.os.SystemClock.elapsedRealtime();
        final byte[] data;
        Photo(byte[] bytes){data=bytes;}
    }
    private final android.util.LruCache<String,Photo> photos=new android.util.LruCache<String,Photo>(4*1024*1024){
        @Override protected int sizeOf(String key,Photo value){return value.data.length;}
    };
    byte[] picture(String path,int generation)throws IOException{
        // Only public resources. Never coalesce account, direct message or private media here.
        if(!path.matches(Community.PIC)&&!path.matches(Community.GUIDE_PIC))return Community.picture(path,token());
        Photo cached=photos.get(path);
        if(cached!=null&&android.os.SystemClock.elapsedRealtime()-cached.at<20000)return cached.data;
        byte[] bytes=Community.picture(path,null);
        synchronized(this){
            if(generation==epoch&&bytes.length<=photos.maxSize())photos.put(path,new Photo(bytes));
        }
        return bytes;
    }
    static final class Failure extends IOException {
        final int status;
        Failure(int code){status=code;}
    }
    private static JSONArray targets(JSONObject p)throws Exception{
        JSONArray ids=p.getJSONArray("speciesIds"),result=new JSONArray();
        if(ids.length()>5)throw new Failure(400);
        for(int i=0;i<ids.length();i++)result.put(segment(ids.getString(i),Community.SPECIES));
        return result;
    }
    static String segment(String id,String pattern)throws IOException{
        if(!id.matches(pattern))throw new Failure(400);
        return id;
    }
    static JSONObject request(String method,String path,String token,JSONObject payload)throws Exception{
        return request(method,path,token,payload,null);
    }
    static JSONObject request(String method,String path,String token,JSONObject payload,String syncOwner)throws Exception{
        return exchange(method,Community.ROOT+path,token,payload,syncOwner);
    }
    // Paths outside the community API are assembled from fixed routes in call().
    static JSONObject exchange(String method,String path,String token,JSONObject payload,String syncOwner)throws Exception{
        return exchange(method,path,token,payload,syncOwner,null);
    }
    private static JSONObject exchange(String method,String path,String token,JSONObject payload,String syncOwner,Runnable beforeSend)throws Exception{
        HttpURLConnection http=(HttpURLConnection)new URL(Community.ORIGIN+path).openConnection();
        http.setConnectTimeout(8000);http.setReadTimeout((path.startsWith("/api/v1/journal/")||path.endsWith("/android/journal/suggestions")||path.equals("/api/v1/map/trip-plan")||path.startsWith("/api/v1/map/find-birds"))?65000:10000);
        http.setUseCaches(false);http.setInstanceFollowRedirects(false);
        try{
            http.setRequestMethod(method);
            if(syncOwner!=null)http.setRequestProperty("X-Sync-Owner",syncOwner);
            if(token!=null)http.setRequestProperty("Authorization","Bearer "+token);
            if(payload!=null){
                byte[] bytes=payload.toString().getBytes(StandardCharsets.UTF_8);
                http.setRequestProperty("Content-Type","application/json; charset=utf-8");
                http.setDoOutput(true);http.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=http.getOutputStream()){if(beforeSend!=null)beforeSend.run();out.write(bytes);}
            }else if(method.equals("PUT")){
                http.setDoOutput(true);http.setFixedLengthStreamingMode(0);
                http.getOutputStream().close();
            }
            int code=http.getResponseCode();
            if(code<200||code>=300)throw new Failure(code);
            if(code==204)return new JSONObject().put("ok",true);
            int limit=path.endsWith("/android/map/viewport")?4000000:2000000;
            return new JSONObject(new String(Main.read(http.getInputStream(),limit),StandardCharsets.UTF_8));
        }finally{http.disconnect();}
    }
    // Only the native recorder can provide PCM. No local file name or audio bytes
    // are accepted from web content. The WAV exists only for this request.
    JSONObject dictate(String id,short[] pcm,int rate,int generation)throws Exception{
        String secret=ticket;
        if(generation!=epoch||secret==null)throw new Failure(401);
        if((rate!=16000&&rate!=48000)||pcm==null||pcm.length<rate||pcm.length>rate*30)throw new Failure(422);
        byte[] wav=WavSegment.encode(WavSegment.resample(pcm,rate,16000),16000);
        JSONObject body=new JSONObject().put("version",1).put("requestId",segment(id,HEX))
            .put("wav",Base64.getEncoder().encodeToString(wav));
        JSONObject result=exchange("POST","/api/v1/journal/transcriptions",secret,body,null);
        if(!id.equals(result.getString("requestId"))||generation!=epoch)throw new Failure(409);
        return new JSONObject().put("text",result.getString("text"));
    }
    private static JSONObject manage(String op,String token,JSONObject p)throws Exception{
        switch(op){
            case "growth":return list("me",token);
            case "dailyPrompt":return request("POST","me/quiz/prompt",token,null);
            case "badges":{
                JSONArray labels=p.getJSONArray("labels");
                if(labels.length()>3)throw new Failure(422);
                return request("PUT","me/badges",token,new JSONObject().put("labels",labels));
            }
            case "editProfile":{
                JSONObject edits=new JSONObject();
                String nickname=p.getString("nickname").trim(),bio=p.getString("bio").trim();
                if(nickname.isEmpty()||nickname.codePointCount(0,nickname.length())>24||
                        bio.codePointCount(0,bio.length())>160)throw new Failure(422);
                edits.put("nickname",nickname).put("bio",bio);
                if(p.has("handle"))edits.put("handle",segment(p.getString("handle"),"(?=.*[0-9])[A-Za-z][A-Za-z0-9]{2,23}"));
                if(p.has("avatarMedia")){
                    edits.put("avatarMedia",segment(p.getString("avatarMedia"),"[0-9a-f]{64}"));
                    edits.put("expectedAvatar",p.getString("expectedAvatar"));
                }else{
                    edits.put("dm",segment(p.getString("dm"),"friends|everyone"));
                    edits.put("bookmarks",segment(p.getString("bookmarks"),"public|private|friends"));
                    edits.put("discoverable",p.getBoolean("discoverable"));
                }
                return request("PUT","account",token,edits);
            }
            case "changePass":{
                String current=p.getString("currentPassword"),next=p.getString("newPassword");
                if(current.isEmpty()||current.codePointCount(0,current.length())>128||
                    next.codePointCount(0,next.length())<8||next.codePointCount(0,next.length())>128||
                    next.matches("(?s).*[\u0000-\u001f].*")||current.equals(next)||!next.equals(next.trim()))throw new Failure(422);
                try{
                    return request("PUT","android/auth/password",token,new JSONObject()
                        .put("currentPassword",current).put("newPassword",next));
                }catch(Failure e){
                    if(e.status!=401)throw e;
                    // Both an incorrect current password and a revoked grant yield 401.
                    list("account",token);
                    throw new Failure(400);
                }
            }
            case "endSessions":return request("POST","android/auth/logout",token,new JSONObject().put("all",true));
            default:throw new Failure(400);
        }
    }
    static JSONObject list(String path,String secret)throws Exception{return request("GET",path,secret,null);}
    static void revoke(String token){
        try{
            if(token.startsWith("yn1."))request("POST","android/auth/logout",token,new JSONObject().put("all",false));
            else request("DELETE","android/session",token,null);
        }catch(Exception ignored){}
    }
    JSONObject call(String op,String json,int generation)throws Exception{
        if(json.length()>(("journalAI".equals(op)||"forumWriting".equals(op))?6*1024*1024:"pageAssist".equals(op)?96000:("savePlaces".equals(op)||"prose".equals(op))?48000:16000)||generation!=epoch)throw new Failure(400);
        if(op.equals("resume")||op.equals("renew"))return renew(generation,op.equals("resume"));
        JSONObject p=new JSONObject(json);
        if(op.equals("pair")||op.equals("login")||op.equals("register")||op.equals("adopt")){
            if(ticket!=null)throw new Failure(409);
            boolean paired=op.equals("pair");
            JSONObject body=new JSONObject();
            if(paired||op.equals("adopt"))body.put("code",segment(p.getString("code"),"[A-Z2-9]{12}"));
            if(!paired){
                String password=p.getString("password");
                if(password.isEmpty()||password.length()>256||!password.equals(password.trim()))throw new Failure(422);
                body.put("password",password);
                if(op.equals("login"))body.put("account",p.getString("account").trim());
                else{
                    body.put("username",segment(p.getString("username"),"[A-Za-z0-9_.-]{3,32}"));
                    if(!p.optString("email").isEmpty())body.put("email",p.getString("email").trim());
                }
            }
            String path=paired?"android/session":"android/auth/"+(op.equals("adopt")?"adopt-wechat":op);
            long started=now();
            JSONObject grant=request("POST",path,null,body);
            // Neither credential nor refresh grant crosses the bridge in a response.
            String secret=segment(grant.getString(paired?"token":"accessToken"),
                    (paired?"ya1":"yn1")+"\\.[A-Za-z0-9_-]{43}");
            try{
                // A password-only registration has no public profile. The identity
                // endpoint preserves any existing profile and otherwise creates a
                // random, non-discoverable handle unrelated to username or email.
                JSONObject account=paired?list("account",secret):request("PUT","account/identity",secret,null);
                String id=segment(account.getString("id"),BIRD);
                if(!paired&&!id.equals(grant.getJSONObject("account").getString("id")))throw new Failure(401);
                int ttl=paired?3600:Math.min(86400,grant.getInt("expiresIn"));
                if(ttl<=15)throw new Failure(401);
                account.put("sessionSeconds",ttl);
                synchronized(this){
                    if(generation!=epoch||ticket!=null)throw new Failure(401);
                    if(!paired){
                        retain(record(grant,started),p.optBoolean("remember",false));
                        status(account);
                    }
                    member=id;ticket=secret;
                }
                return account;
            }catch(Exception problem){
                revoke(secret);
                throw problem;
            }
        }
        String secret=ticket;
        if(secret==null||generation!=epoch)throw new Failure(401);
        switch(op){
            case "movieCaps":case "movieList":case "movieStatus":case "movieRemove":case "movieRetry":
                if(!member.equals(p.optString("owner")))throw new Failure(403);
                return JournalMovie.manage(op,p,secret);
            case "findCaps":case "tripCaps":
                if(!member.equals(p.optString("owner")))throw new Failure(403);
                return exchange("GET","/api/v1/map/"+(op.equals("findCaps")?"find-birds":"trip")+"-capabilities",secret,null,null);
            case "writingCaps":
                if(!member.equals(p.optString("owner")))throw new Failure(403);
                return exchange("GET","/api/v1/journal/capabilities",secret,null,null);
            case "forumWriting":case "pageAssist":{
                if(!member.equals(p.optString("owner")))throw new Failure(403);
                JSONObject body=p.getJSONObject("brief");
                boolean forum=op.equals("forumWriting");
                String id=segment(body.getString("requestId"),forum?"post-[a-z0-9]+-[a-z0-9]{6}":"edit-[a-z0-9]+-[a-z0-9]{1,8}");
                if(forum){
                    if(!body.getString("purpose").matches("论坛：(润色现有文字|写观鸟分享|整理鉴定求助)")||
                       body.getJSONArray("images").length()>4)throw new Failure(422);
                }else if(body.has("images")||body.getJSONArray("elements").length()>24)throw new Failure(422);
                JSONObject result=forum?request("POST","android/journal/suggestions",secret,body):
                    exchange("POST","/api/v1/journal/edit-suggestions",secret,body,null);
                if(!id.equals(result.optString("requestId"))||body.getInt("version")!=result.optInt("version"))throw new Failure(409);
                return result;
            }
            case "prose":{
                String id=segment(p.getString("requestId"),HEX);
                if(p.getInt("version")!=3||p.getBoolean("allowPageLayout")||!p.getBoolean("includeText")||
                    !p.getJSONObject("goal").getBoolean("keepTypography")||p.getJSONArray("elements").length()!=1||
                    !"text".equals(p.getJSONArray("elements").getJSONObject(0).getString("type")))throw new Failure(422);
                JSONObject result=exchange("POST","/api/v1/journal/edit-suggestions",secret,p,null);
                if(!id.equals(result.optString("requestId")))throw new Failure(409);
                return result;
            }
            case "noteAnswer":{
                if(!member.equals(p.optString("owner")))throw new Failure(403);
                String id=segment(p.getString("requestId"),HEX);
                String question=p.getString("question").trim();
                JSONArray src=p.getJSONArray("sources"),sources=new JSONArray();
                if(question.isEmpty()||question.codePointCount(0,question.length())>600||src.length()<1||src.length()>3)
                    throw new Failure(422);
                for(int i=0;i<src.length();i++){
                    String text=src.getJSONObject(i).getString("text");
                    if(text.trim().isEmpty()||text.codePointCount(0,text.length())>1600)throw new Failure(422);
                    sources.put(new JSONObject().put("id","n"+(i+1)).put("title","").put("text",text));
                }
                JSONObject body=new JSONObject().put("version",1).put("requestId",id)
                    .put("question",question).put("sources",sources);
                JSONObject answer=exchange("POST","/api/v1/journal/note-answers",secret,body,null);
                if(!id.equals(answer.optString("requestId")))throw new Failure(409);
                return answer;
            }
            case "coverPhoto":case "groupPhoto":{
                if(!p.getString("owner").equals(member))throw new Failure(403);
                if(op.equals("coverPhoto"))return media.cover(p.getString("key"),secret,p.getJSONObject("layout"));
                String room=segment(p.getString("room"),GROUP);
                JSONObject opts=new JSONObject().put("media",segment(p.getString("media"),"[0-9a-f]{64}"))
                    .put("expectedVersion",segment(p.getString("expectedVersion"),"(?:[0-9a-f]{64})?"));
                return request("PUT","groups/"+room+"/avatar",secret,opts);
            }
            case "checkins":return list("checkins",secret);
            case "checkIn":return request("POST","checkins",secret,new JSONObject().put("version",1));
            case "withdraw":{
                if(!p.getString("owner").equals(member))throw new Failure(403);
                String id=segment(p.getString("id"),"(?:post|map)_"+HEX);
                return request("DELETE","publications/"+id,secret,null);
            }
            case "growth":case "badges":case "editProfile":case "changePass":case "endSessions":case "dailyPrompt":
                if(!secret.startsWith("yn1.")||!p.optString("owner").equals(member))throw new Failure(403);
                return manage(op,secret,p);
            case "sentMedia":case "withdrawMedia":{
                if(!secret.startsWith("yn1.")||!p.optString("owner").equals(member))throw new Failure(403);
                if(op.equals("sentMedia")){
                    int offset=p.getInt("offset");
                    if(offset<0||offset>10000)throw new Failure(400);
                    return list("media-studio/sent?details=true&offset="+offset,secret);
                }
                String path="media-studio/messages/"+segment(p.getString("id"),MSG);
                return request("DELETE",path,secret,new JSONObject().put("owner",p.getString("owner")));
            }
            case "mediaInfo":return list("media-studio/messages/"+segment(p.getString("id"),MSG),secret);
            case "capabilities":return list("media-studio/capabilities",secret);
            case "upload":return media.upload(p.getString("key"),secret);
            case "appearance":return request("PUT","android/appearance",secret,p);
            case "quiz":return list("me/quiz",secret);
            case "answerDay":{
                String day=segment(p.getString("day"),"[0-9]{4}-[0-9]{2}-[0-9]{2}");
                int choice=p.getInt("choice");
                if(choice<0||choice>3)throw new Failure(400);
                return request("PUT","me/quiz",secret,new JSONObject().put("day",day).put("choice",choice));
            }
            case "sharedPost":return list("publications/"+segment(p.getString("id"),"post_"+HEX),secret);
            case "bookList":{
                String kind=segment(p.getString("kind"),"owned|collected|public");
                String path=kind.equals("public")?"book-publications":"books/"+kind;
                return list(path+"?offset="+Math.min(10000,Math.max(p.optInt("offset"),0)),secret);
            }
            case "bookAction":{
                String id=segment(p.getString("id"),BookHub.BOOK),path="books/"+id;
                switch(p.getString("action")){
                    case "info":return list(path,secret);
                    case "collect":return request("PUT",path+"/collection",secret,null);
                    case "remove":return request("DELETE",path+"/collection",secret,null);
                    case "withdraw":return request("DELETE",path,secret,null);
                    case "web":return list(path+"/web",secret);
                    case "endWeb":return request("DELETE",path+"/web-sessions",secret,null);
                    case "unlist":return request("DELETE","book-publications/"+id,secret,null);
                    case "review":case "webPair":{
                        boolean pair=p.getString("action").equals("webPair");
                        JSONObject consent=new JSONObject().put("sha256",segment(p.getString("sha256"),"[a-f0-9]{64}")).put("consent",true);
                        if(pair)consent.put("code",segment(p.getString("code"),"[2-9A-HJ-NP-Z]{8}"));
                        return request("POST",pair?path+"/web-pair":"book-publications/"+id,secret,consent);
                    }
                    default:throw new Failure(400);
                }
            }
            case "originals":return list("journal-sync?offset="+Math.min(10000,Math.max(0,p.optInt("offset"))),secret);
            case "versions":return list("journal-sync/"+segment(p.getString("document"),"syncdoc_"+HEX)+"/versions",secret);
            case "mapView":return request("POST","android/map/viewport",secret,p);
            case "geocode":return request("POST","android/map/place",secret,p);
            case "district":return request("POST","android/map/district",secret,p);
            case "journalAI":{
                if(!member.equals(p.optString("owner")))throw new Failure(403);
                p.remove("owner");
                String id=segment(p.getString("requestId"),"journal-[a-z0-9]+-[a-z0-9]{1,6}");
                boolean caption=p.getString("purpose").equals("照片说明");
                if(caption&&(p.getInt("maxChars")!=20||p.getJSONArray("images").length()!=1))throw new Failure(422);
                if(p.getInt("version")!=1||!(caption||p.getString("purpose").equals("照片手帐"))||
                   p.getJSONArray("images").length()>4)throw new Failure(422);
                JSONObject result=request("POST","android/journal/suggestions",secret,p);
                if(!id.equals(result.optString("requestId"))||result.optInt("version")!=1)throw new Failure(409);
                return result;
            }
            case "places":return list("android/places",secret);
            case "savePlaces":return request("PUT","android/places",secret,p,member);
            case "unreadStamp":{
                if(!secret.startsWith("yn1.")||!p.optString("owner").equals(member)||!saved())throw new Failure(403);
                return list("android/unread",secret);
            }
            case "account":return list("account",secret);
            case "speciesList":{
                String q=p.getString("q").trim();
                if(q.isEmpty()||q.length()>128)throw new Failure(400);
                return exchange("GET","/api/v1/species?limit=30&q="+URLEncoder.encode(q,"UTF-8"),secret,null,null);
            }
            case "speciesGuide":{
                String id=segment(p.getString("id"),"[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}");
                return exchange("GET","/api/v1/species/"+id+"/guide",secret,null,null);
            }
            case "birdChoice":{
                String action=segment(p.getString("action"),"vote|resolve|retract");
                String base="publications/"+segment(p.getString("id"),"post_"+HEX)+"/identification/";
                if(action.equals("retract"))return request("DELETE",base+"vote",secret,null);
                return request("PUT",base+action,secret,new JSONObject().put("species",
                        segment(p.getString("species"),"[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,79}")));
            }
            case "observationLibrary":case "saveObservation":case "editObservation":case "removeObservation":case "batchObservation":case "previewObservation":case "publishObservation":
                return fieldAction(op,p,secret,generation);
            case "ownCells": case "ownRows":return Community.observations(p,op.equals("ownCells"),secret);
            case "ownSighting":{
                String id=segment(p.getString("id"),"obs_"+HEX);
                return exchange("GET","/api/v1/map/observations/"+id,secret,null,null);
            }
            case "findContext":case "findAdvice":case "findPlace":{
                JSONObject body=new JSONObject().put("version",1).put("radius",p.getInt("radius"));
                for(String key:new String[]{"latitude","longitude"}){
                    double v=p.getDouble(key);
                    if(!(Math.abs(v)<=(key.equals("latitude")?90:180)))throw new Failure(400);
                    body.put(key,Math.round(v*1000)/1000d);
                }
                body.put("speciesIds",targets(p));
                if(op.equals("findPlace"))body.put("name",p.getString("name"));
                else {
                    for(String key:new String[]{"date","startHour","startMinute"})body.put(key,p.get(key));
                    body.put("sourceWindow",segment(p.optString("sourceWindow","all"),"all|recent30"));
                    body.put("forceRefresh",p.optBoolean("forceRefresh"));
                }
                String suffix=op.equals("findPlace")?"-place":op.equals("findContext")?"-context":"";
                return exchange("POST","/api/v1/map/find-birds"+suffix,secret,body,null);
            }
            case "tripPlan":{
                JSONObject trip=new JSONObject();
                for(String key:new String[]{"date","startHour","startMinute","hours","radius","species","question","requestId"})
                    trip.put(key,p.get(key));
                for(String key:new String[]{"latitude","longitude"}){
                    double coordinate=p.getDouble(key);
                    if(!Double.isFinite(coordinate)||Math.abs(coordinate)>(key.equals("latitude")?90:180))throw new Failure(400);
                    trip.put(key,Math.round(coordinate*10)/10d);
                }
                if(p.has("speciesIds"))trip.put("speciesIds",targets(p));
                if(p.has("parentTurn"))trip.put("parentTurn",segment(p.getString("parentTurn"),HEX));
                return exchange("POST","/api/v1/map/trip-plan",secret,trip,null);
            }
            case "findPeople":{
                String q=p.getString("q").trim();
                if(q.isEmpty()||q.codePointCount(0,q.length())>64)throw new Failure(400);
                return list("members?q="+URLEncoder.encode(q,"UTF-8"),secret);
            }
            case "member":return list("members/"+segment(p.getString("id"),BIRD),secret);
            case "showcase":return request("PUT","account/showcase",secret,p);
            case "friend":return request("PUT","friends/"+segment(p.getString("id"),BIRD)+"/"+
                    segment(p.getString("action"),"request|accept|decline|remove"),secret,null);
            case "blocks":case "activity":return list(op,secret);
            case "block":return request(p.getBoolean("on")?"PUT":"DELETE",
                    "blocks/"+segment(p.getString("id"),BIRD),secret,null);
            case "newRoom":case "renameRoom":{
                String name=p.getString("name").trim();
                if(name.isEmpty()||name.codePointCount(0,name.length())>40)throw new Failure(400);
                JSONObject body=new JSONObject().put("name",name);
                if(op.equals("newRoom"))return request("POST","groups",secret,
                        body.put("reference",segment(p.getString("reference"),HEX)));
                return request("PUT","groups/"+segment(p.getString("id"),GROUP)+"/name",
                        secret,body.put("expectedName",p.getString("expectedName")));
            }
            case "invite":return request("PUT","groups/"+segment(p.getString("id"),GROUP)+
                    "/invites/"+segment(p.getString("peer"),BIRD),secret,null);
            case "membership":return request("PUT","groups/"+segment(p.getString("id"),GROUP)+
                    "/membership/"+segment(p.getString("action"),"accept|decline|leave"),secret,null);
            case "reminders":case "mute":{
                String id=p.getString("id");
                String target=id.matches(GROUP)?"group/"+id:"chat/"+segment(id,BIRD);
                if(op.equals("reminders"))return list("chat-reminders/"+target,secret);
                return request("PUT","chat-reminders/"+target+"/mute",secret,
                        new JSONObject().put("muted",p.getBoolean("muted")));
            }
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
                JSONObject draft=new JSONObject().put("title",title).put("body",body)
                        .put("anonymous",p.optBoolean("anonymous",true)).put("media",DiscussionMedia.photos(p,9));
                if(p.has("manual")){
                    JSONArray manual=p.getJSONArray("manual");
                    if(manual.length()!=draft.getJSONArray("media").length())throw new Failure(400);
                    draft.put("manual",manual);
                }
                DiscussionMedia.clips(p,draft,member);
                if(p.has("book"))draft.put("book",segment(p.getString("book"),BookHub.BOOK));
                return request("POST","android/post-preview",secret,draft);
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
            case "editPost":
                return list("publications/"+segment(p.getString("id"),"post_"+HEX)+"/edit",secret);
            case "revisePost":{
                String path="publications/"+segment(p.getString("id"),"post_"+HEX)+"/edit";
                String title=p.getString("title").trim(),body=p.getString("body").trim();
                if(title.codePointCount(0,title.length())>100||body.codePointCount(0,body.length())>2000)
                    throw new Failure(400);
                JSONObject edit=new JSONObject().put("version",segment(p.getString("version"),"[0-9a-f]{64}"))
                        .put("title",title).put("body",body).put("anonymous",p.getBoolean("anonymous"))
                        .put("confirm_attribution",p.optBoolean("confirm_attribution",false));
                return request("PUT",path,secret,edit);
            }
            case "pinReply":
            case "replyLike":{
                String path="publications/"+segment(p.getString("id"),"post_"+HEX)
                    +"/replies/"+segment(p.getString("reply"),"reply_"+HEX)+(op.equals("pinReply")?"/pin":"/like");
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
                if(body.length()>2000)throw new Failure(400);
                JSONObject post=new JSONObject().put("body",body).put("reference",segment(p.getString("reference"),"[a-zA-Z0-9_-]{8,100}"));
                int clips=op.equals("reply")?DiscussionMedia.clips(p,post,member):0;
                if((body.isEmpty()&&photos.length()+clips==0)||photos.length()+clips>3)throw new Failure(400);
                if(photos.length()>0)post.put("media",photos);
                if(op.equals("send")){
                    if(group)target+="/messages";
                    if(p.has("book")){
                        if(p.has("post")||p.has("items"))throw new Failure(400);
                        post.put("card",new JSONObject().put("kind","book").put("id",segment(p.getString("book"),BookHub.BOOK)));
                    }
                    if(p.has("items")){
                        JSONArray items=p.getJSONArray("items");
                        if(items.length()<1||items.length()>3||p.has("post")||!member.equals(p.getString("owner")))throw new Failure(400);
                        for(int n=0;n<items.length();n++){
                            JSONObject media=items.getJSONObject(n);
                            String type=segment(media.getString("kind"),"photo|video|audio");
                            segment(media.getString("id"),type.equals("photo")?"[a-f0-9]{64}":"clip_"+HEX);
                        }
                        post.put("card",new JSONObject().put("kind","media").put("owner",member).put("items",items));
                    }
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
