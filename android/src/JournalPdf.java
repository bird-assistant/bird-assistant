package cn.yuji.field;

import java.io.*;
import java.util.List;
import java.util.Locale;
import java.nio.charset.StandardCharsets;

/** A page is a single, already-rendered RGB JPEG. No decoded bitmaps, device paths,
 * observation metadata, page titles, or raw video/audio files enter this document. */
final class JournalPdf {
    private final FileOutputStream out;
    private final long[] offsets;
    private JournalPdf(FileOutputStream out,int pages){
        this.out=out;
        offsets=new long[3+3*pages];
    }
    private void text(String s) throws IOException {out.write(s.getBytes(StandardCharsets.US_ASCII));}
    private void object(int id) throws IOException {
        offsets[id]=out.getChannel().position();
        text(id+" 0 obj\n");
    }
    private static int[] size(File jpeg) throws IOException {
        try(DataInputStream input=new DataInputStream(new BufferedInputStream(new FileInputStream(jpeg)))){
            if(input.readUnsignedShort()!=0xffd8)throw new IOException();
            while(true){
                if(input.readUnsignedByte()!=255)throw new IOException();
                int marker;
                do{marker=input.readUnsignedByte();}while(marker==255);
                if(marker==0xda||marker==0xd9)throw new IOException();
                int n=input.readUnsignedShort()-2;
                if(n<0)throw new IOException();
                if(marker==0xc0||marker==0xc1||marker==0xc2){
                    if(n<15||input.readUnsignedByte()!=8)throw new IOException();
                    int h=input.readUnsignedShort(),w=input.readUnsignedShort();
                    if(w<1||h<1||input.readUnsignedByte()!=3)throw new IOException();
                    return new int[]{w,h};
                }
                if(input.skipBytes(n)!=n)throw new IOException();
            }
        }
    }
    private void page(int id,File jpeg) throws IOException {
        int[] pixels=size(jpeg);
        int w=pixels[0],h=pixels[1],scale=Math.max(w,h);
        int width=Math.max(1,Math.round(842f*w/scale)),height=Math.max(1,Math.round(842f*h/scale));
        object(id);
        text("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+width+" "+height+
            "] /Resources << /XObject << /Art "+(id+1)+" 0 R >> >> /Contents "+(id+2)+" 0 R >>\nendobj\n");
        object(id+1);
        text("<< /Type /XObject /Subtype /Image /Width "+w+" /Height "+h+
             " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.length()+" >>\nstream\n");
        try(InputStream input=new FileInputStream(jpeg)){
            byte[] chunk=new byte[32768];
            for(int n;(n=input.read(chunk))!=-1;)out.write(chunk,0,n);
        }
        text("\nendstream\nendobj\n");
        object(id+2);
        String draw="q "+width+" 0 0 "+height+" 0 0 cm /Art Do Q\n";
        text("<< /Length "+draw.length()+" >>\nstream\n"+draw+"endstream\nendobj\n");
    }
    static void write(List<File> pages,File file) throws IOException {
        if(pages.isEmpty()||pages.size()>8)throw new IOException();
        try(FileOutputStream out=new FileOutputStream(file)){
            JournalPdf pdf=new JournalPdf(out,pages.size());
            pdf.text("%PDF-1.4\n");
            pdf.object(1);
            pdf.text("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
            pdf.object(2);
            pdf.text("<< /Type /Pages /Count "+pages.size()+" /Kids [");
            for(int i=0;i<pages.size();i++)pdf.text((3+i*3)+" 0 R ");
            pdf.text("] >>\nendobj\n");
            for(int i=0;i<pages.size();i++)pdf.page(3+3*i,pages.get(i));
            long trailer=out.getChannel().position();
            pdf.text("xref\n0 "+pdf.offsets.length+"\n0000000000 65535 f \n");
            for(int i=1;i<pdf.offsets.length;i++)pdf.text(String.format(Locale.ROOT,"%010d 00000 n \n",pdf.offsets[i]));
            pdf.text("trailer\n<< /Size "+pdf.offsets.length+" /Root 1 0 R >>\nstartxref\n"+trailer+"\n%%EOF\n");
        }
    }
}
