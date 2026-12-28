package cn.yuji.field;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;

import java.io.*;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** One account per installation. No password, profile, journal or messages in the vault. */
final class SessionVault implements Social.Storage {
    private static final String ALIAS = "field-account-v1";
    private static final String PROVIDER = "AndroidKeyStore";
    // A JobService and the activity may own separate handles to this file.
    private static final Object DISK=new Object();
    private final AtomicFile file;

    SessionVault(Context context) {
        file = new AtomicFile(new File(context.getNoBackupFilesDir(), "account-v1"));
    }

    private static SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance(PROVIDER);
        store.load(null);
        SecretKey existing = (SecretKey) store.getKey(ALIAS, null);
        if (existing != null) return existing;
        if (!create) throw new IOException("Missing device key");
        KeyGenerator keys = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER);
        keys.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build());
        return keys.generateKey();
    }

    public boolean exists() {
        File path = file.getBaseFile();
        return path.isFile() || new File(path.getPath() + ".bak").isFile();
    }

    public JSONObject load() throws Exception {
        byte[] data;
        synchronized(DISK){data=Main.read(file.openRead(),4096);}
        if (data.length < 29) throw new IOException();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, data, 0, 12));
        byte[] plain = cipher.doFinal(data, 12, data.length - 12);
        try {
            return new JSONObject(new String(plain, StandardCharsets.UTF_8));
        } finally {
            Arrays.fill(plain, (byte)0);
        }
    }

    public void save(JSONObject grant) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key(true));
        byte[] iv = cipher.getIV();
        if (iv.length != 12) throw new IOException();
        byte[] encrypted = cipher.doFinal(grant.toString().getBytes(StandardCharsets.UTF_8));
        synchronized(DISK){
            write(iv,encrypted);
        }
    }
    private void write(byte[] iv,byte[] encrypted)throws Exception{
        FileOutputStream out = file.startWrite();
        try {
            out.write(iv);
            out.write(encrypted);
            file.finishWrite(out);
        } catch (Exception error) {
            file.failWrite(out);
            throw error;
        }
    }

    public void clear() { synchronized(DISK){file.delete();} }
}
