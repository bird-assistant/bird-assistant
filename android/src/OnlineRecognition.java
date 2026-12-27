package cn.yuji.field;

import android.graphics.*;
import android.util.Size;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;
import org.json.*;

/** Explicit opt-in online recognition bridge with SHA-256 + client_reference evidence binding. */
final class OnlineRecognition {
    private static final int MAX_BYTES=6*1024*1024;

    static final class LocalFailure extends IOException {
        final int status;
        LocalFailure(int code,String message){super(message);status=code;}
    }

    static JSONObject run(Main host,String kind,JSONObject args,String token)throws Exception{
        if(!"photo".equals(kind)&&!"audio".equals(kind))throw new Social.Failure(400);
        JSONObject caps=capabilities(kind,token);
        int maxBytes=caps.getInt("maxBytes");
        String principal=caps.getString("principal_sha256");
        byte[] payload="photo".equals(kind)
            ?preparePhoto(host,args.getString("photo"),maxBytes)
            :prepareAudio(host,args.getString("src"),args.getInt("startMs"),args.getInt("endMs"),maxBytes);
        String sourceSha=sha256(payload);
        String reference="and-"+UUID.randomUUID().toString().replace("-","");
        JSONObject result=upload(kind,token,payload,reference,sourceSha,principal);
        verifyResponse(kind,result,reference,sourceSha,principal);
        return result;
    }

    private static JSONObject capabilities(String kind,String token)throws Exception{
        HttpURLConnection http=(HttpURLConnection)new URL(
            Community.ORIGIN+Community.ROOT+"android/recognition/"+kind).openConnection();
        http.setConnectTimeout(8000);http.setReadTimeout(8000);
        http.setUseCaches(false);http.setInstanceFollowRedirects(false);
        http.setRequestMethod("GET");
        http.setRequestProperty("Authorization","Bearer "+token);
        try{
            int code=http.getResponseCode();
            if(code!=200)throw new Social.Failure(code);
            JSONObject caps=new JSONObject(new String(Main.read(http.getInputStream(),65536),StandardCharsets.UTF_8));
            int maxBytes=caps.optInt("maxBytes",-1);
            String principal=caps.optString("principal_sha256","");
            if(caps.optInt("version")!=1||!kind.equals(caps.optString("kind"))||
               !"sha256-client-reference".equals(caps.optString("binding"))||
               !principal.matches("[a-f0-9]{64}")||maxBytes<1024||maxBytes>MAX_BYTES)
                throw new LocalFailure(502,"识别服务协议不匹配，未上传素材");
            if(!caps.optBoolean("ready"))
                throw new LocalFailure(503,"audio".equals(kind)
                    ?"BirdNET 鸟鸣服务暂未就绪，仍可本机试听与手动标注"
                    :"在线照片复核服务暂未就绪，可继续使用本机识别");
            return caps;
        }finally{http.disconnect();}
    }

    static JSONObject encounterCapabilities(String token)throws Exception{
        HttpURLConnection http=(HttpURLConnection)new URL(
            Community.ORIGIN+Community.ROOT+"encounters/capabilities").openConnection();
        http.setConnectTimeout(8000);http.setReadTimeout(8000);
        http.setUseCaches(false);http.setInstanceFollowRedirects(false);
        http.setRequestMethod("GET");
        http.setRequestProperty("Authorization","Bearer "+token);
        try{
            int code=http.getResponseCode();
            if(code!=200)throw new Social.Failure(code);
            return new JSONObject(new String(Main.read(http.getInputStream(),65536),StandardCharsets.UTF_8));
        }finally{http.disconnect();}
    }

