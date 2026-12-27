package cn.yuji.field;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import org.json.JSONObject;
import java.util.concurrent.FutureTask;

/** Uses synthetic credentials and single-use codes from a disposable local server. */
final class SocialSessionTest {
    // Simulates process boundaries. AndroidKeyStore still requires a device test.
    private static final class Disk implements Social.Storage {
        private String saved;
        private boolean unavailable;
        public boolean exists() {return saved != null;}
        public JSONObject load() throws Exception {return new JSONObject(saved);}
        public void save(JSONObject value) throws Exception {
            if (unavailable) throw new java.io.IOException();
            saved = value.toString();
        }
        public void clear() {saved = null;}
    }

    private static final Disk disk = new Disk();
    private static Social client = new Social(disk);
    private static int runs;

    private static void restored(String id, String password) throws Exception {
        check(disk.exists() && !disk.saved.contains(password), "password persisted");
        String previous = client.token();
        client.detach();
        client = new Social(disk);
        JSONObject account = client.call("resume", "{}", 0);
        check(account.getString("id").equals(id) && client.token().equals(previous), "unnecessary rotation");
        check(!account.toString().contains(previous) && account.getBoolean("remembered"), "restore response");
        disk.save(disk.load().put("expires", 1));
        client.detach();
        client = new Social(disk);
        client.call("resume", "{}", 0);
        check(!client.token().equals(previous) && id.equals(client.member()), "expired access was not renewed");
        check(disk.load().getLong("until") - System.currentTimeMillis()/1000 > 89L*86400, "short refresh lifetime");
        check(disk.load().getString("access").equals(client.token()), "rotation not persisted");
        client.detach();
        client = new Social(disk);
        check(id.equals(client.call("resume", "{}", 0).getString("id")), "post-rotation restart");
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    // Use the real taxonomy, request validation and record-only planning path.
    private static void field(int generation) throws Exception {
        JSONObject request = new JSONObject().put("q", "鸳鸯");
        JSONObject bird = Community.guide("taxa", request).getJSONArray("items").getJSONObject(0);
        String id = bird.getString("id");
        JSONObject species = new JSONObject().put("id", id).put("latitude", 40).put("longitude", 116.3);
        check(Community.guide("occurrences", species).has("items"), "missing public places");
        check(Community.guide("external", new JSONObject().put("offset",0)).has("items"), "external sightings");
        check(Community.guidePath("external",new JSONObject().put("offset",40))
            .endsWith("external?limit=40&offset=40"), "bad external cursor");
        check(Community.guide("speciesPosts", species).has("items"), "missing indexed discussions");
        check(Community.guidePath("speciesPosts", new JSONObject().put("id",id).put("offset",20))
            .endsWith("posts?species="+id+"&limit=20&offset=20"), "bad discussion cursor");
        try{
            Community.guidePath("speciesPosts",new JSONObject().put("id","abc&scope=mine"));
            throw new AssertionError("invalid species permitted");
        }catch(java.io.IOException expected){}
        check(Community.guide("bird", species).getString("id").equals(id), "wrong guide");
        JSONObject region = new JSONObject().put("south", 39).put("north", 41)
                .put("west", 116).put("east", 117).put("zoom", 10).put("origin", "all").put("speciesId", id);
        check(Community.observations(region, false).has("items"), "public rows");
        check(client.call("ownCells", region.toString(), generation).has("clusters"), "own cells");
        check(client.call("ownRows", region.toString(), generation).has("items"), "own rows");
        JSONObject spec = new JSONObject().put("date", java.time.LocalDate.now(java.time.ZoneOffset.ofHours(8)).plusDays(1).toString())
                .put("latitude", 40).put("longitude", 116.3).put("startHour", 6)
                .put("startMinute", 30).put("hours", 2).put("radius", 30)
                .put("species", id).put("speciesIds", new org.json.JSONArray().put(id))
                .put("question", "明天如何寻找鸳鸯？").put("requestId", "local-trip-1");
        JSONObject response = client.call("tripPlan", spec.toString(), generation);
        check(response.getString("engine").equals("public-records"), "unexpected planning path");
        check(response.getString("start").contains("T06:30"), "minute lost");
        check(response.getJSONArray("targetCoverage").getJSONObject(0).getString("id").equals(id), "lost target");
        String turn = response.getString("turn");
        check(turn.equals(client.call("tripPlan", spec.toString(), generation).getString("turn")), "duplicate turn");
        spec.put("parentTurn", turn).put("question", "换到下午呢？").put("requestId", "local-trip-2");
        check(!turn.equals(client.call("tripPlan", spec.toString(), generation).getString("turn")), "lost follow-up");
    }

    private static String session(String op, JSONObject payload, String expected) throws Exception {
        boolean keep = !op.equals("pair") && runs != 1;
        disk.unavailable = runs == 2;
        if (keep) payload.put("remember", true);
        int generation = client.epoch();
        JSONObject account = client.call(op, payload.toString(), generation);
        String id = account.getString("id");
        String ticket = client.token();
        check(!account.toString().contains(ticket) && !account.has("refreshToken"), "grant in UI response");
        check(expected == null || expected.equals(id), "different identity");
        check(id.equals(client.call("account", "{}", generation).getString("id")), "wrong active account");
        if (runs == 0) field(generation);
        int ttl = account.getInt("sessionSeconds");
        check(ttl > 0 && ttl <= (op.equals("pair") ? 3600 : 86400), "session lifetime");
        check(disk.exists() == (keep && !disk.unavailable), "unexpected storage");
        if (disk.exists()) {
            restored(id, payload.getString("password"));
            ticket = client.token();
        }
        runs++;
        client.forget();
        check(!disk.exists(), "logout failed to clear storage");
        Social.revoke(ticket);
        check(client.token() == null && client.member() == null, "local grant survived logout");
        try {
            Social.list("account", ticket);
            throw new AssertionError("server grant survived logout");
        } catch (Social.Failure e) {
            check(e.status == 401, "could not verify revocation");
        }
        System.out.println("OK " + op);
        return id;
    }

    private static void concurrentRenew(JSONObject user) throws Exception {
        disk.unavailable = false;
        client.call("login", new JSONObject().put("account", "lake_58")
                .put("password", user.getString("password")).put("remember", true).toString(), client.epoch());
        int generation = client.epoch();
        String old = client.token();
        // Move only the in-memory access deadline. Keep the real server recording rotations.
        java.lang.reflect.Field f = Social.class.getDeclaredField("grant");
        f.setAccessible(true);
        ((JSONObject) f.get(client)).put("expires", 1);
        FutureTask<JSONObject> one = new FutureTask<>(()->client.call("renew","{}",generation));
        FutureTask<JSONObject> two = new FutureTask<>(()->client.call("renew","{}",generation));
        new Thread(one).start();
        new Thread(two).start();
        check(one.get().getBoolean("renewable") && two.get().getBoolean("renewable"), "renewal failed");
        check(!old.equals(client.token()) && disk.load().getString("access").equals(client.token()), "renew lost");
        client.call("account", "{}", generation);
        client.detach();
        disk.save(disk.load().put("until", 1));
        try {
            client.call("resume", "{}", client.epoch());
            throw new AssertionError("expired refresh accepted");
        } catch (Social.Failure error) {
            check(error.status == 401 && client.member() == null, "stale profile");
        }
        client.forget();
        System.out.println("OK renew");
    }

    public static void main(String[] args) throws Exception {
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in));
        JSONObject user = new JSONObject().put("username", "lake_58")
                .put("email", "lake_58@example.test").put("password", input.readLine());
        String id = session("register", user, null);
        for (String field : new String[]{"username", "email"}) {
            session("login", new JSONObject().put("account", user.getString(field))
                    .put("password", user.getString("password")), id);
        }
        concurrentRenew(user);
        String original = input.readLine();
        check(!original.equals(id), "new account inherited the WeChat profile");
        session("pair", new JSONObject().put("code", input.readLine()), original);
        user.put("username", "oldbird99").put("email", "oldbird99@example.test").put("code", input.readLine());
        session("adopt", user, original);
        session("login", new JSONObject().put("account", "oldbird99")
                .put("password", user.getString("password")), original);
    }
}
