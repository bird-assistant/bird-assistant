package cn.yuji.field;

/** Quantized outputs. Keep background in the vote and stop at its rank. */
final class BirdScores {
    static final int BACKGROUND=964;
    private BirdScores(){}
    static int[] live(byte[] scores){
        int[][] candidates=top(scores,null);
        int runnerUp=Math.max(candidates[1][1],scores[BACKGROUND]&255);
        return new int[]{candidates[0][0],candidates[0][1],runnerUp};
    }
    static int[][] top(byte[] first,byte[] reflected){
        int[][] best=new int[3][2];
        int[] sums=new int[3];
        int background=score(first,reflected,BACKGROUND);
        for(int i=0;i<BACKGROUND;i++){
            int value=score(first,reflected,i);
            // Legacy live preview keeps a tie with background. Stills abstain.
            if(value==0||value<background||(reflected!=null&&value==background))continue;
            for(int j=0;j<3;j++){
                if(value<=sums[j])continue;
                for(int k=2;k>j;k--){
                    best[k]=best[k-1];sums[k]=sums[k-1];
                }
                best[j]=new int[]{i,reflected==null?value:(value+1)/2};
                sums[j]=value;
                break;
            }
        }
        return best;
    }
    private static int score(byte[] first,byte[] reflected,int index){
        return (first[index]&255)+(reflected==null?0:(reflected[index]&255));
    }
}
