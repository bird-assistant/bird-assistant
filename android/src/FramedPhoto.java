package cn.yuji.field;

import android.graphics.BitmapFactory;
import android.util.Base64;
import java.io.*;
import java.util.UUID;

/** Only accept bounded JPEG output. Neither a path nor an upload request crosses this bridge. */
final class FramedPhoto {
    static String stage(DiscussionMedia draft, String encoded) {
        try {
            return draft.add(checked(encoded));
        } catch (Exception | OutOfMemoryError failure) {
            return "";
        }
    }

    private static byte[] checked(String encoded) throws IOException {
        if(encoded==null||encoded.length()>6000000)throw new IOException();
        byte[] bytes=Base64.decode(encoded,Base64.NO_WRAP);
        if(bytes.length<32||bytes[0]!=(byte)255||bytes[1]!=(byte)216)throw new IOException();
        BitmapFactory.Options size=new BitmapFactory.Options();
        size.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,size);
        if(!"image/jpeg".equals(size.outMimeType)||size.outWidth<1||size.outHeight<1||
           size.outWidth>2048||size.outHeight>2048)throw new IOException();
        return bytes;
    }

    static String write(File root, DiscussionMedia draft, String key, String encoded) {
        File path=null;
        try {
            if(key==null)return "";
            byte[] bytes=checked(encoded);
            if(!key.isEmpty()){
                if(draft==null)return "";
                synchronized(draft){
                    draft.get(key);
                    return draft.add(bytes);
                }
            }
            path=new File(root,UUID.randomUUID().toString()+".jpg");
            try(FileOutputStream out=new FileOutputStream(path)){out.write(bytes);}
            return "local/"+path.getName();
        }catch(Exception|OutOfMemoryError failure){
            if(path!=null)path.delete();
            return "";
        }
    }
}
