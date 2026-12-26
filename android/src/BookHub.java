package cn.yuji.field;

import android.content.*;
import android.net.Uri;
import android.util.Base64;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class BookHub {
    static final int PICK=41;
    static final String BOOK="book_[0-9a-f]{32}";
    private final Main app;
    private final File library,temporary;
    private final Social account;
    private volatile int serial;
    private final String run=UUID.randomUUID().toString();
    BookHub(Main app,Social account){
        this.app=app;this.account=account;
        library=new File(app.getFilesDir(),"received");
        temporary=new File(app.getCacheDir(),"reading-"+run);
        library.mkdirs();temporary.mkdirs();
        File[] old=app.getCacheDir().listFiles();
        if(old!=null)for(File file:old)if(file.getName().matches("reading-"+BookFile.KEY)&&!file.equals(temporary))BookFile.erase(file);
    }
    private File dir(String key,boolean saved)throws IOException{
        BookFile.check(key.matches(BookFile.KEY));
        return new File(saved?library:temporary,key);
    }
    File resource(String path,boolean clip)throws Exception{
        String[] bits=path.split("/",-1);
        BookFile.check(bits.length==3&&bits[0].equals("reader")&&bits[2].matches(BookFile.ITEM));
        BookFile.check(clip==bits[2].matches(".*\\.(mp4|mov|mp3|m4a|aac|wav|ogg)"));
        File d=dir(bits[1],true);
        return new File(d.exists()?d:dir(bits[1],false),bits[2]);
    }
    private InputStream source(String path)throws Exception{
        if(path.matches("local/("+Main.PHOTO+"|"+Clips.NAME+")"))return new FileInputStream(new File(app.getFilesDir(),path.substring(6)));
        if(path.matches("/journal/assets/papers/[a-z-]+-(portrait|square|landscape)\\.jpg"))path="art-"+path.substring(path.lastIndexOf('/')+1);
        BookFile.check(path.matches("[a-z0-9-]+\\.(jpg|png)"));
        return app.getAssets().open(path);
    }
    private void signal(String kind,Object value){app.event("book"+kind,value);}
    void command(String op,String body){
        if("pick".equals(op)){
            app.runOnUiThread(()->{
                try{app.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),PICK);}
                catch(Exception e){signal("Error","无法打开文件选择器");}
            });return;
        }
        if("cancel".equals(op)){++serial;return;}
        if("clear".equals(op)){++serial;app.worker.execute(()->{BookFile.erase(library);library.mkdirs();});return;}
        if("upload".equals(op)||"read".equals(op)||"download".equals(op)){
            int stamp=++serial,generation=account.epoch();
            app.internet.execute(()->network(op,body,stamp,generation));return;
        }
        app.worker.execute(()->{
            try{
                switch(op){
                    case "send":case "save":{
                        File f=new File(app.getCacheDir(),"yuji-"+UUID.randomUUID()+".birdjournal");
                        BookFile.write(f,new JSONObject(body),this::source);
                        app.runOnUiThread(()->app.give(f,"send".equals(op)));break;
                    }
                    case "open":{
                        File folder=dir(body,true);
                        JSONObject manifest=new JSONObject(new String(Main.read(new FileInputStream(new File(folder,"manifest.json")),BookFile.META),StandardCharsets.UTF_8));
                        signal("Opened",new JSONObject().put("id",body).put("manifest",manifest));break;
                    }
                    case "commit":
                        BookFile.check(dir(body,false).renameTo(dir(body,true)));signal("Stored",body);break;
                    case "drop":BookFile.erase(dir(body,false));break;
                    case "delete":BookFile.erase(dir(body,true));break;
                }
            }catch(Exception e){signal("Error","请检查手帐文件、素材和本机空间。整本素材上限为 32 MB。");}
        });
    }
    void picked(Uri uri){
        if(uri==null||!"content".equals(uri.getScheme())||Transfers.AUTH.equals(uri.getAuthority())){signal("Error","");return;}
        app.worker.execute(()->{
            try(InputStream in=app.getContentResolver().openInputStream(uri)){
                String id=UUID.randomUUID().toString();
                JSONObject m=BookFile.unpack(in,dir(id,false));
                signal("Import",new JSONObject().put("id",id).put("manifest",m));
            }catch(Exception e){signal("Error","文件不完整或无法读取，请选择原始 .birdjournal 文件。");}
        });
    }
    private static final int CHUNK=256*1024;
    private String active(int stamp,int gen)throws Exception{
        String secret=account.token();
        BookFile.check(secret!=null&&stamp==serial&&gen==account.epoch());
        return secret;
    }
    private void network(String op,String body,int stamp,int gen){
        File file=new File(temporary,"transfer-"+UUID.randomUUID()),stage=null;
        try{
            JSONObject p=new JSONObject(body);
            if(op.equals("upload")){
                BookFile.write(file,p,this::source);
                long hash;
                try(InputStream in=new FileInputStream(file)){hash=BookFile.copy(in,null,(int)file.length())&0xffffffffL;}
                JSONObject m=Social.request("POST","books",active(stamp,gen),new JSONObject().put("bytes",file.length())
                  .put("checksum",hash).put("reference",UUID.randomUUID().toString()).put("allowExport",p.getBoolean("allowExport")));
                String path="books/"+Social.segment(m.getString("id"),BOOK);
                try(InputStream in=new FileInputStream(file)){
                    int n=0,left=(int)file.length();
                    while(left>0){
                        byte[] b=new byte[Math.min(left,CHUNK)];new DataInputStream(in).readFully(b);left-=b.length;
                        JSONObject data=new JSONObject().put("data",Base64.encodeToString(b,Base64.NO_WRAP)).put("checksum",BookFile.checksum(b));
                        JSONObject receipt=Social.request("PUT",path+"/chunks/"+n,active(stamp,gen),data);
                        BookFile.check(receipt.getInt("position")==n++&&receipt.getLong("checksum")==BookFile.checksum(b));
                        if(stamp==serial)signal("Progress",100L*(file.length()-left)/file.length());
                    }
                }
                JSONObject result=Social.request("POST",path+"/complete",active(stamp,gen),null);
                active(stamp,gen);signal("Uploaded",result);return;
            }
            String path="books/"+Social.segment(p.getString("id"),BOOK);
            boolean download=op.equals("download");
            JSONObject m=Social.list(path,active(stamp,gen));
            int total=m.getInt("bytes");
            BookFile.check(total>=16&&total<=BookFile.MAX&&(!download||m.getBoolean("allowExport")));
            try(OutputStream out=new FileOutputStream(file)){
                int left=total;
                for(int i=0;left>0;i++){
                    JSONObject part=Social.list(path+"/chunks/"+i,active(stamp,gen));
                    byte[] bytes=Base64.decode(part.getString("data"),Base64.DEFAULT);
                    BookFile.check(i==part.getInt("position")&&bytes.length==Math.min(left,CHUNK)&&
                        part.getLong("checksum")==BookFile.checksum(bytes));
                    out.write(bytes);left-=bytes.length;
                    if(stamp==serial)signal("Progress",100L*(total-left)/total);
                }
            }
            try(InputStream in=new FileInputStream(file)){BookFile.check((BookFile.copy(in,null,total)&0xffffffffL)==m.getLong("checksum"));}
            String id=UUID.randomUUID().toString();stage=dir(id,false);
            JSONObject manifest=BookFile.unpack(new FileInputStream(file),stage);
            JSONObject latest=Social.list(path,active(stamp,gen));
            BookFile.check(latest.getString("sha256").equals(m.getString("sha256"))&&(!download||latest.getBoolean("allowExport")));
            active(stamp,gen);
            signal(download?"Import":"Online",new JSONObject().put("id",id).put("manifest",manifest).put("remote",latest));
            stage=null;
        }catch(Exception e){
            if(stamp==serial&&gen==account.epoch())signal("Error",e instanceof Social.Failure?"无法传输，请确认权限、登录状态与服务器支持。":"手帐传输中断，请检查网络和素材后重试。");
        }finally{file.delete();if(stage!=null)BookFile.erase(stage);}
    }
    void close(){++serial;app.worker.execute(()->BookFile.erase(temporary));}
}
