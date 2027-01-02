package cn.yuji.field;
public class LensScaleTest {
    static void check(boolean b){if(!b)throw new AssertionError();}
    public static void main(String[]args){
        for(float dp:new float[]{1,1.5f,2.75f,4})for(float z:new float[]{.5f,1,1.5f,3.5f,5,10,30}){
            check(Math.abs(LensScale.step(1,LensScale.offset(1,z,dp),dp,.5f,40)-z)<.001f);
            check(LensScale.step(1,99999,dp,1,8)==8&&LensScale.step(1,-99999,dp,.5f,5)==.5f);
        }
        check(LensScale.stops(1,10).size()==5&&LensScale.stops(1,1).size()==1);
        check(LensScale.stops(1,4).get(3)==4);
        for(int w:new int[]{320,540,1024})for(int h:new int[]{260,720,1104}){
            for(float aspect:new float[]{.75f,9f/16,4f/3,16f/9}){
                float[] s=LensScale.fill(w,h,aspect);
                check(s[0]>=1&&s[1]>=1&&Math.abs(w*s[0]/(h*s[1])-aspect)<.001);
                for(float scale:s){
                    check(LensScale.source(.5f,scale)==.5f);
                    check(LensScale.source(0,scale)>=0&&LensScale.source(1,scale)<=1);
                }
            }
        }
        System.out.println("Lens bounds, log stops and focus after crop passed");
    }
}
