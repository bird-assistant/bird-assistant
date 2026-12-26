package cn.yuji.field;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import org.json.*;

// Run the production codec on Android with the two-page payload from reading.py.
public final class BookFileTest {
    public static void main(String[] args)throws Exception{
        File root=new File(args[0]),file=new File(root,"sample.birdjournal"),dir=new File(root,"check");
        JSONObject p=new JSONObject(new String(Files.readAllBytes(new File(root,"packet.json").toPath()),StandardCharsets.UTF_8));
        BookFile.write(file,p,name->new FileInputStream(new File(root,name)));
        BookFile.erase(dir);
        JSONObject m=BookFile.unpack(new FileInputStream(file),dir);
        if(m.getJSONObject("document").getJSONArray("pages").length()!=2)throw new AssertionError();
        if(!Arrays.equals(Files.readAllBytes(new File(root,"common-kingfisher.jpg").toPath()),Files.readAllBytes(new File(dir,"media-0.jpg").toPath())))throw new AssertionError();
        BookFile.erase(dir);
        byte[] good=Files.readAllBytes(file.toPath());
        for(int at:new int[]{0,8,14,good.length-5,good.length-1,-1,-2}){
            byte[] bad=Arrays.copyOf(good,good.length+(at<0?at==-1?-1:1:0));
            if(at>=0)bad[at]^=1;
            try{BookFile.unpack(new ByteArrayInputStream(bad),dir);throw new AssertionError();}
            catch(IOException expected){if(dir.exists())throw new AssertionError();}
        }
        System.out.println("Android round trip and 7 malformed file checks passed");
    }
}
