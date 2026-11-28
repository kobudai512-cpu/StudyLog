package app.winkle.study;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.graphics.*;
import android.widget.RemoteViews;
import android.view.View;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import org.json.JSONObject;
public class StudyWidget extends AppWidgetProvider {
 static final String SITE="https://winkle-study.vercel.app";
 static final String REFRESH="app.winkle.study.REFRESH";
 static final ZoneId TOKYO=ZoneId.of("Asia/Tokyo");
 static Typeface dots;
 static String week(){return LocalDate.now(TOKYO).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString();}
 static String duration(int m){return m < 60 ? m+"m" : (m/60)+"h"+(m%60 == 0 ? "" : " "+(m%60)+"m");}
 @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){render(c);SyncJob.schedule(c);}
 @Override public void onDisabled(Context c){SyncJob.cancel(c);}
 @Override public void onReceive(Context c,Intent i){super.onReceive(c,i);if(REFRESH.equals(i.getAction()))SyncJob.schedule(c,true);}
 @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager manager,int id,android.os.Bundle options){render(c);}
 static void render(Context c){
  AppWidgetManager manager=AppWidgetManager.getInstance(c);
  int[] ids=manager.getAppWidgetIds(new ComponentName(c,StudyWidget.class));
  if(ids.length==0)return;
  java.util.Map<android.util.SizeF, RemoteViews> sizes = new java.util.LinkedHashMap<>();
  sizes.put(new android.util.SizeF(96,96),views(c,true));
  sizes.put(new android.util.SizeF(140,140),views(c,false));
  manager.updateAppWidget(ids,new RemoteViews(sizes));
 }
 /** Dot-matrix numerals rendered as an alpha mask; RemoteViews cannot load app fonts, the views tint it. */
 static Bitmap digits(Context c,String text){
  if(dots==null)dots=c.getResources().getFont(R.font.doto);
  Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setTypeface(dots);paint.setTextSize(128);
  Rect box=new Rect();paint.getTextBounds("0",0,1,box);
  int pad=4,width=Math.max(1,(int)Math.ceil(paint.measureText(text))+pad*2),height=box.height()+pad*2;
  Bitmap bitmap=Bitmap.createBitmap(width,height,Bitmap.Config.ALPHA_8);
  new Canvas(bitmap).drawText(text,pad,pad-box.top,paint);
  return bitmap;
 }
 static RemoteViews views(Context c){return views(c,false);}
 static RemoteViews views(Context c,boolean compact){
   RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget);
   if(compact)v.setViewVisibility(R.id.refresh,View.GONE);
   android.content.SharedPreferences prefs=Storage.prefs(c);
   boolean paired=!Storage.token(c).isEmpty();
   boolean syncing=paired && System.currentTimeMillis()-prefs.getLong("syncing",0)<90000;
   String today="—",time="—",status=paired?"SYNCING":"TAP TO CONNECT";
   boolean offline=!prefs.getString("error","").isEmpty();
   try{
    JSONObject data=new JSONObject(prefs.getString("summary","{}"));
    if(data.has("weekStart")){
     status=offline?"OFFLINE":"";
     if(week().equals(data.optString("weekStart"))){
      time=duration(data.getInt("minutes"));
      if(LocalDate.now(TOKYO).toString().equals(data.optString("today")) && data.has("todayMinutes"))today=duration(data.getInt("todayMinutes"));
      ZonedDateTime sync=Instant.parse(data.getString("syncedAt")).atZone(TOKYO);
      if(offline||data.optBoolean("stale"))status=(offline?"OFFLINE · ":"")+sync.format(java.time.format.DateTimeFormatter.ofPattern("M/d HH:mm"));
     }
    }
   }catch(Exception ignored){}
   if(syncing)status="SYNCING";
   v.setImageViewBitmap(R.id.today,digits(c,today));v.setContentDescription(R.id.today,"Today "+today);
   v.setImageViewBitmap(R.id.week,digits(c,time));v.setContentDescription(R.id.week,"This week "+time);
   // Resolved by the launcher so the numerals follow its day/night theme.
   v.setColorStateList(R.id.today,"setImageTintList",R.color.ink);v.setColorStateList(R.id.week,"setImageTintList",R.color.ink);
   v.setTextViewText(R.id.status,status);
   v.setViewVisibility(R.id.status,status.isEmpty()?View.GONE:View.VISIBLE);
   v.setInt(R.id.refresh,"setImageAlpha",syncing?77:255);
   Intent open=paired?new Intent(c,com.google.androidbrowserhelper.trusted.LauncherActivity.class).setData(android.net.Uri.parse(SITE)):new Intent(c,MainActivity.class);
   v.setOnClickPendingIntent(R.id.root,PendingIntent.getActivity(c,paired?1:2,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
   v.setOnClickPendingIntent(R.id.refresh,PendingIntent.getBroadcast(c,3,new Intent(c,StudyWidget.class).setAction(REFRESH),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
   return v;
 }
}
