package cn.yuji.field;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public class PhotoTilesTest {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args) throws Exception {
        check(Arrays.equals(PhotoTiles.dimensions(4032,3024),new int[]{320,240}));
        check(Arrays.equals(PhotoTiles.dimensions(1,10000),new int[]{1,320}));
        check(Arrays.equals(PhotoTiles.dimensions(31,18),new int[]{31,18}));
        Path dir=Files.createTempDirectory("photo-tiles");
        File a=dir.resolve("a").toFile(),b=dir.resolve("b").toFile();
        Files.write(a.toPath(),new byte[]{1,2,3});
        Files.write(b.toPath(),new byte[]{4,5,6});
        PhotoTiles cache=new PhotoTiles(5);
        AtomicInteger calls=new AtomicInteger();
        PhotoTiles.Encoder load=f->{calls.incrementAndGet();return Files.readAllBytes(f.toPath());};
        ExecutorService pool=Executors.newFixedThreadPool(8);
        try{
            List<Future<byte[]>> jobs=new ArrayList<>();
            for(int i=0;i<16;i++)jobs.add(pool.submit(()->cache.read(a,load)));
            for(Future<byte[]> job:jobs)check(job.get()[0]==1);
            check(calls.get()==1);
            cache.read(b,load);cache.read(a,load);
            check(calls.get()==3);
            cache.clear();
            cache.read(a,f->{cache.clear();return load.encode(f);});
            cache.read(a,load);
            check(calls.get()==5);
            Files.write(a.toPath(),new byte[]{9,4});
            check(cache.read(a,load)[0]==9);
            Files.delete(a.toPath());
            try{cache.read(a,load);throw new AssertionError();}
            catch(FileNotFoundException expected){}
            System.out.println("Tile dimensions, coalescing, byte limit, memory trim and source removal passed");
        }finally{
            pool.shutdownNow();
            a.delete();b.delete();dir.toFile().delete();
        }
    }
}
