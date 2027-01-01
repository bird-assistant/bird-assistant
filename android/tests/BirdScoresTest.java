package cn.yuji.field;
import java.util.Arrays;

public final class BirdScoresTest {
    static void check(int[][] got,int... pairs){
        for(int i=0;i<3;i++)if(got[i][0]!=pairs[2*i]||got[i][1]!=pairs[2*i+1])
            throw new AssertionError(Arrays.deepToString(got));
    }
    public static void main(String[] args){
        byte[] a=new byte[965],b=new byte[965];
        check(BirdScores.top(a,b),0,0,0,0,0,0);
        a[18]=(byte)204;a[9]=30;a[12]=12;a[0]=5;
        check(BirdScores.top(a,null),18,204,9,30,12,12);
        b[9]=(byte)255;b[12]=1;
        check(BirdScores.top(a,b),9,143,18,102,12,7);
        b[964]=(byte)204;
        check(BirdScores.top(a,b),9,143,0,0,0,0);
        a[964]=(byte)204;
        check(BirdScores.top(a,null),18,204,0,0,0,0);
        a[964]=(byte)255;
        check(BirdScores.top(a,b),0,0,0,0,0,0);
        System.out.println("Rank fusion, single pass, background and unsigned outputs passed");
    }
}
