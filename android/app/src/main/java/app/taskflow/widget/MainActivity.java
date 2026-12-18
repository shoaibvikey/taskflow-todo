package app.taskflow.widget;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.*;

public class MainActivity extends Activity {
    private TaskflowApi api;
    private LinearLayout root;
    private EditText url,key,email,password;
    private TextView status;
    private Button login;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String s,int size,int color) {
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);t.setPadding(0,dp(5),0,dp(5));root.addView(t);return t;
    }
    private EditText field(String hint,String value,int type) {
        EditText e=new EditText(this);e.setSingleLine(true);e.setInputType(type);e.setHint(hint);e.setText(value);root.addView(e);return e;
    }
    private Button button(String label,Runnable action) {
        Button b=new Button(this);b.setText(label);b.setOnClickListener(v->action.run());root.addView(b);return b;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);api=new TaskflowApi(this);
        ScrollView scroll=new ScrollView(this);root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(22),dp(24),dp(22),dp(24));scroll.addView(root);setContentView(scroll);
        text("Taskflow Widget",28,0xff5140c2);
        text("Connect your Supabase account to show today’s tasks on your home screen.",16,0xff50536a);
        int plain=InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_NORMAL;
        url=field("https://project-ref.supabase.co",api.url(),InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        key=field("Supabase publishable or anon key",api.key(),plain);
        email=field("Email","",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        password=field("Password","",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        login=button("Sign in and connect",this::signIn);
        status=text(api.hasSession()?"Connected":"Not connected",15,0xff6554d9);
        button("Refresh widget",()->{TaskflowWidget.refresh(this);status.setText("Widget refresh requested.");});
        button("Sign out",()->{TaskflowWidget.EXEC.execute(()->{api.signOut();TaskflowWidget.refresh(this);runOnUiThread(()->status.setText("Signed out."));});});
        button("Open Taskflow web app",()->startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://shoaibvikey.github.io/taskflow-todo/"))));
    }
    private void signIn() {
        String u=url.getText().toString().trim(),k=key.getText().toString().trim(),e=email.getText().toString().trim(),p=password.getText().toString();
        login.setEnabled(false);status.setText("Connecting…");
        TaskflowWidget.EXEC.execute(()->{
            try {
                api.configure(u,k);api.signIn(e,p);TaskflowWidget.refresh(this);
                runOnUiThread(()->{password.setText("");status.setText("Connected. Add Taskflow Today from your launcher’s Widgets menu.");login.setEnabled(true);});
            } catch(Exception ex) {
                runOnUiThread(()->{password.setText("");status.setText(ex.getMessage()==null?"Connection failed.":ex.getMessage());login.setEnabled(true);});
            }
        });
    }
}
