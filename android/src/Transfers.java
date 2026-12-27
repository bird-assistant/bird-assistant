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
    private File checked(Uri u) throws FileNotFoundException {
        String name=u.getLastPathSegment();
        if(name==null || !name.matches(BookFile.NAME) && !name.matches("(capture|yuji)-[a-f0-9-]{36}\\.jpg") || !uri(name).equals(u))
            throw new FileNotFoundException();
        File f=new File(getContext().getCacheDir(),name);
        if(!f.isFile()) throw new FileNotFoundException();
        return f;
    }
    public String getType(Uri u) {return u.toString().endsWith(".birdjournal")?"application/octet-stream":"image/jpeg";}
    public ParcelFileDescriptor openFile(Uri u,String mode) throws FileNotFoundException {
        File f=checked(u);
        if(!mode.equals("r") && !f.getName().startsWith("capture-")) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.parseMode(mode));
    }
    public Cursor query(Uri u,String[] columns,String selection,String[] args,String order) {
        try {
            File f=checked(u);
            MatrixCursor c=new MatrixCursor(columns==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:columns);
            MatrixCursor.RowBuilder r=c.newRow();
            for(String col:c.getColumnNames()) {
                if(OpenableColumns.DISPLAY_NAME.equals(col)) r.add("羽迹手帐-"+f.getName().substring(5,13)+(f.getName().endsWith(".birdjournal")?".birdjournal":".jpg"));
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
