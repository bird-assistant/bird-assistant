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
        check(LensScale.label(2f).equals("2×")&&LensScale.label(3.5f).equals("3.5×"));
        check(LensScale.step(1,144,1,1,10)==2);
        check(LensScale.presetSize(220,5,43,46)==44);
        check(LensScale.presetSize(240,5,43,46)==46);
        check(LensScale.presetSize(220,7,43,46)==44);
        for(float dp:new float[]{1,1.5f,2.625f,3,3.5f,4}){
            int available=Math.round(320*dp)-2*Math.round(6*dp)-2*Math.round(44*dp);
            int size=LensScale.presetSize(available,5,Math.round(43*dp),Math.round(46*dp));
            check(5*size<=available&&size>=Math.round(43*dp));
        }
        check(LensScale.nudge(1.84f,1,1,1.85f)==1.85f);
        check(LensScale.nudge(1.85f,-1,1,1.85f)==1.8f);
        for(float min:new float[]{.5f,.6f,1,1.1f})for(float max:new float[]{1.85f,2,4,5,10,30,100}){
            java.util.List<Float> keys=LensScale.stops(min,max);
            check(keys.get(0)==min&&keys.get(keys.size()-1)==max);
            for(int i=0;i<keys.size();i++)check(LensScale.closest(keys,keys.get(i))==i);
            float prev=-1;
            for(LensScale.Tick t:LensScale.ticks(min,max)){
                check(t.value>prev&&t.value>=min&&t.value<=max);
                prev=t.value;
            }
            check(prev==max);
            int slot=0;
            float z=min;
            for(int j=0;j<1100 && z<max;j++){
                int next=LensScale.closest(keys,z);
                check(next>=slot&&next<keys.size());slot=next;
                float increased=LensScale.nudge(z,1,min,max);
                check(increased>z&&increased<=max);
                z=increased;
            }
            check(z==max&&LensScale.nudge(z,1,min,max)==max);
            for(int j=0;j<1100 && z>min;j++){
                float decreased=LensScale.nudge(z,-1,min,max);
                check(decreased<z&&decreased>=min);
                z=decreased;
            }
            check(z==min&&LensScale.nudge(z,-1,min,max)==min);
            for(int width:new int[]{140,180,218,240,288,415}){
                int content=46*keys.size();
                for(int i=0;i<keys.size();i++){
                    int x=i*46+23;
                    int scroll=LensScale.scrollTarget(x,width,content);
                    check(scroll>=0&&scroll<=Math.max(0,content-width));
                    check(x-scroll>=23&&x-scroll<=width-23);
                }
            }
        }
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
        System.out.println("Lens bounds, drag, 0.1 nudges, labels, selector visibility and crop passed");
    }
}
