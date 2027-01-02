package cn.yuji.field;
import java.nio.ByteBuffer;
public class PreviewPixelsTest {
    static void check(boolean b){if(!b)throw new AssertionError();}
    public static void main(String[]args){
        check(PreviewPixels.size(540,871)==304&&PreviewPixels.size(871,871)==480);
        int[] rgb={0xff0000,0,0xffffff,0,0,0,0,0,0x0000ff,0,0,0,0,0,0,0};
        ByteBuffer y=ByteBuffer.allocate(24),chroma=ByteBuffer.allocate(12);
        PreviewPixels.fill(0,rgb,4,4,y,6,1);
        PreviewPixels.fill(1,rgb,4,4,chroma,6,2);
        chroma.position(1);
        PreviewPixels.fill(2,rgb,4,4,chroma,6,2);
        check((y.get(2)&255)==235&&y.get(1)==16&&y.get(4)==0&&y.get(12)==41);
        check(chroma.get(0)==90&&(chroma.get(1)&255)==240&&(chroma.get(2)&255)==128);
        check(chroma.get(4)==0&&(chroma.get(6)&255)==240&&chroma.get(7)==110);
        System.out.println("Camera sizes, padded luma and interleaved chroma passed");
    }
}
