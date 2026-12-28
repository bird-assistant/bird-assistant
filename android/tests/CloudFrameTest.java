package cn.yuji.field;

import java.io.IOException;
import org.json.*;

public class CloudFrameTest {
    static JSONObject track(double right,String name)throws Exception{
        return new JSONObject().put("visibility","detected").put("recognizable",true)
                .put("bbox",new JSONObject().put("x1",0).put("x2",right).put("y1",.1).put("y2",.9))
                .put("species",new JSONObject().put("state","candidate").put("candidates",new JSONArray()
                        .put(new JSONObject().put("common_name_zh",name).put("score_type","relative_similarity"))));
    }
    static void require(boolean v){if(!v)throw new AssertionError();}
    public static void main(String[] args)throws Exception{
        JSONObject subject=track(.95,"白鹭");
        JSONObject data=new JSONObject().put("type","vision.frame.result").put("frame_id","one")
                .put("session_id","bird").put("tracks",new JSONArray().put(track(.28,"夜鹭")).put(subject));
        require("白鹭".equals(CloudFrame.tracked(data,"bird","one")));
        for(String key:new String[]{"frame_id","session_id","type"}){
            JSONObject old=new JSONObject(data.toString()).put(key,"old");
            try{CloudFrame.tracked(old,"bird","one");throw new AssertionError();}
            catch(IOException expected){}
        }
        subject.put("visibility","temporarily_lost");
        require(CloudFrame.tracked(data,"bird","one").isEmpty());
        require("夜鹭".equals(CloudFrame.tracked(data,"bird","one",.15,.35)));
        subject.put("visibility","detected");
        for(String key:new String[]{"held","switch_pending"}){
            subject.getJSONObject("species").put("stability",key);
            require(CloudFrame.tracked(data,"bird","one").isEmpty());
        }
        subject.getJSONObject("species").put("stability","stable")
                .getJSONArray("candidates").getJSONObject(0).put("score_type","mock");
        try{CloudFrame.tracked(data,"bird","one");throw new AssertionError();}
        catch(IOException expected){}
    }
}
