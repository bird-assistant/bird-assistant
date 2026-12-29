package cn.yuji.field;

import java.time.Instant;
import org.json.JSONObject;

// Background delivery never spends the app's one-use refresh credential.
final class UnreadCursor {
    static String access(JSONObject grant,String owner,long now){
        String access=grant.optString("access");
        if(!owner.matches("bird_[a-f0-9]{32}")||!owner.equals(grant.optString("id"))||
                grant.optLong("expires")<=now+30||grant.optLong("until")<=now+30||
                !access.matches("yn1\\.[A-Za-z0-9_-]{43}"))return null;
        return access;
    }
    static long read(String value){
        if(value==null||value.isEmpty())return 0;
        Instant stamp=Instant.parse(value);
        return Math.addExact(Math.multiplyExact(stamp.getEpochSecond(),1000000L),stamp.getNano()/1000);
    }
    static boolean fresh(long latest,long previous,String owner,String current,boolean foreground){
        return !foreground&&latest>0&&latest>previous&&!owner.isEmpty()&&owner.equals(current);
    }
}
