package cn.yuji.field;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import org.json.JSONObject;

/** Uses synthetic credentials and single-use codes from a disposable local server. */
final class SocialSessionTest {
    private static final Social client = new Social();

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static String session(String op, JSONObject payload, String expected) throws Exception {
        int generation = client.epoch();
        JSONObject account = client.call(op, payload.toString(), generation);
        String id = account.getString("id");
        String ticket = client.token();
        check(!account.toString().contains(ticket) && !account.has("refreshToken"), "grant in UI response");
        check(expected == null || expected.equals(id), "different identity");
        check(id.equals(client.call("account", "{}", generation).getString("id")), "wrong active account");
        int ttl = account.getInt("sessionSeconds");
        check(ttl > 0 && ttl <= (op.equals("pair") ? 3600 : 86400), "session lifetime");
        client.forget();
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

    public static void main(String[] args) throws Exception {
        BufferedReader input = new BufferedReader(new InputStreamReader(System.in));
        JSONObject user = new JSONObject().put("username", "lake_58")
                .put("email", "lake_58@example.test").put("password", input.readLine());
        String id = session("register", user, null);
        for (String field : new String[]{"username", "email"}) {
            session("login", new JSONObject().put("account", user.getString(field))
                    .put("password", user.getString("password")), id);
        }
        String original = input.readLine();
        check(!original.equals(id), "new account inherited the WeChat profile");
        session("pair", new JSONObject().put("code", input.readLine()), original);
        user.put("username", "oldbird99").put("email", "oldbird99@example.test").put("code", input.readLine());
        session("adopt", user, original);
        session("login", new JSONObject().put("account", "oldbird99")
                .put("password", user.getString("password")), original);
    }
}
