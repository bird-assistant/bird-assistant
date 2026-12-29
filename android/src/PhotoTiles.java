package cn.yuji.field;

import java.io.*;
import java.util.*;

/** Compressed local thumbnails only. The immutable file name identifies the photo;
 * an absent or replaced file never resolves to a previous cache entry. */
final class PhotoTiles {
    interface Encoder { byte[] encode(File file) throws IOException; }
    static final int EDGE = 320;
    private final Map<String,byte[]> entries = new LinkedHashMap<>(32,.75f,true);
    private int size;
    private final int budget;
    private final Object[] gates = {new Object(),new Object()};
    private long generation;

    PhotoTiles(int bytes) { budget=bytes; }

    static int[] dimensions(int w,int h) {
        if(w<=0||h<=0)throw new IllegalArgumentException();
        double scale=Math.min(1.,EDGE/(double)Math.max(w,h));
        return new int[]{Math.max(1,(int)Math.round(w*scale)),Math.max(1,(int)Math.round(h*scale))};
    }

    // WebView may request the same thumbnail from multiple cards concurrently.
    // Two lanes bound decode memory without blocking cache hits or onTrimMemory.
    byte[] read(File file,Encoder encoder) throws IOException {
        if(!file.isFile()||file.length()==0)throw new FileNotFoundException();
        long modified=file.lastModified(),length=file.length();
        String id=file.getName()+":"+length+":"+modified;
        synchronized(this){
            byte[] hit=entries.get(id);
            if(hit!=null)return hit;
        }
        synchronized(gates[id.hashCode()&1]){
            long stamp;
            synchronized(this){
                byte[] hit=entries.get(id);
                if(hit!=null)return hit;
                stamp=generation;
            }
            byte[] image=encoder.encode(file);
            if(file.length()!=length||file.lastModified()!=modified)throw new IOException();
            synchronized(this){
                if(stamp==generation&&image.length<=budget){
                    entries.put(id,image);
                    size+=image.length;
                    Iterator<byte[]> it=entries.values().iterator();
                    while(size>budget){
                        size-=it.next().length;
                        it.remove();
                    }
                }
            }
            return image;
        }
    }
    synchronized void clear(){
        generation++;
        entries.clear();
        size=0;
    }
}
