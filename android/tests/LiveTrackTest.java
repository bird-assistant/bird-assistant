package cn.yuji.field;

import java.util.Arrays;
import static cn.yuji.field.BirdBoxes.Box;

public class LiveTrackTest {
    static final Box A=box(.10f), B=box(.65f);
    static Box box(float x){return new Box(x,.1f,x+.20f,.4f,.9f);}
    static void expect(boolean test){if(!test)throw new AssertionError();}
    static void feed(LiveTrack t,long at,Box box,String bird,Box... others){
        expect(t.accept(t.epoch,at,at+50,box,bird,Arrays.asList(others)));
    }
    public static void main(String[] args){
        LiveTrack t=new LiveTrack();
        feed(t,0,A,"翠鸟"); expect(t.box==A&&t.name.isEmpty());
        feed(t,500,A,"翠鸟"); expect(t.name.equals("翠鸟"));
        feed(t,1000,null,""); expect(t.box==A&&t.name.isEmpty()&&t.fading);
        feed(t,1500,A,"翠鸟"); expect(t.box==A&&t.name.isEmpty()&&!t.fading);
        feed(t,2000,A,"翠鸟"); expect(t.name.equals("翠鸟"));
        feed(t,2500,null,""); feed(t,3000,null,""); expect(t.box==null);
        feed(t,3500,B,"翠鸟"); expect(t.name.isEmpty());
        feed(t,4000,A,"翠鸟"); expect(t.name.isEmpty());
        feed(t,4500,A,"翠鸟",B); expect(!t.name.isEmpty());
        expect(LiveTrack.primary(A,Arrays.asList(B,A))==A);
        feed(t,5000,box(.17f),"翠鸟",box(.04f)); expect(t.name.isEmpty());
        feed(t,5500,A,"翠鸟"); expect(t.name.isEmpty());
        feed(t,6000,A,""); expect(t.name.isEmpty());
        feed(t,6500,A,"翠鸟"); expect(t.name.isEmpty());
        feed(t,7000,A,"翠鸟"); expect(!t.name.isEmpty());
        expect(!t.accept(t.epoch,6500,7100,B,"鸳鸯",Arrays.asList(A)));
        expect(t.box==A);
        feed(t,7500,null,""); expect(t.box==A);
        t.expire(8300); expect(t.box==null);
        feed(t,8500,A,"翠鸟"); feed(t,10800,A,"翠鸟"); expect(t.name.isEmpty());
        expect(t.accept(t.epoch,11500,14600,B,"鸳鸯",Arrays.asList(A))&&t.box==null);
        // Same cancellation path for shutter, rotation, lens change, pause and exit.
        for(int i=0;i<100;i++){
            int old=t.epoch;
            t.reset();
            expect(!t.accept(old,15000,15050,A,"翠鸟",Arrays.asList(B)));
            expect(t.box==null&&t.name.isEmpty()&&t.others.isEmpty());
        }
        // Multi-target tracking & tap-to-switch primary target
        Box C=box(.40f);
        t.reset();
        expect(t.accept(t.epoch,20000,20040,A,"翠鸟",Arrays.asList(A,B,C)));
        expect(t.box==A&&t.others.size()==2&&t.others.get(0)==B&&t.others.get(1)==C);
        expect(!t.focusAt(.01f,.01f));
        int oldTicket=t.epoch;
        expect(t.focusAt(B.x+B.w*.5f,B.y+B.h*.5f));
        expect(!t.accept(oldTicket,21100,21200,A,"翠鸟",Arrays.asList(A,C)));
        expect(t.box==B&&t.name.isEmpty()&&t.others.size()==2&&t.others.contains(A)&&t.others.contains(C));
        // ROI region filtering keeps only detections centered inside the focus box
        expect(BirdBoxes.filterRegion(Arrays.asList(A,B,C),.25f,.05f,.40f,.50f).equals(Arrays.asList(C)));
        System.out.println("Live replay: one miss retained outline only, two misses cleared, multi-target/ROI/switch/cross/expiry/reset passed");
    }
}
