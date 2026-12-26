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
    JSONArray rank(AssetManager assets,Bitmap photo) throws Exception {
        int w=photo.getWidth(),h=photo.getHeight(),s=Math.min(w,h);
        return rank(assets,photo,new int[]{(w-s)/2,(h-s)/2,(w-s)/2+s,(h-s)/2+s});
    }
    JSONArray rank(AssetManager assets,Bitmap photo,int[] bounds) throws Exception {
        if(net==null)load(assets);
        canvas.drawBitmap(photo,new Rect(bounds[0],bounds[1],bounds[2],bounds[3]),new Rect(0,0,224,224),paint);
        tile.getPixels(pixels,0,224,0,0,224,224);
        rgb.clear();
        for(int p:pixels) rgb.put((byte)(p>>16)).put((byte)(p>>8)).put((byte)p);
        rgb.rewind();
        byte[][] out=new byte[1][965];
        try{net.run(rgb,out);}catch(RuntimeException e){close();throw e;}
        JSONArray ranks=new JSONArray();
        for(int round=0;round<3;round++){
            int best=0;
            for(int j=1;j<965;j++) if((out[0][j]&255)>(out[0][best]&255)) best=j;
            int score=out[0][best]&255;
            if(score==0 || best==964) break;
            ranks.put(new JSONArray().put(best).put(score));
            out[0][best]=0;
        }
        return ranks;
    }
}
