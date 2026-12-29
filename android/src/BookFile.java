package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/** Same BIRDRO01 framing as journal/services/read-only-file.ts. Media never crosses JS as base64. */
final class BookFile {
    static final int META=1024*1024,MEDIA=32*META,MAX=META+MEDIA+4096;
    static final String KIND="bird-assistant-readonly-journal", NAME="yuji-[a-f0-9-]{36}\\.birdjournal";
    static final String KEY="[a-f0-9-]{36}", ITEM="media-[0-9]{1,3}\\.(jpg|png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)";
    private static final String ARCHIVE="bird-assistant-local-backup";
    private static final byte[] BACKUP="BIRDBK01".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] HEADER="BIRDRO01".getBytes(StandardCharsets.US_ASCII);
    static void check(boolean ok)throws IOException{if(!ok)throw new IOException("Invalid book");}
    static int hash(byte[] b,int n,int h){
        for(int i=0;i<n;i++)h=(h^(b[i]&255))*16777619;
        return h;
    }
    static long checksum(byte[] b){return hash(b,b.length,0x811c9dc5)&0xffffffffL;}
    static int copy(InputStream in,OutputStream out,int size)throws IOException{
        int h=0x811c9dc5;
        byte[] buf=new byte[32768];
        while(size>0){
            int n=in.read(buf,0,Math.min(buf.length,size));check(n>0);
            if(out!=null)out.write(buf,0,n);
            h=hash(buf,n,h);size-=n;
        }
        return h;
    }
    private static void u32(DataOutputStream s,int value)throws IOException{s.writeInt(Integer.reverseBytes(value));}
    interface Source {InputStream open(String name)throws Exception;}
    static void write(File file,JSONObject payload,Source source)throws Exception{
        write(file,payload,source,false);
    }
    static void write(File file,JSONObject payload,Source source,boolean original)throws Exception{
        write(file,payload,source,original,false);
    }
    // Account archives share the framing, but have their own metadata and
    // collection limits. A single journal must keep the original limits.
    static void write(File file,JSONObject payload,Source source,boolean original,boolean account)throws Exception{
        boolean ok=false;
        try(DataOutputStream out=new DataOutputStream(new BufferedOutputStream(new FileOutputStream(file)))){
            JSONObject m=payload.getJSONObject("manifest");
            JSONArray paths=payload.getJSONArray("paths"),media=m.getJSONArray("media");
            check(paths.length()==media.length()&&paths.length()<=(account?512:128)&&(original?ARCHIVE:KIND).equals(m.getString("kind")));
            int remaining=account?2*MEDIA:MEDIA;
            for(int i=0;i<paths.length();i++){
                try(InputStream in=source.open(paths.getString(i))){
                    byte[] buf=new byte[32768];int size=0;
                    for(int n;(n=in.read(buf))!=-1;){size+=n;check(size<=remaining);}
                    check(size>0);media.getJSONObject(i).put("size",size);remaining-=size;
                }
            }
            byte[] b=m.toString().getBytes(StandardCharsets.UTF_8);
            check(b.length>0&&b.length<=(account?6*META:META));
            out.write(original?BACKUP:HEADER);u32(out,b.length);out.write(b);u32(out,(int)checksum(b));
            for(int i=0;i<paths.length();i++){
                try(InputStream in=source.open(paths.getString(i))){
                    u32(out,copy(in,out,media.getJSONObject(i).getInt("size")));check(in.read()==-1);
                }
            }
            out.flush();ok=true;
        }finally{if(!ok)file.delete();}
    }
    static void erase(File folder){
        File[] children=folder.listFiles();
        if(children!=null)for(File f:children)erase(f);
        folder.delete();
    }
    // Extract only generated filenames in a new, isolated directory. Caller commits after document validation.
    static JSONObject unpack(InputStream stream,File target)throws Exception{
        return unpack(stream,target,false);
    }
    static JSONObject unpack(InputStream stream,File target,boolean original)throws Exception{
        return unpack(stream,target,original,false);
    }
    static JSONObject unpack(InputStream stream,File target,boolean original,boolean account)throws Exception{
        check(target.mkdir());
        boolean ok=false;
        try(DataInputStream in=new DataInputStream(new BufferedInputStream(stream))){
            byte[] magic=new byte[8];in.readFully(magic);check(Arrays.equals(original?BACKUP:HEADER,magic));
            int len=Integer.reverseBytes(in.readInt());check(len>0&&len<=(account?6*META:META));
            byte[] b=new byte[len];in.readFully(b);check((int)checksum(b)==Integer.reverseBytes(in.readInt()));
            String raw=new String(b,StandardCharsets.UTF_8);
            check(Arrays.equals(raw.getBytes(StandardCharsets.UTF_8),b));
            JSONObject m=new JSONObject(raw);
            check((original?ARCHIVE:KIND).equals(m.getString("kind"))&&m.getInt("version")>=1&&m.getInt("version")<=(account?7:original?5:3));
            if(original&&!account)check(m.getJSONArray("journals").length()==1);
            JSONArray media=m.getJSONArray("media");check(media.length()<=(account?4096:128));
            Set<String> ids=new HashSet<>();
            // One indivisible desktop journal can exceed the normal 64 MiB cloud batch.
            // Still bound the input and stream each file into private staging.
            int remaining=account?224*META:MEDIA;
            for(int i=0;i<media.length();i++){
                JSONObject entry=media.getJSONObject(i);
                // Legacy WeChat photo-only archives omitted the suffix.
                if(account&&m.getInt("version")<5&&!entry.has("extension"))entry.put("extension",".jpg");
                String id=entry.getString("id"),name=id+entry.getString("extension");
                int size=entry.getInt("size");
                check(id.matches(account?"media-[0-9]{1,5}":"media-[0-9]{1,3}")&&ids.add(id)&&name.matches(account?ITEM.replace("{1,3}","{1,5}"):ITEM)&&size>0&&size<=remaining);
                remaining-=size;
                try(OutputStream out=new FileOutputStream(new File(target,name))){
                    check(copy(in,out,size)==Integer.reverseBytes(in.readInt()));
                }
            }
            check(in.read()==-1);
            try(FileOutputStream out=new FileOutputStream(new File(target,"manifest.json"))){out.write(b);}
            ok=true;return m;
        }finally{if(!ok)erase(target);}
    }
}
