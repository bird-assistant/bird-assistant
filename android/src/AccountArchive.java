package cn.yuji.field;

import java.io.*;
import java.security.MessageDigest;
import java.util.*;
import org.json.*;

/** One authenticated transfer. Check the session before every chunk, including finalization. */
final class AccountArchive {
    static final int CHUNK=256*1024, LIMIT=70*1024*1024+65536;
    static final String PATH="account-backup", ID="arc_[0-9a-f]{32}";
    interface Session { String token()throws Exception; }
    interface Progress { void update(int current,int total); }
    private final String owner;
    private final Session session;
    private final Progress progress;
    AccountArchive(String owner,Session session,Progress progress)throws IOException{
        this.owner=Social.segment(owner,Social.BIRD);
        this.session=session;this.progress=progress;
    }
    private JSONObject send(String method,String path,JSONObject body)throws Exception{
        String token=session.token();
        if(token==null)throw new Social.Failure(401);
        JSONObject result=Social.request(method,PATH+path,token,body,owner);
        session.token();
        return result;
    }
    private static String id(String value)throws IOException{return Social.segment(value,ID);}
    private static String digest(File file)throws Exception{
        MessageDigest d=MessageDigest.getInstance("SHA-256");
        byte[] b=new byte[65536];
        try(InputStream in=new FileInputStream(file)){
            for(int n;(n=in.read(b))!=-1;)d.update(b,0,n);
        }
        StringBuilder s=new StringBuilder();
        for(byte x:d.digest())s.append(String.format(Locale.ROOT,"%02x",x&255));
        return s.toString();
    }
    static int size(long bytes)throws IOException{
        if(bytes<16||bytes>LIMIT)throw new Social.Failure(413);
        return (int)bytes;
    }
    private static void validate(JSONObject item)throws Exception{
        id(item.getString("id"));size(item.getLong("bytes"));
        Social.segment(item.getString("sha256"),"[a-f0-9]{64}");
    }
    JSONObject list()throws Exception{
        JSONObject result=send("GET","",null);
        JSONArray items=result.getJSONArray("items");
        if(!owner.equals(result.getString("owner"))||result.getInt("version")!=1||items.length()>2)
            throw new Social.Failure(409);
        for(int i=0;i<items.length();i++)validate(items.getJSONObject(i));
        return result;
    }
    JSONObject delete(String key)throws Exception{return send("DELETE","/"+id(key),null);}
    JSONObject upload(File file,String base)throws Exception{
        int bytes=size(file.length());
        String hash=digest(file);
        JSONObject start=new JSONObject().put("bytes",bytes).put("sha256",hash).put("base",base.isEmpty()?"":id(base));
        String key=id(send("POST","",start).getString("id"));
        try(DataInputStream in=new DataInputStream(new BufferedInputStream(new FileInputStream(file)))){
            int done=0,index=0;
            while(done<bytes){
                byte[] b=new byte[Math.min(CHUNK,bytes-done)];
                in.readFully(b);
                JSONObject p=new JSONObject().put("data",Base64.getEncoder().encodeToString(b));
                if(send("PUT","/"+key+"/part/"+index,p).getInt("position")!=index)throw new IOException();
                index++;done+=b.length;progress.update(done,bytes);
            }
            BookFile.check(in.read()==-1);
        }
        JSONObject item=send("POST","/"+key+"/complete",new JSONObject());
        BookFile.check(key.equals(item.getString("id"))&&hash.equals(item.getString("sha256"))&&bytes==item.getInt("bytes"));
        return item;
    }
    void download(File file,JSONObject row)throws Exception{
        validate(row);
        int bytes=size(row.getLong("bytes"));
        String key=row.getString("id");
        boolean ok=false;
        try{
            try(OutputStream out=new BufferedOutputStream(new FileOutputStream(file))){
                int done=0,index=0;
                while(done<bytes){
                    JSONObject part=send("GET","/"+key+"/part/"+index,null);
                    BookFile.check(part.getInt("position")==index);
                    byte[] b=Base64.getDecoder().decode(part.getString("data"));
                    BookFile.check(b.length==Math.min(bytes-done,CHUNK));
                    out.write(b);index++;done+=b.length;progress.update(done,bytes);
                }
            }
            BookFile.check(digest(file).equals(row.getString("sha256")));
            session.token();ok=true;
        }finally{if(!ok)file.delete();}
    }
}
