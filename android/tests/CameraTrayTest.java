package cn.yuji.field;
import java.io.*;
import java.nio.file.*;
public class CameraTrayTest{
    static void check(boolean b){if(!b)throw new AssertionError();}
    public static void main(String[] args)throws Exception{
        File temp=Files.createTempDirectory("camera-test").toFile();
        CameraTray store=new CameraTray(temp);
        check(store.files().isEmpty());
        File blank=store.start("jpg");
        try{store.commit(blank,"jpg");throw new AssertionError();}catch(IOException expected){}
        blank.setLastModified(1000);
        File other=store.start("m4a");
        for(String ext:new String[]{"jpg","mp4","m4a"}){
            File part=store.start(ext);
            Files.write(part.toPath(),new byte[256]);
            check(store.find(part.getName())==null);
            File item=store.commit(part,ext);
            check(!part.exists()&&store.find(item.getName()).equals(item));
            check(store.find("../field-camera/"+item.getName())==null);
        }
        store.clearInterrupted();
        check(other.isFile()&&!blank.exists()&&store.find(null)==null);
        check(new CameraTray(temp).files().size()==3&&store.count()==3);
        for(File f:store.files())check(f.delete());
        check(other.delete()&&other.getParentFile().delete()&&temp.delete());
        System.out.println("Tray restart, separate originals, invalid paths, partial and empty saves passed");
    }
}
