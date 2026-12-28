package cn.yuji.field;

import java.io.*;
import java.nio.file.Files;
import java.util.*;
import java.util.zip.*;

public class ShelfImportTest {
    static final String PATH="local/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.jpg";
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    static byte[] archive(String... entries)throws Exception{
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try(ZipOutputStream zip=new ZipOutputStream(bytes)){
            for(String name:entries){
                zip.putNextEntry(new ZipEntry(name));
                zip.write(name.equals("shelf.json")?"{\"format\":1}".getBytes("UTF-8"):new byte[]{1,2,3,4});
                zip.closeEntry();
            }
        }
        return bytes.toByteArray();
    }
    static ShelfImport open(byte[] bytes,File dir)throws Exception{
        return ShelfImport.open(new ByteArrayInputStream(bytes),dir);
    }
    public static void main(String[] args)throws Exception{
        File root=Files.createTempDirectory("shelf-import").toFile();
        byte[] source=archive("shelf.json",PATH);
        for(byte[] invalid:new byte[][]{archive(PATH),archive("shelf.json","../x"),
                archive("shelf.json",PATH,"unexpected.txt"),Arrays.copyOf(source,source.length-30)}){
            try(ShelfImport ignored=open(invalid,root)){throw new AssertionError();}
            catch(IOException expected){check(root.list().length==0);}
        }
        try(ShelfImport task=open(source,root)){
            check(task.json.equals("{\"format\":1}"));
            check(!task.names.get(PATH).equals(PATH));
        }
        check(root.list().length==0);
        try(ShelfImport task=open(source,root)){
            check(!task.commit(root,new HashSet<>(task.names.values()),()->false));
        }
        check(root.list().length==0);
        try(ShelfImport task=open(source,root)){
            check(task.commit(root,Collections.emptySet(),()->true));
        }
        check(root.list().length==0);
        try(ShelfImport task=open(source,root)){
            File f=new File(root,task.names.get(PATH).substring(6));
            check(task.commit(root,new HashSet<>(task.names.values()),()->f.isFile()));
            check(f.length()==4&&f.delete());
        }
        check(root.delete());
        System.out.println("Passed ZIP parsing, missing manifest, unsafe entry, truncation, cancellation, rollback, duplicate and adoption");
    }
}
