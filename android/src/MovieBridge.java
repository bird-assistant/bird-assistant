package cn.yuji.field;

import java.io.*;
import java.util.*;
import org.json.*;

/** Stage bounded rasters separately from metadata. Only the active account may submit them. */
final class MovieBridge {
    private final Main host;
    private final Social account;
    private final File temp;
    private volatile int revision;
    MovieBridge(Main app,Social social){
        host=app;account=social;
        temp=new File(host.getCacheDir(),"film-"+UUID.randomUUID());temp.mkdirs();
        File[] files=host.getCacheDir().listFiles();
        if(files!=null)for(File f:files)if(f.getName().matches("film-"+BookFile.KEY)&&!f.equals(temp))BookFile.erase(f);
    }
    private File dir(String id)throws Exception{
        return new File(temp,Social.segment(id,"[0-9a-f]{32}"));
    }
    boolean layer(String id,int index,String image){
        if(index<0||index>=16||image==null||image.length()>2800000)return false;
        try{
            byte[] png=Base64.getDecoder().decode(image);
            if(png.length<24||png.length>2097152||png[0]!=(byte)137||png[1]!=80||png[2]!=78||png[3]!=71)return false;
            File stage=dir(id);
            if(index==0){if(!stage.mkdir())return false;}
            else if(!new File(stage,(index-1)+".png").isFile())return false;
            try(OutputStream out=new FileOutputStream(new File(stage,index+".png"))){out.write(png);}
            return true;
        }catch(Exception|OutOfMemoryError e){return false;}
    }
    void stop(){revision++;}
    void command(String op,String id,String body){
        if(id==null||!id.matches("[0-9a-f]{32}"))return;
        int stamp=++revision,epoch=account.epoch();
        host.internet.execute(()->{
            File stage=null;
            try{
                stage=dir(id);
                if(op.equals("cancel"))return;
                JSONObject input=new JSONObject(body);
                String owner=input.getString("owner");
                JournalMovie.Access access=()->{
                    String token=account.token();
                    if(stamp!=revision||epoch!=account.epoch()||token==null||!owner.equals(account.member()))throw new IOException();
                    return token;
                };
                access.token();
                JournalMovie wire=new JournalMovie(access,percent->host.event("film"+id,percent));
                if(op.equals("download")){
                    File file=wire.download(host.getCacheDir(),input.getString("id"));
                    host.runOnUiThread(()->{
                        if(stamp!=revision||epoch!=account.epoch()||host.isFinishing()||host.isDestroyed()){
                            file.delete();return;
                        }
                        host.event("film"+id,"saved");host.give(file,false);
                    });
                }else if(op.equals("upload")){
                    final File folder=stage;
                    JSONObject result=wire.upload(new File(stage,"input.bin"),input,key->{
                        if(key.matches("[0-9]{1,2}\\.png"))return new FileInputStream(new File(folder,key));
                        if(key.matches("local/"+Clips.NAME))return new FileInputStream(new File(host.getFilesDir(),key.substring(6)));
                        throw new IOException();
                    });
                    access.token();host.event("film"+id,result);
                }else throw new IOException();
            }catch(Exception|OutOfMemoryError e){
                if(stamp==revision)host.event("film"+id,"error"+(e instanceof Social.Failure?((Social.Failure)e).status:0));
            }finally{if(stage!=null)BookFile.erase(stage);}
        });
    }
}
