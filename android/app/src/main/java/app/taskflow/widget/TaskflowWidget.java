package app.taskflow.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class TaskflowWidget extends AppWidgetProvider {
    static final String REFRESH="app.taskflow.widget.REFRESH";
    static final ExecutorService EXEC=Executors.newSingleThreadExecutor();
    static void refresh(Context context) {
        Context app=context.getApplicationContext();
        AppWidgetManager mgr=AppWidgetManager.getInstance(app);
        int[] ids=mgr.getAppWidgetIds(new ComponentName(app,TaskflowWidget.class));
        if(ids.length==0)return;
        EXEC.execute(()->update(app,mgr,ids));
    }
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids) {
        PendingResult result=goAsync();Context app=c.getApplicationContext();
        EXEC.execute(()->{try{update(app,m,ids);}finally{result.finish();}});
    }
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,android.os.Bundle options) { refresh(c); }
    @Override public void onReceive(Context c,Intent i) {
        super.onReceive(c,i);
        if(REFRESH.equals(i.getAction())) {
            PendingResult result=goAsync();
            Context app=c.getApplicationContext();
            EXEC.execute(()->{try{
                AppWidgetManager m=AppWidgetManager.getInstance(app);
                int[] ids=m.getAppWidgetIds(new ComponentName(app,TaskflowWidget.class));
                update(app,m,ids);
            }finally{result.finish();}});
        }
    }
    private static boolean courseDone(JSONObject course,JSONObject activity) {
        if(course==null)return false;
        JSONArray items=course.optJSONArray("items");if(items==null||items.length()==0)return false;
        HashSet<String> ids=new HashSet<>();long seconds=0;
        Iterator<String> keys=activity.keys();
        while(keys.hasNext()) {
            JSONObject log=activity.optJSONObject(keys.next());if(log==null)continue;
            seconds+=log.optLong("seconds");JSONArray a=log.optJSONArray("video_ids");
            if(a!=null)for(int i=0;i<a.length();i++)ids.add(a.optString(i));
        }
        long total=0;int count=0;
        for(int i=0;i<items.length();i++){JSONObject item=items.optJSONObject(i);if(item==null)continue;
            total+=item.optLong("seconds");if(ids.contains(item.optString("id"))){count++;seconds+=item.optLong("seconds");}}
        return "videos".equals(course.optString("pace"))?count>=items.length():total>0&&seconds>=total;
    }
    private static boolean courseTodayDone(JSONObject course,JSONObject activity,String day) {
        if(course==null)return false;
        JSONObject log=activity.optJSONObject(day);if(log==null)return false;
        JSONArray items=course.optJSONArray("items"),ids=log.optJSONArray("video_ids");
        if(items==null||items.length()==0)return false;
        String pace=course.optString("pace");double target=course.optDouble("target",1);
        if("videos".equals(pace))return ids!=null&&ids.length()>=target;
        long total=0,seconds=log.optLong("seconds");
        HashSet<String> watched=new HashSet<>();
        if(ids!=null)for(int i=0;i<ids.length();i++)watched.add(ids.optString(i));
        for(int i=0;i<items.length();i++){
            JSONObject item=items.optJSONObject(i);if(item==null)continue;
            total+=item.optLong("seconds");if(watched.contains(item.optString("id")))seconds+=item.optLong("seconds");
        }
        return seconds>=("days".equals(pace)?Math.ceil(total/Math.max(1,target)):target*3600);
    }
    private static void update(Context c,AppWidgetManager mgr,int[] ids) {
        String day=LocalDate.now().toString(),summary="Open to sign in",error=null;
        ArrayList<String> rows=new ArrayList<>();TaskflowApi api=new TaskflowApi(c);
        if(api.hasSession()) {
            try {
                JSONArray tasks=api.today(day);int done=0,total=0;
                for(int i=0;i<tasks.length();i++) {
                    JSONObject t=tasks.optJSONObject(i);if(t==null)continue;
                    String kind=t.optString("kind","task"),due=t.optString("due_date");
                    if("task".equals(kind)&&!day.equals(due))continue;
                    JSONObject activity=t.optJSONObject("activity");if(activity==null)activity=new JSONObject();
                    JSONObject log=activity.optJSONObject(day);
                    if("course".equals(kind)&&courseDone(t.optJSONObject("course"),activity))continue;
                    boolean complete="habit".equals(kind)?log!=null&&"success".equals(log.optString("status")):"course".equals(kind)?courseTodayDone(t.optJSONObject("course"),activity,day):t.optBoolean("completed");
                    total++;if(complete)done++;
                    String prefix=complete?"✓  ":"○  ";
                    if(log!=null&&"slip".equals(log.optString("status")))prefix="•  ";
                    rows.add(prefix+t.optString("title"));
                }
                summary=done+" of "+total+" complete";
                if(rows.isEmpty())rows.add("No tasks for today");
            }catch(Exception e){summary="Could not refresh";error="Open app to check connection";}
        }
        int[] rowIds={R.id.row1,R.id.row2,R.id.row3,R.id.row4,R.id.row5};
        Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPi=PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        for(int id:ids) {
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.taskflow_widget);
            v.setTextViewText(R.id.widget_title,"Taskflow · Today");v.setTextViewText(R.id.widget_summary,summary);
            int height=mgr.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,200);
            int maxRows=Math.max(1,Math.min(5,(height-78)/20));
            for(int i=0;i<rowIds.length;i++){
                boolean show=i<maxRows&&(i<rows.size()||i==0&&error!=null);
                v.setViewVisibility(rowIds[i],show?View.VISIBLE:View.GONE);
                if(show)v.setTextViewText(rowIds[i],i<rows.size()?rows.get(i):error);
            }
            Intent refresh=new Intent(c,TaskflowWidget.class).setAction(REFRESH);
            PendingIntent refreshPi=PendingIntent.getBroadcast(c,id,refresh,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(R.id.widget_root,openPi);v.setOnClickPendingIntent(R.id.widget_refresh,refreshPi);
            mgr.updateAppWidget(id,v);
        }
    }
}
