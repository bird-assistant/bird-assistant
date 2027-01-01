package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;

/** A local export is an input file, never a trusted path or a replacement database. */
final class ShelfImport implements Closeable {
    static final String MEDIA="local/[a-f0-9-]{36}\\.(jpg|png|webp|mp4|mov|mp3|m4a|aac|wav|ogg)";
    static final int LIMIT=256*1024*1024, SINGLE=64*1024*1024, COUNT=512;
    final String token=UUID.randomUUID().toString();
    final Map<String,String> names=new LinkedHashMap<>();
    final Map<String,File> files=new LinkedHashMap<>();
    final File cache;
    String json;
    int generation=-1;
    interface Writer { boolean store(); }

    private ShelfImport(File dir){cache=dir;}
    private static void check(boolean ok)throws IOException{
        if(!ok)throw new IOException("Incomplete or unsupported Yuji archive");
    }
    private static int read(InputStream src,OutputStream out,int limit,ZipEntry entry)throws IOException{
        try(InputStream in=src; OutputStream dst=out){
            byte[] buffer=new byte[65536];
            CRC32 crc=new CRC32();int total=0;
            for(int n;(n=in.read(buffer))!=-1;){
                total+=n;check(total<=limit && !Thread.currentThread().isInterrupted());
                crc.update(buffer,0,n);dst.write(buffer,0,n);
            }
            check(total>0&&(entry==null||entry.getSize()==total&&entry.getCrc()==crc.getValue()));
            return total;
        }
    }
    static ShelfImport open(InputStream in,File dir)throws IOException{
        check(in!=null);
        ShelfImport pending=new ShelfImport(dir);
        boolean ready=false;
        File zip=null;
        try(InputStream source=in){
            zip=File.createTempFile("yuji-archive-",".zip",dir);
            read(source,new FileOutputStream(zip),LIMIT,null);
            try(ZipFile z=new ZipFile(zip)){
                check(z.size()>=1&&z.size()<=COUNT+1);
                int remaining=LIMIT;
                Enumeration<? extends ZipEntry> entries=z.entries();
                while(entries.hasMoreElements()){
                    ZipEntry e=entries.nextElement();String path=e.getName();
                    check(!e.isDirectory()&&e.getSize()>0&&e.getSize()<=remaining);
                    if("shelf.json".equals(path)){
                        check(pending.json==null);
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                        remaining-=read(z.getInputStream(e),bytes,12000000,e);
                        pending.json=new String(bytes.toByteArray(),StandardCharsets.UTF_8);
                        check(pending.json.length()<=4000000);
                    }else{
                        check(path.matches(MEDIA)&&!pending.names.containsKey(path));
                        String fresh="local/"+UUID.randomUUID()+path.substring(path.lastIndexOf('.'));
                        File tmp=File.createTempFile("yuji-archive-",".part",dir);
                        pending.names.put(path,fresh);
                        pending.files.put(fresh,tmp);
                        remaining-=read(z.getInputStream(e),new FileOutputStream(tmp),SINGLE,e);
                    }
                }
                check(pending.json!=null);
            }
            ready=true;return pending;
        }finally{
            if(zip!=null)zip.delete();
            if(!ready)pending.close();
        }
    }

    // Never use a manifest id as a destination. Map each validated token to
    // a fresh private file and let the reviewed merge select which ones survive.
    // Keep the input archive intact. Only produce a local copy for static images
    // decoded at their full resolution. Never flatten an animated GIF to one frame.
    private static boolean convert(File input,File dest,int available) {
        if(available<1)return false;
        android.graphics.Bitmap bitmap=null;
        boolean ok=false;
        try{
            bitmap=android.graphics.ImageDecoder.decodeBitmap(android.graphics.ImageDecoder.createSource(input),
                (decoder,info,source)->{
                    int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                    if(info.isAnimated()||w<1||h<1||(long)w*h>16000000L)throw new IllegalArgumentException();
                    decoder.setAllocator(android.graphics.ImageDecoder.ALLOCATOR_SOFTWARE);
                    decoder.setTargetColorSpace(android.graphics.ColorSpace.get(android.graphics.ColorSpace.Named.SRGB));
                });
            try(FileOutputStream file=new FileOutputStream(dest);
                OutputStream bounded=new OutputStream(){
                    int left=available;
                    @Override public void write(int b)throws IOException{
                        if(left<1)throw new IOException();left--;file.write(b);
                    }
                    @Override public void write(byte[] bytes,int off,int len)throws IOException{
                        if(len>left)throw new IOException();left-=len;file.write(bytes,off,len);
                    }
                }){
                if(!bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,bounded))return false;
            }
            ok=dest.length()>0;
            return ok;
        }catch(Exception|OutOfMemoryError failure){return false;}
        finally{
            if(bitmap!=null)bitmap.recycle();
            if(!ok)dest.delete();
        }
    }
    static ShelfImport account(InputStream in,File cache)throws Exception{
        ShelfImport task=new ShelfImport(cache);
        File stage=new File(cache,"yuji-archive-"+task.token);
        boolean ok=false;
        try(InputStream data=in){
            org.json.JSONObject doc=BookFile.unpack(data,stage,true,true);
            org.json.JSONArray media=doc.getJSONArray("media");
            int spare=LIMIT,attempts=0;
            for(int i=0;i<media.length();i++)spare-=media.getJSONObject(i).getInt("size");
            for(int i=0;i<media.length();i++){
                org.json.JSONObject entry=media.getJSONObject(i);
                String id=entry.getString("id"),ext=entry.getString("extension");
                String fresh="local/"+UUID.randomUUID()+ext;
                File extracted=new File(stage,id+ext);
                File part=new File(cache,"yuji-archive-"+UUID.randomUUID()+".part");
                check(!part.exists());
                if(fresh.matches(MEDIA))check(extracted.renameTo(part));
                else{
                    if(doc.has("android")||!ext.matches("[.](gif|bmp|heic|heif)")||++attempts>64)continue;
                    int allowance=spare+entry.getInt("size");
                    if(!convert(extracted,part,Math.min(SINGLE,allowance)))continue;
                    spare=allowance-(int)part.length();
                    fresh="local/"+UUID.randomUUID()+".png";
                }
                task.files.put(fresh,part);
                task.names.put("bird-backup:"+id,fresh);
            }
            task.json=doc.toString();
            ok=true;return task;
        }finally{
            BookFile.erase(stage);
            if(!ok)task.close();
        }
    }

    /** Adopt only the references actually added by the reviewed merge. A failed
     * snapshot must leave neither a changed index nor imported orphan media. */
    boolean commit(File folder,Set<String> used,Writer writer)throws IOException{
        List<File> created=new ArrayList<>();boolean ok=false;
        try{
            for(String key:files.keySet()){
                if(!used.contains(key))continue;
                File dest=new File(folder,key.substring(6));
                check(!dest.exists()&&files.get(key).renameTo(dest));
                created.add(dest);
            }
            ok=writer.store();
            return ok;
        }finally{
            if(!ok)for(File f:created)f.delete();
            close();
        }
    }
    @Override public void close(){
        for(File f:files.values())f.delete();
        files.clear();names.clear();json=null;
    }
}
