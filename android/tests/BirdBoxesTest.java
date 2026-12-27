package cn.yuji.field;
import java.util.*;

public class BirdBoxesTest {
    static void check(boolean test){if(!test)throw new AssertionError();}
    public static void main(String[] args){
        float[][] coords={{.1f,-.1f,.6f,.4f},{.09f,0,.59f,.4f},{.6f,.7f,1.2f,1.01f},
            {0,0,1,1},{0,0,1,1},{0,0,Float.NaN,1},{0,.4f,.1f,.6f},{.7f,.1f,.9f,.3f}};
        float[] ids={15,15,15,0,15,15,15,15},scores={.7f,.8f,.71f,.95f,.48f,.9f,.55f,.53f};
        check(BirdBoxes.filter(coords,ids,scores,0,3).size()==0);
        check(BirdBoxes.filter(coords,ids,scores,2,3).size()==1);
        List<BirdBoxes.Box> result=BirdBoxes.filter(coords,ids,scores,8,3);
        check(result.size()==3&&result.get(0).score==.8f&&result.get(1).score==.71f&&result.get(2).score==.55f);
        for(BirdBoxes.Box b:result)for(int w=3;w<3000;w+=47)for(int h=2;h<3000;h+=43){
            int[] r=b.crop(w,h);
            check(r[0]>=0&&r[1]>=0&&r[2]<=w&&r[3]<=h&&r[0]<r[2]&&r[2]-r[0]==r[3]-r[1]);
        }
        BirdBoxes.Match match=new BirdBoxes.Match();
        BirdBoxes.Box a=result.get(0),b=result.get(1);
        check(!match.update(a,"kingfisher",0));
        check(match.update(a,"kingfisher",500));
        check(!match.update(b,"kingfisher",1000));
        check(!match.update(b,"duck",1500));
        check(match.update(b,"duck",3500));
        check(!match.update(b,"duck",7200));
        match.clear();
        check(!match.update(b,"duck",7700));
        check(!match.update(null,"",8200));
        check(!match.update(b,"duck",8700));
        check(!match.update(b,"",9200)&&!match.update(b,"",9700));
        System.out.println("Bird filtering, match continuity, overlap, ordering, empty buffers and edge crops passed");
    }
}
