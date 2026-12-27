package cn.yuji.field;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import org.json.*;
import java.util.List;

/** Both shutter images and selected video frames use the same upright pixel plane. */
final class PhotoAnalysis {
    private final BirdDetector detector=new BirdDetector();
    private final Recognizer model=new Recognizer();

    void close(){model.close();detector.close();}

    private Object rank(AssetManager assets,Bitmap image,BirdBoxes.Box box){
        try{
            return box==null?model.rank(assets,image):
                model.rank(assets,image,box.crop(image.getWidth(),image.getHeight()));
        }catch(Exception|LinkageError|OutOfMemoryError e){
            model.close();
            return JSONObject.NULL; // An empty array means the network ran but made no suggestion.
        }
    }
    private JSONObject target(AssetManager assets,Bitmap image,BirdBoxes.Box b)throws JSONException{
        return new JSONObject().put("x",b.x).put("y",b.y).put("w",b.w).put("h",b.h)
            .put("ranks",rank(assets,image,b));
    }
    JSONObject inspect(AssetManager assets,Bitmap image,String path)throws JSONException{
        List<BirdBoxes.Box> boxes=null;
        try{boxes=detector.detect(assets,image,3);}
        catch(Exception|LinkageError|OutOfMemoryError e){detector.close();}
        JSONArray targets=new JSONArray();
        if(boxes!=null)for(BirdBoxes.Box b:boxes)targets.put(target(assets,image,b));
        Object ranks=targets.length()>0?targets.getJSONObject(0).get("ranks"):rank(assets,image,null);
        return new JSONObject().put("photo",path).put("width",image.getWidth()).put("height",image.getHeight())
            .put("located",boxes!=null).put("targets",targets).put("ranks",ranks);
    }
    JSONObject manual(AssetManager assets,Bitmap image,JSONObject selection)throws JSONException{
        float x=(float)selection.getDouble("x"), y=(float)selection.getDouble("y");
        float w=(float)selection.getDouble("w"), h=(float)selection.getDouble("h");
        if(!(x>=0&&y>=0&&w>0&&h>0&&x+w<=1.00001f&&y+h<=1.00001f))throw new JSONException("bounds");
        return target(assets,image,new BirdBoxes.Box(x,y,Math.min(1,x+w),Math.min(1,y+h),0)).put("manual",true);
    }
}
