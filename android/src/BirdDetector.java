package cn.yuji.field;

import android.content.res.AssetManager;
import android.graphics.*;
import org.tensorflow.lite.Interpreter;
import java.nio.*;
import java.util.*;

/** One instance per inference thread. The detector returns normalized [top,left,bottom,right]. */
final class BirdDetector {
    private Interpreter net;
    private ByteBuffer model;
    private final Bitmap tile=Bitmap.createBitmap(300,300,Bitmap.Config.ARGB_8888);
    private final Canvas canvas=new Canvas(tile);
    private final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Rect size=new Rect(0,0,300,300);
    private final int[] pixels=new int[90000];
    private final ByteBuffer rgb=ByteBuffer.allocateDirect(270000).order(ByteOrder.nativeOrder());
    private final float[][][] boxes=new float[1][20][4];
    private final float[][] classes=new float[1][20],scores=new float[1][20];
    private final float[] count=new float[1];
    private final Map<Integer,Object> outputs=new HashMap<>();
    BirdDetector(){
        outputs.put(0,boxes);outputs.put(1,classes);outputs.put(2,scores);outputs.put(3,count);
    }
    void close(){if(net!=null)net.close();net=null;model=null;}
    List<BirdBoxes.Box> detect(AssetManager assets, Bitmap photo,int limit)throws Exception{
        return detect(assets,photo,limit,null);
    }
    List<BirdBoxes.Box> detect(AssetManager assets,Bitmap photo,int limit,Rect region)throws Exception{
        if(net==null){
            byte[] data=Main.read(assets.open("detector.tflite"),8000000);
            model=ByteBuffer.allocateDirect(data.length).order(ByteOrder.nativeOrder());
            model.put(data).rewind();
            net=new Interpreter(model,new Interpreter.Options().setNumThreads(2));
        }
        canvas.drawColor(Color.BLACK);
        canvas.drawBitmap(photo,region,size,paint);
        tile.getPixels(pixels,0,300,0,0,300,300);
        rgb.clear();
        for(int p:pixels)rgb.put((byte)(p>>16)).put((byte)(p>>8)).put((byte)p);
        rgb.rewind();
        net.runForMultipleInputsOutputs(new Object[]{rgb},outputs);
        return BirdBoxes.filter(boxes[0],classes[0],scores[0],(int)count[0],limit);
    }
}
