package cn.yuji.field;

public final class PickerRequestTest {
    public static void main(String[] args) {
        PickerRequest picker = new PickerRequest();
        for (int route : new int[] {31, 36, 37, 38, 39, 48, 49, 51, 52}) {
            int first = picker.begin(route);
            picker.failed(first);
            int second = picker.begin(route);
            picker.failed(second);
            int gallery = picker.begin(route);
            assert picker.consume(first) == PickerRequest.IGNORE;
            assert picker.consume(second) == PickerRequest.IGNORE;
            for (int code : new int[] {32, 33, 34, 44, 45, 54, 55, 56})
                assert picker.consume(code) == code;
            PickerRequest recreated = new PickerRequest();
            recreated.restore(picker.snapshot());
            assert recreated.consume(first) == PickerRequest.IGNORE;
            assert recreated.consume(gallery) == route;
            assert recreated.consume(gallery) == PickerRequest.IGNORE;
            // A real cancellation arrives on the current attempt exactly once.
            int next = recreated.begin(route);
            assert next != gallery;
            assert recreated.consume(gallery) == PickerRequest.IGNORE;
            assert recreated.consume(next) == route;
            assert recreated.consume(next) == PickerRequest.IGNORE;
            picker = recreated;
        }
        for (int i = 0; i < 40000; ++i) {
            int token = picker.begin(31);
            assert token >= 0x4000 && token <= 0x7fff;
            picker.failed(token);
            assert picker.consume(token) == PickerRequest.IGNORE;
        }
        System.out.println("Nine media routes, stale cancellations, recreation, duplicate delivery and wrap passed");
    }
}
