package cn.yuji.field;

import java.io.*;
import org.json.JSONArray;
import java.io.InputStreamReader;
import org.json.JSONObject;
import java.util.concurrent.FutureTask;

/** Uses synthetic credentials and single-use codes from a disposable local server. */
final class SocialSessionTest {
    // Simulates process boundaries. AndroidKeyStore still requires a device test.
    private static final class Disk implements Social.Storage {
        private String saved;
        private boolean unavailable;
        public boolean exists() {return saved != null;}
        public JSONObject load() throws Exception {return new JSONObject(saved);}
        public void save(JSONObject value) throws Exception {
            if (unavailable) throw new java.io.IOException();
            saved = value.toString();
        }
        public void clear() {saved = null;}
    }

    private static final Disk disk = new Disk();
    private static Social client = new Social(disk);
    private static int runs;

    private static void restored(String id, String password) throws Exception {
        check(disk.exists() && !disk.saved.contains(password), "password persisted");
        String previous = client.token();
        client.detach();
        client = new Social(disk);
        JSONObject account = client.call("resume", "{}", 0);
        check(account.getString("id").equals(id) && client.token().equals(previous), "unnecessary rotation");
        check(!account.toString().contains(previous) && account.getBoolean("remembered"), "restore response");
        disk.save(disk.load().put("expires", 1));
        client.detach();
        client = new Social(disk);
        client.call("resume", "{}", 0);
        check(!client.token().equals(previous) && id.equals(client.member()), "expired access was not renewed");
        check(disk.load().getLong("until") - System.currentTimeMillis()/1000 > 89L*86400, "short refresh lifetime");
        check(disk.load().getString("access").equals(client.token()), "rotation not persisted");
        client.detach();
        client = new Social(disk);
        check(id.equals(client.call("resume", "{}", 0).getString("id")), "post-rotation restart");
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void importedMap() throws Exception {
        JSONObject area = new JSONObject().put("south", 39.7).put("north", 40.2)
            .put("west", 116.1).put("east", 116.8).put("zoom", 17).put("origin", "external");
        JSONObject cells = Community.observations(area, true);
        check(cells.getInt("total")==97 && cells.getJSONArray("clusters").length()==2, "wrong external clusters");
        JSONObject first = Community.observations(area, false);
        check(first.getJSONArray("items").length()==80, "wrong first page");
        JSONObject second = Community.observations(area.put("cursor",first.getString("nextCursor")),false);
        area.remove("cursor");
        java.util.Set<String> ids = new java.util.HashSet<>();
        java.util.Set<String> providers = new java.util.HashSet<>();
        for(JSONObject page : new JSONObject[]{first,second}){
            org.json.JSONArray rows = page.getJSONArray("items");
            for(int i=0;i<rows.length();i++){
                JSONObject row = rows.getJSONObject(i);
                String id = row.getString("id");
                check(id.startsWith("gbif_") && ids.add(id) && !id.equals("gbif_198"),"duplicate or withheld public sighting");
                providers.add(row.getString("source"));
            }
        }
        check(ids.size()==97 && providers.contains("iNaturalist · GBIF") && providers.contains("Birda · GBIF"),"lost external records");
        JSONObject east = Community.observations(area.put("west",116.55), false);
        check(east.getJSONArray("items").length()==4, "east viewport");
        check(Community.observations(area.put("origin","local"),false).getJSONArray("items").length()==0, "source filter");
        JSONObject query = new JSONObject().put("q", "Passer montanus");
        String id = Community.guide("taxa",query).getJSONArray("items").getJSONObject(0).getString("id");
        JSONObject place = new JSONObject().put("id",id).put("origin","external");
        check(Community.guide("occurrences",place).getInt("recordCount")==97, "public species locations");
        System.err.println("Public map passed both providers, 80+17 page, pan, origin, withholding and guide");
    }

    // Use the real taxonomy, request validation and record-only planning path.
    private static void field(int generation) throws Exception {
        importedMap();
        JSONObject request = new JSONObject().put("q", "鸳鸯");
        JSONObject bird = Community.guide("taxa", request).getJSONArray("items").getJSONObject(0);
        String id = bird.getString("id");
        JSONObject species = new JSONObject().put("id", id).put("latitude", 40).put("longitude", 116.3);
        check(Community.guide("occurrences", species).has("items"), "missing public places");
        check(Community.guide("external", new JSONObject().put("offset",0)).has("items"), "external sightings");
        check(Community.guidePath("external",new JSONObject().put("offset",40))
            .endsWith("external?limit=40&offset=40"), "bad external cursor");
        check(Community.guide("speciesPosts", species).has("items"), "missing indexed discussions");
        check(Community.guidePath("speciesPosts", new JSONObject().put("id",id).put("offset",20))
            .endsWith("posts?species="+id+"&limit=20&offset=20"), "bad discussion cursor");
        try{
            Community.guidePath("speciesPosts",new JSONObject().put("id","abc&scope=mine"));
            throw new AssertionError("invalid species permitted");
        }catch(java.io.IOException expected){}
        check(Community.guide("bird", species).getString("id").equals(id), "wrong guide");
        JSONObject region = new JSONObject().put("south", 39).put("north", 41)
                .put("west", 116).put("east", 117).put("zoom", 10).put("origin", "all").put("speciesId", id);
        check(Community.observations(region, false).has("items"), "public rows");
        check(client.call("ownCells", region.toString(), generation).has("clusters"), "own cells");
        check(client.call("ownRows", region.toString(), generation).has("items"), "own rows");
        JSONObject spec = new JSONObject().put("date", java.time.LocalDate.now(java.time.ZoneOffset.ofHours(8)).plusDays(1).toString())
                .put("latitude", 40).put("longitude", 116.3).put("startHour", 6)
                .put("startMinute", 30).put("hours", 2).put("radius", 30)
                .put("species", id).put("speciesIds", new org.json.JSONArray().put(id))
                .put("question", "明天如何寻找鸳鸯？").put("requestId", "local-trip-1");
        JSONObject response = client.call("tripPlan", spec.toString(), generation);
        check(response.getString("engine").equals("public-records"), "unexpected planning path");
        check(response.getString("start").contains("T06:30"), "minute lost");
        check(response.getJSONArray("targetCoverage").getJSONObject(0).getString("id").equals(id), "lost target");
        String turn = response.getString("turn");
        check(turn.equals(client.call("tripPlan", spec.toString(), generation).getString("turn")), "duplicate turn");
        spec.put("parentTurn", turn).put("question", "换到下午呢？").put("requestId", "local-trip-2");
        check(!turn.equals(client.call("tripPlan", spec.toString(), generation).getString("turn")), "lost follow-up");
    }

    private static void ownObservations(int gen, String owner) throws Exception {
        String species = Community.guide("taxa", new JSONObject().put("q","喜鹊"))
                .getJSONArray("items").getJSONObject(0).getString("id");
        JSONObject save = new JSONObject().put("owner",owner).put("species",species)
                .put("reference","12345678123456781234567812345678").put("date","2026-03-11")
                .put("note","私人笔记").put("place","私密观测地点")
                .put("point",new org.json.JSONArray().put(39.98765).put(116.34567));
        String id=client.call("saveObservation",save.toString(),gen).getString("id");
        check(id.equals(client.call("saveObservation",save.toString(),gen).getString("id")), "duplicate private copy");
        JSONObject list=new JSONObject().put("owner",owner).put("offset",0);
        JSONObject stored=client.call("observationLibrary",list.toString(),gen).getJSONArray("items").getJSONObject(0);
        check(id.equals(stored.getString("id"))&&stored.getString("note").equals("私人笔记"),"missing own copy");
        JSONObject both=new JSONObject().put("owner",owner).put("sighting",id).put("map",true).put("post",true)
            .put("body","湖边的观察").put("title","测试").put("tags",new org.json.JSONArray().put(species));
        JSONObject card=client.call("previewObservation",both.toString(),gen);
        String preview=card.getString("id");
        JSONObject display=card.getJSONObject("display"),map=display.getJSONObject("map");
        check(map.getBoolean("anonymous")&&!map.getBoolean("media")&&map.isNull("date"),"unexpected public fields");
        check(!display.toString().contains("私")&&!display.toString().contains("39.98765"),"private data in preview");
        check(display.getJSONObject("post").isNull("displayLocation"),"discussion exposes location");
        check(map.getString("placeName").contains("十公里"),"map should start coarse");
        JSONObject submit=new JSONObject().put("owner",owner).put("preview",preview);
        org.json.JSONArray submissions=client.call("publishObservation",submit.toString(),gen).getJSONArray("items");
        check(submissions.length()==2,"missing submission");
        if(stored.has("editVersion")){
            try{
                client.call("removeObservation",new JSONObject().put("owner",owner).put("id",id)
                        .put("editVersion",stored.getString("editVersion")).toString(),gen);
                throw new AssertionError("removed observation linked to visible post");
            }catch(Social.Failure e){check(e.status==409,"active post still depends on observation");}
        }
        for(int i=0;i<2;i++){
            String publication=submissions.getJSONObject(i).getString("id");
            JSONObject withdraw=new JSONObject().put("owner",owner).put("id",publication);
            check(client.call("withdraw",withdraw.toString(),gen).getBoolean("ok"),"publication withdrawal");
        }
        check(client.call("observationLibrary",list.toString(),gen).getJSONArray("items").length()==1,
                "withdrawing a publication removed its private observation");
        JSONObject change=new JSONObject().put("owner",owner).put("id",id).put("offset",0)
                .put("reference",stored.getString("reference")).put("beforePlace",stored.getString("place"))
                .put("beforeNote",stored.getString("note")).put("note","傍晚有两只").put("place","河边");
        if(stored.has("editVersion"))change.put("editVersion",stored.getString("editVersion"));
        check(id.equals(client.call("editObservation",change.toString(),gen).getString("id")),"edit duplicated observation");
        JSONObject edited=client.call("observationLibrary",list.toString(),gen).getJSONArray("items").getJSONObject(0);
        check(edited.getString("note").equals("傍晚有两只")&&edited.getString("place").equals("河边")
                &&edited.getString("species").equals(species)&&edited.getJSONObject("point").getDouble("latitude")==39.98765,
                "cloud edit dropped private fields");
        try{
            client.call("editObservation",change.toString(),gen);
            throw new AssertionError("stale observation overwritten");
        }catch(Social.Failure e){check(e.status==409,"stale observation status");}
        save.put("localId","record-123");
        String imported=client.call("batchObservation",save.toString(),gen).getString("id");
        check(imported.equals(client.call("batchObservation",save.toString(),gen).getString("id")),"duplicate batch retry");
        org.json.JSONArray copies=client.call("observationLibrary",list.toString(),gen).getJSONArray("items");
        check(copies.length()==2,"wrong batch size");
        JSONObject slim=copies.getJSONObject(0);
        if(!imported.equals(slim.getString("id")))slim=copies.getJSONObject(1);
        if(slim.has("editVersion")){
            JSONObject erase=new JSONObject().put("owner",owner).put("id",slim.getString("id"))
                    .put("editVersion",stored.getString("editVersion"));
            try{
                client.call("removeObservation",erase.toString(),gen);
                throw new AssertionError("wrong version removed");
            }catch(Social.Failure e){check(e.status==409,"wrong version must conflict");}
            erase.put("editVersion",slim.getString("editVersion"));
            check(client.call("removeObservation",erase.toString(),gen).getBoolean("ok"),"private removal");
        }
        check(slim.getString("place").isEmpty()&&slim.getString("note").isEmpty()&&slim.isNull("point")
                &&slim.isNull("media")&&!slim.toString().contains("record-123"),"batch exposed private content");
        try{
            client.call("publishObservation",submit.toString(),gen);
            throw new AssertionError("preview replay");
        }catch(Social.Failure e){check(e.status==403,"unexpected replay status");}
        JSONObject topic=new JSONObject().put("owner",owner).put("post",true).put("body","主题").put("species",species);
        check(client.call("previewObservation",topic.toString(),gen).getJSONObject("display").getJSONObject("post")
                .getString("speciesId").equals(species),"wrong topic");
        topic.remove("species");topic.put("help",true);
        check(client.call("previewObservation",topic.toString(),gen).getJSONObject("display").getJSONObject("post")
                .getBoolean("identificationHelp"),"identification help");
        try{
            client.call("saveObservation",save.put("owner","another").toString(),gen);
            throw new AssertionError("unexpected account");
        }catch(Social.Failure e){check(e.status==403,"wrong account status");}
    }

    private static void film(String owner,int generation)throws Exception{
        JSONObject args=new JSONObject().put("owner",owner);
        JSONObject caps=client.call("movieCaps",args.toString(),generation);
        check(caps.getBoolean("enabled")&&caps.getString("owner").equals(owner),"movie service unavailable");
        java.awt.image.BufferedImage image=new java.awt.image.BufferedImage(128,128,java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream raster=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image,"png",raster);
        String ref=java.util.UUID.randomUUID().toString();
        JSONObject page=new JSONObject().put("id","p1").put("elements",new org.json.JSONArray())
                .put("backgroundImage",new JSONObject().put("src","bird-readonly:media-0"));
        JSONObject doc=new JSONObject().put("title","测试").put("version",2).put("id","testbook")
                .put("width",128).put("height",128).put("ratio","1:1").put("activePageId","p1").put("coverPageId","p1")
                .put("elements",new org.json.JSONArray()).put("pages",new org.json.JSONArray().put(page));
        JSONObject manifest=new JSONObject().put("kind",BookFile.KIND).put("version",3).put("document",doc)
                .put("author","").put("created","2026-12-28T04:00:00Z").put("media",new org.json.JSONArray()
                .put(new JSONObject().put("id","media-0").put("extension",".png")));
        JSONObject payload=new JSONObject().put("manifest",manifest).put("paths",new org.json.JSONArray().put("0.png"))
                .put("title","测试").put("source","testbook").put("ref",ref).put("seconds",5).put("consent",true);
        String rendered=System.getenv("YUJI_RENDERED_FILM");
        if(rendered!=null){
            java.nio.file.Path json=java.nio.file.Paths.get(rendered,"manifest.json");
            payload=new JSONObject(new String(java.nio.file.Files.readAllBytes(json),java.nio.charset.StandardCharsets.UTF_8));
        }
        java.io.File file=java.io.File.createTempFile("film",".bin"),result=null;
        JournalMovie movie=new JournalMovie(client::token,value->check(value>=0&&value<=100,"invalid progress"));
        try{
            JSONObject job=movie.upload(file,payload,path->{
                if(rendered==null)return new java.io.ByteArrayInputStream(raster.toByteArray());
                if(!path.matches("[01][.]png"))throw new AssertionError("unexpected movie input");
                return new java.io.FileInputStream(new java.io.File(rendered,path));
            });
            String id=job.getString("id");
            args.put("id",id);
            for(int i=0;i<60&&!job.getString("state").matches("ready|failed");i++){
                Thread.sleep(260);job=client.call("movieStatus",args.toString(),generation);
            }
            check("ready".equals(job.getString("state")),"failed movie "+job.optString("errorCode"));
            result=movie.download(file.getParentFile(),id);
            check(result.length()>1000&&job.getDouble("duration")==(rendered==null?5:16),"movie missing");
            if(rendered!=null)java.nio.file.Files.copy(result.toPath(),java.nio.file.Paths.get(rendered,"sample.mp4"),
                    java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            client.call("movieRemove",args.toString(),generation);
            check(client.call("movieStatus",args.toString(),generation).getString("state").equals("cancelled"),"cancel failed");
        }finally{file.delete();if(result!=null)result.delete();}
    }

    private static void cloud(String token)throws Exception{
        byte[] frame=new byte[120];frame[0]=(byte)255;frame[1]=(byte)216;frame[2]=(byte)255;
        CloudFrame connection=new CloudFrame();
        boolean tracked="1".equals(System.getenv("YUJI_TRACKED_TEST"));
        check(connection.ready(token,"CN")&&connection.tracking()==tracked,"camera capability mismatch");
        check("夜鹭".equals(connection.analyze(token,frame)),"camera crop not analyzed");
        if(tracked){
            check(connection.interval()==2500,"server pace ignored");
            check("夜鹭".equals(connection.analyze(token,frame)),"second frame failed");
            check("夜鹭".equals(connection.analyze(token,frame,5)),"scene did not rotate");
        }
        connection.close();
        connection.retire(token);
        try{
            connection.analyze(token,frame);
            throw new AssertionError("closed camera accepted frames");
        }catch(java.io.IOException expected){}
        JSONObject result=new JSONObject().put("state","unknown")
                .put("model",new JSONObject().put("ready",true).put("backend","fixture"));
        check(CloudFrame.candidate(result).isEmpty(),"invented a species for unknown frame");
        result.getJSONObject("model").put("backend","mock");
        try{
            CloudFrame.candidate(result);
            throw new AssertionError("mock model accepted");
        }catch(java.io.IOException expected){}
    }

    private static void live(String owner) throws Exception {
        java.util.concurrent.LinkedBlockingQueue<JSONObject> events=new java.util.concurrent.LinkedBlockingQueue<>();
        ChatStream stream=new ChatStream(client,(stamp,item)->events.add(item));
        try{
            stream.enable(true);
            check(events.isEmpty(),"background stream");
            stream.visible(true);
            JSONObject ready=events.poll(5,java.util.concurrent.TimeUnit.SECONDS);
            check(ready!=null && ready.getString("owner").equals(owner) && ready.getString("type").equals("ready"),"ready");
            JSONObject change=events.poll(5,java.util.concurrent.TimeUnit.SECONDS);
            check(change!=null && change.getString("room").equals("group_ffffffffffffffffffffffffffffffff") &&
                change.length()==3 && !change.toString().contains(client.token()),"bad invalidation");
            stream.visible(false);
            String peer="bird_11111111111111111111111111111111";
            JSONObject dm=new JSONObject().put("type","chat.message").put("kind","dm").put("peer",owner).put("sender",peer);
            check(peer.equals(ChatStream.room(dm,owner)) && owner.equals(ChatStream.room(dm,peer)) &&
                ChatStream.room(dm,"other")==null,"dm routing");
            try{
                ChatStream.readEvent(new java.io.ByteArrayInputStream(new byte[9000]));
                throw new AssertionError("oversized event");
            }catch(java.io.IOException expected){}
        }finally{stream.destroy();}
    }

    // Replay the actual WebView contract. Only replace the fixture account identity.
    private static void browserRequests(int gen)throws Exception{
        String folder=System.getenv("YUJI_WRITING_CASES");
        if(folder==null || folder.isEmpty())return;
        for(String name:new String[]{"page","forum","story","caption"}){
            java.nio.file.Path path=java.nio.file.Paths.get(folder,name+".json");
            JSONObject brief=new JSONObject(java.nio.file.Files.readString(path));
            String op="page".equals(name)?"pageAssist":"forum".equals(name)?"forumWriting":"journalAI";
            JSONObject payload="journalAI".equals(op)?brief:new JSONObject().put("brief",brief);
            payload.put("owner",client.member());
            JSONObject reply=client.call(op,payload.toString(),gen);
            check(brief.getString("requestId").equals(reply.getString("requestId")),name+" request ID");
            if("page".equals(name)){
                String id=brief.getJSONArray("elements").getJSONObject(0).getString("id");
                check(id.equals(reply.getJSONArray("changes").getJSONObject(0).getString("id")),"text alias");
                continue;
            }
            JSONArray receipt=reply.getJSONArray("imageReceipt"),sent=brief.getJSONArray("images");
            check(receipt.length()==sent.length(),name+" image count");
            for(int i=0;i<sent.length();i++)
                check(receipt.getString(i).equals(sent.getJSONObject(i).getString("id")),name+" image receipt");
            if("story".equals(name))
                check(reply.getJSONArray("captions").getJSONObject(0).getString("id").equals("p1"),"note ordering");
            if("forum".equals(name))check(reply.getString("title").equals("清晨辨鸟"),"forum title");
            if("caption".equals(name))check(reply.getString("body").equals("停在枝头"),"caption");
        }
    }
    private static void writing(int gen)throws Exception{
        String ref="11112222333344445555666677778888";
        JSONObject ask=new JSONObject().put("requestId",ref).put("question","清晨看到了什么？")
            .put("sources",new org.json.JSONArray().put(new JSONObject().put("text","清晨在湖边看到小䴙䴘。").put("location","private")));
        try{
            client.call("noteAnswer",ask.put("owner","wrong").toString(),gen);
            throw new AssertionError("accepted a question after account change");
        }catch(Social.Failure e){check(e.status==403,"note owner");}
        JSONObject answer=client.call("noteAnswer",ask.put("owner",client.member()).toString(),gen);
        check(answer.getString("answer").contains("小䴙䴘"),"grounded note answer");
        String draft="{\"version\":3,\"requestId\":\"c94e917e2c88db4d26ab07b07585ef89\",\"includeText\":true,\"allowPageLayout\":false,\"instructions\":\"按观察顺序叙述。只修改正文，保留原文事实与不确定性。不要虚构鸟种、数量、地点或天气。\",\"page\":{\"style\":\"nature\",\"ratio\":\"3:4\",\"variant\":1,\"paper\":\"botanical\",\"background\":\"#f5efdf\"},\"goal\":{\"task\":\"story\",\"maxBodyChars\":240,\"keepTypography\":true},\"elements\":[{\"id\":\"passage\",\"type\":\"text\",\"role\":\"text\",\"text\":\"清晨，荷塘边两只白鹭在吃东西。\",\"titleStyle\":{\"font\":\"hand\",\"fontSize\":47},\"bodyStyle\":{\"font\":\"hand\",\"fontSize\":36}}],\"context\":{\"notes\":\"\",\"pages\":[{\"id\":\"page-1\",\"number\":1,\"text\":\"先见到两只白鹭。\"}]}}";
        check(client.call("prose",draft,gen).getJSONArray("changes").getJSONObject(0).getString("body").equals("两只白鹭觅食。"),"text proposal");
        JSONObject payload=new JSONObject().put("owner",client.member());
        for(String checkOp:new String[]{"tripCaps","findCaps"}){
            JSONObject info=client.call(checkOp,payload.toString(),gen);
            check(info.getInt("version")==1&&info.getBoolean("configured")&&!info.getString("model").isEmpty(),"read "+checkOp);
        }
        JSONObject caps=client.call("writingCaps",payload.toString(),gen);
        check(caps.getBoolean("configured") && caps.getInt("editorGoalVersion")==1,"writing capability check");
        JSONObject page=new JSONObject(draft).put("requestId","edit-12345678-abcdef12");
        payload.put("brief",page);
        check(client.call("pageAssist",payload.toString(),gen).getJSONArray("changes").length()==1,"editor request");
        JSONObject forum=new JSONObject().put("requestId","post-12345678-abcdef").put("version",1)
            .put("images",new org.json.JSONArray()).put("maxChars",600)
            .put("purpose","论坛：写观鸟分享").put("prompt","白鹭停在岸边。");
        payload.put("brief",forum);
        if(client.token().startsWith("ya1.")){
            // This pairing fixture carries no journal grant.
            try{
                client.call("forumWriting",payload.toString(),gen);
                throw new AssertionError("used writing without journal consent");
            }catch(Social.Failure e){check(e.status==403,"paired account consent");}
        }else{
            check(client.call("forumWriting",payload.toString(),gen).getString("title").equals("岸边"),"forum request");
            browserRequests(gen);
            java.awt.image.BufferedImage photo=new java.awt.image.BufferedImage(80,90,java.awt.image.BufferedImage.TYPE_INT_RGB);
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            javax.imageio.ImageIO.write(photo,"jpeg",bytes);
            JSONObject journal=new JSONObject().put("owner",client.member()).put("version",1).put("purpose","照片手帐")
                .put("requestId","journal-12345678-abcdef").put("maxChars",120)
                .put("prompt",new JSONObject().put("layoutPlan",new JSONObject().put("detailPages",true)).toString())
                .put("images",new JSONArray().put(new JSONObject().put("id","p0").put("label","照片 1")
                      .put("dataUrl","data:image/jpeg;base64,"+java.util.Base64.getEncoder().encodeToString(bytes.toByteArray()))));
            JSONObject response=client.call("journalAI",journal.toString(),gen);
            check(response.getJSONArray("captions").getJSONObject(0).getString("note").equals("水鸟收起了翅膀。"),"illustrated journal");
            journal.put("purpose","照片说明").put("maxChars",20)
                .put("prompt",new JSONObject().put("destination","仅修改所选图注").put("captionLimit",12).toString());
            check(client.call("journalAI",journal.toString(),gen).getString("body").equals("停在枝头"),"one caption");
            try{
                client.call("journalAI",journal.put("owner","other").toString(),gen);
                throw new AssertionError("accepted a journal from a different account");
            }catch(Social.Failure expected){check(expected.status==403,"journal owner");}
        }
        try{
            client.call("forumWriting",payload.put("owner","wrong").toString(),gen);
            throw new AssertionError("accepted a draft after account change");
        }catch(Social.Failure e){check(e.status==403,"bound writing to current member");}
        check(client.dictate(ref,new short[48000],48000,gen).getString("text").equals("湖岸"),
            "transcription");
        try{
            client.dictate(ref,new short[16000*31],16000,gen);
            throw new AssertionError("oversized speech clip");
        }catch(Social.Failure e){check(e.status==422,"duration");}
    }
    private static void retrieve(int gen,String id)throws Exception{
        java.awt.image.BufferedImage image=new java.awt.image.BufferedImage(320,249,java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image,"jpeg",out);
        String key=client.media.add(out.toByteArray());
        try{
            String hash=client.call("upload",new JSONObject().put("key",key).toString(),gen).getString("id");
            JSONObject fields=new JSONObject().put("owner",id).put("media",hash)
                    .put("reference","32103210321032103210321032103210").put("date","2026-03-11");
            String record=client.call("saveObservation",fields.toString(),gen).getString("id");
            fields.put("id",record);
            byte[] bytes=client.privateObservation(fields,gen);
            java.awt.image.BufferedImage read=javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(bytes));
            check(read.getWidth()==320&&read.getHeight()==249,"download changed aspect");
            fields.put("media","0".repeat(64));
            try{
                client.privateObservation(fields,gen);
                throw new AssertionError("replacement picture downloaded");
            }catch(Social.Failure e){check(e.status==409,"changed photo must conflict");}
        }finally{client.media.drop(key);}
    }
    private static void pictures(int gen,String id,boolean paired)throws Exception{
        java.awt.image.BufferedImage image=new java.awt.image.BufferedImage(256,256,java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream png=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image,"jpeg",png);
        String key=client.media.add(png.toByteArray());
        try{
            String media=client.call("upload",new JSONObject().put("key",key).toString(),gen).getString("id");
            if(!paired){
                JSONObject p=client.call("account","{}",gen).getJSONObject("profile");
                JSONObject edits=new JSONObject().put("owner",id).put("expectedAvatar",p.getString("avatar"))
                    .put("nickname",p.getString("nickname")).put("bio",p.getString("bio")).put("avatarMedia",media);
                client.call("editProfile",edits.toString(),gen);
                JSONObject fresh=client.call("account","{}",gen).getJSONObject("profile");
                check(fresh.getString("avatar").startsWith("portrait:")&&fresh.getString("dm").equals("everyone"),"portrait changed preferences");
                try{
                    client.call("editProfile",edits.toString(),gen);
                    throw new AssertionError("stale portrait");
                }catch(Social.Failure e){check(e.status==409,"portrait conflict");}
            }
            JSONObject layout=new JSONObject().put("focus",50).put("status","正在观鸟");
            JSONObject cover=new JSONObject().put("owner",id).put("key",key).put("layout",layout);
            JSONObject result=client.call("coverPhoto",cover.toString(),gen);
            check(result.getString("coverImage").contains("/cover/")&&
                result.getJSONObject("layout").getString("status").equals("正在观鸟"),"custom cover");
            String room=client.call("newRoom",new JSONObject().put("name","河岸")
                .put("reference","11112222333344445555666677778888").toString(),gen).getString("id");
            JSONObject group=new JSONObject().put("owner",id).put("room",room).put("media",media).put("expectedVersion","");
            check(client.call("groupPhoto",group.toString(),gen).getString("avatarVersion").length()==64,"group photo");
            JSONObject sent=new JSONObject().put("owner",id).put("offset",0);
            if(paired){
                try{
                    client.call("sentMedia",sent.toString(),gen);
                    throw new AssertionError("paired user could read private sent media");
                }catch(Social.Failure e){check(e.status==403,"paired library");}
            }else{
                JSONObject draft=new JSONObject().put("owner",id).put("id",room).put("body","鸳鸯")
                    .put("reference","sent-attachment-21").put("items",new org.json.JSONArray().put(
                            new JSONObject().put("kind","photo").put("id",media)));
                String mid=client.call("send",draft.toString(),gen).getString("id");
                JSONObject item=client.call("sentMedia",sent.toString(),gen).getJSONArray("items").getJSONObject(0);
                check(item.getBoolean("available")&&item.getBoolean("owned")&&mid.equals(item.getString("id")),"sent list");
                sent.put("id",mid);
                JSONObject part=client.call("mediaInfo",sent.toString(),gen).getJSONArray("items").getJSONObject(0);
                part.put("owner",id).put("id",mid);
                check(client.sentAttachment(part,gen).length==part.getInt("bytes"),"download length");
                try {
                    client.sentAttachment(new JSONObject(part.toString()).put("sha256",new String(new char[64]).replace((char)0,'a')),gen);
                    throw new AssertionError("changed media exported");
                }catch(Social.Failure e){check(e.status==409,"sent version status");}
                try {
                    client.call("withdrawMedia",new JSONObject(sent.toString()).put("owner","wrong").toString(),gen);
                    throw new AssertionError("wrong user withdrawal");
                }catch(Social.Failure e){check(e.status==403,"withdraw owner");}
                check(client.call("withdrawMedia",sent.toString(),gen).getBoolean("withdrawn"),"media withdrawal");
                check(!client.call("sentMedia",sent.toString(),gen).getJSONArray("items").getJSONObject(0)
                    .getBoolean("available"),"withdrawal persisted");
                try {
                    client.sentAttachment(part,gen);
                    throw new AssertionError("withdrawn media exported");
                }catch(Social.Failure e){check(e.status==404,"withdrawn status");}
            }
        }finally{client.media.drop(key);}
    }
    private static void accountTools(int generation,String owner,boolean paired)throws Exception{
        JSONObject subject=new JSONObject().put("owner",owner);
        check(client.call("checkins","{}",generation).has("today"),"check-in day");
        int count=client.call("checkIn","{}",generation).getInt("total");
        check(count>0&&client.call("checkIn","{}",generation).getInt("total")==count,"duplicate check-in");
        if(paired){
            for(String op:new String[]{"changePass","endSessions","growth","editProfile","badges","dailyPrompt"}){
                try{
                    client.call(op,subject.toString(),generation);
                    throw new AssertionError("unexpected paired access "+op);
                }catch(Social.Failure e){check(e.status==403,"scope "+op);}
            }
            return;
        }
        JSONObject edits=new JSONObject(subject.toString()).put("nickname","溪边").put("bio","林间散步")
            .put("handle","brook158").put("discoverable",true).put("dm","everyone").put("bookmarks","friends");
        client.call("editProfile",edits.toString(),generation);
        JSONObject profile=client.call("account","{}",generation).getJSONObject("profile");
        check(profile.getString("nickname").equals("溪边")&&profile.getString("handle").equals("brook158")&&
            profile.getString("dm").equals("everyone")&&profile.getString("bookmarks").equals("friends"),"profile choices");
        check(client.call("growth",subject.toString(),generation).has("catalog"),"badge catalog");
        check(client.call("badges",new JSONObject(subject.toString()).put("labels",new org.json.JSONArray()).toString(),generation)
            .getJSONArray("featured").length()==0,"badge preferences");
        check(client.call("dailyPrompt",subject.toString(),generation).getBoolean("prompt")&&
            !client.call("dailyPrompt",subject.toString(),generation).getBoolean("prompt"),"daily prompt");
    }
    private static void devices(JSONObject user,String id)throws Exception{
        int generation=client.epoch();
        JSONObject login=new JSONObject().put("account",user.getString("username")).put("password",user.getString("password"));
        client.call("login",login.toString(),generation);
        Social second=new Social(new Disk());
        second.call("login",login.toString(),second.epoch());
        JSONObject edit=new JSONObject().put("owner",id).put("currentPassword","incorrect").put("newPassword",java.util.UUID.randomUUID().toString());
        try{
            client.call("changePass",edit.toString(),generation);
            throw new AssertionError("incorrect password accepted");
        }catch(Social.Failure e){check(e.status==400,"incorrect password expired the account");}
        edit.put("currentPassword",user.getString("password"));
        client.call("changePass",edit.toString(),generation);
        client.call("account","{}",generation);
        try{
            second.call("account","{}",second.epoch());throw new AssertionError("second login survived password change");
        }catch(Social.Failure e){check(e.status==401,"wrong revocation status");}
        second.forget();
        second.call("login",login.put("password",edit.getString("newPassword")).toString(),second.epoch());
        client.call("endSessions",new JSONObject().put("owner",id).toString(),generation);
        for(Social device:new Social[]{client,second}){
            try{device.call("account","{}",device.epoch());throw new AssertionError("logout-all");}
            catch(Social.Failure e){check(e.status==401,"all device revocation");}
            device.forget();
        }
    }

    private static void archive(String owner)throws Exception{
        File dir=java.nio.file.Files.createTempDirectory("yuji-bk").toFile();
        try{
            File archive=new File(dir,"test.bk"),copy=new File(dir,"download.bk");
            byte[] media=new byte[AccountArchive.CHUNK+8192];new java.util.Random(91).nextBytes(media);
            JSONObject m=new JSONObject().put("kind","bird-assistant-local-backup").put("version",7)
                .put("notes",new JSONArray().put(new JSONObject().put("body","测试鸟鸣")))
                .put("media",new JSONArray().put(new JSONObject().put("id","media-0").put("extension",".wav")));
            JSONObject data=new JSONObject().put("manifest",m).put("paths",new JSONArray().put("test"));
            BookFile.write(archive,data,k->new ByteArrayInputStream(media),true,true);
            int[] phases={0};
            AccountArchive api=new AccountArchive(owner,client::token,(n,len)->phases[0]++);
            check(api.list().getJSONArray("items").length()==0,"backup not empty");
            AccountArchive interrupted=new AccountArchive(owner,()->{
                if(phases[0]>0)throw new Social.Failure(499);
                return client.token();
            },(n,len)->phases[0]++);
            try{interrupted.upload(archive,"");throw new AssertionError("missing cancellation");}
            catch(Social.Failure e){check(e.status==499,"cancel error");}
            check(api.list().getJSONArray("items").length()==0,"unfinished backup exposed");
            phases[0]=0;
            JSONObject saved=api.upload(archive,"");
            api.download(copy,saved);
            check(phases[0]==4&&java.nio.file.Files.mismatch(archive.toPath(),copy.toPath())<0,"bytes or parts");
            try(ShelfImport task=ShelfImport.account(new FileInputStream(copy),dir)){
                check(task.files.size()==1&&task.names.containsKey("bird-backup:media-0"),"staging");
                check(task.files.values().iterator().next().length()==media.length,"audio");
            }
            try{api.upload(archive,"");throw new AssertionError("stale head");}
            catch(Social.Failure e){check(e.status==409,"stale status");}
            try{
                new AccountArchive("bird_0123456789abcdef0123456789abcdef",client::token,(n,len)->{}).list();
                throw new AssertionError("identity mismatch");
            }catch(Social.Failure e){check(e.status==409,"owner status");}
            String id=saved.getString("id");
            saved.put("sha256","a".repeat(64));
            try{api.download(copy,saved);throw new AssertionError("bad digest accepted");}
            catch(IOException e){check(!copy.exists(),"quarantine");}
            JSONObject head=api.upload(archive,id);
            JSONObject newest=api.upload(archive,head.getString("id"));
            JSONArray rows=api.list().getJSONArray("items");
            check(rows.length()==2&&rows.getJSONObject(0).getString("id").equals(newest.getString("id")),"retention");
            for(int i=0;i<2;i++)api.delete(rows.getJSONObject(i).getString("id"));
            check(api.list().getJSONArray("items").length()==0,"cleanup");
            System.err.println("Account archive passed cancellation, retry, hash, owner, stale head, two versions and deletion");
        }finally{BookFile.erase(dir);}
    }

    private static String session(String op, JSONObject payload, String expected) throws Exception {
        boolean keep = !op.equals("pair") && runs != 1;
        disk.unavailable = runs == 2;
        if (keep) payload.put("remember", true);
        int generation = client.epoch();
        JSONObject account = client.call(op, payload.toString(), generation);
        String id = account.getString("id");
        String ticket = client.token();
        check(!account.toString().contains(ticket) && !account.has("refreshToken"), "grant in UI response");
        check(expected == null || expected.equals(id), "different identity");
        check(id.equals(client.call("account", "{}", generation).getString("id")), "wrong active account");
        if (runs == 0 || op.equals("pair")){
            cloud(ticket);
            live(id);
            writing(generation);
            accountTools(generation,id,op.equals("pair"));
            pictures(generation,id,op.equals("pair"));
        }
        if (runs == 0) {archive(id);film(id,generation);field(generation);ownObservations(generation,id);retrieve(generation,id);}
        if(op.equals("pair")){
            try{
                client.call("observationLibrary",new JSONObject().put("owner",id).put("offset",0).toString(),generation);
                throw new AssertionError("paired session unexpectedly has library access");
            }catch(Social.Failure e){check(e.status==403,"wrong scope status");}
        }
        int ttl = account.getInt("sessionSeconds");
        check(ttl > 0 && ttl <= (op.equals("pair") ? 3600 : 86400), "session lifetime");
        check(disk.exists() == (keep && !disk.unavailable), "unexpected storage");
        JSONObject unread=new JSONObject().put("owner",id);
        boolean service="1".equals(System.getenv("YUJI_TRACKED_TEST"));
        try {
            JSONObject cursor=client.call("unreadStamp",unread.toString(),generation);
            check(service&&disk.exists()&&cursor.length()==1&&cursor.has("latest"),"background check privacy");
        }catch(Social.Failure unavailable){
            check(disk.exists()?(!service&&unavailable.status==404):unavailable.status==403,"reminder capability");
        }
        if (disk.exists()) {
            restored(id, payload.getString("password"));
            ticket = client.token();
        }
        runs++;
        client.forget();
        check(!disk.exists(), "logout failed to clear storage");
        Social.revoke(ticket);
        check(client.token() == null && client.member() == null, "local grant survived logout");
        try {
            Social.list("account", ticket);
            throw new AssertionError("server grant survived logout");
        } catch (Social.Failure e) {
            check(e.status == 401, "could not verify revocation");
        }
        System.out.println("OK " + op);
        return id;
    }

    private static void concurrentRenew(JSONObject user) throws Exception {
        disk.unavailable = false;
        client.call("login", new JSONObject().put("account", "lake_58")
                .put("password", user.getString("password")).put("remember", true).toString(), client.epoch());
        int generation = client.epoch();
        String old = client.token();
        // Move only the in-memory access deadline. Keep the real server recording rotations.
        java.lang.reflect.Field f = Social.class.getDeclaredField("grant");
        f.setAccessible(true);
        ((JSONObject) f.get(client)).put("expires", 1);
        FutureTask<JSONObject> one = new FutureTask<>(()->client.call("renew","{}",generation));
        FutureTask<JSONObject> two = new FutureTask<>(()->client.call("renew","{}",generation));
        new Thread(one).start();
        new Thread(two).start();
        check(one.get().getBoolean("renewable") && two.get().getBoolean("renewable"), "renewal failed");
        check(!old.equals(client.token()) && disk.load().getString("access").equals(client.token()), "renew lost");
        client.call("account", "{}", generation);
        client.detach();
        disk.save(disk.load().put("until", 1));
        try {
            client.call("resume", "{}", client.epoch());
            throw new AssertionError("expired refresh accepted");
        } catch (Social.Failure error) {
            check(error.status == 401 && client.member() == null, "stale profile");
        }
        client.forget();
        System.out.println("OK renew");
    }

    public static void main(String[] args) throws Exception {
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in));
        JSONObject user = new JSONObject().put("username", "lake_58")
                .put("email", "lake_58@example.test").put("password", input.readLine());
        String id = session("register", user, null);
        for (String field : new String[]{"username", "email"}) {
            session("login", new JSONObject().put("account", user.getString(field))
                    .put("password", user.getString("password")), id);
        }
        concurrentRenew(user);
        devices(user,id);
        String original = input.readLine();
        check(!original.equals(id), "new account inherited the WeChat profile");
        session("pair", new JSONObject().put("code", input.readLine()), original);
        user.put("username", "oldbird99").put("email", "oldbird99@example.test").put("code", input.readLine());
        session("adopt", user, original);
        session("login", new JSONObject().put("account", "oldbird99")
                .put("password", user.getString("password")), original);
    }
}
