package cn.yuji.field;

import java.io.IOException;
import java.util.Arrays;
import java.util.Base64;
import java.util.Random;

public final class ViewportPipeTest {
    interface Read { Object run() throws IOException; }

    static void rejected(Read f) throws IOException {
        try {
            f.run();
            throw new AssertionError("unexpected frame access");
        } catch (IOException expected) {}
    }

    public static void main(String[] args) throws Exception {
        byte[] raw = new byte[1_300_000];
        new Random(31).nextBytes(raw);
        raw[0]=(byte)0xff;raw[1]=(byte)0xd8;
        String image = "data:image/jpeg;base64,"+Base64.getEncoder().encodeToString(raw);
        ViewportPipe pipe=new ViewportPipe();
        pipe.begin(1,2);
        pipe.begin(2,2);
        rejected(()->pipe.publish(1,2,image));
        String url=pipe.publish(2,2,image);
        if (!url.matches("terrain/[0-9a-f]{32}"))throw new AssertionError(url);
        rejected(()->pipe.take(url,3));
        rejected(()->pipe.take(url+"/",2));
        ViewportPipe.Frame f=pipe.take(url,2);
        if (!f.mime.equals("image/jpeg")||!Arrays.equals(f.bytes,raw))throw new AssertionError();
        rejected(()->pipe.take(url,2));
        rejected(()->pipe.publish(2,2,image));
        pipe.begin(3,2);
        String old=pipe.publish(3,2,image);
        pipe.begin(4,2);
        rejected(()->pipe.take(old,2));
        rejected(()->pipe.publish(4,3,image));
        rejected(()->pipe.publish(4,2,"data:image/jpeg;base64,abc"));
        rejected(()->pipe.publish(4,2,"data:image/png;base64,***"));
        rejected(()->pipe.publish(4,2,"https://example.com"));
        rejected(()->pipe.publish(4,2,image.replace("jpeg","png")));
        pipe.clear();
        rejected(()->pipe.publish(4,2,image));
        pipe.begin(5,3);
        String ticket=pipe.publish(5,3,"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW4sAAAAASUVORK5CYII=");
        pipe.clear();
        rejected(()->pipe.take(ticket,3));
        System.out.println("One use, stale ticket, session, opt-out and MIME validation passed. "
            +image.length()+" frame characters -> "+url.length()+" local reference characters.");
    }
}
