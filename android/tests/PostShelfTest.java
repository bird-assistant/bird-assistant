package cn.yuji.field;

import java.io.*;
import java.nio.file.Files;
import java.util.*;
import org.json.*;

public final class PostShelfTest {
    private static final String A="bird_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String B="bird_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static JSONObject cmd(String who)throws Exception{return new JSONObject().put("owner",who);}
    private static void clean(File f){
        if(f.isDirectory())for(File c:f.listFiles())clean(c);
        if(!f.delete())throw new AssertionError(f);
    }
    public static void main(String[] args)throws Exception{
        File tmp=Files.createTempDirectory("yuji-shelf-test").toFile();
        try{
            PostShelf shelf=new PostShelf(tmp,tmp);
            DiscussionMedia old=new DiscussionMedia();
            byte[] crop=new byte[128],source=new byte[256],sound=new byte[512];
            Arrays.fill(crop,(byte)7);Arrays.fill(source,(byte)8);Arrays.fill(sound,(byte)9);
            File clip=new File(tmp,"sample.wav");
            Files.write(clip.toPath(),sound);
            String k=old.add(crop),original=old.add(source),audio=old.addClip(clip,"audio","{\"ms\":900}");
            JSONObject picture=new JSONObject().put("key",k).put("kind","photo").put("source",original)
                .put("specs",new JSONObject().put("device","X-T5").put("secret","omit"))
                .put("id","remote_id").put("crop",new JSONObject().put("zoom",1.5)).put("shape",2);
            JSONObject recording=new JSONObject().put("key",audio).put("kind","audio");
            JSONObject post=cmd(A).put("title","雨后").put("body","两只鸳鸯").put("signed",true)
                .put("preview","private_token").put("images",new JSONArray().put(picture).put(recording));
            String id=shelf.run(A,old,"save",post).getString("saved");
            old.clear();
            assert !clip.exists();
            DiscussionMedia media=new DiscussionMedia();
            shelf=new PostShelf(tmp,tmp);
            assert shelf.run(A,media,"list",cmd(A)).getJSONArray("items").length()==1;
            assert shelf.run(B,media,"list",cmd(B)).getJSONArray("items").length()==0;
            JSONObject request=cmd(A).put("id",id);
            try{shelf.run(B,media,"open",request);throw new AssertionError();}catch(Social.Failure e){assert e.status==403;}
            try{shelf.run(B,media,"open",cmd(B).put("id",id));throw new AssertionError();}catch(Social.Failure e){assert e.status==404;}
            try{shelf.run(A,media,"delete",cmd(A).put("id","../"+B));throw new AssertionError();}catch(Social.Failure e){assert e.status==422;}
            JSONObject result=shelf.run(A,media,"open",request);
            assert result.getBoolean("signed")&&result.getString("body").equals("两只鸳鸯");
            assert !result.toString().matches(".*(private_token|remote_id|secret|"+k+").*");
            JSONObject a=result.getJSONArray("images").getJSONObject(0);
            assert Arrays.equals(media.get(a.getString("key")),crop);
            assert Arrays.equals(media.get(a.getString("source")),source);
            assert a.getInt("shape")==2&&a.getJSONObject("crop").getDouble("zoom")==1.5;
            assert a.getJSONObject("specs").getString("device").equals("X-T5");
            String restored=result.getJSONArray("images").getJSONObject(1).getString("key");
            assert Arrays.equals(Files.readAllBytes(media.local(restored).toPath()),sound);
            assert media.preview(restored).contains("900")&&media.kind(restored).equals("audio");
            // Stale attachment aborts the snapshot without publishing a half-written record.
            try{shelf.run(A,media,"save",post);throw new AssertionError();}catch(IOException expected){}
            assert shelf.run(A,media,"list",cmd(A)).getJSONArray("items").length()==1;
            assert !new File(tmp,"discussion-drafts/"+A+"/pending").exists();
            // A partial restore must release new keys only.
            String before=media.inventory();
            Files.delete(new File(tmp,"discussion-drafts/"+A+"/"+id+"/1.wav").toPath());
            try{shelf.run(A,media,"open",request);throw new AssertionError();}catch(IOException expected){}
            assert before.equals(media.inventory());
            shelf.run(A,media,"delete",request);
            assert media.local(restored).exists();
            assert shelf.run(A,media,"list",cmd(A)).getJSONArray("items").length()==0;
            JSONObject text=cmd(A).put("title","文字稿").put("images",new JSONArray());
            for(int i=0;i<8;i++)shelf.run(A,media,"save",text);
            try{shelf.run(A,media,"save",text);throw new AssertionError();}catch(Social.Failure e){assert e.status==413;}
            media.clear();
            System.out.println("Post shelf: restart, owner, crop, original, sound, privacy, rollback, deletion and quota passed");
        }finally{clean(tmp);}
    }
}
