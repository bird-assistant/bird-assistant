package cn.yuji.field;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

// Only disposable camera and export URIs ever leave the app. No access to the journal directory.
public final class Transfers extends ContentProvider {
    static final String AUTH="cn.yuji.field.studio.files";
    static Uri uri(String name) {
        return Uri.parse("content://"+AUTH+"/"+name);
    }
    public boolean onCreate() {return true;}
    static final String CAPTURE_VIDEO="capture-[a-f0-9-]{36}\\.mp4";
    static final String ENCOUNTER_EXPORT="enc-[a-f0-9-]{36}\\.(json|jpg|png|webp|wav|mp3|m4a|aac)";
    private File checked(Uri u) throws FileNotFoundException {
        String name=u.getLastPathSegment();
        if(name==null || !name.matches(BookFile.NAME) && !name.matches("(capture|yuji)-[a-f0-9-]{36}\\.jpg") && !name.matches(CAPTURE_VIDEO) && !name.matches(ENCOUNTER_EXPORT) || !uri(name).equals(u))
            throw new FileNotFoundException();
        File f=new File(getContext().getCacheDir(),name);
        if(!f.isFile()) throw new FileNotFoundException();
        return f;
    }
    public String getType(Uri u) {
        String s=u.toString();
        if(s.endsWith(".mp4"))return "video/mp4";
        if(s.endsWith(".birdjournal"))return "application/octet-stream";
        if(s.endsWith(".json"))return "application/json";
        if(s.endsWith(".png"))return "image/png";
        if(s.endsWith(".webp"))return "image/webp";
        if(s.endsWith(".wav"))return "audio/wav";
        if(s.endsWith(".mp3"))return "audio/mpeg";
        if(s.endsWith(".m4a"))return "audio/mp4";
        if(s.endsWith(".aac"))return "audio/aac";
        return "image/jpeg";
    }
    public ParcelFileDescriptor openFile(Uri u,String mode) throws FileNotFoundException {
        File f=checked(u);
        if(!mode.equals("r") && !f.getName().startsWith("capture-")) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.parseMode(mode));
    }
    public Cursor query(Uri u,String[] columns,String selection,String[] args,String order) {
        try {
            File f=checked(u);
            String name=f.getName();
            String ext=name.substring(name.lastIndexOf('.'));
            String label=name.startsWith("capture-")?"羽迹拍摄-"+name.substring(8,16)+ext:name.startsWith("enc-")
                ?(".json".equals(ext)?"羽迹相遇对照报告.json":"羽迹相遇原件-"+name.substring(4,12)+ext)
                :"羽迹手帐-"+name.substring(5,13)+(name.endsWith(".birdjournal")?".birdjournal":".jpg");
            MatrixCursor c=new MatrixCursor(columns==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:columns);
            MatrixCursor.RowBuilder r=c.newRow();
            for(String col:c.getColumnNames()) {
                if(OpenableColumns.DISPLAY_NAME.equals(col)) r.add(label);
                else if(OpenableColumns.SIZE.equals(col)) r.add(f.length());
                else r.add(null);
            }
            return c;
        } catch(FileNotFoundException ex) {return null;}
    }
    public Uri insert(Uri uri,ContentValues v) {throw new UnsupportedOperationException();}
    public int delete(Uri uri,String s,String[] a) {throw new UnsupportedOperationException();}
    public int update(Uri uri,ContentValues v,String s,String[] a) {throw new UnsupportedOperationException();}
}
