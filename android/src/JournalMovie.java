package cn.yuji.field;

import java.io.*;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;
import org.json.*;

/** The movie reservation owns its private input. It never creates a share or a collection item. */
final class JournalMovie {
    static final String ID="movie_[a-f0-9]{32}";
    static final String NAME="yuji-film-[0-9a-f-]{36}\\.mp4";
    static final String ROOT="/api/v1/journal/movies";
    private static final int CHUNK=256*1024;
    interface Access {String token()throws Exception;}
    interface Progress {void report(int percent);}
    private final Access session;
    private final Progress progress;
    JournalMovie(Access access,Progress listener){session=access;progress=listener;}

    static JSONObject manage(String op,JSONObject args,String token)throws Exception{
        if(op.equals("movieCaps"))return Social.exchange("GET",ROOT+"/capabilities",token,null,null);
        if(op.equals("movieList"))return Social.exchange("GET",ROOT,token,null,null);
        String path=ROOT+"/"+Social.segment(args.getString("id"),ID);
        if(op.equals("movieRemove"))return Social.exchange("DELETE",path,token,null,null);
        if(op.equals("movieRetry")){
            String input=Social.segment(args.getString("input"),BookHub.BOOK);
            return Social.exchange("PUT",path+"/input",token,new JSONObject().put("inputBook",input).put("consent",true),null);
        }
        if(!op.equals("movieStatus"))throw new IOException();
        return Social.exchange("GET",path,token,null,null);
    }
    JSONObject upload(File file,JSONObject input,BookFile.Source source)throws Exception{
        BookFile.check(input.getBoolean("consent"));
        BookFile.write(file,input,source);
        long checksum;
        try(InputStream in=new FileInputStream(file)){checksum=BookFile.copy(in,null,(int)file.length())&0xffffffffL;}
        JSONObject reservation=new JSONObject().put("title",input.getString("title"))
            .put("minPageSeconds",input.getInt("seconds")).put("consent",true)
            .put("source",input.getString("source")).put("reference",input.getString("ref"));
        JSONObject job=Social.exchange("POST",ROOT,session.token(),reservation,null);
        String id=Social.segment(job.getString("id"),ID);
        if(!"preparing".equals(job.getString("state")))return job;
        String reference="movie-input-"+id.substring(6);
        BookFile.check(reference.equals(job.getString("inputReference")));
        String prepared=job.optString("inputBook","");
        if(prepared.isEmpty()){
            JSONObject create=new JSONObject().put("reference",reference).put("movieInput",true)
                .put("allowExport",false).put("bytes",file.length()).put("checksum",checksum);
            JSONObject created=Social.request("POST","books",session.token(),create);
            prepared=Social.segment(created.getString("id"),BookHub.BOOK);
            String base="books/"+prepared;
            try(InputStream in=new FileInputStream(file)){
                int left=(int)file.length(),i=0;
                while(left>0){
                    byte[] part=new byte[Math.min(left,CHUNK)];
                    new DataInputStream(in).readFully(part);
                    long hash=BookFile.checksum(part);
                    JSONObject payload=new JSONObject().put("data",Base64.getEncoder().encodeToString(part)).put("checksum",hash);
                    JSONObject receipt=Social.request("PUT",base+"/chunks/"+i,session.token(),payload);
                    BookFile.check(receipt.getInt("position")==i&&receipt.getLong("checksum")==hash);
                    left-=part.length;i++;progress.report((int)(100*(file.length()-left)/file.length()));
                }
            }
            Social.request("POST",base+"/complete",session.token(),null);
        }
        return manage("movieRetry",new JSONObject().put("id",id).put("input",prepared),session.token());
    }
    File download(File folder,String id)throws Exception{
        JSONObject job=manage("movieStatus",new JSONObject().put("id",id),session.token());
        BookFile.check(id.equals(job.getString("id"))&&"ready".equals(job.getString("state")));
        int total=job.getInt("bytes"),chunks=job.getInt("chunks");
        BookFile.check(total>0&&total<=32*1024*1024&&chunks==(total+CHUNK-1)/CHUNK&&job.getInt("chunkBytes")==CHUNK);
        File target=new File(folder,"yuji-film-"+UUID.randomUUID()+".mp4");
        boolean success=false;
        try{
            int hash=0x811c9dc5;
            MessageDigest digest=MessageDigest.getInstance("SHA-256");
            try(OutputStream out=new BufferedOutputStream(new FileOutputStream(target))){
                for(int i=0;i<chunks;i++){
                    JSONObject row=Social.exchange("GET",ROOT+"/"+id+"/chunks/"+i,session.token(),null,null);
                    byte[] part=Base64.getDecoder().decode(row.getString("data"));
                    BookFile.check(id.equals(row.getString("id"))&&row.getInt("position")==i&&
                        part.length==Math.min(total-CHUNK*i,CHUNK)&&BookFile.checksum(part)==row.getLong("checksum"));
                    out.write(part);digest.update(part);hash=BookFile.hash(part,part.length,hash);
                    progress.report(100*(i+1)/chunks);
                }
            }
            StringBuilder sha=new StringBuilder();
            for(byte b:digest.digest())sha.append(Integer.toHexString((b&255)|256).substring(1));
            BookFile.check(sha.toString().equals(job.getString("sha256"))&&(hash&0xffffffffL)==job.getLong("checksum"));
            session.token();success=true;return target;
        }finally{if(!success)target.delete();}
    }
}
