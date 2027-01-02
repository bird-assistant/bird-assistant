package cn.yuji.field;

import java.util.Arrays;
import static cn.yuji.field.BirdBoxes.Box;

public class LiveTrackTest {
    static final Box A=box(.10f), B=box(.65f);
    static Box box(float x){return new Box(x,.1f,x+.20f,.4f,.9f);}
    static void expect(boolean test){if(!test)throw new AssertionError();}
    static void feed(LiveTrack t,long at,Box box,String bird,Box... others){
        expect(t.accept(t.epoch,at,at+50,box,bird,100,80,Arrays.asList(others),false));
    }
    public static void main(String[] args){
        LiveTrack t=new LiveTrack();
        feed(t,0,A,"翠鸟"); expect(t.box==A&&t.name.isEmpty());
        feed(t,500,A,"翠鸟"); expect(t.name.equals("翠鸟"));
        feed(t,1000,null,""); expect(t.box==A&&t.name.equals("翠鸟")&&t.fading);
        feed(t,1500,A,"翠鸟"); expect(t.box==A&&t.name.equals("翠鸟")&&!t.fading);
        feed(t,2000,A,"翠鸟"); expect(t.name.equals("翠鸟"));
        feed(t,2500,null,""); feed(t,3000,null,""); expect(t.box==A&&t.fading);
        feed(t,3500,B,"翠鸟"); expect(t.name.isEmpty());
        feed(t,4000,A,"翠鸟"); expect(t.name.isEmpty());
        feed(t,4500,A,"翠鸟",B); expect(!t.name.isEmpty());
        expect(LiveTrack.primary(A,Arrays.asList(B,A))==A);
        feed(t,5000,box(.17f),"翠鸟",box(.04f)); expect(t.name.isEmpty());
        feed(t,5500,A,"翠鸟"); expect(t.name.isEmpty());
        feed(t,6000,A,""); expect(t.name.isEmpty());
        feed(t,6500,A,"翠鸟"); expect(t.name.equals("翠鸟"));
        feed(t,7000,A,"翠鸟"); expect(!t.name.isEmpty());
        expect(!t.accept(t.epoch,6500,7100,B,"鸳鸯",100,80,Arrays.asList(A),false));
        expect(t.box==A);
        feed(t,7500,null,""); expect(t.box==A);
        t.expire(8849); expect(t.box==A);t.expire(8850);expect(t.box==null);
        feed(t,8900,A,"翠鸟"); feed(t,10800,A,"翠鸟"); expect(t.name.isEmpty());
        expect(t.accept(t.epoch,11500,14600,B,"鸳鸯",100,80,Arrays.asList(A),false)&&t.box==null);
        // Same cancellation path for shutter, rotation, lens change, pause and exit.
        for(int i=0;i<100;i++){
            int old=t.epoch;
            t.reset();
            expect(!t.accept(old,15000,15050,A,"翠鸟",100,80,Arrays.asList(B),false));
            expect(t.box==null&&t.name.isEmpty()&&t.others.isEmpty());
        }
        // Multi-target tracking & tap-to-switch primary target
        Box C=box(.40f);
        t.reset();
        expect(t.accept(t.epoch,20000,20040,A,"翠鸟",100,80,Arrays.asList(A,B,C),false));
        expect(t.box==A&&t.others.size()==2&&t.others.get(0)==B&&t.others.get(1)==C);
        expect(!t.focusAt(.01f,.01f));
        int oldTicket=t.epoch;
        expect(t.focusAt(B.x+B.w*.5f,B.y+B.h*.5f));
        expect(!t.accept(oldTicket,21100,21200,A,"翠鸟",100,80,Arrays.asList(A,C),false));
        expect(t.box==B&&t.name.isEmpty()&&t.others.size()==2&&t.others.contains(A)&&t.others.contains(C));
        // ROI region filtering keeps only detections centered inside the focus box
        expect(BirdBoxes.filterRegion(Arrays.asList(A,B,C),.25f,.05f,.40f,.50f).equals(Arrays.asList(C)));
        t.reset();
        for(int i=0;i<3;i++){
            expect(t.accept(t.epoch,22000+i*500,22050+i*500,A,"翠鸟",42,18,Arrays.asList(A),false));
            expect(t.name.isEmpty()==(i<2));
        }
        expect(t.tentative());
        feed(t,23500,A,"");expect(t.name.equals("翠鸟"));
        expect(t.accept(t.epoch,24000,24050,A,"翠鸟",100,82,Arrays.asList(A),true));
        expect(t.name.isEmpty()); // same box, different scene
        feed(t,24500,A,"翠鸟");expect(!t.tentative()&&t.name.equals("翠鸟"));
        int ticket=t.epoch;
        t.zoom(1.1f,24600);
        expect(t.box.x<A.x&&t.box.w>A.w&&!t.name.isEmpty());
        expect(!t.accept(ticket,24580,24610,B,"鸳鸯",97,60,Arrays.asList(B),false));
        t.zoom(1.3f,24650);expect(t.box==null&&t.name.isEmpty());
        for(int i=0;i<6;i++)
            expect(t.accept(t.epoch,25000+i*500,25050+i*500,A,"翠鸟",70,3,Arrays.asList(A),false));
        expect(t.name.isEmpty()&&t.needsPhoto(27550)); // near-tie
        feed(t,28000,box(.12f),"翠鸟");expect(t.box.x>A.x&&t.box.x<.12f);
        expect(t.accept(t.epoch,28500,28550,null,"",0,0,Arrays.asList(),true)&&t.box==null);
        expect(LiveFrame.changed(new int[]{0,0},new int[]{-1,-1}));
        expect(!LiveFrame.changed(new int[]{0},new int[]{0x121212}));
        int[] sq=LiveFrame.square(320,640,null);
        expect(Arrays.equals(sq,new int[]{0,160,320,480}));
        Box mapped=LiveFrame.map(A,sq,320,640);
        expect(Math.abs(mapped.y-.30f)<.0001f&&Math.abs(mapped.h-.15f)<.0001f);
        expect(Arrays.equals(LiveFrame.square(640,320,B),new int[]{320,0,640,320}));
        Box torso=new Box(.11f,.12f,.28f,.26f,.95f);
        expect(LiveFrame.distinct(Arrays.asList(torso,A,B)).equals(Arrays.asList(A,B)));
        expect(LiveFrame.distinct(Arrays.asList(A,box(.2f))).size()==2);
        t.reset();
        feed(t,30000,A,"翠鸟");
        feed(t,30500,A,"翠鸟",box(.20f));
        expect(t.others.isEmpty()&&t.name.isEmpty());
        feed(t,31000,A,"翠鸟",box(.21f));
        expect(t.others.size()==1&&t.name.isEmpty());
        feed(t,31500,A,"翠鸟",B);expect(t.others.size()==1&&t.others.get(0)==B);
        System.out.println("Live tracking, brief gaps, zoom, vote strength, cuts, multi-target, ROI and expiry passed");
    }
}
