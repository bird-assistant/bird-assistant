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
    static JSONArray rank(AssetManager assets,Bitmap photo) throws Exception {
        byte[] weights=Main.read(assets.open("bird.tflite"),5000000);
        ByteBuffer model=ByteBuffer.allocateDirect(weights.length).order(ByteOrder.nativeOrder());
        model.put(weights).rewind();
        int w=photo.getWidth(),h=photo.getHeight(),s=Math.min(w,h);
        Bitmap tile=Bitmap.createBitmap(224,224,Bitmap.Config.ARGB_8888);
        new Canvas(tile).drawBitmap(photo,new Rect((w-s)/2,(h-s)/2,(w-s)/2+s,(h-s)/2+s),
                    new Rect(0,0,224,224),new Paint(Paint.FILTER_BITMAP_FLAG));
        int[] pixels=new int[224*224];
        tile.getPixels(pixels,0,224,0,0,224,224);
        tile.recycle();
        ByteBuffer rgb=ByteBuffer.allocateDirect(pixels.length*3).order(ByteOrder.nativeOrder());
        for(int p:pixels) rgb.put((byte)(p>>16)).put((byte)(p>>8)).put((byte)p);
        rgb.rewind();
        byte[][] out=new byte[1][965];
        try(Interpreter net=new Interpreter(model,new Interpreter.Options().setNumThreads(2))){
            net.run(rgb,out);
        }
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
