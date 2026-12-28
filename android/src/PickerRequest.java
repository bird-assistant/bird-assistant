package cn.yuji.field;

/** Routes only the current system picker's result. Accessed on the activity thread. */
final class PickerRequest {
    // Keep within the low 16 bits and separate from the app's fixed request codes.
    private static final int FIRST = 0x4000, LAST = 0x7fff;
    static final int IGNORE = -1;
    private int serial, destination;

    int begin(int route) {
        if (route <= 0 || route >= FIRST) throw new IllegalArgumentException();
        serial = serial < FIRST || serial >= LAST ? FIRST : serial + 1;
        destination = route;
        return serial;
    }

    void failed(int token) {
        if (token == serial) destination = 0;
    }

    int consume(int token) {
        if (token < FIRST || token > LAST) return token;
        if (token != serial || destination == 0) return IGNORE;
        int route = destination;
        destination = 0;
        return route;
    }

    // Persist just the route and last attempt, never the selected URI or contents.
    int snapshot() {
        return (serial << 16) | destination;
    }

    void restore(int state) {
        int token = state >>> 16, route = state & 0xffff;
        if (token >= FIRST && token <= LAST && route < FIRST) {
            serial = token;
            destination = route;
        }
    }
}
