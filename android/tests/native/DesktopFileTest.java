package cn.yuji.field;

import java.io.*;
import java.util.*;
import org.json.JSONObject;

/** Pipe the two independently verified desktop files through the real Android reader. */
public final class DesktopFileTest {
    public static void main(String[] args) throws Exception {
        File cache = new File(args[0]), folder = new File(cache, "saved");
        if (!folder.mkdir()) throw new IOException();
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in,"UTF-8"));
        for (int i=1; i<args.length; ++i) {
            try (ShelfImport task = ShelfImport.account(new FileInputStream(args[i]),cache)) {
                System.out.println(new JSONObject().put("manifest",new JSONObject(task.json)).put("names",new JSONObject(task.names)));
                String reviewed = input.readLine();
                Set<String> used = new HashSet<>();
                for (String name: task.files.keySet()) if (reviewed.contains(name)) used.add(name);
                if (used.size()!=6 || !task.commit(folder,used,()->true)) throw new AssertionError("Unexpected import");
            }
        }
        if (folder.list().length!=12 || cache.list().length!=1) throw new AssertionError("Wrong number of files");
    }
}