    private static byte[] preparePhoto(Main host,String path,int maxBytes)throws Exception{
        ImageDecoder.Source source;
        if(path.startsWith("encounter/")&&path.substring(10).matches(EncounterStore.PHOTO_SOURCE)){
            File file=new File(new File(host.getFilesDir(),"encounters/sources"),path.substring(10));
            if(!file.isFile())throw new LocalFailure(422,"未找到相遇保留照片");
            source=ImageDecoder.createSource(file);
        }else if(path.startsWith("local/")&&path.substring(6).matches(Main.PHOTO)){
            File file=new File(host.getFilesDir(),path.substring(6));
            if(!file.isFile())throw new LocalFailure(422,"未找到本机照片副本");
            source=ImageDecoder.createSource(file);
        }else if("mandarin-water.jpg".equals(path)||"common-kingfisher.jpg".equals(path)){
            source=ImageDecoder.createSource(host.getAssets(),path);
        }else{
            throw new LocalFailure(422,"仅支持上传当前观察照片");
        }
        Bitmap bitmap=null;
        try{
            bitmap=ImageDecoder.decodeBitmap(source,(decoder,info,src)->{
                Size size=info.getSize();
                int w=size.getWidth(),h=size.getHeight(),max=Math.max(w,h);
                if(w<1||h<1||max>40000)throw new IllegalArgumentException();
                if(max>1800)decoder.setTargetSize(Math.max(1,w*1800/max),Math.max(1,h*1800/max));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
            });
            for(int quality:new int[]{90,80,70}){
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                if(!bitmap.compress(Bitmap.CompressFormat.JPEG,quality,out))throw new IOException();
                byte[] bytes=out.toByteArray();
                if(bytes.length<=maxBytes&&bytes.length>=4&&(bytes[0]&255)==0xff&&(bytes[1]&255)==0xd8&&(bytes[2]&255)==0xff)
                    return bytes;
            }
            throw new LocalFailure(413,"照片副本超出服务端大小限制");
        }catch(LocalFailure e){throw e;}
        catch(Exception|OutOfMemoryError e){throw new LocalFailure(422,"无法读取当前照片副本");}
        finally{if(bitmap!=null)bitmap.recycle();}
    }

    private static byte[] prepareAudio(Main host,String path,int startMs,int endMs,int maxBytes)throws Exception{
        File file;
        if(path!=null&&path.startsWith("encounter/")&&path.substring(10).matches(EncounterStore.AUDIO_SOURCE)){
            file=new File(new File(host.getFilesDir(),"encounters/sources"),path.substring(10));
        }else if(path!=null&&path.startsWith("local/")&&path.substring(6).matches(Clips.NAME)&&
           !path.endsWith(".mp4")&&!path.endsWith(".mov")){
            file=new File(host.getFilesDir(),path.substring(6));
        }else{
            throw new LocalFailure(422,"仅支持上传本机录音选段");
        }
        return AudioSegment.exportWav(file,startMs,endMs,maxBytes);
    }

    private static JSONObject upload(String kind,String token,byte[] payload,
            String reference,String sourceSha,String principal)throws Exception{
        HttpURLConnection http=(HttpURLConnection)new URL(
            Community.ORIGIN+Community.ROOT+"android/recognition/"+kind).openConnection();
        http.setConnectTimeout(8000);http.setReadTimeout(45000);
        http.setUseCaches(false);http.setInstanceFollowRedirects(false);
        http.setRequestMethod("POST");
        http.setRequestProperty("Authorization","Bearer "+token);
        http.setRequestProperty("Content-Type","photo".equals(kind)?"image/jpeg":"audio/wav");
        http.setRequestProperty("X-Source-Consent","selected-"+kind);
        http.setRequestProperty("X-Client-Reference",reference);
        http.setRequestProperty("X-Source-SHA256",sourceSha);
        http.setRequestProperty("X-Principal-SHA256",principal);
        http.setDoOutput(true);
        http.setFixedLengthStreamingMode(payload.length);
        try{
            try(OutputStream out=http.getOutputStream()){out.write(payload);}
            int code=http.getResponseCode();
            if(code!=200)throw new Social.Failure(code);
            return new JSONObject(new String(Main.read(http.getInputStream(),1024*1024),StandardCharsets.UTF_8));
        }finally{http.disconnect();}
    }

    static void verifyResponse(String kind,JSONObject result,
            String reference,String sourceSha,String principal)throws LocalFailure{
        JSONObject ev=result.optJSONObject("evidence");
        String state=result.optString("state","");
        if(!kind.equals(result.optString("kind"))||
           ev==null||ev.optInt("version")!=1||
           !reference.equals(ev.optString("client_reference"))||
           !sourceSha.equals(ev.optString("source_sha256"))||
           !principal.equals(ev.optString("principal_sha256"))||
           !("candidate".equals(state)||"unknown".equals(state))||
           result.optString("model","").isEmpty()||
           result.optString("analysisId","").isEmpty())
            throw new LocalFailure(502,"返回结果与本次素材或账号不一致，已忽略");
    }

    static String sha256(byte[] data)throws Exception{
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder hex=new StringBuilder(64);
        for(byte b:digest){
            int v=b&0xff;
            if(v<16)hex.append('0');
            hex.append(Integer.toHexString(v));
        }
        return hex.toString();
    }
}
