package cn.yuji.field;

public class ClipSelectionTest {
    static void check(boolean result){if(!result)throw new AssertionError();}
    public static void main(String[] args){
        ClipSelection s=new ClipSelection(new long[]{0,70000,33000,186000,99000,240000});
        check(s.nearest(0)==0&&s.nearest(35)==33000&&s.nearest(141)==99000&&s.nearest(149)==186000);
        check(s.nearest(60000)==240000);
        check(!s.canConfirm());
        int first=s.request();
        check(s.display(first)&&s.canConfirm());
        int next=s.request();
        for(int i=0;i<10000;i++)s.request();
        int last=s.request();
        check(!s.display(next)&&!s.canConfirm());
        check(s.display(last)&&s.canConfirm());
        s.close();check(!s.canConfirm()&&!s.display(last));
        check(ClipSelection.black(new int[]{0xff000000,0xff101010}));
        check(!ClipSelection.black(new int[]{0xff030303,0xff123456}));
        for(int angle:new int[]{0,90,180,270}){
            check(ClipSelection.needsTurn(angle,1920,1080,1280,720)==(angle%180!=0));
            check(!ClipSelection.needsTurn(angle,1920,1080,720,1280));
            check(!ClipSelection.needsTurn(angle,720,720,480,480));
        }
        check(ClipSelection.interval(0,250,250)&&ClipSelection.interval(1000,4440,5000));
        check(!ClipSelection.interval(1200,1300,5000)&&!ClipSelection.interval(-1,250,5000));
        check(!ClipSelection.interval(800,700,900)&&!ClipSelection.interval(0,900,899));
        System.out.println("VFR, timeline edges, 10000 seeks, late frames, black frames and audio intervals passed");
    }
}
