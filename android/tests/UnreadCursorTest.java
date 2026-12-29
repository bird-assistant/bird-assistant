package cn.yuji.field;
import org.json.JSONObject;
public final class UnreadCursorTest {
    static void require(boolean condition){if(!condition)throw new AssertionError();}
    public static void main(String[] args)throws Exception{
        String stamp="2026-12-28T04:01:09.000002+00:00";
        long now=UnreadCursor.read(stamp);
        require(now==UnreadCursor.read("2026-12-28T12:01:09.000001+08:00")+1);
        require(UnreadCursor.read("")==0);
        String owner="bird_12345678901234567890123456789012";
        require(UnreadCursor.fresh(now,now-1,owner,owner,false));
        require(!UnreadCursor.fresh(now,now,owner,owner,false));
        require(!UnreadCursor.fresh(now,now-1,owner,"other",false));
        require(!UnreadCursor.fresh(now,now-1,owner,owner,true));
        require(!UnreadCursor.fresh(0,0,owner,owner,false));
        String secret="yn1."+new String(new char[43]).replace((char)0,'a');
        JSONObject grant=new JSONObject().put("id",owner).put("expires",4000).put("until",5000).put("access",secret);
        require(secret.equals(UnreadCursor.access(grant,owner,1000)));
        require(UnreadCursor.access(grant,"other",1000)==null);
        require(UnreadCursor.access(grant,owner,3970)==null);
        require(UnreadCursor.access(grant.put("access","yr1."+secret.substring(4)),owner,1000)==null);
        System.out.println("Unread cursors, quiet foreground, account isolation and expiry passed");
    }
}
