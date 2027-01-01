package cn.yuji.field;
import java.io.*;
import java.nio.file.Files;
import java.util.*;
import org.json.*;
/** JVM test with org.json. Never touches the device library. */
public final class ReadingProbe {
    static void verify(boolean condition){if(!condition)throw new AssertionError();}
    static void bad(byte[] data,File stage)throws Exception{
        boolean failed=false;
        try{ReadingArchive.unpack(new ByteArrayInputStream(data),stage);}
        catch(IOException expected){failed=true;}
        verify(failed&&stage.list().length==0);
    }
    public static void main(String[] args)throws Exception{
        File root=Files.createTempDirectory("reading-test").toFile();
        try{
            File lib=new File(root,"received"),temp=new File(root,"stage"),file=new File(root,"copy.birdreading");
            verify(lib.mkdir()&&temp.mkdir());
            JSONArray books=new JSONArray();
            for(int i=0;i<2;i++){
                String id=UUID.randomUUID().toString();
                File folder=new File(lib,id);verify(folder.mkdir());
                JSONObject d=new JSONObject().put("id","d").put("title","羽迹 "+i).put("version",i+1);
                if(i==1)d.put("pages",new JSONArray("[{\"id\":\"a\"},{\"id\":\"b\"}]"));
                JSONObject m=new JSONObject().put("kind",BookFile.KIND).put("version",1).put("author","鸟友")
                    .put("document",d).put("media",new JSONArray("[{\"id\":\"media-0\",\"extension\":\".jpg\",\"size\":5}]"));
                Files.write(new File(folder,"manifest.json").toPath(),m.toString().getBytes("UTF-8"));
                Files.write(new File(folder,"media-0.jpg").toPath(),new byte[]{0,1,2,3,4});
                books.put(new JSONObject().put("id",id).put("started",true).put("trash",i==1)
                    .put("at",i).put("marks",new JSONArray().put(i)));
            }
            JSONObject request=new JSONObject().put("books",books).put("progress",true);
            ReadingArchive.write(file,lib,request);
            byte[] data=Files.readAllBytes(file.toPath());
            for(int k:new int[]{0,8,20,data.length-1}){
                byte[] changed=data.clone();changed[k]^=1;bad(changed,temp);
            }
            bad(Arrays.copyOf(data,data.length-3),temp);bad(Arrays.copyOf(data,data.length+1),temp);
            JSONArray batch=ReadingArchive.unpack(new ByteArrayInputStream(data),temp);
            verify(batch.length()==2&&batch.getJSONObject(0).getJSONArray("marks").getInt(0)==0);
            JSONObject second=batch.getJSONObject(1);
            verify(second.getBoolean("trash")&&second.getInt("at")==1&&second.getJSONArray("marks").getInt(0)==1);
            String a=batch.getJSONObject(0).getString("id"),b=second.getString("id");
            boolean failed=false;
            try{ReadingArchive.commit(temp,lib,new JSONArray().put(a).put("../escape"));}
            catch(IOException expected){failed=true;}
            verify(failed&&lib.list().length==2&&!new File(lib,a).exists());
            ReadingArchive.commit(temp,lib,new JSONArray().put(b));
            verify(lib.list().length==3&&temp.list().length==0);
            ReadingArchive.write(file,lib,request.put("progress",false));
            batch=ReadingArchive.unpack(new FileInputStream(file),temp);
            verify(!batch.getJSONObject(1).getBoolean("started")&&batch.getJSONObject(1).getJSONArray("marks").length()==0);
            verify(second.getString("digest").equals(batch.getJSONObject(1).getString("digest")));
            System.out.println("Reading archive framing, v1/v2 pages, bookmarks, opt-out, rollback and corruption checks passed");
        }finally{BookFile.erase(root);}
    }
}
