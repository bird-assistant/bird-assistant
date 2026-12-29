package cn.yuji.field;

import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

// Only public cards are rendered here. Images and map queries remain anonymous.
final class Community {
    static final String ORIGIN="https://api.auroraliu.cn:8080";
    static final String ROOT="/api/v1/community/";
    static final String ID="(?:post|map)_[a-f0-9]{32}";
    static final String SPECIES="[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}";
    static final String GUIDE_PIC="/api/v1/species/"+SPECIES+"/(?:photo|photos/"+SPECIES+")";
    static final String PIC="/api/v1/community/publications/gbif_[0-9]{1,20}/photo|/api/v1/community/publications/"+ID+"/(?:photo|photos/[0-9]{1,2}|replies/reply_[0-9a-f]{32}/photos/[0-2])";
    static String route(String mode,int offset) throws IOException {
        if(offset<0 || offset>10000) throw new IOException();
        if(mode.equals("posts")) return ROOT+"posts?limit=20&offset="+offset;
        if(mode.equals("map")) return "/api/v1/map/observations?scope=public&sort=recent&limit=80";
        if(mode.matches(ID)) return ROOT+"publications/"+mode+(offset>0?"?replyOffset="+offset:"");
        throw new IOException();
    }
    private static byte[] get(String path,int max,String token) throws IOException {
        HttpURLConnection conn=(HttpURLConnection)new URL(ORIGIN+path).openConnection();
        if(token!=null)conn.setRequestProperty("Authorization","Bearer "+token);
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(9000);
        conn.setUseCaches(false);
        conn.setInstanceFollowRedirects(false);
        try {
            if(conn.getResponseCode()!=200 || conn.getContentLengthLong()>max) throw new IOException();
            return Main.read(conn.getInputStream(),max);
        } finally {conn.disconnect();}
    }
    static final String MESSAGE="media-studio/messages/"+Social.MSG+"/items/[0-2]/media";
    static byte[] clip(String path,String token)throws IOException{
        if(!path.matches(ROOT+"(?:publications/post_[a-f0-9]{32}/clip|media-studio/(?:posts/post|replies/reply)_[a-f0-9]{32}/items/[0-2]/media|"+MESSAGE+")"))throw new IOException();
        if(token==null&&!path.startsWith(ROOT+"media-studio/posts/")&&!path.startsWith(ROOT+"media-studio/replies/"))throw new IOException();
        return get(path,8*1024*1024,token);
    }
    static byte[] picture(String path,String token) throws IOException {
        if(token!=null&&path.matches("/api/v2/observations/obs_[0-9a-f]{32}/photo"))return get(path,6000000,token);
        if(path.matches(GUIDE_PIC))
            return get(path,6000000,null);
        if(token!=null&&path.matches(ROOT+"chat-media/"+Social.MSG))return get(path,6000000,token);
        if(token!=null&&path.matches(ROOT+MESSAGE))return get(path,6000000,token);
        if(token!=null&&path.matches(ROOT+"(?:portraits/[0-9a-f]{32}|members/"+Social.BIRD+"/cover/[0-9a-f]{64}|publications/profile-covers/[a-z-]+/(?:cover|thumb)[.]jpg|groups/"+Social.GROUP+"/avatar/[0-9a-f]{64})"))
            return get(path,1000000,token);
        if(!path.matches(PIC)) throw new IOException();
        return get(path,6000000,null);
    }
    static JSONObject query(String mode,int offset,String ticket) throws Exception {
        return query(mode,offset,ticket,"");
    }
    static JSONObject query(String mode,int offset,String ticket,String bounds) throws Exception {
        String path=route(mode,offset)+bounds;
        JSONObject obj=ticket==null||mode.equals("map")
                ?new JSONObject(new String(get(path,2000000,null), StandardCharsets.UTF_8))
                :Social.list(path.substring(ROOT.length()),ticket);
        if(mode.matches(ID)){
            if(!mode.equals(obj.optString("id")) || !isPublic(obj)) throw new IOException();
        } else {
            JSONArray arr=obj.getJSONArray("items");
            for(int i=arr.length()-1;i>=0;--i){
                JSONObject row=arr.getJSONObject(i);
                if(!isPublic(row)||!(mode.equals("map")?"map":"post").equals(row.optString("channel"))) arr.remove(i);
            }
        }
        return obj;
    }
    // The server aggregates the full visible public set independently of page size.
    // Public bounds never carry the account token or any private record identifiers.
    static JSONObject observations(JSONObject input,boolean cells)throws Exception{
        return observations(input,cells,null);
    }
    static String dates(JSONObject input)throws Exception{
        String params="";
        for(String key:new String[]{"startDate","endDate"}){
            String value=input.optString(key);
            if(!value.isEmpty())params+="&"+key+"="+Social.segment(value,"[0-9]{4}-[0-9]{2}-[0-9]{2}");
        }
        return params;
    }
    static String guidePath(String op,JSONObject p)throws Exception{
        if(op.equals("external")){
            int offset=p.getInt("offset");
            if(offset<0||offset%40!=0)throw new IOException();
            return ROOT+"external?limit=40&offset="+offset;
        }
        if(op.equals("catalogue"))return "/api/v1/species/library/recorded";
        if(op.equals("taxa")){
            String q=p.getString("q").trim();
            if(q.isEmpty()||q.length()>128)throw new IOException();
            return "/api/v1/species?limit=30&offset="+Math.max(0,Math.min(100000,p.optInt("offset")))+"&q="+URLEncoder.encode(q,"UTF-8");
        }
        if(op.equals("sighting"))return ROOT+"publications/"+Social.segment(p.getString("id"),"map_[a-f0-9]{32}|gbif_[0-9]{1,20}");
        String id=Social.segment(p.getString("id"),SPECIES);
        if(op.equals("speciesPosts")){
            int offset=p.optInt("offset",0);
            if(offset<0)throw new IOException();
            return ROOT+"posts?species="+id+"&limit=20&offset="+offset;
        }
        String path="/api/v1/species/"+id;
        if(op.equals("bird"))return path;
        if(!op.equals("occurrences"))throw new IOException();
        path+="/places?limit=50&offset="+Math.max(0,Math.min(100000,p.optInt("offset")))+dates(p)
                +"&origin="+Social.segment(p.optString("origin","all"),"all|local|external");
        if(!p.has("latitude"))return path+"&sort=recent";
        // Do not send a GPS fix at phone precision to query public areas.
        double lat=p.getDouble("latitude"),lon=p.getDouble("longitude");
        if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))throw new IOException();
        return path+String.format(Locale.US,"&sort=distance&latitude=%.3f&longitude=%.3f",lat,lon);
    }
    static JSONObject guide(String op,JSONObject p)throws Exception{
        String path=guidePath(op,p);
        JSONObject result=new JSONObject(new String(get(path,4000000,null),StandardCharsets.UTF_8));
        if(op.equals("sighting")&&(!isPublic(result)||!"map".equals(result.optString("channel"))||!p.getString("id").equals(result.optString("id"))))throw new IOException();
        if(op.equals("bird")&&!p.getString("id").equals(result.optString("id")))throw new IOException();
        if(op.equals("external")){
            JSONArray items=result.getJSONArray("items");
            for(int i=0;i<items.length();i++){
                JSONObject row=items.getJSONObject(i);
                if(!isPublic(row)||!"map".equals(row.optString("channel"))||
                        !row.getString("id").matches("gbif_[0-9]{1,20}"))throw new IOException();
            }
        }
        if(op.equals("speciesPosts")){
            JSONArray items=result.getJSONArray("items");
            for(int i=0;i<items.length();i++){
                JSONObject row=items.getJSONObject(i);
                if(!isPublic(row)||!"post".equals(row.optString("channel"))||
                        !row.getString("id").startsWith("post_"))throw new IOException();
            }
        }
        return result;
    }
    static JSONObject observations(JSONObject input,boolean cells,String privateToken)throws Exception{
        double south=input.getDouble("south"),north=input.getDouble("north"),
                west=input.getDouble("west"),east=input.getDouble("east");
        if(!(south>=-90&&north<=90&&south<=north&&Math.abs(west)<=180&&Math.abs(east)<=180))
            throw new IOException();
        String params=String.format(Locale.US,
            "&coordinateSystem=GCJ-02&minLatitude=%.7f&maxLatitude=%.7f&minLongitude=%.7f&maxLongitude=%.7f&origin=%s",
            south,north,west,east,Social.segment(input.getString("origin"),"all|local|external"));
        params+=dates(input);
        if(!input.optString("speciesId").isEmpty())params+="&speciesId="+Social.segment(input.getString("speciesId"),SPECIES);
        boolean mine=privateToken!=null;
        String layer=mine?"mine":"public";
        if(cells){
            int zoom=input.getInt("zoom");
            if(zoom<3||zoom>20)throw new IOException();
            String path="/api/v1/map/observations?scope="+layer+"&zoom="+zoom+params;
            JSONObject response=new JSONObject(new String(get(path,1000000,privateToken),StandardCharsets.UTF_8));
            JSONArray groups=response.getJSONArray("clusters");
            for(int i=0;i<groups.length();i++)
                if(!(mine?"private":"public").equals(groups.getJSONObject(i).optString("visibility")))throw new IOException();
            return response;
        }
        String cursor=input.optString("cursor");
        if(cursor.length()>300)throw new IOException();
        if(!cursor.isEmpty())params+="&cursor="+URLEncoder.encode(cursor,"UTF-8");
        if(mine){
            String path="/api/v1/map/observations?scope=mine&sort=recent&limit=80"+params;
            JSONObject own=new JSONObject(new String(get(path,2000000,privateToken),StandardCharsets.UTF_8));
            JSONArray items=own.getJSONArray("items");
            for(int i=0;i<items.length();i++){
                JSONObject row=items.getJSONObject(i);
                if(!"private".equals(row.optString("visibility"))||!row.optString("id").matches("obs_[a-f0-9]{32}"))throw new IOException();
            }
            return own;
        }
        if("collected".equals(input.optString("sort"))){
            JSONObject feed=new JSONObject(new String(get("/api/v1/map/observations?scope=public&sort=collected&limit=80"+params,2000000,null),StandardCharsets.UTF_8));
            JSONArray items=feed.getJSONArray("items");
            for(int i=0;i<items.length();i++)if(!isPublic(items.getJSONObject(i))||!"map".equals(items.getJSONObject(i).optString("channel")))throw new IOException();
            return feed;
        }
        return query("map",0,null,params);
    }
    static boolean isPublic(JSONObject row){
        String id=row.optString("id");
        boolean imported="map".equals(row.optString("channel")) && id.matches("gbif_[0-9]{1,20}");
        return (id.matches(ID) || imported) && row.optString("status").equals("approved")
                && row.optString("visibility").equals("public");
    }
    static JSONObject mapApi(String op,String json)throws Exception{
        if(op==null||!op.matches("viewport|place|district")||json==null||json.length()>4096)
            throw new Social.Failure(400);
        byte[] bytes=new JSONObject(json).toString().getBytes(StandardCharsets.UTF_8);
        HttpURLConnection http=(HttpURLConnection)new URL(ORIGIN+"/api/v1/map/public/"+op).openConnection();
        http.setConnectTimeout(8000);http.setReadTimeout(10000);
        http.setUseCaches(false);http.setInstanceFollowRedirects(false);
        try{
            http.setRequestMethod("POST");
            http.setRequestProperty("Content-Type","application/json; charset=utf-8");
            http.setDoOutput(true);http.setFixedLengthStreamingMode(bytes.length);
            try(OutputStream out=http.getOutputStream()){out.write(bytes);}
            int code=http.getResponseCode();
            if(code<200||code>=300)throw new Social.Failure(code);
            return new JSONObject(new String(Main.read(http.getInputStream(),4000000),StandardCharsets.UTF_8));
        }finally{http.disconnect();}
    }
}
