package cn.yuji.field;
public final class ClockProbe {
    public static void main(String[] args){
        if(!PhotoClock.parse("2026:12:31 23:15:40","-05:00").equals("2027-01-01T12:15Z8")
          ||!PhotoClock.parse("2024:02:29 00:02:21",null).equals("2024-02-29T00:02?")
          ||!PhotoClock.parse("2026:02:29 00:01:00","+08:00").isEmpty()
          ||!PhotoClock.parse(null,null).isEmpty()
          ||!PhotoClock.parse("2026:11:25 08:00:00","abc").isEmpty())throw new AssertionError();
        System.out.println("EXIF clock zone rollover, missing offset, leap dates and invalid input passed");
    }
}
