package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

/**
 * Checksummed dual-slot local encounter store with content-addressed originals,
 * independent saved report snapshots, orphan verification, and byte-archived directory repair.
 */
final class EncounterStore {
    static final String SOURCE_NAME="[a-f0-9]{64}\\.(jpg|png|webp|wav|mp3|m4a|aac)";
    static final String PHOTO_SOURCE="[a-f0-9]{64}\\.(jpg|png|webp)";
    static final String AUDIO_SOURCE="[a-f0-9]{64}\\.(wav|mp3|m4a|aac)";
    static final String REPORT_ID="[A-Za-z0-9_-]{1,64}";
    static final long MAX_PHOTO_BYTES=24L*1024*1024;
    static final long MAX_AUDIO_BYTES=10L*1024*1024;
    static final long MAX_TOTAL_BYTES=128L*1024*1024;
    static final int MAX_INDEX_BYTES=512*1024;
    static final int MAX_REPORTS=20;
    static final int MAX_ARCHIVES=20;
    private static final String[] SLOTS={"state-0.json","state-1.json","state-0.json.pending","state-1.json.pending"};

    final File root, sourcesDir, repairsDir;

    EncounterStore(File appFilesDir){
        root=new File(appFilesDir,"encounters");
        sourcesDir=new File(root,"sources");
        repairsDir=new File(root,"directory-repairs");
    }

    static long fnv1a(String s){
        long h=2166136261L;
        for(int i=0;i<s.length();i++){
            h^=(s.charAt(i)&0xffffL);
            h=(h*16777619L)&0xffffffffL;
        }
        return h;
    }

