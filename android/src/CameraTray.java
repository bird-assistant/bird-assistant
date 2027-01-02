package cn.yuji.field;

import java.io.*;
import java.util.*;

/** Originals are never eligible for the temporary cache or unreferenced journal media sweep. */
final class CameraTray {
    private final File root;
    private static final java.util.regex.Pattern NAME=java.util.regex.Pattern.compile("[0-9a-f-]{36}[.](jpg|mp4|m4a)");
    int count(){
        String[] items=root.list((dir,name)->NAME.matcher(name).matches());
        return items==null?0:items.length;
    }
    CameraTray(File privateFiles){root=new File(privateFiles,"field-camera");}
    File start(String ext)throws IOException{
        if(!Arrays.asList("jpg","mp4","m4a").contains(ext))throw new IOException();
        if(!root.isDirectory()&&!root.mkdir())throw new IOException();
        return File.createTempFile("take-", ".part",root);
    }
    File commit(File tmp,String ext)throws IOException{
        File dest=new File(root,UUID.randomUUID()+"."+ext);
        if(!root.equals(tmp.getParentFile())||!tmp.getName().endsWith(".part")||
           !NAME.matcher(dest.getName()).matches()||tmp.length()<128||!tmp.renameTo(dest))throw new IOException();
        return dest;
    }
    File find(String name){
        if(name==null||!NAME.matcher(name).matches())return null;
        File f=new File(root,name);
        return f.isFile()?f:null;
    }
    List<File> files(){
        File[] rows=root.listFiles((dir,name)->NAME.matcher(name).matches());
        if(rows==null)return Collections.emptyList();
        Arrays.sort(rows,Comparator.comparingLong(File::lastModified).reversed().thenComparing(File::getName));
        return Arrays.asList(rows);
    }
    void clearInterrupted(){
        File[] list=root.listFiles((dir,name)->name.startsWith("take-")&&name.endsWith(".part"));
        if(list!=null)for(File f:list)if(System.currentTimeMillis()-f.lastModified()>86400000L)f.delete();
    }
}
