package cn.yuji.field;

import android.content.*;
import android.net.Uri;
import android.util.Base64;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class BookHub {
    static final int PICK=44;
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
    InputStream source(String path)throws Exception{
        if(path.matches("local/("+Main.PHOTO+"|"+Clips.NAME+")"))return new FileInputStream(new File(app.getFilesDir(),path.substring(6)));
        if(path.matches("/journal/assets/papers/[a-z-]+-(portrait|square|landscape)\\.jpg"))path="art-"+path.substring(path.lastIndexOf('/')+1);
        BookFile.check(path.matches("[a-z0-9-]+\\.(jpg|png)"));
        return app.getAssets().open(path);
    }
    private void signal(String kind,Object value){app.event("book"+kind,value);}
    private int paused=-1;
    private long pauseEnd;
    private synchronized void advance(){serial++;paused=-1;notifyAll();}
    synchronized void command(String op,String body){
        if("pause".equals(op)){paused=serial;pauseEnd=System.nanoTime()+120000000000L;return;}
        if("resume".equals(op)){paused=-1;notifyAll();return;}
        if("pick".equals(op)){
            app.runOnUiThread(()->{
                try{app.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE),PICK);}
                catch(Exception e){signal("Error","无法打开文件选择器");}
            });return;
        }
        if("cancel".equals(op)){advance();return;}
        if("clear".equals(op)){advance();app.worker.execute(()->{BookFile.erase(library);library.mkdirs();});return;}
        if("syncUp".equals(op)||"syncDown".equals(op)||"upload".equals(op)||"read".equals(op)||"download".equals(op)){
            advance();int stamp=serial,generation=account.epoch();
            app.internet.execute(()->network(op,body,stamp,generation));return;
        }
        app.worker.execute(()->{
            try{
                switch(op){
                    case "readingSave":{
                        File file=new File(app.getCacheDir(),"yuji-"+UUID.randomUUID()+".birdreading");
                        try{ReadingArchive.write(file,library,new JSONObject(body));}
                        catch(Exception e){signal("Error","未生成阅读备份。请检查素材和空间，每批整本合计最多 64 MiB。");break;}
                        app.runOnUiThread(()->app.give(file,false));break;
                    }
                    case "commitBatch":{
                        JSONArray ids=new JSONArray(body);
                        ReadingArchive.commit(temporary,library,ids);
                        signal("BatchStored",ids);break;
                    }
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
            try(BufferedInputStream in=new BufferedInputStream(app.getContentResolver().openInputStream(uri))){
                if(ReadingArchive.detect(in)){
                    signal("Batch",ReadingArchive.unpack(in,temporary));return;
                }
                String id=UUID.randomUUID().toString();
                JSONObject m=BookFile.unpack(in,dir(id,false));
                signal("Import",new JSONObject().put("id",id).put("manifest",m));
            }catch(Exception e){signal("Error","文件不完整或无法读取，请选择原始 .birdjournal 或 .birdreading 文件。");}
        });
    }
    private static final int CHUNK=256*1024;
    private String active(int stamp,int gen)throws Exception{
        synchronized(this){
            while(paused==stamp&&serial==stamp&&gen==account.epoch()){
                if(System.nanoTime()-pauseEnd>=0)throw new java.util.concurrent.TimeoutException();
                wait(500);
            }
        }
        String secret=account.token();
        BookFile.check(secret!=null&&stamp==serial&&gen==account.epoch());
        return secret;
    }
    private static String sha256(File file)throws Exception{
        java.security.MessageDigest md=java.security.MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(file)){
            byte[] buf=new byte[65536];int n;
            while((n=in.read(buf))!=-1)md.update(buf,0,n);
        }
        StringBuilder result=new StringBuilder();
        for(byte b:md.digest())result.append(String.format(Locale.ROOT,"%02x",b&255));
        return result.toString();
    }
    private void network(String op,String body,int stamp,int gen){
        File file=new File(temporary,"transfer-"+UUID.randomUUID()),stage=null;
        boolean original=op.startsWith("sync");
        String owner=original?account.member():null,pending=null;
        String base=original?"journal-sync/uploads":"books",pattern=original?"sync_[0-9a-f]{32}":BOOK;
        List<File> moved=new ArrayList<>();
        try{
            JSONObject p=new JSONObject(body);
            if(original)BookFile.check(owner!=null&&owner.equals(p.getString("owner")));
            if(op.equals("upload")||op.equals("syncUp")){
                BookFile.write(file,p,this::source,original);
                long hash;
                try(InputStream in=new FileInputStream(file)){hash=BookFile.copy(in,null,(int)file.length())&0xffffffffL;}
                JSONObject start=new JSONObject().put("bytes",file.length()).put("checksum",hash).put("reference",UUID.randomUUID().toString());
                if(original){
                    start.put("sha256",sha256(file)).put("expectedRevision",p.getInt("expectedRevision"));
                    if(p.has("document"))start.put("document",Social.segment(p.getString("document"),"syncdoc_[0-9a-f]{32}"));
                }else start.put("allowExport",p.getBoolean("allowExport"));
                JSONObject m=Social.request("POST",base,active(stamp,gen),start,owner);
                String path=base+"/"+Social.segment(m.getString("id"),pattern);
                if(original)pending=path;
                try(InputStream in=new FileInputStream(file)){
                    int n=0,left=(int)file.length();
                    while(left>0){
                        byte[] b=new byte[Math.min(left,CHUNK)];new DataInputStream(in).readFully(b);left-=b.length;
                        JSONObject data=new JSONObject().put("data",Base64.encodeToString(b,Base64.NO_WRAP)).put("checksum",BookFile.checksum(b));
                        JSONObject receipt=Social.request("PUT",path+"/chunks/"+n,active(stamp,gen),data,owner);
                        if(original)BookFile.check(receipt.getInt("nextChunk")==n+1);
                        else BookFile.check(receipt.getInt("position")==n&&receipt.getLong("checksum")==BookFile.checksum(b));
                        n++;
                        if(stamp==serial)signal("Progress",100L*(file.length()-left)/file.length());
                    }
                }
                JSONObject result=Social.request("POST",path+"/complete",active(stamp,gen),null,owner);
                pending=null;
                active(stamp,gen);signal(original?"Synced":"Uploaded",result);return;
            }
            String path=base+"/"+Social.segment(p.getString("id"),pattern);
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
            if(original)BookFile.check(sha256(file).equals(m.getString("sha256")));
            JSONObject manifest=BookFile.unpack(new FileInputStream(file),stage,original);
            JSONObject latest=Social.list(path,active(stamp,gen));
            BookFile.check(latest.getString("sha256").equals(m.getString("sha256"))&&(!download||latest.getBoolean("allowExport")));
            active(stamp,gen);
            if(original){
                JSONArray media=manifest.getJSONArray("media");
                JSONObject links=new JSONObject();
                for(int i=0;i<media.length();i++){
                    JSONObject a=media.getJSONObject(i);
                    String key=a.getString("id"),ext=a.getString("extension"),name=UUID.randomUUID()+ext;
                    File dest=new File(app.getFilesDir(),name);
                    BookFile.check(Main.privateMedia(name)&&new File(stage,key+ext).renameTo(dest));
                    moved.add(dest);links.put(key,"local/"+name);
                }
                active(stamp,gen);
                signal("Restored",new JSONObject().put("links",links).put("manifest",manifest).put("owner",owner));
                moved.clear();return;
            }
            signal(download?"Import":"Online",new JSONObject().put("id",id).put("manifest",manifest).put("remote",latest));
            stage=null;
        }catch(Exception e){
            if(stamp==serial&&gen==account.epoch())signal("Error",e instanceof java.util.concurrent.TimeoutException?"暂停已满两分钟。请重新开始传输。":original&&e instanceof Social.Failure&&((Social.Failure)e).status==409?
                "版本或账号有变化，请刷新原稿列表。未覆盖已有内容。":e instanceof Social.Failure?"无法传输，请确认权限、登录状态与服务器支持。":"手帐传输中断，请检查网络和素材后重试。");
        }finally{
            file.delete();if(stage!=null)BookFile.erase(stage);
            for(File dest:moved)dest.delete();
            if(pending!=null&&gen==account.epoch())try{Social.request("DELETE",pending,account.token(),null,owner);}catch(Exception ignored){}
        }
    }
    void close(){advance();app.worker.execute(()->BookFile.erase(temporary));}
}
