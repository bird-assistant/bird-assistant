package cn.yuji.field;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class Main extends Activity {
    static final String APP="https://appassets.androidplatform.net/";
    static final String PHOTO="[a-f0-9-]{36}\\.(jpg|png|webp)";
    static final int SELECT=31,CAMERA=32,EXPORT=33, FINDER=34, PERMIT=35;
    private final PhotoTiles tiles=new PhotoTiles(4*1024*1024);
    private static byte[] tile(File file)throws IOException{
        Bitmap bitmap=null;
        try{
            bitmap=ImageDecoder.decodeBitmap(ImageDecoder.createSource(file),(decoder,info,src)->{
                int[] size=PhotoTiles.dimensions(info.getSize().getWidth(),info.getSize().getHeight());
                decoder.setTargetSize(size[0],size[1]);
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            if(!bitmap.compress(bitmap.hasAlpha()?Bitmap.CompressFormat.PNG:Bitmap.CompressFormat.JPEG,82,out))
                throw new IOException();
            return out.toByteArray();
        }catch(OutOfMemoryError ex){throw new IOException("Thumbnail unavailable");}
        finally{if(bitmap!=null)bitmap.recycle();}
    }
    private String requested;
    private Clips.Player playback;
    private MediaReview review;
    void closedPlayer(Clips.Player old){if(playback==old){playback=null;clearClip();}}
    static final int PICTURE=36,AUDIO=37,VIDEO=38,DISCUSSION_PHOTO=39,SHELF=40,SHARE_JOURNAL=41,MIC_PERMIT=42,CAPTURE_PERMIT=43,IMPORT_SHELF=45;
    static final int ENCOUNTER_EXPORT=46,ENCOUNTER_MIC=47,ENCOUNTER_PHOTO=48,ENCOUNTER_AUDIO=49;
    private static final int SPEECH_PERMIT=53;
    private int speechGeneration=-1;
    private String speechId;
    private static final int DRAFT_REQUEST=54,DRAFT_FINDER=55,DRAFT_CAMERA=56;
    private String draftCapture;
    private int pickSession=-1;
    private String pickKind, encounterExport;
    private File playingCopy;
    private void clearClip(){
        if(playingCopy!=null){playingCopy.delete();playingCopy=null;}
    }
    static boolean privateMedia(String name){return name.matches(PHOTO)||name.matches(Clips.NAME);}
    static void references(Object value,Set<String> used)throws JSONException{
        if(value instanceof JSONObject){
            JSONObject row=(JSONObject)value;
            for(Iterator<String> it=row.keys();it.hasNext();)references(row.get(it.next()),used);
        }else if(value instanceof JSONArray){
            JSONArray list=(JSONArray)value;
            for(int i=0;i<list.length();i++)references(list.get(i),used);
        }else if(value instanceof String&&((String)value).startsWith("local/"))used.add((String)value);
    }
    @Override protected void onPause(){
        calls.pause();
        if(review!=null)review.pause();
        super.onPause();
    }
    @Override protected void onStart(){
        super.onStart();
        MessageCheck.visible(this,true);
        if(!lost&&stream!=null)stream.visible(true);
        if(!lost&&bookMix!=null)bookMix.active(true);
    }
    @Override protected void onStop(){
        if(stream!=null)stream.visible(false);
        if(bookMix!=null)bookMix.active(false);
        if(review!=null)review.dismiss();
        if(playback!=null){playback.dismiss();playback=null;}
        if(geo!=null)geo.finish("cancel");
        MessageCheck.visible(this,false);
        super.onStop();
    }
    final ReviewBatch reviewBatch=new ReviewBatch(this);
    final PhotoAnalysis analysis=new PhotoAnalysis();
    private void releaseModels(){analysis.close();}
    final ExecutorService worker=Executors.newSingleThreadExecutor(), internet=Executors.newFixedThreadPool(2);
    private MapAccess geo;
    private WebView view;
    private static final String PDF_NAME="yuji-[a-f0-9-]{36}[.]pdf";
    private String capture,export;
    private boolean ready,lost;
    private final List<String> queue=new ArrayList<>();
    private Social social;
    private ChatStream stream;
    private volatile boolean online;
    private final GuideCalls calls=new GuideCalls(this);
    @Override protected void onResume(){super.onResume();if(!lost)calls.resume();if(ready)event("systemTheme","");}
    @Override public void onConfigurationChanged(android.content.res.Configuration config){
        super.onConfigurationChanged(config);
        if(ready)event("systemTheme","");
    }
    // One queued replacement per channel. Fast drags must never starve login,
    // forum traffic or a new map of workers with obsolete viewport requests.
    private static ExecutorService views(int workers){
        return new ThreadPoolExecutor(workers,workers,20,TimeUnit.SECONDS,
            new ArrayBlockingQueue<Runnable>(1),new ThreadPoolExecutor.DiscardOldestPolicy());
    }
    private final ExecutorService terrain=views(2),cells=views(2),sightings=views(2);
    private final ViewportPipe viewport = new ViewportPipe();
    private volatile int latestTerrain,latestCells,latestRecords;
    private boolean latest(String kind,int id){
        return online&&geo.enabled&&id==("viewport".equals(kind)?latestTerrain:"cells".equals(kind)?latestCells:latestRecords);
    }
    private AtomicFile store;
    private FieldShelf shelf;
    private EncounterStore encounters;
    private BookHub hub;
    private BookMix bookMix;
    private MovieBridge films;
    private volatile boolean shelfBusy;
    private volatile ShelfVolumes volumes;
    private int volumeIndex=-1;
    private void shelfResult(String result){
        volumeIndex=-1;shelfBusy=false;event("shelfDone",result);
    }
    private ShelfImport imported;
    private volatile int archiveTicket;
    static byte[] read(InputStream stream,int limit) throws IOException {
        try(InputStream in=stream;ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[32768];
            for(int n;(n=in.read(buf))!=-1;){
                if(out.size()+n>limit) throw new IOException();
                out.write(buf,0,n);
            }
            return out.toByteArray();
        }
    }
    void event(String type,Object value) {
        String js="window.receive("+JSONObject.quote(type)+","+JSONObject.quote(String.valueOf(value))+")";
        runOnUiThread(()->{
            if(lost||isDestroyed()||isFinishing())return;
            if(ready)view.evaluateJavascript(js,null);else queue.add(js);
        });
    }
    private void error(String message){event("error",message);}
    // A process may be stopped after importing a photo but before a draft is written.
    // Never remove media after a parse/read failure or a different data format.
    private synchronized void cleanupUnreferenced(){
        try {
            String raw=new String(store.readFully(),StandardCharsets.UTF_8);
            JSONObject obj=new JSONObject(raw);
            obj.getJSONArray("records");
            Set<String> used=new HashSet<>();
            references(obj,used);shelf.retain(used);
            File[] list=getFilesDir().listFiles();
            if(list!=null) for(File file:list) {
                if(privateMedia(file.getName())&&!used.contains("local/"+file.getName())&&
                        System.currentTimeMillis()-file.lastModified()>86400000L)file.delete();
            }
        } catch(Exception ignored) {}
    }
    final PickerRequest pickerRequest=new PickerRequest();
    @Override protected void onSaveInstanceState(Bundle state){
        state.putInt("pickerRequest",pickerRequest.snapshot());
        super.onSaveInstanceState(state);state.putString("requested",requested);
        state.putString("capture",capture); state.putString("export",export);
    }
    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        if(state!=null)pickerRequest.restore(state.getInt("pickerRequest"));
        if(state!=null){requested=state.getString("requested");capture=state.getString("capture");export=state.getString("export");}
        social=new Social(new SessionVault(this));
        stream=new ChatStream(social,(stamp,data)->runOnUiThread(()->{
            if(online&&stream.current(stamp)&&data.optString("owner").equals(social.member()))event("chatPush",data);
        }));
        hub=new BookHub(this,social);
        bookMix=new BookMix(this,hub);
        films=new MovieBridge(this,social);
        shelf=new FieldShelf(getFilesDir());
        encounters=new EncounterStore(getFilesDir());
        store=new AtomicFile(new File(getFilesDir(),"field.json"));
        worker.execute(this::cleanupUnreferenced);
        File[] cached=getCacheDir().listFiles();
        if(cached!=null) for(File f:cached)
            if(f.getName().startsWith("yuji-archive-")&&f.isDirectory()&&System.currentTimeMillis()-f.lastModified()>86400000L)BookFile.erase(f);
            else if(f.getName().startsWith("forum-")||(f.getName().startsWith("yuji-archive-")||f.getName().matches("(yuji|capture)-"+PHOTO)||f.getName().matches(Transfers.CAPTURE_VIDEO)||f.getName().matches(Transfers.ENCOUNTER_EXPORT)||f.getName().matches(BookFile.NAME)||f.getName().matches(ReadingArchive.NAME)||f.getName().matches(JournalMovie.NAME)||f.getName().matches(PDF_NAME))&&System.currentTimeMillis()-f.lastModified()>86400000L) f.delete();
        FrameLayout root=new FrameLayout(this);
        geo=new MapAccess(this,m->event("fix",m));
        view=new WebView(this);
        root.addView(view);
        if(Build.VERSION.SDK_INT>=35){
            root.setOnApplyWindowInsetsListener((v,in)->{
                Insets p=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(p.left,p.top,p.right,p.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        view.setBackgroundColor(0xfff9f8f2);
        WebSettings s=view.getSettings();
        s.setAllowContentAccess(false);s.setAllowFileAccess(false);
        s.setJavaScriptEnabled(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSaveFormData(false);
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail){
                if(w==view&&!lost&&!isDestroyed())recover(root,w);
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                String url=req.getUrl().toString();
                try{
                    if(!url.startsWith(APP)||!req.getMethod().equals("GET")) throw new IOException();
                    String path=url.substring(APP.length());
                    if(path.startsWith("terrain/")){
                        if(!online || !geo.enabled || req.isForMainFrame()) throw new IOException();
                        int generation=social.epoch();
                        ViewportPipe.Frame picture=viewport.take(path,generation);
                        if(!online || !geo.enabled || generation!=social.epoch()) throw new IOException();
                        return response(picture.mime,new ByteArrayInputStream(picture.bytes));
                    }
                    if(path.startsWith("reader/")){
                        File f=hub.resource(path,false);
                        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(path.substring(path.lastIndexOf('.')+1));
                        return response(mime==null?"image/jpeg":mime,new FileInputStream(f));
                    }
                    if(!req.isForMainFrame()&&path.matches("tile/"+PHOTO)){
                        byte[] bytes=tiles.read(new File(getFilesDir(),path.substring(5)),Main::tile);
                        return response(bytes[0]==(byte)0x89?"image/png":"image/jpeg",new ByteArrayInputStream(bytes));
                    }
                    if(path.matches("local/"+PHOTO))
                        return response(path.endsWith(".png")?"image/png":path.endsWith(".webp")?"image/webp":"image/jpeg",new FileInputStream(new File(getFilesDir(),path.substring(6))));
                    if(path.matches("encounter/"+EncounterStore.PHOTO_SOURCE))
                        return response(path.endsWith(".png")?"image/png":path.endsWith(".webp")?"image/webp":"image/jpeg",new FileInputStream(encounters.sourceFile(path)));
                    if(online&&path.endsWith(".jpg")&&path.matches("staged/"+PHOTO)){
                        return response("image/jpeg",new ByteArrayInputStream(social.media.get(path.substring(7,path.length()-4))));
                    }
                    if(path.startsWith("api/") && online){
                        int generation=social.epoch();
                        byte[] bytes=social.picture(path.substring(3),generation);
                        if(generation!=social.epoch()||!online)throw new IOException();
                        return response("image/jpeg",new ByteArrayInputStream(bytes));
                    }
                    if(!path.matches("[a-z0-9-]+\\.(js|html|css|txt|jpg|json|png|ttf)")) throw new IOException();
                    String mime=path.endsWith("ttf")?"font/ttf":path.endsWith("png")?"image/png":path.endsWith("jpg")?"image/jpeg":
                            path.endsWith("css")?"text/css":path.endsWith("js")?"application/javascript":
                            path.endsWith("json")?"application/json":path.endsWith("html")?"text/html":"text/plain";
                    return response(mime,getAssets().open(path));
                }catch(Exception e){
                    return new WebResourceResponse("text/plain","UTF-8",404,"Unavailable",null,new ByteArrayInputStream(new byte[0]));
                }
            }
        });
        view.addJavascriptInterface(new Bridge(),"Field");
        view.loadUrl(APP+"index.html");
    }
    // Never replay a mutation into a fresh page after WebView has lost its renderer.
    private void recover(FrameLayout root,WebView dead){
        lost=true;ready=false;queue.clear();
        root.removeView(dead);
        dead.destroy();
        calls.pause();
        if(review!=null)review.dismiss();
        if(playback!=null){playback.dismiss();playback=null;}
        if(bookMix!=null)bookMix.active(false);
        if(stream!=null)stream.visible(false);
        if(geo!=null)geo.finish(null);
        if(isFinishing())return;
        int space=Math.round(24*getResources().getDisplayMetrics().density);
        ScrollView page=new ScrollView(this);
        page.setFillViewport(true);
        page.setBackgroundColor(0xff123f35);
        LinearLayout panel=new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER_VERTICAL);
        panel.setPadding(space,space,space,space);
        TextView title=new TextView(this);
        title.setText("羽迹 · 页面已中断");
        title.setTextSize(23);title.setTextColor(Color.WHITE);
        TextView note=new TextView(this);
        note.setText("请重新打开并检查最近保存的内容。未保存的改动可能丢失。如果刚刚提交了内容，请先核对再重试。");
        note.setTextSize(16);note.setTextColor(0xffe0eee5);
        note.setPadding(0,space,0,space);note.setLineSpacing(0,1.3f);
        Button open=new Button(this);
        open.setText("重新打开羽迹");
        open.setOnClickListener(v->{v.setEnabled(false);recreate();});
        panel.addView(title);panel.addView(note);panel.addView(open);
        page.addView(panel);root.addView(page);
        open.requestFocus();
    }
    static WebResourceResponse response(String mime,InputStream in){
        Map<String,String> h=new HashMap<>();
        h.put("Cache-Control","no-store"); h.put("X-Content-Type-Options","nosniff");
        return new WebResourceResponse(mime,mime.startsWith("image/")?null:"UTF-8",200,"OK",h,in);
    }
    @Override public void onBackPressed(){
        if(playback!=null&&playback.isShown()){playback.dismiss();return;}
        if(!ready) {finish();return;}
        view.evaluateJavascript("window.back()",ret->{if("false".equals(ret)) finish();});
    }
    @Override protected void onDestroy(){
        calls.pause();
        reviewBatch.shutdown();
        if(review!=null)review.dismiss();
        discardArchive();
        clearStagedBook();clearClip();
        geo.enabled=false;viewport.clear();geo.finish(null);
        films.stop();online=false;stream.destroy();social.detach();
        hub.close();terrain.shutdownNow();cells.shutdownNow();sightings.shutdownNow();internet.shutdownNow();worker.execute(this::releaseModels);worker.shutdown();
        if(!lost){view.removeJavascriptInterface("Field");view.destroy();}
        tiles.clear();super.onDestroy();
    }
    @Override public void onTrimMemory(int level){
        super.onTrimMemory(level);
        if(level>=TRIM_MEMORY_RUNNING_LOW)tiles.clear();
        if(!worker.isShutdown()&&level>=TRIM_MEMORY_RUNNING_LOW) worker.execute(this::releaseModels);
    }
    private String capturePermissionsJson(){
        boolean cam=checkSelfPermission(android.Manifest.permission.CAMERA)==android.content.pm.PackageManager.PERMISSION_GRANTED;
        boolean mic=checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==android.content.pm.PackageManager.PERMISSION_GRANTED;
        try{return new JSONObject().put("camera",cam).put("mic",mic).toString();}
        catch(JSONException e){return "{\"camera\":false,\"mic\":false}";}
    }
    private void select(String action){
        if("album".equals(action)){pick(false);return;}
        if("tray".equals(action)){openFinder(action);return;}
        if("record".equals(action)||"narrate".equals(action)){
            if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                requested=action;
                requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},MIC_PERMIT);return;
            }
            try{showReview(new SoundRecorder(this,"narrate".equals(action)?"insert":"sound"));}
            catch(Exception|OutOfMemoryError ex){error("无法打开现场录音");}
            return;
        }
        if(checkSelfPermission(android.Manifest.permission.CAMERA)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
            requested=action;
            requestPermissions(new String[]{android.Manifest.permission.CAMERA},PERMIT);return;
        }
        if("system".equals(action)){pick(true);return;}
        openFinder(action);
    }
    private void openFinder(String action){
        try{
            capture="capture-"+UUID.randomUUID()+".jpg";
            worker.execute(this::releaseModels);
            LiveReview.allow(online?social:null,capture);
            startActivityForResult(new Intent(this,Viewfinder.class).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION).putExtra("dest",capture)
                .putExtra("live","live".equals(action))
                .putExtra("field",true).putExtra("night",nightPalette)
                .putExtra("quick",!"finder".equals(action))
                .putExtra("tray","tray".equals(action)),FINDER);
        }catch(Exception ex){capture=null;error("无法打开取景器，请选择系统相机或相册。");}
    }
    // Camera results use a separate flow from recognition. Only a confirmed
    // result may become an attachment in the same signed-in draft.
    private void cancelDraftCapture(String reason){
        int epoch=pickSession;pickSession=-1;pickKind=null;
        if(draftCapture!=null){
            revokeUriPermission(Transfers.uri(draftCapture),3);
            new File(getCacheDir(),draftCapture).delete();draftCapture=null;
        }
        if(online&&epoch==social.epoch())event("attachment",reason);
    }
    private void openDraftPicker(){
        try{
            MediaPicker.open(this,("photo".equals(pickKind)?"image":pickKind)+"/*",DISCUSSION_PHOTO,false);
        }catch(Exception e){cancelDraftCapture("error");}
    }
    private void startDraftCapture(boolean system){
        if(!online||pickSession!=social.epoch()){cancelDraftCapture("");return;}
        try{
            boolean audio="audio".equals(pickKind),video="video".equals(pickKind);
            String permission=audio?android.Manifest.permission.RECORD_AUDIO:android.Manifest.permission.CAMERA;
            if(checkSelfPermission(permission)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                requestPermissions(new String[]{permission},DRAFT_REQUEST);return;
            }
            if(audio){
                showReview(new SoundRecorder(this,"attachment"));return;
            }
            draftCapture="capture-"+UUID.randomUUID()+(video?".mp4":".jpg");
            if(!video&&!system){
                worker.execute(this::releaseModels);
                startActivityForResult(new Intent(this,Viewfinder.class).putExtra("dest",draftCapture)
                    .putExtra("attachment",true),DRAFT_FINDER);
                return;
            }
            if(!new File(getCacheDir(),draftCapture).createNewFile())throw new IOException();
            Uri dest=Transfers.uri(draftCapture);
            Intent camera=new Intent(video?MediaStore.ACTION_VIDEO_CAPTURE:MediaStore.ACTION_IMAGE_CAPTURE)
                .putExtra(MediaStore.EXTRA_OUTPUT,dest)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if(video)camera.putExtra(MediaStore.EXTRA_DURATION_LIMIT,10)
                .putExtra(MediaStore.EXTRA_SIZE_LIMIT,16L*1024*1024);
            camera.setClipData(ClipData.newRawUri("拍摄附件",dest));
            startActivityForResult(camera,DRAFT_CAMERA);
        }catch(Exception|OutOfMemoryError e){cancelDraftCapture("unavailable");}
    }
    void draftRecording(short[] samples,int rate){
        if(samples==null){cancelDraftCapture("");return;}
        int generation=pickSession;pickSession=-1;
        if(!online||generation!=social.epoch())return;
        worker.execute(()->{
            File tmp=null;
            try{
                tmp=File.createTempFile("forum-",".wav",getCacheDir());
                try(FileOutputStream out=new FileOutputStream(tmp)){out.write(WavSegment.encode(samples,rate));}
                finishAttachment(null,tmp,"audio",generation);tmp=null;
            }catch(Exception|OutOfMemoryError e){
                if(generation==social.epoch())event("attachment","error");
            }finally{if(tmp!=null)tmp.delete();}
        });
    }
    private void finishAttachment(Uri selected,File source,String kind,int generation){
        Bitmap bitmap=null;File clip=null;
        try{
            if(!online||generation!=social.epoch()||isDestroyed()||isFinishing())return;
            if(!"photo".equals(kind)){
                JSONObject preview=new JSONObject();
                clip=source==null?DiscussionMedia.readClip(this,selected,kind,preview):
                        DiscussionMedia.copyClip(this,null,source,kind,preview,"video".equals(kind)?"mp4":"wav");
                synchronized(social){
                    if(online&&social.epoch()==generation&&!isDestroyed()){
                        event("attachment",social.media.addClip(clip,kind,preview.toString()));clip=null;
                    }
                }
                return;
            }
            bitmap=decode(source==null?ImageDecoder.createSource(getContentResolver(),selected):ImageDecoder.createSource(source));
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            if(!bitmap.compress(Bitmap.CompressFormat.JPEG,88,out))throw new IOException();
            synchronized(social){
                if(online&&social.epoch()==generation&&!isDestroyed())event("attachment",social.media.add(out.toByteArray()));
            }
        }catch(Exception|OutOfMemoryError e){
            if(generation==social.epoch())event("attachment","error");
        }finally{
            if(bitmap!=null)bitmap.recycle();
            if(source!=null)source.delete();
            if(clip!=null)clip.delete();
        }
    }
    private static final int MESSAGE_PERMISSION=59;
    private int messageGeneration;
    private long messageBaseline;
    private String messageOwner;
    private boolean messageBusy;
    private void enableChecks(){
        try{
            if(!online||messageGeneration!=social.epoch()||messageOwner==null||
                    !messageOwner.equals(social.member())||!social.saved())event("reminders","stale");
            else if(!MessageCheck.permission(this))event("reminders","blocked");
            else event("reminders",MessageCheck.enable(this,messageOwner,messageBaseline)?"on":"blocked");
        }catch(RuntimeException unavailable){event("reminders","unavailable");}
        finally{messageBusy=false;messageOwner=null;}
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        // Keep every permission code in the same switch so a duplicate
        // (previously location and notifications) is a compile error.
        switch(code){
        case MESSAGE_PERMISSION:{
            if(messageBusy)enableChecks();
            return;
        }
        case DRAFT_REQUEST:{
            event("perms",capturePermissionsJson());
            if(results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)startDraftCapture(false);
            else cancelDraftCapture("denied");
            return;
        }
        case SPEECH_PERMIT:{
            if(speechId==null)return;
            if(results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)beginSpeech();
            else finishSpeech(speechId,null,1);
            return;
        }
        case MapAccess.PERMISSION:{geo.listen();return;}
        case CAPTURE_PERMIT:{event("perms",capturePermissionsJson());return;}
        case ENCOUNTER_MIC:{
            event("perms",capturePermissionsJson());
            if(results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED){
                try{showReview(new SoundRecorder(this,"encRecord"));}
                catch(Exception|OutOfMemoryError ex){event("encMedia","{\"error\":\"无法打开现场录音\"}");}
            }else event("micDenied","");
            return;
        }
        case MIC_PERMIT:{
            event("perms",capturePermissionsJson());
            String action=requested;requested=null;
            if(("record".equals(action)||"narrate".equals(action))&&results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)select(action);
            else if("narrate".equals(action))error("没有麦克风权限，仍可导入录音。");
            else event("micDenied","");
            return;
        }
        case PERMIT:{
            event("perms",capturePermissionsJson());
            String action=requested;requested=null;
            if(action!=null&&results.length>0&&results[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)select(action);
            else event("denied","");
            return;
        }
        default:return;
        }
    }
    private void pick(boolean camera){
        try{
            if(!camera){
                MediaPicker.open(this,"image/*",SELECT,false);
                return;
            }
            capture="capture-"+UUID.randomUUID()+".jpg";
            if(!new File(getCacheDir(),capture).createNewFile())throw new IOException();
            Uri dest=Transfers.uri(capture);
            Intent i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,dest)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("拍摄",dest));
            startActivityForResult(i,CAMERA);
        }catch(Exception e){
            if(camera&&capture!=null)new File(getCacheDir(),capture).delete();
            error("无法打开系统应用，请尝试从相册选择。");
        }
    }
    Bitmap decode(ImageDecoder.Source source) throws IOException {
        return ImageDecoder.decodeBitmap(source,(decoder,info,src)->{
            Size size=info.getSize();
            int w=size.getWidth(),h=size.getHeight(),max=Math.max(w,h);
            if(w<1||h<1||max>40000) throw new IllegalArgumentException();
            if(max>1800)decoder.setTargetSize(Math.max(1,w*1800/max),Math.max(1,h*1800/max));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
        });
    }
    // Temporary picker grant only. Never persist the original URI or read GPS.
    private volatile Uri photoGrant;
    private volatile String grantedPhoto;
    private boolean nightPalette;
    private void inspectTime(String photo){
        Uri selected=photoGrant;
        if(selected==null||!photo.equals(grantedPhoto)){event("photoClock","");return;}
        worker.execute(()->{
            String clock="";
            try(InputStream in=getContentResolver().openInputStream(selected)){
                android.media.ExifInterface exif=new android.media.ExifInterface(in);
                String raw=exif.getAttribute(android.media.ExifInterface.TAG_DATETIME_ORIGINAL);
                String zone=exif.getAttribute("OffsetTimeOriginal");
                clock=PhotoClock.parse(raw,zone);
            }catch(Exception ignored){}
            event("photoClock",photo.equals(grantedPhoto)&&selected==photoGrant?clock:"");
        });
    }
    private void process(ImageDecoder.Source src,String sample) {
        process(src,sample,false);
    }
    private void process(ImageDecoder.Source src,String sample,boolean insert){
        process(src,sample,insert,null,null);
    }
    private void process(ImageDecoder.Source src,String sample,boolean insert,Bitmap frame,JSONObject detail){
        process(src,sample,insert,frame,detail,null);
    }
    private void process(ImageDecoder.Source src,String sample,boolean insert,Bitmap frame,JSONObject detail,Uri grant){
        event(insert?"importing":"busy","");
        worker.execute(()->{
            Bitmap bitmap=null;
            File out=null;
            try {
                bitmap=frame!=null?frame:decode(src);
                String path=sample;
                if(path==null){
                    String name=UUID.randomUUID()+".jpg";
                    out=new File(getFilesDir(),name);
                    try(FileOutputStream stream=new FileOutputStream(out)){
                        if(!bitmap.compress(Bitmap.CompressFormat.JPEG,90,stream)) throw new IOException();
                    }
                    path="local/"+name;
                }
                if(insert){
                    event("insert",new JSONObject().put("type","photo").put("src",path)
                        .put("width",bitmap.getWidth()).put("height",bitmap.getHeight()));return;
                }
                grantedPhoto=path;photoGrant=grant;
                event("photo",analysis.inspect(getAssets(),bitmap,path).put("videoFrame",detail));
            } catch(Exception|OutOfMemoryError e){
                if(out!=null)out.delete();
                error("照片读取或保存失败。请检查存储空间，或换一张照片。");
            } finally {if(bitmap!=null)bitmap.recycle();}
        });
    }
    private void beginSpeech(){
        if(speechId==null)return;
        if(!online||speechGeneration!=social.epoch()||social.token()==null||review!=null||isFinishing()){
            cancelSpeech(speechId);return;
        }
        try{
            if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},SPEECH_PERMIT);
            }else showReview(new SoundRecorder(this,"speech:"+speechId));
        }catch(RuntimeException|OutOfMemoryError unavailable){finishSpeech(speechId,null,1);}
    }
    void cancelSpeech(String id){finishSpeech(id,null,0);}
    private void finishSpeech(String id,JSONObject result,int code){
        if(id==null||!id.equals(speechId))return;
        speechId=null;
        if(isDestroyed()||!online||speechGeneration!=social.epoch())return;
        try{
            if(result==null)result=new JSONObject().put("error",code);
            event("speech",result.put("requestId",id));
        }catch(JSONException ignored){}
    }
    void transcribe(String id,short[] pcm,int rate){
        int generation=speechGeneration;
        if(!id.equals(speechId)||!online||generation!=social.epoch())return;
        try{event("speech",new JSONObject().put("requestId",id).put("pending",true));}catch(JSONException ignored){}
        internet.execute(()->{
            try{
                JSONObject result=social.dictate(id,pcm,rate,generation);
                runOnUiThread(()->finishSpeech(id,result,0));
            }catch(Exception|OutOfMemoryError e){
                int status=e instanceof Social.Failure?((Social.Failure)e).status:502;
                runOnUiThread(()->finishSpeech(id,null,status));
            }finally{java.util.Arrays.fill(pcm,(short)0);}
        });
    }
    private void showReview(MediaReview dialog){
        review=dialog;
        dialog.setOnDismissListener(d->{if(review==dialog)review=null;});
        try{dialog.show();}catch(RuntimeException e){dialog.dismiss();throw e;}
    }
    private synchronized void discardArchive(){
        if(imported!=null)imported.close();
        imported=null;
    }
    private static void checkImages(ShelfImport pending)throws IOException{
        for(Map.Entry<String,File> entry:pending.files.entrySet()){
            if(!entry.getKey().substring(6).matches(PHOTO))continue;
            BitmapFactory.Options opt=new BitmapFactory.Options();
            opt.inJustDecodeBounds=true;
            BitmapFactory.decodeFile(entry.getValue().getPath(),opt);
            if(opt.outWidth<1||opt.outHeight<1||(long)opt.outWidth*opt.outHeight>50000000)
                throw new IOException();
        }
    }
    private void importArchive(Uri uri){
        if(uri==null||!"content".equals(uri.getScheme())||Transfers.AUTH.equals(uri.getAuthority())){
            shelfBusy=false;event("archiveReady","cancel");return;
        }
        worker.execute(()->{
            ShelfImport pending=null;
            try{
                try(BufferedInputStream source=new BufferedInputStream(getContentResolver().openInputStream(uri))){
                    source.mark(8);int lead=source.read();source.reset();
                    pending=lead=='B'?ShelfImport.account(source,getCacheDir()):ShelfImport.open(source,getCacheDir());
                }
                checkImages(pending);
                synchronized(Main.this){
                    if(isFinishing()||isDestroyed())return;
                    discardArchive();imported=pending;pending=null;
                    event("archiveReady",imported.token);
                }
            }catch(Exception|OutOfMemoryError ex){event("archiveReady","failed");}
            finally{
                if(pending!=null)pending.close();
                shelfBusy=false;
            }
        });
    }
    // The system picker owns the destination. No new storage permissions,
    // shared cache file, or URL handed to another app, even for chat media.
    private static final int MATERIAL_EXPORT=57;
    private MaterialExport material;
    private static final class MaterialExport {
        final int generation;
        File local;
        byte[] remote;
        MaterialExport(int generation){this.generation=generation;}
        boolean active(Social social){return generation<0||generation==social.epoch();}
        InputStream stream()throws IOException{
            return local!=null?new FileInputStream(local):new ByteArrayInputStream(remote);
        }
    }
    private void chooseMaterial(MaterialExport job,String ext){
        if(isDestroyed()||isFinishing()||material!=job)return;
        try{
            if(!job.active(social))throw new IOException();
            String mime;
            switch(ext){
                case "jpg":mime="image/jpeg";break;
                case "png":case "webp":mime="image/"+ext;break;
                case "mp4":mime="video/mp4";break;
                case "mov":mime="video/quicktime";break;
                case "mp3":mime="audio/mpeg";break;
                case "m4a":mime="audio/mp4";break;
                case "aac":case "wav":case "ogg":mime="audio/"+ext;break;
                default:throw new IOException();
            }
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime)
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"羽迹素材-"+System.currentTimeMillis()+"."+ext),
                MATERIAL_EXPORT);
        }catch(Exception e){material=null;event("material","无法打开保存窗口，请重试");}
    }
    private void writeMaterial(int status,Intent data){
        MaterialExport job=material;material=null;
        Uri dst=data==null?null:data.getData();
        if(status!=RESULT_OK){event("material","");return;}
        if(job==null||!job.active(social)||dst==null||!"content".equals(dst.getScheme())||
                Transfers.AUTH.equals(dst.getAuthority())){
            event("material","保存已中断，请重新选择");return;
        }
        worker.execute(()->{
            try(InputStream in=job.stream();OutputStream out=getContentResolver().openOutputStream(dst,"wt")){
                if(out==null)throw new IOException();
                byte[] buf=new byte[32768];
                for(int n;(n=in.read(buf))!=-1;){
                    if(!job.active(social))throw new IOException();
                    out.write(buf,0,n);
                }
            }catch(Exception e){event("material","保存失败，请检查可用空间与保存位置");return;}
            event("material","ok");
        });
    }
    @Override protected void onActivityResult(int rawCode,int status,Intent data){
        super.onActivityResult(rawCode,status,data);
        final int code=pickerRequest.consume(rawCode);
        if(code==PickerRequest.IGNORE)return;
        // Keep the result codes in one switch. A duplicate used to consume the
        // journal picker result in the outbound share chooser's cancel path.
        switch(code){
        case ReviewBatch.REQUEST:reviewBatch.picked(status,data);return;
        case MATERIAL_EXPORT:writeMaterial(status,data);return;
        case ENCOUNTER_PHOTO:case ENCOUNTER_AUDIO:{
            Uri uri=MediaPicker.result(data);
            if(status!=RESULT_OK||uri==null||!"content".equals(uri.getScheme())||Transfers.AUTH.equals(uri.getAuthority())){
                event("encMedia","{\"cancel\":true}");return;
            }
            final String kind=code==ENCOUNTER_PHOTO?"photo":"audio";
            worker.execute(()->{
                JSONObject out=new JSONObject();
                Bitmap bitmap=null;
                try{
                    if("photo".equals(kind)){
                        bitmap=decode(ImageDecoder.createSource(getContentResolver(),uri));
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                        if(!bitmap.compress(Bitmap.CompressFormat.JPEG,92,bytes))throw new IOException("照片编码失败");
                        JSONObject kept=encounters.preserveStream(new ByteArrayInputStream(bytes.toByteArray()),"photo");
                        JSONObject inspected=analysis.inspect(getAssets(),bitmap,kept.getString("path"));
                        out.put("kind","photo").put("kept",kept).put("analysis",inspected)
                           .put("width",bitmap.getWidth()).put("height",bitmap.getHeight());
                    }else{
                        JSONObject kept=encounters.preserveStream(getContentResolver().openInputStream(uri),"audio");
                        int durMs=0;
                        try{
                            android.media.MediaMetadataRetriever mmr=new android.media.MediaMetadataRetriever();
                            try{
                                mmr.setDataSource(encounters.sourceFile(kept.getString("path")).getAbsolutePath());
                                String d=mmr.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION);
                                if(d!=null)durMs=Math.max(0,Integer.parseInt(d));
                            }finally{mmr.release();}
                        }catch(Exception ignored){}
                        out.put("kind","audio").put("kept",kept).put("durationMs",durMs);
                    }
                }catch(Exception|OutOfMemoryError e){
                    try{out.put("error",e.getMessage()!=null?e.getMessage():"无法读取所选素材");}catch(JSONException ignored){}
                }finally{if(bitmap!=null)bitmap.recycle();}
                event("encMedia",out);
            });
            return;
        }
        case ENCOUNTER_EXPORT:{
            Uri dest=data==null?null:data.getData();
            File staged=encounterExport==null?null:new File(getCacheDir(),encounterExport);
            encounterExport=null;
            if(status!=RESULT_OK||dest==null||staged==null||!staged.isFile()||!"content".equals(dest.getScheme())||Transfers.AUTH.equals(dest.getAuthority())){
                if(staged!=null)staged.delete();
                event("encExport","cancel");return;
            }
            worker.execute(()->{
                boolean ok=false;
                try(InputStream in=new FileInputStream(staged);OutputStream out=getContentResolver().openOutputStream(dest,"wt")){
                    byte[] buf=new byte[32768];for(int n;(n=in.read(buf))!=-1;)out.write(buf,0,n);
                    ok=true;
                }catch(Exception ignored){ok=false;}
                finally{staged.delete();}
                event("encExport",ok?"saved":"failed");
            });
            return;
        }
        case MediaReview.VIDEO_FRAME:case MediaReview.SOUND:{
            Uri uri=MediaPicker.result(data);
            if(status!=RESULT_OK){event("cancel","");return;}
            if(!MediaReview.valid(uri)){error("请选择本机文件");return;}
            try{
                if(code==MediaReview.SOUND)showReview(new SoundReview(this,uri,null,0,0,false));
                else showReview(new VideoReview(this,uri,(frame,detail)->process(null,null,false,frame,detail)));
            }catch(Exception|OutOfMemoryError ex){error("无法打开所选媒体");}
            return;
        }
        case SHARE_JOURNAL:event("cancel","");return;
        case BookHub.PICK:hub.picked(status==RESULT_OK&&data!=null?data.getData():null);return;
        case IMPORT_SHELF:
            importArchive(status==RESULT_OK&&data!=null?data.getData():null);
            return;
        case SHELF:{
            Uri dest=data==null?null:data.getData();
            final ShelfVolumes plan=volumes;
            final int index=volumeIndex;
            if(status!=RESULT_OK||dest==null||!"content".equals(dest.getScheme())||Transfers.AUTH.equals(dest.getAuthority())){
                shelfResult("cancel");return;
            }
            if(plan==null||index<0||index>=plan.count()){shelfResult("failed");return;}
            worker.execute(()->{
                boolean ok=false;
                try(OutputStream out=getContentResolver().openOutputStream(dest,"wt")){
                    plan.write(index,out);ok=true;
                }catch(Exception e){ok=false;}
                shelfResult(ok?"saved":"failed");
            });
            return;
        }
        }
        if(code==DISCUSSION_PHOTO||code==DRAFT_CAMERA||code==DRAFT_FINDER){
            if(pickSession!=social.epoch()||!online){cancelDraftCapture("");return;}
            File file=draftCapture==null?null:new File(getCacheDir(),draftCapture);
            if(file!=null)revokeUriPermission(Transfers.uri(draftCapture),3);
            if(code==DRAFT_FINDER&&(status==Viewfinder.SYSTEM||status==Viewfinder.PICKER)){
                if(file!=null)file.delete();
                draftCapture=null;
                if(status==Viewfinder.SYSTEM)startDraftCapture(true);
                else openDraftPicker();
                return;
            }
            if(status!=RESULT_OK){cancelDraftCapture("");return;}
            Uri selected=MediaPicker.result(data);
            if(file!=null&&file.length()==0){file.delete();file=null;}
            if(file==null&&(selected==null||!"content".equals(selected.getScheme())||
                    Transfers.AUTH.equals(selected.getAuthority()))){cancelDraftCapture("error");return;}
            final File source=file;
            int generation=pickSession;pickSession=-1;String kind=pickKind;
            draftCapture=pickKind=null;
            worker.execute(()->finishAttachment(selected,source,kind,generation));
            return;
        }
        if(code==FINDER){
            LiveReview.allow(null,null);
            if(capture==null){error("拍摄已中断，请重试。");return;}
            File f=new File(getCacheDir(),capture);capture=null;
            if(status==RESULT_OK&&f.isFile()){
                process(ImageDecoder.createSource(f),null);worker.execute(f::delete);return;
            }
            f.delete();
            if(status==Viewfinder.ROUTE&&data!=null){
                event("cameraRoute",data.getStringExtra("route"));return;
            }
            if(status==Viewfinder.USE&&data!=null){
                File chosen=new CameraTray(getFilesDir()).find(data.getStringExtra("item"));
                if(chosen==null){error("素材已不可用，请重新选择");return;}
                try{
                    if(chosen.getName().endsWith(".jpg")){
                        process(ImageDecoder.createSource(chosen),null);
                    }else if(chosen.getName().endsWith(".mp4")){
                        showReview(new VideoReview(this,Uri.fromFile(chosen),(frame,detail)->process(null,null,false,frame,detail)));
                    }else{
                        // Only app-private camera clips. Use the same independent copy as an import.
                        event("cameraSound","");
                        showReview(new SoundReview(this,Uri.fromFile(chosen),null,0,0,false));
                    }
                }catch(Exception|OutOfMemoryError ex){error("未能打开素材，原件仍在复核素材中");}
                return;
            }
            if(status==Viewfinder.SYSTEM){select("system");return;}
            if(status==Viewfinder.PICKER){pick(false);return;}
            event("cancel","");return;
        }
        Uri src=code==EXPORT?(data==null?null:data.getData()):MediaPicker.result(data);
        if(code==CAMERA && capture!=null) revokeUriPermission(Transfers.uri(capture),3);
        if(status!=RESULT_OK){
            if(code==CAMERA&&capture!=null)new File(getCacheDir(),capture).delete();
            if(code==EXPORT&&export!=null)new File(getCacheDir(),export).delete();
            event("cancel","");return;
        }
        if(code==CAMERA&&capture!=null){
            File f=new File(getCacheDir(),capture);
            process(ImageDecoder.createSource(f),null);
            worker.execute(f::delete);
            capture=null;return;
        }
        if(src==null||!"content".equals(src.getScheme())||Transfers.AUTH.equals(src.getAuthority())){
            error("无法使用该文件。");return;
        }
        if(code==AUDIO||code==VIDEO){
            event("importing","");
            worker.execute(()->{
                try{event("insert",Clips.copy(this,src,code==VIDEO));}
                catch(Exception|OutOfMemoryError e){error("未能导入。请检查格式、时长和剩余空间，文件应在 48 MB 以内。");}
            });
            return;
        }
        if(code==PICTURE){
            try{process(ImageDecoder.createSource(getContentResolver(),src),null,true);}
            catch(RuntimeException e){error("无法读取这张照片");}
            return;
        }
        if(code==SELECT){
            try{process(ImageDecoder.createSource(getContentResolver(),src),null,false,null,null,src);}
            catch(RuntimeException ex){error("无法读取这张照片，请重新选择。");}
        }
        if(code==EXPORT&&export!=null){
            File f=new File(getCacheDir(),export);
            worker.execute(()->{
                try(InputStream in=new FileInputStream(f); OutputStream out=getContentResolver().openOutputStream(src,"wt")){
                    byte[] buf=new byte[32768];for(int n;(n=in.read(buf))!=-1;)out.write(buf,0,n);
                }catch(Exception ex){error("导出失败，请换一个保存位置。");return;}
                finally{f.delete();}
                event("saved","");
            });
        }
    }
    void give(File file,boolean share){
        boolean reading=file.getName().matches(ReadingArchive.NAME);
        boolean whole=reading||file.getName().matches(BookFile.NAME);
        boolean film=file.getName().matches(JournalMovie.NAME);
        boolean pdf=file.getName().endsWith(".pdf");
        String type=pdf?"application/pdf":film?"video/mp4":whole?"application/octet-stream":"image/jpeg";
        try {
            if(share){
                Uri uri=Transfers.uri(file.getName());
                Intent i=new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM,uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("羽迹手帐",uri));
                startActivityForResult(Intent.createChooser(i,"分享手帐"),SHARE_JOURNAL);
            }else{
                export=file.getName();
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(type)
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,reading?"羽迹阅读资料.birdreading":pdf?"羽迹手帐.pdf":film?"羽迹手帐.mp4":whole?"羽迹手帐.birdjournal":"羽迹手帐.jpg"),EXPORT);
            }
        }catch(Exception ex){file.delete();error("无法打开分享或保存窗口。");}
    }
    // Only app-generated, short-lived JPEGs are staged. The bridge serializes
    // pages so the Java heap does not need to hold the whole book in memory.
    private final ArrayList<File> stagedBook=new ArrayList<>();
    private void clearStagedBook(){
        synchronized(stagedBook){
            for(File file:stagedBook)file.delete();
            stagedBook.clear();
        }
    }
    private void shareBook(ArrayList<File> files){
        try{
            if(isFinishing()||isDestroyed())throw new IOException();
            ArrayList<Uri> uris=new ArrayList<>();
            for(File f:files){
                if(!f.isFile())throw new IOException();
                uris.add(Transfers.uri(f.getName()));
            }
            ClipData grant=ClipData.newRawUri("羽迹手帐",uris.get(0));
            for(int i=1;i<uris.size();i++)grant.addItem(new ClipData.Item(uris.get(i)));
            Intent share=new Intent(Intent.ACTION_SEND_MULTIPLE).setType("image/jpeg")
                .putParcelableArrayListExtra(Intent.EXTRA_STREAM,uris)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            share.setClipData(grant);
            startActivityForResult(Intent.createChooser(share,"分享整本手帐"),SHARE_JOURNAL);
        }catch(Exception e){
            for(File f:files)f.delete();
            error("无法打开分享窗口。");
        }
    }
    // Resolve only a reviewed draft belonging to the current birding account.
    // Never accept arbitrary local paths from a composer command.
    private JSONObject stageImportedPost(String owner,JSONObject request)throws Exception{
        if(!owner.equals(request.optString("owner")))throw new Social.Failure(403);
        JSONArray drafts=new JSONObject(new String(store.readFully(),StandardCharsets.UTF_8)).optJSONArray("wechatPosts");
        JSONObject draft=null;
        if(drafts!=null)for(int i=0;i<drafts.length();i++){
            JSONObject row=drafts.getJSONObject(i);
            if(owner.equals(row.optString("owner"))&&request.getString("id").equals(row.getString("id"))){draft=row;break;}
        }
        if(draft==null)throw new Social.Failure(404);
        JSONArray pictures=draft.getJSONArray("images"),staged=new JSONArray();
        if(pictures.length()>9)throw new Social.Failure(422);
        boolean ok=false;
        try{
            for(int i=0;i<pictures.length();i++){
                String path=pictures.getJSONObject(i).getString("src");
                if(!path.matches("local/"+PHOTO))throw new IOException();
                Bitmap b=decode(ImageDecoder.createSource(new File(getFilesDir(),path.substring(6))));
                try{
                    ByteArrayOutputStream out=new ByteArrayOutputStream();
                    if(!b.compress(Bitmap.CompressFormat.JPEG,88,out))throw new IOException();
                    staged.put(new JSONObject().put("kind","photo").put("key",social.media.add(out.toByteArray())));
                }finally{b.recycle();}
            }
            JSONObject result=new JSONObject().put("images",staged).put("title",draft.getString("title")).put("body",draft.getString("body"));
            ok=true;return result;
        }finally{
            if(!ok)for(int i=0;i<staged.length();i++)social.media.drop(staged.getJSONObject(i).getString("key"));
        }
    }
    public final class Bridge {
        // Keep the bars and the inset areas outside the WebView in the same
        // palette. Pass the same choice to the standalone viewfinder.
        @JavascriptInterface public boolean hasPhotoTime(String photo){return photoGrant!=null&&photo!=null&&photo.equals(grantedPhoto);}
        @JavascriptInterface public void readPhotoTime(String photo){if(photo!=null)inspectTime(photo);}
        @JavascriptInterface public boolean nightMode(){
            return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                ==android.content.res.Configuration.UI_MODE_NIGHT_YES;
        }
        @JavascriptInterface public void appearance(boolean dark){
            runOnUiThread(()->{
                if(lost||isFinishing()||isDestroyed())return;
                nightPalette=dark;
                int shade=dark?0xff101f1d:0xfff8f8f1;
                Window win=getWindow();
                view.setBackgroundColor(shade);
                ((View)view.getParent()).setBackgroundColor(shade);
                if(Build.VERSION.SDK_INT<35){
                    win.setStatusBarColor(shade);
                    win.setNavigationBarColor(shade);
                }
                if(Build.VERSION.SDK_INT>=30){
                    WindowInsetsController controls=win.getInsetsController();
                    int bits=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            |WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    if(controls!=null)controls.setSystemBarsAppearance(dark?0:bits,bits);
                }else{
                    View decor=win.getDecorView();
                    int flags=decor.getSystemUiVisibility();
                    int bits=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    decor.setSystemUiVisibility(dark?flags&~bits:flags|bits);
                }
            });
        }
        @JavascriptInterface public void start(){
            runOnUiThread(()->{if(lost||isFinishing()||isDestroyed())return;ready=true;for(String js:queue)view.evaluateJavascript(js,null);queue.clear();});
        }
        // Brief tactile feedback follows the device preference. No vibrator permission needed.
        private long lastTick;
        @JavascriptInterface public void fieldTick(boolean completed){
            runOnUiThread(()->{
                long now=SystemClock.elapsedRealtime();
                if(isFinishing()||isDestroyed()||lost||!view.hasWindowFocus()||now-lastTick<55)return;
                lastTick=now;
                int effect=completed && Build.VERSION.SDK_INT>=30?
                    HapticFeedbackConstants.CONFIRM:HapticFeedbackConstants.CLOCK_TICK;
                view.performHapticFeedback(effect);
            });
        }
        // Device-only tour bookmarks. No account data or user-generated content.
        @JavascriptInterface public String walkState(){
            return getSharedPreferences("walk",MODE_PRIVATE).getString("progress","");
        }
        @JavascriptInterface public void saveWalk(String state){
            if(state!=null&&state.length()<=2048)
                getSharedPreferences("walk",MODE_PRIVATE).edit().putString("progress",state).apply();
        }
        // Only the last public catalogue card and time. Never write the full
        // journal store for an automatic homepage change.
        @JavascriptInterface public String coverClock(){
            return getSharedPreferences("home",MODE_PRIVATE).getString("clock","null");
        }
        @JavascriptInterface public void rememberCover(int id,long at){
            if(id<0 || id>255 || at<=0)return;
            getSharedPreferences("home",MODE_PRIVATE).edit()
                .putString("clock","{\"id\":"+id+",\"at\":"+at+"}").apply();
        }
        @JavascriptInterface public String load(){
            synchronized(Main.this){
                try{return new String(store.readFully(),StandardCharsets.UTF_8);}
                catch(IOException ex){return store.getBaseFile().exists()?"!":"{}";}
            }
        }
        @JavascriptInterface public void nearby(double south,double north,double west,double east,int stamp,String cursor){
            if(!online)return;
            int gen=social.epoch();
            internet.execute(()->{
                String result="";
                try{
                    String bounds=String.format(Locale.US,"&minLatitude=%.6f&maxLatitude=%.6f&minLongitude=%.6f&maxLongitude=%.6f",
                            south,north,west,east);
                    if(cursor!=null&&!cursor.isEmpty()){
                        if(cursor.length()>300)throw new IOException();
                        bounds+="&cursor="+java.net.URLEncoder.encode(cursor,"UTF-8");
                    }
                    result=Community.query("map",0,null,bounds).toString();
                }catch(Exception ignored){}
                if(online&&gen==social.epoch())event("area"+stamp,result);
            });
        }
        // Only accepts a finite coordinate and label. Never accept an arbitrary URI.
        @JavascriptInterface public void openPoint(double lat,double lon,String title){
            if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180)||title==null||title.length()>160)return;
            String point=String.format(Locale.US,"%.6f,%.6f",lat,lon);
            Uri uri=Uri.parse("geo:"+point+"?q="+Uri.encode(point+"("+title+")"));
            runOnUiThread(()->{
                if(isFinishing()||isDestroyed())return;
                try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}
                catch(ActivityNotFoundException|SecurityException unavailable){
                    android.widget.Toast.makeText(Main.this,"未能打开其他地图，请使用羽迹地图",android.widget.Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public void streets(boolean enabled){geo.enabled=enabled;if(!enabled)viewport.clear();}
        @JavascriptInterface public void releaseTerrain(){viewport.clear();}
        @JavascriptInterface public void clearStreets(){worker.execute(geo::clear);}
        @JavascriptInterface public void locate(boolean exact){runOnUiThread(()->geo.start(exact));}
        @JavascriptInterface public void locationSettings(boolean app){
            runOnUiThread(()->{
                Intent settings=app?new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package",getPackageName(),null)):new Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                try{startActivity(settings);}
                catch(ActivityNotFoundException|SecurityException e){error("请在系统设置中检查位置权限");}
            });
        }
        @JavascriptInterface public void cancelFix(){runOnUiThread(()->geo.finish(null));}
        @JavascriptInterface public boolean save(String json){
            synchronized(Main.this){
                FileOutputStream out=null;
                try{
                    if(json.length()>4000000) return false;
                    new JSONObject(json).getJSONArray("records");
                    out=store.startWrite();
                    out.write(json.getBytes(StandardCharsets.UTF_8));store.finishWrite(out);
                    return true;
                } catch(Exception e){if(out!=null) store.failWrite(out);return false;}
            }
        }
        @JavascriptInterface public void archivePick(){
            synchronized(Main.this){
                if(shelfBusy){event("archiveReady","busy");return;}
                shelfBusy=true;discardArchive();
            }
            runOnUiThread(()->{
                try{
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                        // WeChat and OEM document providers may assign custom MIME types. The reader validates the bytes.
                        .addCategory(Intent.CATEGORY_OPENABLE),IMPORT_SHELF);
                }catch(Exception ex){shelfBusy=false;event("archiveReady","failed");}
            });
        }
        private boolean ownerCurrent(){
            return imported.generation<0||(online&&imported.generation==social.epoch());
        }
        @JavascriptInterface public String archiveRead(String token,boolean paths){
            synchronized(Main.this){
                if(imported==null||!imported.token.equals(token)||!ownerCurrent())return "";
                return paths?new JSONObject(imported.names).toString():imported.json;
            }
        }
        @JavascriptInterface public void archiveCancel(String token){
            synchronized(Main.this){
                if(imported!=null&&imported.token.equals(token))discardArchive();
            }
        }
        @JavascriptInterface public boolean archiveCommit(String token,String json){
            synchronized(Main.this){
                if(imported==null||!imported.token.equals(token)||!ownerCurrent())return false;
                try{
                    if(json.length()>4000000)return false;
                    Set<String> used=new HashSet<>();
                    references(new JSONObject(json),used);
                    return imported.commit(getFilesDir(),used,()->save(json));
                }catch(Exception e){return false;}
                finally{discardArchive();}
            }
        }
        @JavascriptInterface public String shelfRead(){
            synchronized(Main.this){
                try{return String.valueOf(shelf.load());}catch(Exception e){return "!";}
            }
        }
        @JavascriptInterface public boolean shelfWrite(String text){
            synchronized(Main.this){
                if(shelfBusy)return false;
                try{
                    volumes=null;
                    if(text.isEmpty())shelf.snapshot.delete();
                    else shelf.save(text);
                    return true;
                }catch(Exception e){return false;}
            }
        }
        @JavascriptInterface public void shelfScan(){
            worker.execute(()->{
                try{event("shelfScan",shelf.audit(new JSONObject(load())));}
                catch(Exception e){event("shelfScan","");}
            });
        }
        @JavascriptInterface public void shelfPlan(int request){
            synchronized(Main.this){
                if(shelfBusy){event("shelfPlan",""+request+"|{}");return;}
                shelfBusy=true;
            }
            worker.execute(()->{
                String response="{}";volumes=null;
                try{
                    ShelfVolumes plan=shelf.volumes();
                    response=plan.report().toString();
                    volumes=plan;
                }catch(ShelfVolumes.Issue e){response="{\"error\":"+JSONObject.quote(e.getMessage())+"}";}
                catch(Exception|OutOfMemoryError e){volumes=null;}
                finally{shelfBusy=false;}
                event("shelfPlan",request+"|"+response);
            });
        }
        @JavascriptInterface public void shelfRelease(String token){
            synchronized(Main.this){
                ShelfVolumes p=volumes;
                if(!shelfBusy&&p!=null&&p.token.equals(token))volumes=null;
            }
        }
        @JavascriptInterface public void shelfPart(String token,int i){
            runOnUiThread(()->{
                final ShelfVolumes plan;
                synchronized(Main.this){
                    if(shelfBusy){
                        // A second call for the same open picker must not clear the first.
                        if(volumeIndex<0)event("shelfDone","failed");
                        return;
                    }
                    plan=volumes;
                    if(plan==null||!plan.token.equals(token)||i<0||i>=plan.count()){
                        event("shelfDone","failed");return;
                    }
                    shelfBusy=true;volumeIndex=i;
                }
                try{
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/zip")
                        .putExtra(Intent.EXTRA_TITLE,plan.filename(i)),SHELF);
                }catch(Exception ex){shelfResult("failed");}
            });
        }
        @JavascriptInterface public boolean photoTiles(){return true;}
        @JavascriptInterface public void remove(String path){
            if(path!=null&&path.startsWith("local/")&&privateMedia(path.substring(6))) {
                synchronized(Main.this){
                    Set<String> used=new HashSet<>();
                    try{shelf.retain(used);references(new JSONObject(load()),used);}
                    catch(Exception e){return;}
                    if(used.contains(path))return;
                }
                File f=new File(getFilesDir(),path.substring(6));
                if(f.exists()&&!f.delete())error("照片副本删除失败，请检查本机存储。");
            }
        }
        // A generated souvenir is staged in the signed-in account's existing draft pool.
        // This operation never writes a local original or makes a network request.
        @JavascriptInterface public String stageCard(String owner,String jpeg){
            synchronized(social){
                if(!online||owner==null||!owner.equals(social.member()))return "";
                return FramedPhoto.stage(social.media,jpeg);
            }
        }
        @JavascriptInterface public String saveFrame(String key,String jpeg){
            return FramedPhoto.write(getFilesDir(),online?social.media:null,key,jpeg);
        }
        @JavascriptInterface public void insert(String kind){
            if("narrate".equals(kind)){runOnUiThread(()->select("narrate"));return;}
            int code="photo".equals(kind)?PICTURE:"audio".equals(kind)?AUDIO:"video".equals(kind)?VIDEO:0;
            if(code==0)return;
            runOnUiThread(()->{
                try{
                    String mime=code==PICTURE?"image/*":code==AUDIO?"audio/*":"video/*";
                    MediaPicker.open(Main.this,mime,code,false);
                }catch(Exception e){error("无法打开系统文件选择器");}
            });
        }
        @JavascriptInterface public void book(String op,String body){
            if(op!=null&&body!=null&&body.length()<=2000000)hub.command(op,body);
            else event("bookError","整本内容过大，请分册分享。");
        }
        @JavascriptInterface public boolean filmLayer(String id,int index,String base64){
            return online&&social.token()!=null&&films.layer(id,index,base64);
        }
        @JavascriptInterface public void film(String op,String id,String body){
            if("cancel".equals(op)||(online&&body!=null&&body.length()<=1200000))films.command(op,id,body);
            else event("film"+id,"error422");
        }
        @JavascriptInterface public void bookAudio(String json){
            if(json==null||json.length()>1024)return;
            runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())bookMix.command(json);});
        }
        @JavascriptInterface public void play(String path,boolean video){
            playSegment(path,video,0,0,false,false);
        }
        @JavascriptInterface public void playSegment(String path,boolean video,int start,int end,boolean loop,boolean mute){
            if(path==null||(!path.matches("local/"+Clips.NAME)&&!path.startsWith("reader/")))return;
            runOnUiThread(()->{
                if(isDestroyed()||isFinishing())return;
                if(playback!=null)playback.dismiss();
                try{playback=Clips.show(Main.this,path.startsWith("reader/")?hub.resource(path,true):new File(getFilesDir(),path.substring(6)),video,false,start,end,loop,mute);}
                catch(Exception e){error("片段播放失败");}
            });
        }
        @JavascriptInterface public void pickBatch(int id,int limit){
            runOnUiThread(()->reviewBatch.open(id,limit));
        }
        @JavascriptInterface public void stopBatch(int id){
            runOnUiThread(()->reviewBatch.cancel(id));
        }
        @JavascriptInterface public void revisitPhoto(String path,int id){
            runOnUiThread(()->reviewBatch.revisit(path,id));
        }
        @JavascriptInterface public String deviceInfo(){
            try{
                android.content.pm.PackageInfo w=WebView.getCurrentWebViewPackage();
                return new JSONObject().put("space",getFilesDir().getUsableSpace())
                    .put("android",Build.VERSION.RELEASE).put("webview",w==null?"":w.versionName)
                    .put("version",getPackageManager().getPackageInfo(getPackageName(),0).versionName).toString();
            }catch(Exception e){return "{}";}
        }
        @JavascriptInterface public void openAppSettings(){
            runOnUiThread(()->{
                try{startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:"+getPackageName())));}
                catch(RuntimeException e){event("settingsMissing","");}
            });
        }
        @JavascriptInterface public void photo(String which){
            if("video".equals(which)||"audio".equals(which)){
                runOnUiThread(()->MediaReview.pick(Main.this,"video".equals(which)));return;
            }
            if("record".equals(which)||"field".equals(which)||"tray".equals(which)||"live".equals(which)||"finder".equals(which)||"system".equals(which)||"album".equals(which)){
                runOnUiThread(()->select(which));
            }else if("mandarin-water".equals(which)||"common-kingfisher".equals(which)){
                process(ImageDecoder.createSource(getAssets(),which+".jpg"),which+".jpg");
            }
        }
        @JavascriptInterface public int cameraItems(){return new CameraTray(getFilesDir()).count();}
        @JavascriptInterface public String capturePermissions(){return capturePermissionsJson();}
        @JavascriptInterface public void requestCapturePermissions(String which){
            runOnUiThread(()->{
                String[] ask;
                if("camera".equals(which))ask=new String[]{android.Manifest.permission.CAMERA};
                else if("mic".equals(which))ask=new String[]{android.Manifest.permission.RECORD_AUDIO};
                else ask=new String[]{android.Manifest.permission.CAMERA,android.Manifest.permission.RECORD_AUDIO};
                requestPermissions(ask,CAPTURE_PERMIT);
            });
        }
        @JavascriptInterface public void observations(String kind,String args,int ticket){
            if(!online||!geo.enabled||kind==null||!kind.matches("cells|records")||args==null||args.length()>2048)return;
            boolean grouped=kind.equals("cells");
            if(grouped)latestCells=ticket;else latestRecords=ticket;
            (grouped?cells:sightings).execute(()->{
                if(!latest(kind,ticket))return;
                JSONObject response=new JSONObject();
                try{
                    response.put("result",Community.observations(new JSONObject(args),grouped));
                }catch(Exception problem){
                    try{response.put("error",0);}catch(JSONException ignored){}
                }
                if(latest(kind,ticket))event("mapReq"+ticket,response);
            });
        }
        @JavascriptInterface public void fieldRead(String op,String args,int ticket){
            if(!online||op==null||!op.matches("bird|taxa|catalogue|sighting|occurrences|speciesPosts|external|positionRows")||args==null||args.length()>2048)return;
            int generation=social.epoch();
            internet.execute(()->{
                if(!online||social.epoch()!=generation)return;
                JSONObject response=new JSONObject();
                try{response.put("result",op.equals("positionRows")?Community.observations(new JSONObject(args),false):Community.guide(op,new JSONObject(args)));}
                catch(Exception e){try{response.put("error",0);}catch(JSONException ignored){}}
                if(online&&social.epoch()==generation)event("mapReq"+ticket,response);
            });
        }
        @JavascriptInterface public void mapRequest(String op,String args,int ticket){
            if(!online||op==null||!op.matches("viewport|place|district")||args==null||args.length()>4096)return;
            int generation=social.epoch();
            String token=social.token();
            boolean frame=op.equals("viewport");
            if(frame){latestTerrain=ticket;viewport.begin(ticket,generation);}
            (frame?terrain:internet).execute(()->{
                if(frame&&!latest(op,ticket))return;
                JSONObject response=new JSONObject();
                try{
                    if("viewport".equals(op)&&!geo.enabled)throw new Social.Failure(403);
                    JSONObject data=token!=null
                        ?Social.request("POST","android/map/"+op,token,new JSONObject(args))
                        :Community.mapApi(op,args);
                    if(frame){
                        if(!latest(op,ticket)||social.epoch()!=generation)return;
                        String url=viewport.publish(ticket,generation,data.getString("image"));
                        // Never concatenate a multi-megabyte base64 image into evaluateJavascript.
                        data=new JSONObject().put("image",url).put("scale",data.optInt("scale",1));
                    }
                    response.put("result",data);
                }catch(Exception|OutOfMemoryError e){
                    try{response.put("error",e instanceof Social.Failure?((Social.Failure)e).status:0);}
                    catch(JSONException ignored){}
                }
                if(online&&social.epoch()==generation&&(!frame||latest(op,ticket)))event("mapReq"+ticket,response);
            });
        }
        @JavascriptInterface public void reviewSound(String path,int start,int end,boolean readonly){
            runOnUiThread(()->{
                try{showReview(new SoundReview(Main.this,null,path,start,end,readonly,
                    path!=null&&path.startsWith("encounter/")?"encSound":"sound"));}
                catch(Exception|OutOfMemoryError e){error("无法打开本机录音");}
            });
        }
        @JavascriptInterface public void encounter(String op,String args,int ticket){
            if(op==null||args==null||args.length()>2000000)return;
            if("pickPhoto".equals(op)||"pickAudio".equals(op)){
                runOnUiThread(()->{
                    try{
                        MediaPicker.open(Main.this,"pickPhoto".equals(op)?"image/*":"audio/*",
                            "pickPhoto".equals(op)?ENCOUNTER_PHOTO:ENCOUNTER_AUDIO,false);
                    }catch(Exception e){event("encMedia","{\"error\":\"无法打开系统文件选择器\"}");}
                });
                return;
            }
            if("recordAudio".equals(op)){
                runOnUiThread(()->{
                    if(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=android.content.pm.PackageManager.PERMISSION_GRANTED){
                        requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO},ENCOUNTER_MIC);return;
                    }
                    try{showReview(new SoundRecorder(Main.this,"encRecord"));}
                    catch(Exception|OutOfMemoryError e){event("encMedia","{\"error\":\"无法打开现场录音\"}");}
                });
                return;
            }
            if("capabilities".equals(op)){
                if(!online){event("enc"+ticket,"{\"error\":403,\"message\":\"请先允许本次联网\"}");return;}
                int gen=social.epoch();String token=social.token();
                if(token==null){event("enc"+ticket,"{\"error\":401,\"message\":\"请先连接鸟友号\"}");return;}
                internet.execute(()->{
                    JSONObject out=new JSONObject();
                    try{out.put("result",OnlineRecognition.encounterCapabilities(token));}
                    catch(Exception e){
                        try{out.put("error",e instanceof Social.Failure?((Social.Failure)e).status:0);}
                        catch(JSONException ignored){}
                    }
                    if(online&&social.epoch()==gen)event("enc"+ticket,out);
                });
                return;
            }
            worker.execute(()->{
                JSONObject out=new JSONObject();
                try{
                    JSONObject p=args.isEmpty()?new JSONObject():new JSONObject(args);
                    if("load".equals(op)){
                        out.put("result",encounters.loadState());
                    }else if("preserve".equals(op)){
                        String kind=p.getString("kind");
                        String srcPath=p.getString("path");
                        JSONObject kept;
                        Bitmap bitmap=null;
                        try{
                            if(srcPath.startsWith("encounter/")){
                                File f=encounters.sourceFile(srcPath);
                                kept=encounters.preserveFile(f,kind);
                            }else if(srcPath.startsWith("local/")&&privateMedia(srcPath.substring(6))){
                                kept=encounters.preserveFile(new File(getFilesDir(),srcPath.substring(6)),kind);
                            }else if("mandarin-water.jpg".equals(srcPath)||"common-kingfisher.jpg".equals(srcPath)){
                                kept=encounters.preserveStream(getAssets().open(srcPath),"photo");
                            }else{
                                throw new IOException("不支持的本地路径");
                            }
                            if("photo".equals(kind)&&p.optBoolean("analyze",true)){
                                bitmap=decode(ImageDecoder.createSource(encounters.sourceFile(kept.getString("path"))));
                                kept.put("analysis",analysis.inspect(getAssets(),bitmap,kept.getString("path")));
                                kept.put("width",bitmap.getWidth()).put("height",bitmap.getHeight());
                            }
                            out.put("result",kept);
                        }finally{if(bitmap!=null)bitmap.recycle();}
                    }else if("analyzeLocal".equals(op)){
                        String path=p.getString("path");
                        Bitmap bitmap=null;
                        try{
                            bitmap=decode(ImageDecoder.createSource(encounters.sourceFile(path)));
                            out.put("result",analysis.inspect(getAssets(),bitmap,path));
                        }finally{if(bitmap!=null)bitmap.recycle();}
                    }else if("saveDraft".equals(op)){
                        out.put("result",encounters.saveDraft(p.isNull("draft")?null:p.getJSONObject("draft")));
                    }else if("saveReport".equals(op)){
                        out.put("result",encounters.saveReport(p.getString("id"),p.getJSONObject("draft"),p.optBoolean("preserveDraft",false)));
                    }else if("readReport".equals(op)){
                        out.put("result",encounters.readReport(p.getString("id")));
                    }else if("deleteReport".equals(op)){
                        out.put("result",encounters.deleteReport(p.getString("id")));
                    }else if("scanOrphans".equals(op)){
                        out.put("result",encounters.scanOrphans());
                    }else if("cleanOrphans".equals(op)){
                        out.put("result",encounters.cleanOrphans());
                    }else if("inspectDirectory".equals(op)){
                        out.put("result",encounters.inspectDirectory());
                    }else if("prepareRepair".equals(op)){
                        out.put("result",encounters.prepareRepair(p.getString("key")));
                    }else if("applyRepair".equals(op)){
                        out.put("result",encounters.applyRepair(p.getString("key")));
                    }else if("export".equals(op)){
                        String kind=p.getString("kind");
                        String target=p.getString("target");
                        boolean share=p.optBoolean("share",false);
                        File staged=encounters.stageExport(getCacheDir(),kind,target);
                        runOnUiThread(()->{
                            try{
                                String ext=staged.getName().substring(staged.getName().lastIndexOf('.'));
                                String mime=".json".equals(ext)?"application/json":".png".equals(ext)?"image/png":
                                    ".webp".equals(ext)?"image/webp":".wav".equals(ext)?"audio/wav":
                                    ".mp3".equals(ext)?"audio/mpeg":".m4a".equals(ext)?"audio/mp4":
                                    ".aac".equals(ext)?"audio/aac":"image/jpeg";
                                if(share){
                                    Uri uri=Transfers.uri(staged.getName());
                                    Intent i=new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM,uri)
                                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                    i.setClipData(ClipData.newRawUri("羽迹相遇",uri));
                                    startActivityForResult(Intent.createChooser(i,"分享相遇文件"),SHARE_JOURNAL);
                                }else{
                                    encounterExport=staged.getName();
                                    String title="report".equals(kind)?"羽迹相遇对照报告.json":"羽迹相遇原件"+ext;
                                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime)
                                        .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,title),ENCOUNTER_EXPORT);
                                }
                            }catch(Exception ex){staged.delete();event("encExport","failed");}
                        });
                        out.put("result",new JSONObject().put("started",true));
                    }else if("clearAll".equals(op)){
                        encounters.clearAll();
                        out.put("result",new JSONObject().put("ok",true));
                    }else{
                        out.put("error","不支持的相遇操作");
                    }
                }catch(Exception|OutOfMemoryError e){
                    try{out.put("error",e.getMessage()!=null?e.getMessage():"相遇存储操作失败");}catch(JSONException ignored){}
                }
                event("enc"+ticket,out);
            });
        }
        @JavascriptInterface public void classifyRegion(String path,String box,int ticket){
            worker.execute(()->{
                Bitmap source=null;
                JSONObject reply=new JSONObject();
                try{
                    reply.put("ticket",ticket);
                    if(path.startsWith("local/")&&path.substring(6).matches(PHOTO))
                        source=decode(ImageDecoder.createSource(new File(getFilesDir(),path.substring(6))));
                    else if(path.equals("mandarin-water.jpg")||path.equals("common-kingfisher.jpg"))
                        source=decode(ImageDecoder.createSource(getAssets(),path));
                    if(source!=null)reply.put("target",analysis.manual(getAssets(),source,new JSONObject(box)));
                }catch(Exception|OutOfMemoryError e){ /* no target, keep existing draft */ }
                finally{if(source!=null)source.recycle();event("region",reply);}
            });
        }
        @JavascriptInterface public void recognizeOnline(String kind,String args,int ticket){
            if(!online||kind==null||!kind.matches("photo|audio")||args==null||args.length()>4096)return;
            int generation=social.epoch();
            String token=social.token();
            if(token==null){
                try{event("onlineRec"+ticket,new JSONObject().put("error",401));}
                catch(JSONException ignored){}
                return;
            }
            internet.execute(()->{
                JSONObject response=new JSONObject();
                try{
                    response.put("result",OnlineRecognition.run(Main.this,kind,new JSONObject(args),token));
                }catch(OnlineRecognition.LocalFailure e){
                    try{response.put("error",e.status).put("message",e.getMessage());}catch(JSONException ignored){}
                }catch(Exception e){
                    try{response.put("error",e instanceof Social.Failure?((Social.Failure)e).status:0);}
                    catch(JSONException ignored){}
                }
                if(online&&social.epoch()==generation)event("onlineRec"+ticket,response);
            });
        }
        @JavascriptInterface public String storageSummary(){
            try{
                long photos=0,clips=0,cache=0;
                File[] media=getFilesDir().listFiles(),exports=getCacheDir().listFiles();
                if(media==null||exports==null)return "null";
                for(File f:media){
                    if(f.getName().matches(PHOTO))photos+=f.length();
                    else if(f.getName().matches(Clips.NAME))clips+=f.length();
                }
                for(File f:exports)if(f.getName().matches("yuji-"+PHOTO)||f.getName().matches(PDF_NAME))cache+=f.length();
                return new JSONObject().put("photos",photos).put("clips",clips)
                        .put("index",store.getBaseFile().length()).put("exports",cache).toString();
            }catch(Exception ignored){return "null";}
        }
        @JavascriptInterface public void clearExports(){
            File[] files=getCacheDir().listFiles();
            if(files!=null)for(File file:files)if(file.getName().matches(PDF_NAME)&&!file.getName().equals(export))file.delete();
            if(files!=null)for(File file:files)if(file.getName().matches("yuji-"+PHOTO)||file.getName().matches(Transfers.ENCOUNTER_EXPORT)||file.getName().matches(BookFile.NAME)||file.getName().matches(ReadingArchive.NAME)){
                revokeUriPermission(Transfers.uri(file.getName()),3);
                file.delete();
            }
        }
        @JavascriptInterface public void playGuide(String id,int index,int token){
            runOnUiThread(()->{if(online)calls.play(id,index,token);else event("guideAudio",token+"|fail");});
        }
        @JavascriptInterface public void stopGuide(){runOnUiThread(calls::stop);}
        @JavascriptInterface public void saveBookPdf(int count){
            ArrayList<File> pages;
            synchronized(stagedBook){
                if(count<1||count>8||count!=stagedBook.size()){
                    clearStagedBook();error("手帐页面不完整，已取消导出。");return;
                }
                pages=new ArrayList<>(stagedBook);stagedBook.clear();
            }
            worker.execute(()->{
                File dest=new File(getCacheDir(),"yuji-"+UUID.randomUUID()+".pdf");
                try{
                    JournalPdf.write(pages,dest);
                    runOnUiThread(()->{if(isDestroyed()||isFinishing())dest.delete();else give(dest,false);});
                }catch(Exception e){dest.delete();error("未能保存整本 PDF，请检查存储空间。");}
                finally{for(File page:pages)page.delete();}
            });
        }
        @JavascriptInterface public void cancelBook(){clearStagedBook();}
        @JavascriptInterface public boolean stagePage(int index,String jpeg){
            synchronized(stagedBook){
                if(index==0)clearStagedBook();
                if(index!=stagedBook.size()||index>=8||jpeg==null||jpeg.length()>8000000){
                    clearStagedBook();return false;
                }
                File file=new File(getCacheDir(),"yuji-"+UUID.randomUUID()+".jpg");
                stagedBook.add(file);
                try(FileOutputStream stream=new FileOutputStream(file)){
                    byte[] image=Base64.decode(jpeg,Base64.DEFAULT);
                    if(image.length<4||(image[0]&255)!=255||(image[1]&255)!=216)throw new IOException();
                    stream.write(image);
                    return true;
                }catch(Exception e){clearStagedBook();return false;}
            }
        }
        @JavascriptInterface public void sendBook(int count){
            synchronized(stagedBook){
                if(count<2||count!=stagedBook.size()){
                    clearStagedBook();error("未能绘制整本手帐。");return;
                }
                ArrayList<File> files=new ArrayList<>(stagedBook);
                stagedBook.clear();
                runOnUiThread(()->shareBook(files));
            }
        }
        @JavascriptInterface public void send(String jpg,boolean share){
            worker.execute(()->{
                File file=new File(getCacheDir(),"yuji-"+UUID.randomUUID()+".jpg");
                try(FileOutputStream dest=new FileOutputStream(file)){
                    if(jpg.length()>8000000)throw new IOException();
                    dest.write(Base64.decode(jpg,Base64.DEFAULT));
                } catch(Exception e){file.delete();error("图片生成失败，请检查存储空间。");return;}
                runOnUiThread(()->give(file,share));
            });
        }
        @JavascriptInterface public String reminderState(){
            try{return MessageCheck.state(Main.this,social.member());}
            catch(RuntimeException unsupported){return "off";}
        }
        @JavascriptInterface public void reminderSettings(){
            runOnUiThread(()->{
                try{
                    startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()));
                }catch(Exception unavailable){event("reminders","unavailable");}
            });
        }
        @JavascriptInterface public void setReminder(String owner,boolean enable,String cursor){
            int generation=social.epoch();
            runOnUiThread(()->{
                if(messageBusy||!online||owner==null||!owner.equals(social.member())||generation!=social.epoch()){
                    event("reminders","stale");return;
                }
                try{
                    if(!enable){MessageCheck.clear(Main.this);event("reminders","off");return;}
                    if(!social.saved()||social.token()==null||!social.token().startsWith("yn1.")){
                        event("reminders","stale");return;
                    }
                    messageBaseline=UnreadCursor.read(cursor);
                    messageOwner=owner;messageGeneration=generation;messageBusy=true;
                    if(Build.VERSION.SDK_INT>=33&&!MessageCheck.permission(Main.this))
                        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},MESSAGE_PERMISSION);
                    else enableChecks();
                }catch(Exception unavailable){messageBusy=false;messageOwner=null;event("reminders","unavailable");}
            });
        }
        @JavascriptInterface public boolean savedLogin(){return social.saved();}
        @JavascriptInterface public void speech(String id){
            if(id==null||!id.matches("[0-9a-f]{32}"))return;
            int generation=social.epoch();
            runOnUiThread(()->{
                if(generation!=social.epoch()||!online||isDestroyed())return;
                if(speechId!=null){
                    try{event("speech",new JSONObject().put("requestId",id).put("error",429));}catch(JSONException ignored){}
                    return;
                }
                speechId=id;speechGeneration=generation;
                beginSpeech();
            });
        }
        @JavascriptInterface public void publicPolicy(){
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(Community.ORIGIN+"/privacy")));}
                catch(ActivityNotFoundException missing){error("请先安装浏览器");}
            });
        }
        @JavascriptInterface public void liveChat(boolean active){
            stream.enable(active&&online);
        }
        @JavascriptInterface public void permission(boolean active){
            online=active;
            if(!active){runOnUiThread(calls::stop);films.stop();viewport.clear();stream.enable(false);social.forget();MessageCheck.clear(Main.this);runOnUiThread(()->speechId=null);}
        }
        @JavascriptInterface public void copyText(String text){
            if(text==null||text.length()>8192)return;
            runOnUiThread(()->{
                android.content.ClipboardManager clip=(android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE);
                clip.setPrimaryClip(ClipData.newPlainText("羽迹",text));
                if(Build.VERSION.SDK_INT<33)event("copied","");
            });
        }
        @JavascriptInterface public void logout(){
            String token=social.token();stream.enable(false);social.forget();MessageCheck.clear(Main.this);runOnUiThread(()->speechId=null);
            if(token!=null&&online)internet.execute(()->{
                Social.revoke(token);
            });
        }
        // The library passes an app-private media key. Re-encode stills and
        // copy clips into the usual staging area. Never expose the original
        // to deletion, account logout or a later edit of this draft.
        @JavascriptInterface public void stageLocal(String kind,String path){
            final int generation=social.epoch();
            worker.execute(()->{
                Bitmap image=null;
                File temporary=null;
                try{
                    if(!online||generation!=social.epoch()||social.member()==null||
                       path==null||!path.startsWith("local/")||!kind.matches("photo|video|audio"))throw new IOException();
                    String name=path.substring(6);
                    if(!name.matches("photo".equals(kind)?PHOTO:Clips.NAME))throw new IOException();
                    File file=new File(getFilesDir(),name);
                    byte[] jpeg=null;
                    JSONObject preview=new JSONObject();
                    if("photo".equals(kind)){
                        image=decode(ImageDecoder.createSource(file));
                        ByteArrayOutputStream out=new ByteArrayOutputStream();
                        if(!image.compress(Bitmap.CompressFormat.JPEG,88,out))throw new IOException();
                        jpeg=out.toByteArray();
                    }else{
                        temporary=DiscussionMedia.copyClip(Main.this,null,file,kind,preview,name.substring(name.lastIndexOf('.')+1));
                    }
                    synchronized(social){
                        if(!online||generation!=social.epoch())return;
                        String key=temporary==null?social.media.add(jpeg):social.media.addClip(temporary,kind,preview.toString());
                        temporary=null;
                        event("attachment",key);
                    }
                }catch(Exception|OutOfMemoryError e){
                    if(generation==social.epoch())event("attachment","error");
                }finally{
                    if(image!=null)image.recycle();
                    if(temporary!=null)temporary.delete();
                }
            });
        }
        @JavascriptInterface public void pickDiscussionPhoto(){pickMedia("photo");}
        @JavascriptInterface public void pickMedia(String kind){beginDraftMedia(kind,false);}
        @JavascriptInterface public void captureMedia(String kind){beginDraftMedia(kind,true);}
        private void beginDraftMedia(String kind,boolean captureNow){
            if(kind==null||!kind.matches("photo|audio|video"))return;
            int generation=social.epoch();
            runOnUiThread(()->{
                if(generation!=social.epoch())return;
                if(!online||social.token()==null||pickSession>=0||review!=null){event("attachment","");return;}
                pickSession=generation;pickKind=kind;
                if(captureNow)startDraftCapture(false);else openDraftPicker();
            });
        }
        @JavascriptInterface public void playDiscussion(String path,boolean video){
            if(!online||path==null||path.length()>220)return;
            int generation=social.epoch();String token=social.token();
            internet.execute(()->{
                File temp=null;
                try{
                    File local=social.media.local(path);
                    if(local==null){
                        byte[] data=Community.clip(path,token);
                        temp=File.createTempFile("forum-",video?".mp4":".m4a",getCacheDir());
                        try(FileOutputStream out=new FileOutputStream(temp)){out.write(data);}
                    }
                    final File copy=temp;
                    runOnUiThread(()->{
                        if(!online||generation!=social.epoch()||isFinishing()||isDestroyed()||lost||!view.hasWindowFocus()){
                            if(copy!=null)copy.delete();return;
                        }
                        if(playback!=null)playback.dismiss();
                        playingCopy=copy;
                        try{playback=Clips.show(Main.this,local==null?copy:local,video,true);}
                        catch(Exception e){clearClip();error("无法播放附件");}
                    });
                }catch(Exception|OutOfMemoryError e){
                    if(temp!=null)temp.delete();
                    if(generation==social.epoch())error("附件已失效或暂时无法播放");
                }
            });
        }
        // Draft snapshots run on the file worker. They never go through the HTTP dispatcher.
        @JavascriptInterface public void postShelf(String op,String json,int ticket){
            if(!online||json==null||json.length()>48000)return;
            int generation=social.epoch();
            worker.execute(()->{
                JSONObject response=new JSONObject();
                try{
                    String owner=social.member();
                    if(!online||social.epoch()!=generation||owner==null)return;
                    JSONObject args=new JSONObject(json);
                    PostShelf shelf=new PostShelf(getNoBackupFilesDir(),getCacheDir());
                    synchronized(social.media){
                        if(social.epoch()!=generation)return;
                        response.put("result","wechat".equals(op)?stageImportedPost(owner,args):shelf.run(owner,social.media,op,args));
                    }
                }catch(Exception e){
                    try{response.put("error",e instanceof Social.Failure?((Social.Failure)e).status:0);}
                    catch(JSONException ignored){}
                }
                if(online&&social.epoch()==generation)event("account"+ticket,response);
            });
        }
        @JavascriptInterface public String draftInventory(){return social.media.inventory();}
        @JavascriptInterface public String clipPreview(String key){return online?social.media.preview(key):null;}
        @JavascriptInterface public void dropPhoto(String key){social.media.drop(key);}
        // Only re-encode a selected local still. No original file metadata, path,
        // or composer draft attachment is exposed through the upload request.
        private JSONObject downloadObservation(String args,int generation)throws Exception{
            if(args.length()>1024)throw new Social.Failure(400);
            byte[] bytes=social.privateObservation(new JSONObject(args),generation);
            File file=new File(getFilesDir(),UUID.randomUUID()+".jpg");
            Bitmap bitmap=null;
            boolean done=false;
            try{
                bitmap=decode(ImageDecoder.createSource(java.nio.ByteBuffer.wrap(bytes)));
                try(OutputStream out=new FileOutputStream(file)){
                    if(!bitmap.compress(Bitmap.CompressFormat.JPEG,94,out))throw new IOException();
                }
                if(!online||generation!=social.epoch()||isDestroyed())throw new Social.Failure(401);
                JSONObject result=new JSONObject().put("photo","local/"+file.getName())
                        .put("width",bitmap.getWidth()).put("height",bitmap.getHeight());
                done=true;return result;
            }catch(OutOfMemoryError e){throw new IOException("photo too large");}
            finally{
                if(bitmap!=null)bitmap.recycle();
                if(!done)file.delete();
            }
        }
        private JSONObject observationPhoto(String args,int generation)throws Exception{
            JSONObject p=new JSONObject(args);
            String path=p.getString("photo"),secret=social.token();
            if(!online||generation!=social.epoch()||secret==null||!secret.startsWith("yn1.")||
                    !p.getString("owner").equals(social.member()))throw new Social.Failure(403);
            if(!path.startsWith("local/")||!path.substring(6).matches(PHOTO))throw new Social.Failure(422);
            Bitmap image=null;
            String key=null;
            try{
                image=decode(ImageDecoder.createSource(new File(getFilesDir(),path.substring(6))));
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                if(!image.compress(Bitmap.CompressFormat.JPEG,88,out))throw new IOException();
                if(!online||generation!=social.epoch())throw new Social.Failure(401);
                key=social.media.add(out.toByteArray());
                return social.call("upload",new JSONObject().put("key",key).toString(),generation);
            }catch(OutOfMemoryError e){throw new IOException("image too large");}
            finally{
                if(image!=null)image.recycle();
                if(key!=null)social.media.drop(key);
            }
        }
        @JavascriptInterface public void stopArchive(int ticket){
            synchronized(Main.this){
                if(ticket==archiveTicket)archiveTicket=0;
            }
        }
        private JSONObject archiveCloud(String op,String args,int ticket,int generation)throws Exception{
            if(args.length()>6500000||ticket<=0)throw new Social.Failure(413);
            JSONObject p=new JSONObject(args);
            String owner=p.getString("owner");
            AccountArchive.Session session=()->{
                if(!online||generation!=social.epoch()||!owner.equals(social.member())||
                        archiveTicket!=ticket||Thread.currentThread().isInterrupted())throw new Social.Failure(499);
                return social.token();
            };
            AccountArchive api=new AccountArchive(owner,session,(done,total)->{
                if(archiveTicket==ticket)event("archiveProgress",ticket+","+done+","+total);
            });
            session.token();
            if(op.equals("backupList"))return api.list();
            if(op.equals("backupDelete"))return api.delete(p.getString("id"));
            File blob=File.createTempFile("yuji-archive-",".bin",getCacheDir());
            ShelfImport pending=null;
            try{
                if(op.equals("backupUpload")){
                    BookFile.write(blob,p,hub::source,true,true);
                    return api.upload(blob,p.getString("base"));
                }
                if(!op.equals("backupRead"))throw new Social.Failure(400);
                api.download(blob,p.getJSONObject("item"));
                pending=ShelfImport.account(new FileInputStream(blob),getCacheDir());
                checkImages(pending);
                synchronized(Main.this){
                    session.token();
                    if(shelfBusy||isFinishing()||isDestroyed())throw new Social.Failure(409);
                    discardArchive();imported=pending;pending=null;
                    imported.generation=generation;
                    return new JSONObject().put("stage",imported.token);
                }
            }finally{if(pending!=null)pending.close();blob.delete();}
        }
        @JavascriptInterface public void saveMaterial(String source){
            if(source==null||source.length()>700){event("material","无法识别素材");return;}
            final boolean local=source.startsWith("local/");
            final MaterialExport job=new MaterialExport(local?-1:social.epoch());
            runOnUiThread(()->{
                if(material!=null){event("material","请先完成上次保存");return;}
                material=job;
                internet.execute(()->{
                    try{
                        String ext;
                        if(local){
                            String name=source.substring(6);
                            if(!privateMedia(name))throw new IOException();
                            job.local=new File(getFilesDir(),name);
                            if(!job.local.isFile()||job.local.length()==0)throw new IOException();
                            ext=name.substring(name.lastIndexOf('.')+1);
                        }else{
                            JSONObject part=new JSONObject(source);
                            job.remote=social.sentAttachment(part,job.generation);
                            String kind=part.getString("kind");
                            ext=kind.equals("photo")?"jpg":kind.equals("video")?"mp4":"m4a";
                        }
                        runOnUiThread(()->chooseMaterial(job,ext));
                    }catch(Exception e){
                        runOnUiThread(()->{
                            if(material==job){material=null;event("material",local?"找不到原文件":"下载失败，请检查网络或刷新附件");}
                        });
                    }
                });
            });
        }
        @JavascriptInterface public void social(String op,String args,int ticket){
            if(!online)return;
            int generation=social.epoch();
            boolean backup=op.startsWith("backup");
            if(backup)synchronized(Main.this){archiveTicket=ticket;}
            internet.execute(()->{
                JSONObject response=new JSONObject();
                try{
                    if("mapView".equals(op)&&!geo.enabled)throw new Social.Failure(403);
                    response.put("result",backup?archiveCloud(op,args,ticket,generation):
                            "downloadObservation".equals(op)?downloadObservation(args,generation):"observationPhoto".equals(op)?
                            observationPhoto(args,generation):social.call(op,args,generation));
                }catch(Exception e){
                    try{response.put("error",e instanceof Social.Failure?((Social.Failure)e).status:0);}
                    catch(JSONException ignored){}
                }
                if(response.has("result")&&("resume".equals(op)||"login".equals(op)||"register".equals(op)||
                        "adopt".equals(op)||"pair".equals(op))){
                    runOnUiThread(()->{
                        if(generation==social.epoch()&&online&&!isDestroyed()){
                            try{MessageCheck.returned(Main.this,social.saved()?social.member():null);}
                            catch(RuntimeException ignored){}
                        }
                    });
                }
                if(backup)stopArchive(ticket);
                if(online&&social.epoch()==generation)event("account"+ticket,response);
            });
        }
        @JavascriptInterface public void query(String mode,int offset,int ticket){
            if(!online)return;
            int generation=social.epoch();
            String token=social.token();
            internet.execute(()->{
                try{
                    JSONObject data=Community.query(mode,offset,token);
                    if(online&&social.epoch()==generation)event("net"+ticket,data);
                }catch(Exception ex){
                    if(online&&social.epoch()==generation){
                        boolean expired=token!=null&&ex instanceof Social.Failure&&((Social.Failure)ex).status==401;
                        // A late 401 from a previous access grant cannot end the new session.
                        event("net"+ticket,expired&&token.equals(social.token())?"expired":"");
                    }
                }
            });
        }
    }
}
