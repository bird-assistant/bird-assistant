package cn.yuji.field;

import java.io.*;
import java.nio.file.Files;
import java.util.*;
import org.json.JSONObject;

/** Exercise the production reader and final media adoption with a mini-program fixture. */
public final class WeChatFileTest {
    public static void main(String[] args) throws Exception {
        File cache = new File(args[1]), folder = new File(cache, "output");
        if (!folder.mkdir()) throw new IOException();
        byte[] original = Files.readAllBytes(new File(args[2]).toPath());
        byte[] bytes = Files.readAllBytes(new File(args[0]).toPath());
        bytes[bytes.length-1] ^= 1;
        try (ShelfImport unexpected = ShelfImport.account(new ByteArrayInputStream(bytes),cache)) {
            throw new AssertionError("Accepted corrupt photo");
        } catch (IOException expected) {
            if (cache.list().length != 1) throw new AssertionError("Staging not cleaned");
        }
        try (ShelfImport task = ShelfImport.account(new FileInputStream(args[0]),cache)) {
            System.out.println(new JSONObject().put("manifest",new JSONObject(task.json)).put("names",new JSONObject(task.names)));
            String document = new BufferedReader(new InputStreamReader(System.in,"UTF-8")).readLine();
            if (document == null) throw new AssertionError("Missing reviewed snapshot");
            Set<String> used = new HashSet<>();
            for (String name: task.files.keySet()) if (document.contains(name)) used.add(name);
            if (used.size()!=3 || !task.commit(folder,used,()->true)) throw new AssertionError("Unreferenced files or commit failure");
            File[] media=folder.listFiles();
            if (media.length!=3) throw new AssertionError("Media count");
            Set<String> seen=new HashSet<>();
            for (File item: media) {
                String ext=item.getName().substring(item.getName().lastIndexOf('.'));
                byte[] before=ext.equals(".jpg")?original:Files.readAllBytes(new File(args[3],ext.equals(".wav")?"voice.wav":"flight.mp4").toPath());
                if (!seen.add(ext) || !Arrays.equals(before, Files.readAllBytes(item.toPath()))) throw new AssertionError("Original changed");
            }
        }
        if (cache.list().length!=1) throw new AssertionError("Leaked staged files");
    }
}
