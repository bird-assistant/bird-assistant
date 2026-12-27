package cn.yuji.field;

import java.io.IOException;
import java.util.Base64;
import java.util.UUID;

// Single-use handoff to the local WebView image loader. Never persisted.
// A newer request, opt-out, or account change invalidates a pending frame.
final class ViewportPipe {
    static final class Frame {
        final String path, mime;
        final byte[] bytes;
        private Frame(String mime, byte[] bytes) {
            path = "terrain/" + UUID.randomUUID().toString().replace("-", "");
            this.mime = mime;
            this.bytes = bytes;
        }
    }

    private Frame pending;
    private int ticket, generation;
    private boolean waiting;

    synchronized void begin(int ticket, int generation) {
        this.ticket = ticket;
        this.generation = generation;
        pending = null;
        waiting = true;
    }

    synchronized void clear() {
        waiting = false;
        pending = null;
    }

    String publish(int ticket, int generation, String uri) throws IOException {
        final String png = "data:image/png;base64,", jpg = "data:image/jpeg;base64,";
        boolean isPng = uri.startsWith(png);
        if ((!isPng && !uri.startsWith(jpg)) || uri.length() > 3_470_000) throw new IOException();
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(uri.substring(isPng ? png.length() : jpg.length()));
        } catch (IllegalArgumentException e) {
            throw new IOException("Invalid viewport encoding", e);
        }
        if (bytes.length < 16 || bytes.length > 2_600_000) throw new IOException();
        if (isPng ? bytes[0] != (byte)0x89 || bytes[1] != 'P' || bytes[2] != 'N' || bytes[3] != 'G'
                : bytes[0] != (byte)0xff || bytes[1] != (byte)0xd8) throw new IOException();
        Frame next = new Frame(isPng ? "image/png" : "image/jpeg", bytes);
        synchronized (this) {
            if (!waiting || ticket != this.ticket || generation != this.generation) throw new IOException();
            waiting = false;
            pending = next;
            return next.path;
        }
    }

    synchronized Frame take(String path, int generation) throws IOException {
        if (pending == null || generation != this.generation || !pending.path.equals(path))
            throw new IOException();
        Frame frame = pending;
        pending = null;
        return frame;
    }
}
