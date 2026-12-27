package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.*;

public class EncounterStoreTest {
    static void expect(boolean cond,String msg){if(!cond)throw new AssertionError(msg);}

    public static void main(String[] args)throws Exception{
        File tmp=Files.createTempDirectory("yuji-enc-test").toFile();
        try{
            EncounterStore store=new EncounterStore(tmp);
            // 1. Fresh state is healthy and empty
            JSONObject st=store.loadState();
            expect(st.getBoolean("healthy"),"fresh state healthy");
            expect(st.getJSONObject("index").getJSONArray("reports").length()==0,"zero reports");

            // 2. Preserve JPEG and WAV streams with magic-byte validation & SHA-256 deduplication
            byte[] fakeJpg=new byte[]{(byte)0xff,(byte)0xd8,(byte)0xff,(byte)0xe0,1,2,3,4,5,6,7,8};
            byte[] fakeWav=new byte[]{'R','I','F','F',36,0,0,0,'W','A','V','E','f','m','t',' ',16,0,0,0};
            JSONObject p1=store.preserveStream(new ByteArrayInputStream(fakeJpg),"photo");
            JSONObject p2=store.preserveStream(new ByteArrayInputStream(fakeJpg),"photo");
            expect(p1.getString("path").equals(p2.getString("path")),"identical bytes deduplicate");
            expect(p1.getString("path").startsWith("encounter/")&&p1.getString("path").endsWith(".jpg"),"jpg path");
            JSONObject a1=store.preserveStream(new ByteArrayInputStream(fakeWav),"audio");
            expect(a1.getString("path").endsWith(".wav"),"wav path");
            expect(store.verifySource(p1.getString("path"),p1.getString("sha"),p1.getLong("bytes")),"verify photo ok");
            expect(!store.verifySource(p1.getString("path"),p1.getString("sha"),999),"verify rejects wrong size");

            // Reject invalid magic bytes
            boolean rejected=false;
            try{store.preserveStream(new ByteArrayInputStream("not an image".getBytes(StandardCharsets.UTF_8)),"photo");}
            catch(IOException e){rejected=true;}
            expect(rejected,"invalid magic rejected");

            // 3. Save draft and independent report snapshot
            JSONObject srcPhoto=new JSONObject()
                .put("id","src-1").put("kind","photo").put("name","湖畔照片")
                .put("path",p1.getString("path")).put("originalSha",p1.getString("sha"))
                .put("bytes",p1.getLong("bytes")).put("selected",true);
            JSONObject srcAudio=new JSONObject()
                .put("id","src-2").put("kind","audio").put("name","现场录音")
                .put("path",a1.getString("path")).put("originalSha",a1.getString("sha"))
                .put("bytes",a1.getLong("bytes")).put("selected",true);
            JSONObject draft=new JSONObject()
                .put("version",1).put("title","湿地清晨相遇").put("note","两只水鸟").put("linked",true)
                .put("sources",new JSONArray().put(srcPhoto).put(srcAudio));
            store.saveDraft(draft);
            expect(store.loadState().getJSONObject("index").getLong("revision")==1,"revision incremented");

            JSONObject saved=store.saveReport("rep-001",draft,false);
            expect(saved.getJSONObject("report").getString("id").equals("rep-001"),"report saved");
            expect(store.readReport("rep-001").getString("title").equals("湿地清晨相遇"),"report readable");

            // 4. Deleting report keeps originals untouched, and orphan scan detects them only after draft drops them
            store.deleteReport("rep-001");
            expect(store.scanOrphans().getInt("count")==0,"draft still holds both originals");
            store.saveDraft(null);
            JSONObject orphans=store.scanOrphans();
            expect(orphans.getInt("count")==2,"both originals now orphaned");
            // Preserve a new report referencing photo before cleaning orphans
            store.saveReport("rep-002",new JSONObject().put("version",1).put("title","单图")
                .put("note","").put("linked",false).put("sources",new JSONArray().put(srcPhoto)),true);
            expect(store.scanOrphans().getInt("count")==1,"report protects photo, audio is orphan");
            JSONObject cleaned=store.cleanOrphans();
            expect(cleaned.getInt("removed")==1,"only unreferenced audio removed");
            expect(store.verifySource(p1.getString("path"),p1.getString("sha"),p1.getLong("bytes")),"referenced photo intact");

            // 5. Stage export for JSON report and original photo
            File cache=new File(tmp,"cache");cache.mkdirs();
            File expRep=store.stageExport(cache,"report","rep-002");
            File expOrig=store.stageExport(cache,"original",p1.getString("path"));
            expect(expRep.isFile()&&expRep.getName().endsWith(".json"),"report export staged");
            expect(expOrig.isFile()&&expOrig.getName().endsWith(".jpg"),"original export staged");

            // 6. Corrupt one index slot -> loadState flags unhealthy, inspectDirectory detects candidate, repair recovers & archives old bytes!
            File slot0=new File(store.root,"state-0.json");
            try(FileOutputStream out=new FileOutputStream(slot0)){out.write("corrupted{".getBytes(StandardCharsets.UTF_8));}
            JSONObject broken=store.loadState();
            expect(!broken.getBoolean("healthy"),"corrupted slot detected");
            JSONObject insp=store.inspectDirectory();
            expect(!insp.getBoolean("healthy")&&insp.getJSONArray("options").length()>=1,"repair option found");
            String key=insp.getJSONArray("options").getJSONObject(0).getString("key");
            JSONObject plan=store.prepareRepair(key);
            expect(plan.getInt("missing")==0&&plan.getInt("changed")==0,"plan verifies intact originals");
            JSONObject repaired=store.applyRepair(key);
            expect(repaired.getJSONObject("state").getBoolean("healthy"),"repaired directory healthy");
            expect(store.inspectDirectory().getInt("archives")==1,"old slots archived byte-for-byte");
            expect(store.readReport("rep-002").getString("id").equals("rep-002"),"report preserved across repair");

            // 7. Corrupt BOTH index slots -> unlisted valid report recovery still recovers rep-002!
            for(String s:new String[]{"state-0.json","state-1.json"}){
                try(FileOutputStream out=new FileOutputStream(new File(store.root,s))){out.write("bad".getBytes(StandardCharsets.UTF_8));}
            }
            JSONObject insp2=store.inspectDirectory();
            expect(!insp2.getBoolean("healthy")&&insp2.getInt("unlisted")==1,"unlisted report detected");
            boolean hasReportsKey=false;
            for(int i=0;i<insp2.getJSONArray("options").length();i++)
                if("reports".equals(insp2.getJSONArray("options").getJSONObject(i).getString("key")))hasReportsKey=true;
            expect(hasReportsKey,"reports-only recovery option present");
            JSONObject rep2=store.applyRepair("reports");
            expect(rep2.getJSONObject("state").getBoolean("healthy"),"repaired from report files");
            expect(rep2.getJSONObject("state").getJSONObject("index").getJSONArray("reports").length()==1,"rep-002 recovered");

            store.clearAll();
            expect(!store.root.exists(),"clearAll cleans tree");
            System.out.println("EncounterStore: SHA-256 preservation, dual-slot checksums, reports, orphans, export and byte-archived repair passed");
        }finally{
            deleteRec(tmp);
        }
    }
    static void deleteRec(File f){
        if(f.isDirectory())for(File c:f.listFiles())deleteRec(c);
        f.delete();
    }
}
