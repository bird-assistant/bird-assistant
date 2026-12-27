package cn.yuji.field;

public class OpticsTest {
    static void check(boolean test){if(!test)throw new AssertionError();}
    public static void main(String[] args){
        if(Optics.lensGroup(true,false,1,1)!=0||Optics.lensGroup(false,true,1,1)!=1
           ||Optics.lensGroup(false,false,1,1)!=2||Optics.lensGroup(false,true,0,1)!=-1
           ||Optics.lensGroup(true,false,1,0)!=-1)throw new AssertionError("lens grouping");
        for(int d=0;d<360;d+=90)for(int s=0;s<360;s+=90){
            if(Optics.facingRotation(s,d,true)!=(s+d)%360||
               Optics.facingRotation(s,d,false)!=(s+360-d)%360)throw new AssertionError("rotation");
        }

        int count=0;
        check(Optics.relative(90,270)==180);
        check(Optics.relative(270,90)==180);
        check(Optics.relative(90,90)==0);
        check(Optics.relative(90,180)==270);
        check(Optics.clamp(0,.5f,15)==.5f&&Optics.clamp(18,1,10)==10);
        check(Optics.previewCost(1280,960,8000,6000)<Optics.previewCost(1920,1080,8000,6000));
        for(int r:new int[]{0,90,180,270}){
            for(float aspect:new float[]{4f/3,16f/9,1}){
                for(float crop:new float[]{1,2,4,10,30}){
                    int[] bounds=Optics.crop(12,8,4000,3000,crop);
                    check(bounds[2]+bounds[0]==4024&&bounds[1]+bounds[3]==3016);
                    for(int a=0;a<=20;a++)for(int b=0;b<=20;b++){
                        int[] m=Optics.meter(a/20f,b/20f,r,12,8,4000,3000,aspect,crop);
                        check(m[0]>=bounds[0]&&m[1]>=bounds[1]&&m[0]+m[2]<=bounds[2]&&m[1]+m[2]<=bounds[3]);
                        check(m[2]>0);
                        if(a==10&&b==10)check(Math.abs(m[0]+m[2]/2f-2012)<=1&&Math.abs(m[1]+m[2]/2f-1508)<=1);
                        if(a==0&&b==0){
                            check((m[0]<2012)==(r==0||r==90));
                            check((m[1]<1508)==(r==0||r==270));
                        }
                        count++;
                    }
                }
            }
        }
        System.out.println(count+" metering and rotation cases passed");
    }
}
