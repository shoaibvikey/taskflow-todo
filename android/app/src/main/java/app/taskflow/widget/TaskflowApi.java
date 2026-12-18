package app.taskflow.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

final class TaskflowApi {
    private static final String ALIAS = "taskflow_widget_session";
    private final SharedPreferences prefs;
    TaskflowApi(Context context) { prefs=context.getSharedPreferences("taskflow",Context.MODE_PRIVATE); }
    String url() { return prefs.getString("url",""); }
    String key() { return prefs.getString("key",""); }
    boolean hasSession() { return prefs.contains("session"); }
    void configure(String url,String key) throws Exception {
        URI uri=new URI(url);
        if(!"https".equals(uri.getScheme())||uri.getHost()==null||!uri.getHost().endsWith(".supabase.co")||
           uri.getUserInfo()!=null||uri.getQuery()!=null||uri.getFragment()!=null||
           (uri.getPath()!=null&&!uri.getPath().isEmpty()&&!uri.getPath().equals("/"))) throw new Exception("Enter your HTTPS Supabase project URL.");
        if(key.trim().isEmpty())throw new Exception("Enter the publishable or anon key.");
        String normalized=url.replaceAll("/+$","");
        SharedPreferences.Editor edit=prefs.edit();
        if(!normalized.equals(url())||!key.trim().equals(key()))edit.remove("session");
        edit.putString("url",normalized).putString("key",key.trim()).commit();
    }
    private SecretKey secretKey() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(!ks.containsAlias(ALIAS)) {
            KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
              .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            gen.generateKey();
        }
        return (SecretKey)ks.getKey(ALIAS,null);
    }
    private void store(JSONObject session) throws Exception {
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,secretKey());
        byte[] encrypted=c.doFinal(session.toString().getBytes(StandardCharsets.UTF_8));
        JSONObject box=new JSONObject().put("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP)).put("data",Base64.encodeToString(encrypted,Base64.NO_WRAP));
        prefs.edit().putString("session",box.toString()).commit();
    }
    private JSONObject session() throws Exception {
        String saved=prefs.getString("session",null);
        if(saved==null)throw new Exception("Sign in to Taskflow Widget.");
        JSONObject box=new JSONObject(saved);
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,secretKey(),new GCMParameterSpec(128,Base64.decode(box.getString("iv"),Base64.DEFAULT)));
        return new JSONObject(new String(c.doFinal(Base64.decode(box.getString("data"),Base64.DEFAULT)),StandardCharsets.UTF_8));
    }
    private String request(String path,String method,String bearer,JSONObject body) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(url()+path).openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(6000);c.setRequestMethod(method);
        c.setRequestProperty("apikey",key());
        if(bearer!=null)c.setRequestProperty("Authorization","Bearer "+bearer);
        c.setRequestProperty("Accept","application/json");
        if(body!=null) {
            c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
            try(OutputStream out=c.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
        }
        int code=c.getResponseCode();
        if(code<200||code>=300){c.disconnect();throw new Exception(code==401||code==400?"Sign in again or check your project settings.":"Supabase request failed ("+code+").");}
        try(BufferedReader in=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))) {
            StringBuilder s=new StringBuilder();String line;while((line=in.readLine())!=null)s.append(line);return s.toString();
        } finally {c.disconnect();}
    }
    private void acceptSession(JSONObject result) throws Exception {
        result.put("expires_at",System.currentTimeMillis()/1000+result.optLong("expires_in",3600));
        if(!result.has("access_token")||!result.has("refresh_token"))throw new Exception("Sign-in failed.");
        store(result);
    }
    synchronized void signIn(String email,String password) throws Exception {
        JSONObject body=new JSONObject().put("email",email).put("password",password);
        acceptSession(new JSONObject(request("/auth/v1/token?grant_type=password","POST",null,body)));
    }
    synchronized void signOut() { prefs.edit().remove("session").commit(); }
    synchronized JSONArray today(String day) throws Exception {
        JSONObject s=session();
        if(s.optLong("expires_at")<System.currentTimeMillis()/1000+90) {
            try {
                JSONObject body=new JSONObject().put("refresh_token",s.getString("refresh_token"));
                acceptSession(new JSONObject(request("/auth/v1/token?grant_type=refresh_token","POST",null,body)));
                s=session();
            }catch(Exception e){throw new Exception("Open Taskflow Widget to sign in again.");}
        }
        String select="title,kind,due_date,completed,activity,course";
        String path="/rest/v1/tasks?select="+URLEncoder.encode(select,"UTF-8")+"&due_date=lte."+day+"&order=created_at.asc";
        return new JSONArray(request(path,"GET",s.getString("access_token"),null));
    }
}
