package app.offshore;

import android.content.Context;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.security.SecureRandom;

/**
 * Settings › Home screen › "Design on your phone": while that screen is open the TV serves a small designer on port
 * 8687. The phone shows a picture of the TV (made from where things really are on it), and dragging, sizing and
 * switching things there changes the real screen as you go.
 *
 * Kept small, like CalendarLink: only while the screen is open (and at most 30 minutes, 10 without a change), only
 * devices on the home network, a fresh 4-digit code each time that's swapped for a random session key, small requests.
 * One phone at a time: once a phone is connected the code no longer works. Five wrong codes change the code (the TV
 * shows the new one) and pause pairing for 30 seconds, so guessing doesn't work and can't end the session either.
 * Each request has its own short-lived thread (at most 4 at once) and 5 seconds in all, so a slow or silent
 * connection can't hold up the phone. Requests from web pages (an Origin that isn't this server) or by a name rather
 * than the TV's address (DNS rebinding) are refused. The phone only ever sends a short JSON change; the page checks
 * every key and value against what Settings allows before using it (23f-design.js), so nothing else can be set.
 *
 *   GET  /            the designer (assets/phone-design.html)
 *   POST /pair        body: the code; answers {"key": "..."} or {"error": "..."}
 *   GET  /state?k=    the TV's latest picture and values (the page sends them with Home.Bridge.designState)
 *   POST /set?k=      body: one change as JSON, handed to the page (guestDesign)
 */
final class DesignLink {
    static final int PORT = 8687;
    private static final String TAG = "Offshore-design";

    interface Listener { void change(String json); void paired(); void code(String code); void ended(); }

    private final Context ctx;
    private final Listener listener;
    private volatile String code;
    private volatile String key = "";
    private volatile long lockedUntil = 0;
    private final java.util.concurrent.Semaphore slots = new java.util.concurrent.Semaphore(4);
    private volatile String state = "{}";
    private volatile ServerSocket server;
    private volatile boolean running = true;
    private volatile long lastUse = System.currentTimeMillis();
    private int misses = 0;                  // guarded by this

    DesignLink(Context ctx, Listener l) {
        this.ctx = ctx.getApplicationContext();
        listener = l;
        code = newCode();
    }

    /** Started separately, so the caller holds this object before any callback can arrive. */
    void start() { new Thread(new Runnable() { @Override public void run() { serve(); } }, "design-link").start(); }

    private static String newCode() { return String.format(java.util.Locale.US, "%04d", new SecureRandom().nextInt(10000)); }

    String code() { return code; }

    void setState(String json) { if (json != null && json.length() < 200000) state = json; }

    void stop() {
        running = false;
        try { if (server != null) server.close(); } catch (Exception ignored) { }
    }

    private void serve() {
        long until = System.currentTimeMillis() + 30 * 60000L;
        try (ServerSocket ss = new ServerSocket()) {
            ss.setReuseAddress(true);
            ss.bind(new java.net.InetSocketAddress(PORT));
            server = ss;
            if (!running) return;
            ss.setSoTimeout(5000);
            while (running && System.currentTimeMillis() < until && System.currentTimeMillis() - lastUse < 10 * 60000L) {
                final Socket s;
                try { s = ss.accept(); } catch (java.net.SocketTimeoutException t) { continue; }
                if (!slots.tryAcquire()) { try { s.close(); } catch (Exception ignored) { } continue; }   // busy: drop it
                new Thread(new Runnable() { @Override public void run() {
                    try { handle(s); } catch (Throwable e) { Log.w(TAG, "request failed: " + e); }
                    finally { try { s.close(); } catch (Exception ignored) { } slots.release(); }
                } }, "design-req").start();
            }
        } catch (Throwable e) {
            if (running) Log.w(TAG, "stopped: " + e);
        } finally {
            running = false;
            listener.ended();
        }
    }

