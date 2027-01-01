package cn.yuji.field;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

/** Run against the real ZIP reader. Tiny injected bounds exercise the same split loop. */
public final class VolumesProbe {
    private static void check(boolean result){if(!result)throw new AssertionError();}
    private static String asset(File root,int i,int n)throws Exception{
        String name=new UUID(0,i).toString()+".jpg";
        byte[] data=new byte[n];Arrays.fill(data,(byte)i);
        Files.write(root.toPath().resolve(name),data);
        return "local/"+name;
    }
    private static void denied(JSONObject meta,File dir,int size,int count)throws Exception{
        try{new ShelfVolumes(meta,dir,size,count);throw new AssertionError();}
        catch(ShelfVolumes.Issue expected){check(!expected.getMessage().isEmpty());}
    }
    public static void main(String[] args)throws Exception{
        File root=Files.createTempDirectory("yuji-volumes").toFile();
        try{
            JSONObject meta=new JSONObject().put("format",1).put("time","2027-01-01")
                .put("records",new JSONArray()).put("books",new JSONArray()).put("memos",new JSONArray())
                .put("stars",new JSONArray().put(17)).put("memoFolders",new JSONArray().put("地点"))
                .put("plan",new JSONObject().put("where","南岸"));
            String shared=asset(root,72,11);
            Map<String,byte[]> expected=new HashMap<>();
            expected.put(shared,Files.readAllBytes(new File(root,shared.substring(6)).toPath()));
            for(int i=0;i<12;i++){
                String file=asset(root,i,6);
                expected.put(file,Files.readAllBytes(new File(root,file.substring(6)).toPath()));
                JSONObject page=new JSONObject().put("src",file).put("poster",shared);
                meta.getJSONArray("books").put(new JSONObject().put("id","book-"+i).put("title","我的观鸟手帐")
                    .put("pages",new JSONArray().put(page).put(new JSONObject().put("src",shared))));
            }
            meta.getJSONArray("records").put(new JSONObject().put("id","r1").put("photo",shared));
            meta.getJSONArray("memos").put(new JSONObject().put("id","m1").put("folder","地点").put("link","r1"));
            final String before=meta.toString();
            for(int variant=0;variant<3;variant++){
                ShelfVolumes plan=variant==0?new ShelfVolumes(meta,root):variant==1?new ShelfVolumes(meta,root,29,512):new ShelfVolumes(meta,root,100,4);
                check(plan.count()==(variant==0?1:4));
                JSONArray receipts=plan.report().getJSONArray("parts");
                check(receipts.length()==plan.count());
                int r=0,m=0;Set<String> ids=new HashSet<>(),files=new HashSet<>();
                for(int i=0;i<plan.count();i++){
                    check(files.add(plan.filename(i))&&plan.filename(i).endsWith(".zip"));
                    ByteArrayOutputStream out=new ByteArrayOutputStream();plan.write(i,out);
                    try(ShelfImport read=ShelfImport.open(new ByteArrayInputStream(out.toByteArray()),root)){
                        JSONObject copy=new JSONObject(read.json);
                        check(copy.getJSONArray("memoFolders").getString(0).equals("地点"));
                        check(copy.has("plan")== (i==0));
                        check(copy.getJSONArray("stars").length()==(i==0?1:0));
                        r+=copy.getJSONArray("records").length();m+=copy.getJSONArray("memos").length();
                        for(Object obj:copy.getJSONArray("books")){
                            JSONObject book=(JSONObject)obj;
                            check(ids.add(book.getString("id"))&&book.getJSONArray("pages").length()==2);
                            check(read.names.containsKey(book.getJSONArray("pages").getJSONObject(0).getString("src")));
                        }
                        check(read.names.containsKey(shared));
                        long bytes=0;
                        for(String name:read.names.keySet()){
                            File f=read.files.get(read.names.get(name));
                            check(Arrays.equals(expected.get(name),Files.readAllBytes(f.toPath())));bytes+=f.length();
                        }
                        check(receipts.getJSONObject(i).getLong("bytes")==bytes);
                        check(receipts.getJSONObject(i).getInt("files")==read.files.size());
                    }
                }
                check(r==1&&m==1&&ids.size()==12&&before.equals(meta.toString()));
            }
            denied(meta,root,13,512);denied(meta,root,100,1);
            ShelfVolumes original=new ShelfVolumes(meta,root);
            File media=new File(root,shared.substring(6));
            check(media.delete());
            try{original.write(0,new ByteArrayOutputStream());throw new AssertionError();}
            catch(IOException expectedError){}
            denied(meta,root,100,512);
            try(RandomAccessFile file=new RandomAccessFile(media,"rw")){file.setLength((long)ShelfImport.SINGLE+1);}
            denied(meta,root,200*1024*1024,512);
            check(before.equals(meta.toString()));
            System.out.println("12 same-title synthetic journals, shared files, byte/count splits, actual ZIP import, missing/oversize rejection passed");
        }finally{
            for(File f:Objects.requireNonNull(root.listFiles()))Files.deleteIfExists(f.toPath());
            Files.delete(root.toPath());
        }
    }
}
