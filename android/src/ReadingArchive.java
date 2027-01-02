package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import org.json.*;
import static cn.yuji.field.BookFile.check;

/** The mini program's BIRDRL01 envelope contains only received, read-only books.
 * Validate every frame in private staging before the UI can authorize adoption. */
final class ReadingArchive {
    static final String NAME="yuji-"+BookFile.KEY+"\\.birdreading";
    private static final String KIND="bird-assistant-reading-backup";
    private static final byte[] MAGIC="BIRDRL01".getBytes(StandardCharsets.US_ASCII);
    private static final int MAX=64*BookFile.META, COUNT=60;
    private static void put(DataOutputStream s,int value)throws IOException{s.writeInt(Integer.reverseBytes(value));}
    private static int get(DataInputStream s)throws IOException{return Integer.reverseBytes(s.readInt());}
    static boolean detect(BufferedInputStream stream)throws IOException{
        stream.mark(8);byte[] bytes=new byte[8];
        new DataInputStream(stream).readFully(bytes);stream.reset();
        return Arrays.equals(bytes,MAGIC);
    }
    private static List<String> pages(JSONObject m)throws Exception{
        JSONObject d=m.getJSONObject("document");
        List<String> ids=new ArrayList<>();
        if(d.getInt("version")==1)ids.add(d.getString("id")+"-page");
        else{
            JSONArray rows=d.getJSONArray("pages");
            check(rows.length()>0&&rows.length()<=32);
            for(int i=0;i<rows.length();i++)ids.add(rows.getJSONObject(i).getString("id"));
        }
        check(new HashSet<>(ids).size()==ids.size());
        for(String id:ids)check(!id.isEmpty()&&id.length()<=240);
        return ids;
    }
    private static JSONObject directory(File dir)throws Exception{
        File f=new File(dir,"manifest.json");check(f.length()>0&&f.length()<=BookFile.META);
        byte[] bytes=new byte[(int)f.length()];
        try(DataInputStream in=new DataInputStream(new FileInputStream(f))){in.readFully(bytes);}
        return new JSONObject(new String(bytes,StandardCharsets.UTF_8));
    }
    private static byte[] metadata(JSONObject o){return o.toString().getBytes(StandardCharsets.UTF_8);}
    static void write(File target,File library,JSONObject request)throws Exception{
        JSONArray books=request.getJSONArray("books"),items=new JSONArray();
        check(books.length()>0&&books.length()<=COUNT);
        List<File> staged=new ArrayList<>();Set<String> seen=new HashSet<>();
        int left=MAX,budget=4*BookFile.META;
        boolean complete=false;
        try{
            for(int i=0;i<books.length();i++){
                JSONObject r=books.getJSONObject(i);
                String id=r.getString("id");check(id.matches(BookFile.KEY)&&seen.add(id));
                File dir=new File(library,id);
                JSONObject m=directory(dir);List<String> ids=pages(m);
                budget-=metadata(m).length;check(budget>=0);
                JSONArray paths=new JSONArray(),media=m.getJSONArray("media");
                for(int j=0;j<media.length();j++){
                    JSONObject a=media.getJSONObject(j);
                    String name=a.getString("id")+a.getString("extension");
                    check(name.matches(BookFile.ITEM)&&new File(dir,name).length()==a.getInt("size"));paths.put(name);
                }
                File tmp=File.createTempFile("rl-",".part",target.getParentFile());staged.add(tmp);
                BookFile.write(tmp,new JSONObject().put("manifest",m).put("paths",paths),
                    name->new FileInputStream(new File(dir,name)));
                check(tmp.length()<=BookFile.MAX&&tmp.length()<=left);left-=tmp.length();
                Object progress=JSONObject.NULL;
                JSONArray marks=r.optJSONArray("marks");
                if(request.optBoolean("progress")&&(r.optBoolean("started")||marks!=null&&marks.length()>0)){
                    JSONArray names=new JSONArray();Set<String> unique=new HashSet<>();
                    if(marks!=null)for(int j=0;j<marks.length();j++){
                        String page=ids.get(marks.getInt(j));if(unique.add(page))names.put(page);
                    }
                    progress=new JSONObject().put("page",ids.get(r.optInt("at",0))).put("bookmarks",names);
                }
                items.put(new JSONObject().put("id","copy-"+i).put("title",m.getJSONObject("document").getString("title"))
                    .put("author",m.getString("author")).put("pages",ids.size()).put("bytes",tmp.length())
                    .put("archived",r.optBoolean("trash")).put("progress",progress));
            }
            byte[] json=metadata(new JSONObject().put("kind",KIND).put("version",1)
                .put("created",Instant.now().toString()).put("items",items));
            check(json.length<=BookFile.META);
            try(DataOutputStream out=new DataOutputStream(new BufferedOutputStream(new FileOutputStream(target)))){
                out.write(MAGIC);put(out,json.length);out.write(json);put(out,(int)BookFile.checksum(json));
                for(File f:staged)try(InputStream in=new FileInputStream(f)){put(out,BookFile.copy(in,out,(int)f.length()));}
            }
            complete=true;
        }finally{for(File f:staged)f.delete();if(!complete)target.delete();}
    }
    static JSONArray unpack(InputStream stream,File staging)throws Exception{
        DataInputStream in=new DataInputStream(stream);
        byte[] head=new byte[8];in.readFully(head);check(Arrays.equals(MAGIC,head));
        int size=get(in);check(size>0&&size<=BookFile.META);
        byte[] bytes=new byte[size];in.readFully(bytes);check((int)BookFile.checksum(bytes)==get(in));
        String raw=new String(bytes,StandardCharsets.UTF_8);check(Arrays.equals(bytes,raw.getBytes(StandardCharsets.UTF_8)));
        JSONObject root=new JSONObject(raw);
        check(KIND.equals(root.getString("kind"))&&root.getDouble("version")==1);
        Instant.parse(root.getString("created"));
        JSONArray items=root.getJSONArray("items"),out=new JSONArray();check(items.length()>0&&items.length()<=COUNT);
        int left=MAX,budget=4*BookFile.META;
        List<File> dirs=new ArrayList<>();boolean complete=false;
        File tmp=File.createTempFile("rl-",".part",staging);
        try{
            for(int i=0;i<items.length();i++){
                JSONObject r=items.getJSONObject(i);int length=r.getInt("bytes");
                check(("copy-"+i).equals(r.getString("id"))&&length==r.getDouble("bytes")&&length>=16
                    &&length<=BookFile.MAX&&length<=left&&r.get("archived") instanceof Boolean);
                left-=length;
                java.security.MessageDigest hash=java.security.MessageDigest.getInstance("SHA-256");
                try(OutputStream f=new java.security.DigestOutputStream(new FileOutputStream(tmp),hash)){
                    check(BookFile.copy(in,f,length)==get(in));
                }
                String key=UUID.randomUUID().toString();File dir=new File(staging,key);
                JSONObject m=BookFile.unpack(new FileInputStream(tmp),dir);dirs.add(dir);
                budget-=metadata(m).length;check(budget>=0);
                List<String> ids=pages(m);
                check(r.getDouble("pages")==ids.size()&&m.getString("author").equals(r.getString("author"))
                    &&m.getJSONObject("document").getString("title").equals(r.getString("title")));
                int at=0;JSONArray marks=new JSONArray();boolean started=r.get("progress")!=JSONObject.NULL;
                if(started){
                    JSONObject p=r.getJSONObject("progress");at=ids.indexOf(p.getString("page"));check(at>=0);
                    JSONArray list=p.getJSONArray("bookmarks");check(list.length()<=ids.size());
                    Set<Integer> seen=new HashSet<>();
                    for(int j=0;j<list.length();j++){
                        int n=ids.indexOf(list.getString(j));check(n>=0&&seen.add(n));marks.put(n);
                    }
                }
                out.put(new JSONObject().put("id",key).put("manifest",m).put("at",at).put("marks",marks)
                    .put("trash",r.getBoolean("archived")).put("started",started)
                    .put("digest",String.format(Locale.ROOT,"%064x",new java.math.BigInteger(1,hash.digest()))));
            }
            check(in.read()==-1);complete=true;return out;
        }finally{tmp.delete();if(!complete)for(File d:dirs)BookFile.erase(d);}
    }
    static void commit(File staging,File library,JSONArray ids)throws Exception{
        check(ids.length()<=COUNT);
        List<File> moved=new ArrayList<>();boolean done=false;
        try{
            for(int i=0;i<ids.length();i++){
                String id=ids.getString(i);check(id.matches(BookFile.KEY));
                File to=new File(library,id);
                check(!to.exists()&&new File(staging,id).renameTo(to));moved.add(to);
            }
            done=true;
        }finally{if(!done)for(File d:moved)BookFile.erase(d);}
    }
}
