package cn.yuji.field;
import java.nio.ByteBuffer;

/** Camera RGB to limited-range 4:2:0. Android encoders can pad or interleave planes. */
final class PreviewPixels {
    static int size(int axis,int longest){
        return Math.max(16,Math.round(axis*30f/Math.max(1,longest))*16);
    }
    static void fill(int channel,int[] rgb,int width,int height,ByteBuffer out,int row,int pixel){
        int step=channel==0?1:2,start=out.position();
        for(int y=0;y<height;y+=step){
            int pos=start+(y/step)*row;
            for(int x=0;x<width;x+=step,pos+=pixel){
                int v=rgb[y*width+x],r=(v>>16)&255,g=(v>>8)&255,b=v&255;
                int value=channel==0?16+((66*r+129*g+25*b+128)>>8):
                    channel==1?128+((-38*r-74*g+112*b+128)>>8):
                        128+((112*r-94*g-18*b+128)>>8);
                out.put(pos,(byte)value);
            }
        }
    }
}