    private void handle(Socket s) throws Exception {
        InetAddress from = s.getInetAddress();
        if (!(from.isSiteLocalAddress() || from.isLinkLocalAddress() || from.isLoopbackAddress())) return;   // home network only
        final long deadline = System.currentTimeMillis() + 5000;   // the whole request, however slowly it trickles in
        s.setSoTimeout(2500);
        InputStream in = s.getInputStream();
        String head = readHead(in, deadline);
        if (head == null) return;
        String[] lines = head.split("\r\n"), req = lines[0].split(" ");
        if (req.length < 2) return;
        String path = req[1], query = "";
        int q = path.indexOf('?');
        if (q >= 0) { query = path.substring(q + 1); path = path.substring(0, q); }
        int len = 0;
        String host = "", origin = null;
        for (String l : lines) {
            String low = l.toLowerCase(java.util.Locale.US);
            if (low.startsWith("content-length:")) try { len = Integer.parseInt(l.substring(15).trim()); } catch (Exception ignored) { }
            else if (low.startsWith("host:")) host = l.substring(5).trim();
            else if (low.startsWith("origin:")) origin = l.substring(7).trim();
        }
        String body = "";
        if ("POST".equals(req[0])) {
            if (len <= 0 || len > 16384) { send(s, 413, "application/json", "{\"error\":\"too big\"}"); return; }
            byte[] b = new byte[len];
            for (int off = 0; off < len; ) {
                if (System.currentTimeMillis() > deadline) return;
                int r = in.read(b, off, len - off); if (r < 0) break; off += r;
            }
            body = new String(b, "UTF-8");
        }
        // Only by the TV's address (a name could be a rebinding trick), and only from this page, not another site's.
        // Checked once the request is read in full, so the refusal reaches the browser instead of a reset connection.
        if (!host.matches("[0-9.]+(:[0-9]+)?") || origin != null && !origin.equals("http://" + host)) {
            send(s, 403, "application/json", "{\"error\":\"Not allowed.\"}"); return;
        }
        if ("GET".equals(req[0]) && "/".equals(path)) { page(s); return; }
        if ("POST".equals(req[0]) && "/pair".equals(path)) {
            String answer;
            synchronized (this) {
                if (!key.isEmpty()) answer = "{\"error\":\"A phone is already connected. To use this one, open Design on your phone on the TV again.\"}";
                else if (System.currentTimeMillis() < lockedUntil) answer = "{\"error\":\"Too many wrong codes. Wait half a minute, then enter the new code shown on the TV.\"}";
                else if (!code.equals(body.trim())) {
                    if (++misses >= 5) {                     // a new code on the TV, and a pause
                        misses = 0; lockedUntil = System.currentTimeMillis() + 30000; code = newCode(); listener.code(code);
                        answer = "{\"error\":\"Too many wrong codes. Wait half a minute, then enter the new code shown on the TV.\"}";
                    } else answer = "{\"error\":\"That code doesn't match the one on the TV.\"}";
                } else {
                    byte[] r = new byte[16]; new SecureRandom().nextBytes(r);
                    StringBuilder k = new StringBuilder(); for (byte x : r) k.append(String.format(java.util.Locale.US, "%02x", x));
                    key = k.toString();
                    code = "";                               // used: one phone at a time
                    lastUse = System.currentTimeMillis();
                    listener.paired();
                    answer = "{\"key\":\"" + key + "\"}";
                }
            }
            send(s, answer.startsWith("{\"key") ? 200 : 403, "application/json", answer);
            return;
        }
        String given = "";
        for (String kv : query.split("&")) if (kv.startsWith("k=")) given = kv.substring(2);
        if (key.isEmpty() || !java.security.MessageDigest.isEqual(key.getBytes("UTF-8"), given.getBytes("UTF-8"))) {
            send(s, 401, "application/json", "{\"error\":\"Not paired. Enter the code from the TV.\"}"); return;
        }
        lastUse = System.currentTimeMillis();
        if ("GET".equals(req[0]) && "/state".equals(path)) { send(s, 200, "application/json", state); return; }
        if ("POST".equals(req[0]) && "/set".equals(path)) {
            if (!body.trim().startsWith("{")) { send(s, 400, "application/json", "{\"error\":\"bad change\"}"); return; }   // the page parses it strictly
            listener.change(body);
            send(s, 200, "application/json", "{\"ok\":true}");
            return;
        }
        send(s, 404, "application/json", "{\"error\":\"not found\"}");
    }

    private void page(Socket s) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try (InputStream in = ctx.getAssets().open("phone-design.html")) {
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        }
        send(s, 200, "text/html; charset=utf-8", b.toString("UTF-8"));
    }

    private static void send(Socket s, int status, String type, String text) throws Exception {
        byte[] b = text.getBytes("UTF-8");
        String reason = status == 200 ? "OK" : status == 401 ? "Unauthorized" : status == 403 ? "Forbidden" : status == 404 ? "Not Found" : status == 413 ? "Too Large" : "Bad Request";
        OutputStream out = s.getOutputStream();
        out.write(("HTTP/1.1 " + status + " " + reason + "\r\nContent-Type: " + type + "\r\nContent-Length: " + b.length
                + "\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer"
                + "\r\nContent-Security-Policy: default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
                + "\r\nConnection: close\r\n\r\n").getBytes("ISO-8859-1"));
        out.write(b);
        out.flush();
    }

    private static String readHead(InputStream in, long deadline) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c, n = 0;
        while ((c = in.read()) >= 0) {
            if (System.currentTimeMillis() > deadline) return null;
            b.write(c);
            if (b.size() > 8192) return null;
            n = (c == '\r' || c == '\n') ? n + 1 : 0;
            if (n == 4) return b.toString("ISO-8859-1").trim();
        }
        return null;
    }
}
