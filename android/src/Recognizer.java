package cn.yuji.field;

import android.content.res.AssetManager;
import android.graphics.*;
import org.tensorflow.lite.Interpreter;
import org.json.*;
import java.io.*;
import java.nio.*;
import java.util.*;

final class Recognizer {
    // The verified Coral model takes uint8 RGB and returns 964 labels then background.
    // Confined to one worker. Reuse only on that executor, release when memory is tight.
    private Interpreter net;
    private final Bitmap tile=Bitmap.createBitmap(224,224,Bitmap.Config.ARGB_8888);
    private final Canvas canvas=new Canvas(tile);
    private final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG);
    private ByteBuffer model;
    private final int[] pixels=new int[224*224];
    private final ByteBuffer rgb=ByteBuffer.allocateDirect(224*224*3).order(ByteOrder.nativeOrder());
    void close(){
        if(net!=null)net.close();
        net=null;model=null;
    }
    private void load(AssetManager assets) throws Exception {
        byte[] weights=Main.read(assets.open("bird.tflite"),5000000);
        model=ByteBuffer.allocateDirect(weights.length).order(ByteOrder.nativeOrder());
        model.put(weights).rewind();
        net=new Interpreter(model,new Interpreter.Options().setNumThreads(2));
    }
    // Include background in the margin even though it has no bird name.
    int[] live(AssetManager assets,Bitmap photo,int[] bounds) throws Exception {
        prepare(assets,photo,bounds);
        return BirdScores.live(run(false));
    }
    JSONArray still(AssetManager assets,Bitmap photo,int[] bounds) throws Exception {
        if(bounds==null){
            int w=photo.getWidth(),h=photo.getHeight(),s=Math.min(w,h);
            bounds=new int[]{(w-s)/2,(h-s)/2,(w-s)/2+s,(h-s)/2+s};
        }
        prepare(assets,photo,bounds);
        return stillRanks();
    }
    private void prepare(AssetManager assets,Bitmap photo,int[] bounds) throws Exception {
        if(net==null)load(assets);
        // Alpha in a PNG must never expose pixels left by a previous shot.
        canvas.drawColor(Color.BLACK);
        canvas.drawBitmap(photo,new Rect(bounds[0],bounds[1],bounds[2],bounds[3]),new Rect(0,0,224,224),paint);
        tile.getPixels(pixels,0,224,0,0,224,224);
    }
    private JSONArray stillRanks() throws Exception {
        byte[] first=run(false),second=null;
        // Only stills and selected frames get two passes. Live preview stays single-pass.
        try{second=run(true);}
        catch(RuntimeException failure){close();} // Keep the valid first result.
        JSONArray ranks=new JSONArray();
        for(int[] entry:BirdScores.top(first,second)){
            if(entry[1]==0)break;
            ranks.put(new JSONArray().put(entry[0]).put(entry[1]));
        }
        return ranks;
    }
    private byte[] run(boolean mirror){
        rgb.clear();
        for(int y=0;y<224;y++){
            for(int x=0;x<224;x++){
                int p=pixels[y*224+(mirror?223-x:x)];
                rgb.put((byte)(p>>16)).put((byte)(p>>8)).put((byte)p);
            }
        }
        rgb.rewind();
        byte[][] out=new byte[1][BirdScores.BACKGROUND+1];
        try{net.run(rgb,out);}catch(RuntimeException e){close();throw e;}
        return out[0];
    }
}
