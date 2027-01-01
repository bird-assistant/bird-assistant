package cn.yuji.field;
import java.time.*;
import java.time.format.*;
import java.util.Locale;

/** Missing time zone is an explicit assumption for the user to check. */
final class PhotoClock {
    private static final DateTimeFormatter READ=DateTimeFormatter.ofPattern("uuuu:MM:dd HH:mm:ss",Locale.ROOT)
        .withResolverStyle(ResolverStyle.STRICT);
    static String parse(String date,String offset){
        if(date==null)return "";
        try{
            LocalDateTime local=LocalDateTime.parse(date.trim(),READ);
            if(local.getYear()<1900)return "";
            boolean known=offset!=null&&!offset.trim().isEmpty();
            if(known)local=local.atOffset(ZoneOffset.of(offset.trim())).withOffsetSameInstant(ZoneOffset.ofHours(8)).toLocalDateTime();
            return local.toLocalDate()+"T"+local.toLocalTime().withSecond(0)+(known?"Z8":"?");
        }catch(DateTimeException e){return "";}
    }
}