    static String isoNow(){
        SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date());
    }

    static String sha256(File file)throws Exception{
        MessageDigest md=MessageDigest.getInstance("SHA-256");
        byte[] buf=new byte[65536];
        try(InputStream in=new FileInputStream(file)){
            for(int n;(n=in.read(buf))!=-1;)md.update(buf,0,n);
        }
        return toHex(md.digest());
    }

    static String sha256Bytes(byte[] bytes)throws Exception{
        return toHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    private static String toHex(byte[] digest){
        StringBuilder sb=new StringBuilder(digest.length*2);
        for(byte b:digest){
            int v=b&0xff;
            if(v<16)sb.append('0');
            sb.append(Integer.toHexString(v));
        }
        return sb.toString();
    }

    static String sniffExtension(byte[] head,int len,String kind)throws IOException{
        if(len<4)throw new IOException("原件格式无法读取");
        if("photo".equals(kind)){
            if((head[0]&255)==255&&(head[1]&255)==216&&(head[2]&255)==255)return "jpg";
            if(len>=4&&(head[0]&255)==137&&head[1]=='P'&&head[2]=='N'&&head[3]=='G')return "png";
            if(len>=12&&head[0]=='R'&&head[1]=='I'&&head[2]=='F'&&head[3]=='F'&&
               head[8]=='W'&&head[9]=='E'&&head[10]=='B'&&head[11]=='P')return "webp";
        }else if("audio".equals(kind)){
            if(len>=12&&head[0]=='R'&&head[1]=='I'&&head[2]=='F'&&head[3]=='F'&&
               head[8]=='W'&&head[9]=='A'&&head[10]=='V'&&head[11]=='E')return "wav";
            if(len>=8&&head[4]=='f'&&head[5]=='t'&&head[6]=='y'&&head[7]=='p')return "m4a";
            if((head[0]=='I'&&head[1]=='D'&&head[2]=='3')||((head[0]&255)==255&&((head[1]&0xe0)==0xe0))){
                int b1=head[1]&255;
                return (b1==241||b1==249)?"aac":"mp3";
            }
        }
        throw new IOException("请选择 JPEG/PNG/WebP 照片或 WAV/MP3/AAC/M4A 录音");
    }

    File sourceFile(String path)throws IOException{
        if(path==null||!path.startsWith("encounter/"))throw new IOException("无效的相遇原件路径");
        String name=path.substring(10);
        if(!name.matches(SOURCE_NAME))throw new IOException("无效的相遇原件编号");
        return new File(sourcesDir,name);
    }

    synchronized JSONObject usage()throws IOException{
        long bytes=0;
        int files=0;
        if(sourcesDir.isDirectory()){
            File[] list=sourcesDir.listFiles();
            if(list!=null){
                if(list.length>500)throw new IOException("本机原件清单过多，请先保留外部备份");
                for(File f:list){
                    if(f.isFile()&&f.getName().matches(SOURCE_NAME)){
                        bytes+=f.length();
                        files++;
                    }
                }
            }
        }
        try{return new JSONObject().put("bytes",bytes).put("files",files);}
        catch(JSONException e){throw new IOException(e);}
    }

    private void ensureDirectoryReady()throws IOException{
        String[] guards={"state-0.json.pending","state-1.json.pending","state-0.json.repair","state-1.json.repair"};
        for(String g:guards){
            if(new File(root,g).exists())
                throw new IOException("有相遇目录写入或修复尚未完成，请先检查与修复目录；原件保留");
        }
    }

    synchronized JSONObject preserveStream(InputStream in,String kind)throws Exception{
        if(!"photo".equals(kind)&&!"audio".equals(kind))throw new IOException("不支持的素材类型");
        ensureDirectoryReady();
        long limit="photo".equals(kind)?MAX_PHOTO_BYTES:MAX_AUDIO_BYTES;
        if(!sourcesDir.isDirectory()&&!sourcesDir.mkdirs())throw new IOException("无法创建原件目录");
        File staging=new File(sourcesDir,"copy-"+UUID.randomUUID()+".tmp");
        byte[] head=new byte[32];
        int headLen=0;
        long total=0;
        MessageDigest md=MessageDigest.getInstance("SHA-256");
        try{
            try(InputStream src=in;FileOutputStream out=new FileOutputStream(staging)){
                byte[] buf=new byte[65536];
                for(int n;(n=src.read(buf))!=-1;){
                    total+=n;
                    if(total>limit)throw new IOException("photo".equals(kind)?"照片超过 24 MB":"录音超过 10 MB");
                    if(headLen<head.length){
                        int take=Math.min(n,head.length-headLen);
                        System.arraycopy(buf,0,head,headLen,take);
                        headLen+=take;
                    }
                    md.update(buf,0,n);
                    out.write(buf,0,n);
                }
            }
            if(total<4)throw new IOException("原件为空");
            String ext=sniffExtension(head,headLen,kind);
            String digest=toHex(md.digest());
            File target=new File(sourcesDir,digest+"."+ext);
            if(target.isFile()){
                if(target.length()!=total||!digest.equals(sha256(target)))
                    throw new IOException("原件编号校验冲突");
                staging.delete();
            }else{
                long used=usage().getLong("bytes");
                if(used+total>MAX_TOTAL_BYTES)throw new IOException("本机相遇原件已接近 128 MiB，请先另存并清理未引用原件");
                if(staging.length()!=total||!digest.equals(sha256(staging)))
                    throw new IOException("原件保存核验未通过");
                if(!staging.renameTo(target))throw new IOException("无法写入保留原件");
            }
            return new JSONObject()
                .put("path","encounter/"+digest+"."+ext)
                .put("sha",digest)
                .put("bytes",total)
                .put("ext",ext);
        }catch(Exception e){
            staging.delete();
            throw e;
        }
    }

    synchronized JSONObject preserveFile(File file,String kind)throws Exception{
        if(file==null||!file.isFile())throw new IOException("找不到源文件");
        return preserveStream(new FileInputStream(file),kind);
    }

    synchronized boolean verifySource(String path,String expectedSha,long expectedBytes){
        try{
            if(expectedSha==null||!expectedSha.matches("[a-f0-9]{64}")||expectedBytes<=0)return false;
            File f=sourceFile(path);
            if(!f.isFile()||f.length()!=expectedBytes)return false;
            String name=f.getName();
            if(!name.startsWith(expectedSha+"."))return false;
            return expectedSha.equals(sha256(f));
        }catch(Exception e){
            return false;
        }
    }

    private static byte[] readBounded(File f,int limit)throws IOException{
        if(!f.isFile()||f.length()<0||f.length()>limit)throw new IOException("文件超出安全读取范围");
        try(InputStream in=new FileInputStream(f);ByteArrayOutputStream out=new ByteArrayOutputStream((int)f.length())){
            byte[] buf=new byte[32768];
            for(int n;(n=in.read(buf))!=-1;){
                if(out.size()+n>limit)throw new IOException("文件超出安全读取范围");
                out.write(buf,0,n);
            }
            return out.toByteArray();
        }
    }

    private static String encodeEnvelope(JSONObject value)throws JSONException{
        String valueStr=value.toString();
        long sum=fnv1a(valueStr);
        return "{\"value\":"+valueStr+",\"checksum\":"+sum+"}";
    }

    private static JSONObject readEnvelope(File file,int limit)throws Exception{
        String raw=new String(readBounded(file,limit),StandardCharsets.UTF_8);
        JSONObject env=new JSONObject(raw);
        if(env.length()!=2||!env.has("value")||!env.has("checksum"))throw new IOException("保护文件结构无效");
        // Verify checksum against the exact serialized JSON substring or canonical serialization
        long stored=env.getLong("checksum");
        JSONObject val=env.getJSONObject("value");
        String canonical=val.toString();
        if(fnv1a(canonical)!=stored){
            // Also check raw value substring if key order differed across engines
            int vIdx=raw.indexOf("\"value\":");
            int cIdx=raw.lastIndexOf(",\"checksum\":");
            if(vIdx<0||cIdx<=vIdx+8||fnv1a(raw.substring(vIdx+8,cIdx))!=stored)
                throw new IOException("保护文件校验失败");
        }
        return val;
    }

    private void writeAtomicEnvelope(File target,JSONObject value,String pendingSuffix)throws Exception{
        String raw=encodeEnvelope(value);
        byte[] bytes=raw.getBytes(StandardCharsets.UTF_8);
        if(bytes.length>MAX_INDEX_BYTES)throw new IOException("对照记录过大，请减少素材后保留");
        if(!root.isDirectory()&&!root.mkdirs())throw new IOException("无法创建相遇目录");
        File pending=new File(target.getParentFile(),target.getName()+pendingSuffix);
        if(pending.exists()&&".pending".equals(pendingSuffix))
            throw new IOException("有记录写入尚未完成，旧副本继续保留，请先核对目录");
        try(FileOutputStream out=new FileOutputStream(pending)){
            out.write(bytes);
            out.getFD().sync();
        }
        String verify=new String(readBounded(pending,MAX_INDEX_BYTES),StandardCharsets.UTF_8);
        if(!verify.equals(raw)){pending.delete();throw new IOException("记录未能完整保存");}
        if(target.exists()&&!target.delete()&&!pending.renameTo(target))
            throw new IOException("无法替换目录记录");
        if(pending.exists()&&!pending.renameTo(target))
            throw new IOException("无法提交目录记录");
        String after=new String(readBounded(target,MAX_INDEX_BYTES),StandardCharsets.UTF_8);
        if(!after.equals(raw))throw new IOException("提交核验未通过");
    }

    private static boolean validIndex(JSONObject v){
        if(v==null||v.optInt("version",-1)!=1)return false;
        long rev=v.optLong("revision",-1);
        if(rev<0||rev>Integer.MAX_VALUE-10)return false;
        JSONArray reports=v.optJSONArray("reports");
        if(reports==null||reports.length()>MAX_REPORTS)return false;
        Set<String> ids=new HashSet<>();
        for(int i=0;i<reports.length();i++){
            JSONObject r=reports.optJSONObject(i);
            if(r==null)return false;
            String id=r.optString("id","");
            if(!id.matches(REPORT_ID)||!ids.add(id))return false;
        }
        if(!v.isNull("draft")){
            JSONObject d=v.optJSONObject("draft");
            if(d==null||!validDraft(d))return false;
        }
        return true;
    }

    private static boolean validDraft(JSONObject d){
        if(d==null||d.optInt("version",-1)!=1)return false;
        if(d.optString("title","").length()>100||d.optString("note","").length()>2000)return false;
        JSONArray sources=d.optJSONArray("sources");
        if(sources==null||sources.length()>24)return false;
        Set<String> ids=new HashSet<>();
        for(int i=0;i<sources.length();i++){
            JSONObject s=sources.optJSONObject(i);
            if(s==null)return false;
            String id=s.optString("id","");
            String kind=s.optString("kind","");
            String path=s.optString("path","");
            String sha=s.optString("originalSha","");
            if(!id.matches(REPORT_ID)||!ids.add(id))return false;
            if(!("photo".equals(kind)||"audio".equals(kind)))return false;
            if(!path.startsWith("encounter/")||!path.substring(10).matches(SOURCE_NAME))return false;
            if(!sha.matches("[a-f0-9]{64}")||!path.substring(10).startsWith(sha+"."))return false;
        }
        return true;
    }

    private static JSONObject emptyIndex()throws JSONException{
        return new JSONObject().put("version",1).put("revision",0).put("draft",JSONObject.NULL).put("reports",new JSONArray());
    }

    private JSONObject readHealthyIndex()throws Exception{
        ensureDirectoryReady();
        List<JSONObject> found=new ArrayList<>();
        int seen=0;
        for(int i=0;i<2;i++){
            File slot=new File(root,"state-"+i+".json");
            if(!slot.exists())continue;
            seen++;
            try{
                JSONObject v=readEnvelope(slot,MAX_INDEX_BYTES);
                if(!validIndex(v))throw new IOException("index");
                found.add(v);
            }catch(Exception ignored){}
        }
        if(seen!=found.size()||(found.size()==2&&
            found.get(0).getLong("revision")==found.get(1).getLong("revision")&&
            !found.get(0).toString().equals(found.get(1).toString())))
            throw new IOException("有对照保护文件校验失败或目录冲突；请先检查与修复目录，原件与旧记录保留");
        if(found.isEmpty())return emptyIndex();
        found.sort((a,b)->Long.compare(b.optLong("revision"),a.optLong("revision")));
        return found.get(0);
    }

    private void commitIndex(JSONObject index)throws Exception{
        ensureDirectoryReady();
        long rev=index.optLong("revision",0)+1;
        index.put("revision",rev);
        File target=new File(root,"state-"+(rev%2)+".json");
        writeAtomicEnvelope(target,index,".pending");
    }

    synchronized JSONObject loadState()throws Exception{
        JSONObject out=new JSONObject();
        out.put("usage",usage());
        try{
            JSONObject index=readHealthyIndex();
            out.put("healthy",true);
            out.put("index",index);
            out.put("problem","");
        }catch(Exception e){
            out.put("healthy",false);
            out.put("index",emptyIndex());
            out.put("problem",e.getMessage()!=null?e.getMessage():"相遇目录需要检查与修复");
        }
        return out;
    }

    synchronized JSONObject saveDraft(JSONObject draft)throws Exception{
        if(draft!=null&&!validDraft(draft))throw new IOException("对照草稿校验失败");
        JSONObject index=readHealthyIndex();
        index.put("draft",draft==null?JSONObject.NULL:draft);
        commitIndex(index);
        return loadState();
    }

    synchronized JSONObject readReport(String id)throws Exception{
        if(id==null||!id.matches(REPORT_ID))throw new IOException("报告编号无效");
        File f=new File(root,"report-"+id+".json");
        JSONObject v=readEnvelope(f,MAX_INDEX_BYTES);
        if(v.optInt("version",-1)!=1||!id.equals(v.optString("id"))||!validDraft(v.optJSONObject("draft")))
            throw new IOException("报告身份校验失败");
        return v;
    }

    synchronized JSONObject saveReport(String id,JSONObject draft,boolean preserveDraft)throws Exception{
        if(id==null||!id.matches(REPORT_ID))throw new IOException("报告编号无效");
        if(!validDraft(draft))throw new IOException("对照草稿校验失败");
        JSONArray all=draft.getJSONArray("sources");
        JSONArray selected=new JSONArray();
        for(int i=0;i<all.length();i++){
            JSONObject s=all.getJSONObject(i);
            if(s.optBoolean("selected",false)){
                if(!verifySource(s.getString("path"),s.getString("originalSha"),s.getLong("bytes")))
                    throw new IOException("保留原件已变化或缺失，请重新核对："+s.optString("name","素材"));
                selected.put(s);
            }
        }
        if(selected.length()==0)throw new IOException("请至少勾选一份素材再保存独立报告");
        JSONObject index=readHealthyIndex();
        File reportFile=new File(root,"report-"+id+".json");
        if(new File(root,"report-"+id+".json.pending").exists())
            throw new IOException("这份报告仍有待提交副本，原文件继续保留");
        JSONObject snapshot=new JSONObject(draft.toString());
        snapshot.put("sources",selected);
        JSONObject record;
        if(reportFile.exists()){
            record=readReport(id);
            if(!record.getJSONObject("draft").toString().equals(snapshot.toString()))
                throw new IOException("已保留报告内容不同，请使用新编号");
        }else{
            if(index.getJSONArray("reports").length()>=MAX_REPORTS)
                throw new IOException("已保留 20 份独立报告，请先另存并移出旧报告");
            String title=draft.optString("title","").trim();
            if(title.isEmpty())title="这次相遇的线索";
            record=new JSONObject()
                .put("version",1)
                .put("id",id)
                .put("created",isoNow())
                .put("title",title)
                .put("draft",snapshot);
            writeAtomicEnvelope(reportFile,record,".pending");
        }
        JSONArray list=index.getJSONArray("reports");
        boolean exists=false;
        for(int i=0;i<list.length();i++)if(id.equals(list.getJSONObject(i).optString("id"))){exists=true;break;}
        if(!exists){
            JSONArray next=new JSONArray();
            next.put(new JSONObject()
                .put("id",id)
                .put("created",record.getString("created"))
                .put("title",record.getString("title"))
                .put("count",selected.length()));
            for(int i=0;i<list.length()&&next.length()<MAX_REPORTS;i++)next.put(list.getJSONObject(i));
            index.put("reports",next);
        }
        if(!preserveDraft)index.put("draft",draft);
        commitIndex(index);
        return new JSONObject().put("report",record).put("state",loadState());
    }

    synchronized JSONObject deleteReport(String id)throws Exception{
        readReport(id);
        if(new File(root,"report-"+id+".json.pending").exists())
            throw new IOException("这份报告仍有待提交副本，原文件继续保留");
        JSONObject index=readHealthyIndex();
        JSONArray list=index.getJSONArray("reports");
        JSONArray next=new JSONArray();
        for(int i=0;i<list.length();i++){
            JSONObject r=list.getJSONObject(i);
            if(!id.equals(r.optString("id")))next.put(r);
        }
        index.put("reports",next);
        commitIndex(index);
        new File(root,"report-"+id+".json").delete();
        return loadState();
    }

    private Set<String> heldSourceNames()throws Exception{
        JSONObject index=readHealthyIndex();
        Set<String> held=new HashSet<>();
        addDraftSources(index.optJSONObject("draft"),held);
        if(root.isDirectory()){
            File[] files=root.listFiles();
            if(files!=null){
                if(files.length>120)throw new IOException("报告保护文件过多，暂不清理原件");
                for(File f:files){
                    String name=f.getName();
                    if(name.matches("report-.*\\.json\\.pending"))
                        throw new IOException("有报告写入尚未完成，原件继续保留；请先核对目录");
                    if(name.matches("report-"+REPORT_ID+"\\.json")){
                        String rid=name.substring(7,name.length()-5);
                        addDraftSources(readReport(rid).optJSONObject("draft"),held);
                    }
                }
            }
        }
        return held;
    }

    private static void addDraftSources(JSONObject draft,Set<String> held){
        if(draft==null)return;
        JSONArray arr=draft.optJSONArray("sources");
        if(arr==null)return;
        for(int i=0;i<arr.length();i++){
            JSONObject s=arr.optJSONObject(i);
            if(s==null)continue;
            String p=s.optString("path","");
            if(p.startsWith("encounter/"))held.add(p.substring(10));
        }
    }

    synchronized JSONObject scanOrphans()throws Exception{
        Set<String> held=heldSourceNames();
        JSONArray items=new JSONArray();
        long total=0;
        if(sourcesDir.isDirectory()){
            File[] list=sourcesDir.listFiles();
            if(list!=null){
                if(list.length>500)throw new IOException("原件清单过多，暂不清理");
                Arrays.sort(list,Comparator.comparing(File::getName));
                for(File f:list){
                    if(!f.isFile()||!f.getName().matches(SOURCE_NAME))continue;
                    if(held.contains(f.getName()))continue;
                    long sz=f.length();
                    total+=sz;
                    items.put(new JSONObject().put("name",f.getName()).put("sha",f.getName().substring(0,64)).put("bytes",sz));
                }
            }
        }
        return new JSONObject().put("count",items.length()).put("bytes",total).put("items",items);
    }

    synchronized JSONObject cleanOrphans()throws Exception{
        JSONObject scan=scanOrphans();
        JSONArray items=scan.getJSONArray("items");
        int removed=0;
        for(int i=0;i<items.length();i++){
            JSONObject row=items.getJSONObject(i);
            String name=row.getString("name");
            String sha=row.getString("sha");
            long bytes=row.getLong("bytes");
            File f=new File(sourcesDir,name);
            if(!f.isFile()||f.length()!=bytes||!sha.equals(sha256(f)))
                throw new IOException("原件校验失败，后续文件未删除");
            if(heldSourceNames().contains(name))
                throw new IOException("原件引用已变化，后续文件未删除");
            if(f.delete())removed++;
        }
        return new JSONObject().put("removed",removed).put("state",loadState());
    }

    private List<JSONObject> buildCandidates(JSONObject meta)throws Exception{
        List<JSONObject> candidates=new ArrayList<>();
        boolean[] slotPresent=new boolean[SLOTS.length];
        Map<String,JSONObject> validSlots=new HashMap<>();
        for(int i=0;i<SLOTS.length;i++){
            File f=new File(root,SLOTS[i]);
            slotPresent[i]=f.isFile();
            if(!slotPresent[i])continue;
            try{
                JSONObject v=readEnvelope(f,MAX_INDEX_BYTES);
                if(validIndex(v))validSlots.put(SLOTS[i],v);
            }catch(Exception ignored){}
        }
        boolean hasRepairTemp=new File(root,"state-0.json.repair").exists()||new File(root,"state-1.json.repair").exists();
        for(int i=0;i<SLOTS.length;i++){
            JSONObject v=validSlots.get(SLOTS[i]);
            if(v==null)continue;
            boolean pend=SLOTS[i].endsWith(".pending");
            candidates.add(candidateObj(SLOTS[i],pend?"待提交的目录":"已保存的目录",v,pend));
        }
        candidates.sort((a,b)->{
            int c=Long.compare(b.optLong("revision"),a.optLong("revision"));
            if(c!=0)return c;
            return Boolean.compare(a.optBoolean("pending"),b.optBoolean("pending"));
        });
        boolean conflict=false;
        for(int i=0;i<candidates.size();i++){
            for(int j=i+1;j<candidates.size();j++){
                if(candidates.get(i).optLong("revision")==candidates.get(j).optLong("revision")&&
                   !candidates.get(i).getJSONObject("value").toString().equals(candidates.get(j).getJSONObject("value").toString())){
                    conflict=true;
                }
            }
        }
        boolean healthy=!hasRepairTemp&&!slotPresent[2]&&!slotPresent[3]&&!conflict;
        for(int i=0;i<2;i++)if(slotPresent[i]&&!validSlots.containsKey(SLOTS[i]))healthy=false;

        // Scan report-*.json files on disk
        List<JSONObject> validReports=new ArrayList<>();
        int unreadableReports=0;
        if(root.isDirectory()){
            File[] list=root.listFiles();
            if(list!=null){
                Arrays.sort(list,Comparator.comparing(File::getName));
                for(File f:list){
                    String name=f.getName();
                    if(!name.matches("report-"+REPORT_ID+"\\.json"))continue;
                    String rid=name.substring(7,name.length()-5);
                    try{validReports.add(readReport(rid));}
                    catch(Exception e){unreadableReports++;}
                }
            }
        }
        JSONObject latest=null;
        for(JSONObject c:candidates)if(!c.optBoolean("pending")){latest=c.getJSONObject("value");break;}
        JSONObject base=(latest!=null&&!conflict)?new JSONObject(latest.toString()):null;
        Set<String> known=new HashSet<>();
        if(base!=null){
            JSONArray reps=base.getJSONArray("reports");
            for(int i=0;i<reps.length();i++)known.add(reps.getJSONObject(i).getString("id"));
        }
        List<JSONObject> extra=new ArrayList<>();
        for(JSONObject r:validReports)if(!known.contains(r.getString("id")))extra.add(r);
        if((!extra.isEmpty()||(candidates.isEmpty()&&!validReports.isEmpty()))&&validReports.size()<=MAX_REPORTS){
            JSONObject value=base!=null?new JSONObject(base.toString()):emptyIndex().put("revision",1);
            JSONArray reps=value.getJSONArray("reports");
            for(JSONObject r:extra){
                reps.put(new JSONObject()
                    .put("id",r.getString("id"))
                    .put("created",r.getString("created"))
                    .put("title",r.getString("title"))
                    .put("count",r.getJSONObject("draft").getJSONArray("sources").length()));
            }
            if(reps.length()<=MAX_REPORTS){
                candidates.add(candidateObj("reports",base!=null?"保留草稿，找回未列出的报告":"只找回完整报告 · 不恢复草稿",value,false));
            }
        }
        if(healthy){
            candidates.removeIf(c->!"reports".equals(c.optString("key")));
        }
        int archives=0;
        if(repairsDir.isDirectory()){
            File[] dirs=repairsDir.listFiles();
            if(dirs!=null){
                Arrays.sort(dirs,Comparator.comparing(File::getName));
                for(File d:dirs){
                    File comp=new File(d,"completed.json");
                    if(d.isDirectory()&&comp.isFile())archives++;
                }
                if((!healthy||(!slotPresent[0]&&!slotPresent[1]))&&candidates.stream().noneMatch(c->!"reports".equals(c.optString("key")))){
                    for(int i=dirs.length-1,added=0;i>=0&&added<4;i--){
                        File comp=new File(dirs[i],"completed.json");
                        if(!comp.isFile())continue;
                        try{
                            JSONObject old=readEnvelope(comp,MAX_INDEX_BYTES);
                            JSONObject val=old.getJSONObject("value");
                            if(validIndex(val)){
                                candidates.add(candidateObj("archive/"+dirs[i].getName(),"已完成修复中的目录",val,false));
                                added++;
                            }
                        }catch(Exception ignored){}
                    }
                }
            }
        }
        meta.put("healthy",healthy);
        meta.put("unlisted",extra.size());
        meta.put("unreadableReports",unreadableReports);
        meta.put("archives",archives);
        meta.put("hasRepairTemp",hasRepairTemp);
        return candidates;
    }

    private static JSONObject candidateObj(String key,String label,JSONObject value,boolean pending)throws JSONException{
        int sources=value.isNull("draft")?0:value.getJSONObject("draft").getJSONArray("sources").length();
        return new JSONObject()
            .put("key",key)
            .put("label",label)
            .put("revision",value.optLong("revision"))
            .put("reports",value.getJSONArray("reports").length())
            .put("sources",sources)
            .put("pending",pending)
            .put("draft",!value.isNull("draft"))
            .put("value",value);
    }

    synchronized JSONObject inspectDirectory()throws Exception{
        JSONObject meta=new JSONObject();
        List<JSONObject> candidates=buildCandidates(meta);
        JSONArray options=new JSONArray();
        for(JSONObject c:candidates){
            JSONObject pub=new JSONObject(c.toString());
            pub.remove("value");
            options.put(pub);
        }
        String msg;
        if(meta.getBoolean("healthy")&&options.length()==0){
            msg="相遇管理目录完整，无需修复。所有原件与独立报告校验正常。";
        }else if(options.length()>0){
            msg="选择一份完整目录副本，先核对原件与报告字节，再保留旧目录并修复；未收录的文件继续留在原处。";
        }else{
            msg="没有可用于恢复的完整目录副本。不会按文件名猜测草稿；原件与已有文件继续保留在原处。";
        }
        return new JSONObject()
            .put("healthy",meta.getBoolean("healthy"))
            .put("options",options)
            .put("archives",meta.getInt("archives"))
            .put("unlisted",meta.getInt("unlisted"))
            .put("unreadableReports",meta.getInt("unreadableReports"))
            .put("usage",usage())
            .put("message",msg);
    }

    private JSONObject verifyCandidatePlan(JSONObject chosen,List<JSONObject> allCandidates)throws Exception{
        JSONObject val=chosen.getJSONObject("value");
        Map<String,JSONObject> refs=new LinkedHashMap<>();
        collectRefs(val.optJSONObject("draft"),refs);
        int missingReports=0,changedReports=0;
        JSONArray reps=val.getJSONArray("reports");
        for(int i=0;i<reps.length();i++){
            JSONObject row=reps.getJSONObject(i);
            String rid=row.getString("id");
            File rf=new File(root,"report-"+rid+".json");
            if(!rf.isFile()){missingReports++;continue;}
            try{
                JSONObject r=readReport(rid);
                if(!r.getString("title").equals(row.optString("title"))||
                   r.getJSONObject("draft").getJSONArray("sources").length()!=row.optInt("count"))changedReports++;
                collectRefs(r.getJSONObject("draft"),refs);
            }catch(Exception e){changedReports++;}
        }
        int missing=0,changed=0;
        for(JSONObject src:refs.values()){
            String path=src.getString("path");
            File f=sourceFile(path);
            if(!f.isFile()){missing++;continue;}
            if(f.length()!=src.optLong("bytes",-1)||!src.optString("originalSha","").equals(sha256(f)))changed++;
        }
        int snapshots=0;
        for(String s:SLOTS)if(new File(root,s).isFile())snapshots++;
        long maxRev=0;
        for(JSONObject c:allCandidates)maxRev=Math.max(maxRev,c.optLong("revision"));
        return new JSONObject()
            .put("key",chosen.getString("key"))
            .put("label",chosen.getString("label")+" · 版本 "+chosen.getLong("revision"))
            .put("reports",chosen.getInt("reports"))
            .put("sources",refs.size())
            .put("missing",missing)
            .put("changed",changed)
            .put("missingReports",missingReports)
            .put("changedReports",changedReports)
            .put("draft",chosen.getBoolean("draft"))
            .put("snapshots",snapshots)
            .put("nextRevision",maxRev+1);
    }

    private static void collectRefs(JSONObject draft,Map<String,JSONObject> refs){
        if(draft==null)return;
        JSONArray arr=draft.optJSONArray("sources");
        if(arr==null)return;
        for(int i=0;i<arr.length();i++){
            JSONObject s=arr.optJSONObject(i);
            if(s==null)continue;
            String p=s.optString("path","");
            if(!p.isEmpty()&&!refs.containsKey(p))refs.put(p,s);
        }
    }

    synchronized JSONObject prepareRepair(String key)throws Exception{
        JSONObject meta=new JSONObject();
        List<JSONObject> candidates=buildCandidates(meta);
        JSONObject chosen=null;
        for(JSONObject c:candidates)if(key.equals(c.optString("key"))){chosen=c;break;}
        if(chosen==null)throw new IOException("请重新检查并选择一份目录");
        return verifyCandidatePlan(chosen,candidates);
    }

    synchronized JSONObject applyRepair(String key)throws Exception{
        JSONObject meta=new JSONObject();
        List<JSONObject> candidates=buildCandidates(meta);
        JSONObject chosen=null;
        for(JSONObject c:candidates)if(key.equals(c.optString("key"))){chosen=c;break;}
        if(chosen==null)throw new IOException("目录状态已变化，请重新检查");
        if(meta.getInt("archives")>=MAX_ARCHIVES)
            throw new IOException("已保留 20 组修复副本，请先外部备份；现有记录没有删除");
        JSONObject plan=verifyCandidatePlan(chosen,candidates);
        String repairId="repair-"+Long.toString(System.currentTimeMillis(),36)+"-"+UUID.randomUUID().toString().substring(0,8);
        File archDir=new File(repairsDir,repairId);
        if(!archDir.mkdirs())throw new IOException("无法创建修复副本目录");
        for(String slot:SLOTS){
            File src=new File(root,slot);
            if(!src.isFile())continue;
            byte[] raw=readBounded(src,MAX_INDEX_BYTES);
            File dst=new File(archDir,slot+".bin");
            try(FileOutputStream out=new FileOutputStream(dst)){out.write(raw);out.getFD().sync();}
            if(!sha256Bytes(raw).equals(sha256(dst)))throw new IOException("修复前目录备份校验失败");
        }
        JSONObject value=new JSONObject(chosen.getJSONObject("value").toString());
        long rev=plan.getLong("nextRevision");
        JSONObject record=new JSONObject()
            .put("version",1)
            .put("id",repairId)
            .put("revision",rev)
            .put("value",value)
            .put("created",isoNow());
        writeAtomicEnvelope(new File(archDir,"plan.json"),record,".tmp");
        for(int i=0;i<2;i++){
            JSONObject slotVal=new JSONObject(value.toString()).put("revision",rev+i);
            writeAtomicEnvelope(new File(root,"state-"+i+".json"),slotVal,".repair");
        }
        for(String pend:new String[]{"state-0.json.pending","state-1.json.pending","state-0.json.repair","state-1.json.repair"}){
            File f=new File(root,pend);
            if(f.exists())f.delete();
        }
        writeAtomicEnvelope(new File(archDir,"completed.json"),record,".tmp");
        String note="相遇管理目录已恢复，原件与报告没有移动或删除。修复前目录字节已归档在本机。";
        if(plan.getInt("missing")>0||plan.getInt("changed")>0||plan.getInt("missingReports")>0||plan.getInt("changedReports")>0)
            note+=" 缺失或变化的记录仍需分别核对。";
        return new JSONObject().put("notice",note).put("state",loadState());
    }

    synchronized File stageExport(File cacheDir,String kind,String target)throws Exception{
        if("report".equals(kind)){
            readReport(target);
            File src=new File(root,"report-"+target+".json");
            File dst=new File(cacheDir,"enc-"+UUID.randomUUID()+".json");
            copyFile(src,dst);
            return dst;
        }else if("original".equals(kind)){
            File src=sourceFile(target);
            if(!src.isFile())throw new IOException("找不到保留原件");
            String ext=src.getName().substring(src.getName().lastIndexOf('.')+1);
            File dst=new File(cacheDir,"enc-"+UUID.randomUUID()+"."+ext);
            copyFile(src,dst);
            return dst;
        }
        throw new IOException("不支持的导出类型");
    }

    private static void copyFile(File src,File dst)throws IOException{
        try(InputStream in=new FileInputStream(src);OutputStream out=new FileOutputStream(dst)){
            byte[] buf=new byte[65536];
            for(int n;(n=in.read(buf))!=-1;)out.write(buf,0,n);
        }catch(IOException e){
            dst.delete();
            throw e;
        }
    }

    synchronized void clearAll(){
        deleteTree(root);
    }

    private static void deleteTree(File f){
        if(f==null||!f.exists())return;
        if(f.isDirectory()){
            File[] list=f.listFiles();
            if(list!=null)for(File child:list)deleteTree(child);
        }
        f.delete();
    }
}
