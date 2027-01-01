package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;
import org.json.*;

/** Plan small, independently importable ZIPs from one immutable local snapshot.
 * A record, memo or editable multi-page journal is always a single unit. */
final class ShelfVolumes {
    private static final int M=1024*1024;
    private static final String[] KEYS={"records","books","memos"},LABELS={"观察","手帐","笔记"};
    final String token=UUID.randomUUID().toString();
    final String stamp=Long.toString(System.currentTimeMillis());
    private final File root;
    private final int budget,capacity;
    private final List<Part> parts=new ArrayList<>();
    private final Map<String,Long> sizes=new HashMap<>();
    private final JSONObject source;
    static final class Issue extends IOException {
        Issue(String detail){super(detail);}
    }
    private static void collect(Object value,Set<String> names)throws JSONException{
        if(value instanceof JSONObject){
            JSONObject row=(JSONObject)value;
            for(Iterator<String> it=row.keys();it.hasNext();)collect(row.get(it.next()),names);
        }else if(value instanceof JSONArray){
            JSONArray list=(JSONArray)value;
            for(int i=0;i<list.length();i++)collect(list.get(i),names);
        }else if(value instanceof String&&((String)value).startsWith("local/"))names.add((String)value);
    }
    private File file(String name)throws IOException{
        if(!name.matches(ShelfImport.MEDIA))throw new Issue("本机素材引用格式不正确");
        return new File(root,name.substring(6));
    }
    private void verify(String name,String label)throws IOException{
        File f=file(name);
        long size=f.length();
        if(!f.isFile()||size==0)throw new Issue(label+" 缺少可用素材，请先检查本机素材。");
        if(size>ShelfImport.SINGLE)throw new Issue(label+" 有单个素材超过 64 MiB。请保留原件，另行导出该素材。");
        if(sizes.containsKey(name)&&sizes.get(name)!=size)throw new Issue("素材已变化，请重新核对备份。");
        sizes.put(name,size);
    }
    private final class Part {
        final JSONObject value=new JSONObject();
        final Set<String> names=new TreeSet<>();
        long mediaBytes;
        int items;
        Part(boolean first)throws Exception{
            value.put("format",1).put("time",source.optString("time",""));
            for(String k:KEYS)value.put(k,new JSONArray());
            for(String k:new String[]{"stars","places","trips","memoFolders"}){
                JSONArray a=source.optJSONArray(k);
                value.put(k,a!=null&&(first||"memoFolders".equals(k))?a:new JSONArray());
            }
            if(first)value.put("plan",source.opt("plan"));
            collect(value,names);
            for(String name:names){verify(name,"出行或地点");mediaBytes+=sizes.get(name);}
            if(mediaBytes>budget||names.size()>capacity)throw new Issue("出行或地点素材超出单卷上限。");
        }
        boolean add(String key,JSONObject row,Set<String> refs)throws Exception{
            long added=0;int n=0;
            for(String name:refs)if(!names.contains(name)){added+=sizes.get(name);n++;}
            if(mediaBytes+added>budget||n+names.size()>capacity||value.getJSONArray(key).length()>=10000)return false;
            mediaBytes+=added;names.addAll(refs);items++;
            value.getJSONArray(key).put(row);
            return true;
        }
        byte[] index()throws Exception{
            String json=value.toString();
            if(json==null||json.length()>4000000)throw new Issue("备份目录超过容量，请保留原件。");
            byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
            if(bytes.length>12000000||bytes.length+mediaBytes>ShelfImport.LIMIT-M)
                throw new Issue("单卷目录过大，请保留原件。");
            return bytes;
        }
    }
    ShelfVolumes(JSONObject source,File root)throws Exception{
        // Reserve enough space for the largest allowed index, ZIP headers and deflate overhead.
        this(source,root,ShelfImport.LIMIT-13*M,ShelfImport.COUNT);
    }
    ShelfVolumes(JSONObject source,File root,int budget,int capacity)throws Exception{
        if(source==null||source.getInt("format")!=1||budget<1||budget>ShelfImport.LIMIT-13*M||
           capacity<1||capacity>ShelfImport.COUNT)throw new IOException();
        this.root=root;this.source=source;this.budget=budget;this.capacity=capacity;
        Part p=new Part(true);parts.add(p);
        for(int i=0;i<KEYS.length;i++){
            String key=KEYS[i];
            JSONArray list=source.getJSONArray(key);
            for(int j=0;j<list.length();j++){
                String label=LABELS[i]+" #"+(j+1);
                JSONObject row=list.getJSONObject(j);
                Set<String> refs=new HashSet<>();
                collect(row,refs);
                for(String name:refs)if(!sizes.containsKey(name))verify(name,label);
                if(!p.add(key,row,refs)){
                    if(p.items==0)throw new Issue(label+" 无法完整放进一卷，请保留原件。");
                    p=new Part(false);parts.add(p);
                    if(!p.add(key,row,refs))throw new Issue(label+" 无法完整放进一卷，请保留原件。");
                }
            }
        }
        for(Part part:parts)part.index();
    }
    int count(){return parts.size();}
    String filename(int i){
        return "Yuji-"+stamp+(count()>1?String.format(Locale.ROOT,"-%02d-of-%02d",i+1,count()):"")+".zip";
    }
    JSONObject report()throws Exception{
        JSONArray rows=new JSONArray();
        for(Part part:parts){
            JSONObject obj=new JSONObject().put("bytes",part.mediaBytes).put("files",part.names.size());
            for(String k:KEYS)obj.put(k,part.value.getJSONArray(k).length());
            rows.put(obj);
        }
        return new JSONObject().put("token",token).put("parts",rows);
    }
    void write(int i,OutputStream stream)throws Exception{
        if(stream==null||i<0||i>=count())throw new IOException();
        Part part=parts.get(i);
        byte[] meta=part.index();
        for(String name:part.names)verify(name,"本卷");
        try(ZipOutputStream zip=new ZipOutputStream(new BufferedOutputStream(stream))){
            zip.setLevel(1);
            zip.putNextEntry(new ZipEntry("shelf.json"));zip.write(meta);zip.closeEntry();
            byte[] buffer=new byte[65536];
            for(String name:part.names){
                try(InputStream in=new BufferedInputStream(new FileInputStream(file(name)))){
                    zip.putNextEntry(new ZipEntry(name));
                    long left=sizes.get(name);
                    for(int n;(n=in.read(buffer))!=-1;){
                        if((left-=n)<0||Thread.currentThread().isInterrupted())throw new IOException();
                        zip.write(buffer,0,n);
                    }
                    if(left!=0)throw new IOException();
                    zip.closeEntry();
                }
            }
        }
    }
}
