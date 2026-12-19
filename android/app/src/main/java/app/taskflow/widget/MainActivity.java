package app.taskflow.widget;

import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.WindowInsets;
import android.view.inputmethod.InputMethodManager;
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
    private static final int INK=0xff20223a, MUTED=0xff62657b, PURPLE=0xff6554d9, LINE=0xffdedeea;
    private GradientDrawable rounded(int color,int radius,int border) {
        GradientDrawable shape=new GradientDrawable();
        shape.setColor(color);shape.setCornerRadius(dp(radius));
        if(border!=0)shape.setStroke(dp(1),border);
        return shape;
    }
    private TextView text(String s,int size,int color) {
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);
        t.setPadding(0,dp(4),0,dp(4));root.addView(t);return t;
    }
    private EditText field(String hint,String value,int type) {
        text(hint,14,MUTED);
        EditText e=new EditText(this);e.setSingleLine(true);e.setInputType(type);e.setHint(hint);e.setText(value);
        e.setTextSize(16);e.setTextColor(INK);e.setHintTextColor(0xff777a8f);
        e.setBackground(rounded(Color.WHITE,10,LINE));e.setPadding(dp(13),0,dp(13),0);
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,dp(48));
        params.bottomMargin=dp(8);root.addView(e,params);return e;
    }
    private Button button(String label,Runnable action,boolean primary) {
        Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setTextSize(16);
        b.setTextColor(primary?Color.WHITE:PURPLE);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x226554d9),
            rounded(primary?PURPLE:Color.WHITE,12,primary?0:LINE),null));
        b.setOnClickListener(v->action.run());
        LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,dp(48));
        params.topMargin=dp(8);root.addView(b,params);return b;
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);api=new TaskflowApi(this);
        if(Build.VERSION.SDK_INT>=29){
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }
        if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);
        root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        root.setFocusableInTouchMode(true);
        root.setPadding(dp(20),dp(20),dp(20),dp(24));scroll.addView(root);setContentView(scroll);
        if(Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;
        });
        TextView heading=text("Taskflow.",30,PURPLE);heading.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        text("Widget setup",21,INK).setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        text("Connect your account to show today’s tasks on your home screen.",16,MUTED);
        int plain=InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_NORMAL;
        url=field("Supabase project URL",api.url(),InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        key=field("Publishable or anon key",api.key(),plain);
        email=field("Email","",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        password=field("Password","",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        login=button("Sign in and connect",this::signIn,true);
        status=text(api.hasSession()?"Connected":"Not connected",15,PURPLE);
        button("Refresh widget",()->{TaskflowWidget.refresh(this);status.setText("Widget refresh requested.");},false);
        button("Sign out",()->{TaskflowWidget.EXEC.execute(()->{api.signOut();TaskflowWidget.refresh(this);runOnUiThread(()->status.setText("Signed out."));});},false);
        button("Open Taskflow web app",()->startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://shoaibvikey.github.io/taskflow-todo/"))),false);
    }
    private void signIn() {
        String u=url.getText().toString().trim(),k=key.getText().toString().trim(),e=email.getText().toString().trim(),p=password.getText().toString();
        InputMethodManager keyboard=(InputMethodManager)getSystemService(INPUT_METHOD_SERVICE);
        keyboard.hideSoftInputFromWindow(password.getWindowToken(),0);
        root.requestFocus();login.setEnabled(false);status.setText("Connecting…");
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
