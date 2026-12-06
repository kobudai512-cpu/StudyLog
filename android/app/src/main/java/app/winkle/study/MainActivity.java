package app.winkle.study;
import android.app.Activity;
import android.content.*;
import android.graphics.Insets;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/**
 * The app itself: the study site in a dedicated full-screen WebView (no browser UI),
 * with sign-in handed to a Custom Tab because Google blocks OAuth inside WebViews.
 * Sign-in also pairs the home-screen widget, so no key needs to be copied by hand.
 */
public class MainActivity extends Activity {
 static final String HOST=Uri.parse(StudyWidget.SITE).getHost();
 static final String SETUP="app.winkle.study.SETUP",SIGN_IN="app.winkle.study.SIGN_IN";
 private WebView web;
 private ProgressBar progress;
 private View offline;
 private boolean ready;
 private Object backCallback;

 int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 String version(){try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "0";}}
 SharedPreferences auth(){return getSharedPreferences("auth",MODE_PRIVATE);}

 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  if(SETUP.equals(getIntent().getAction())){startActivity(new Intent(this,SetupActivity.class));finish();return;}
  // Keep the system splash until the first frame of the page (max 2.5 s) so there is no blank flash.
  View decor=getWindow().getDecorView();
  decor.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener(){
   @Override public boolean onPreDraw(){if(!ready)return false;decor.getViewTreeObserver().removeOnPreDrawListener(this);return true;}
  });
  new Handler(Looper.getMainLooper()).postDelayed(()->ready=true,2500);
  build();
  if(saved!=null)web.restoreState(saved);
  if(!handleAuth(getIntent())&&saved==null)web.loadUrl(StudyWidget.SITE+"/");
  if(SIGN_IN.equals(getIntent().getAction()))signIn();
 }

 void build(){
  FrameLayout root=new FrameLayout(this);root.setBackgroundColor(getColor(R.color.paper));
  root.setOnApplyWindowInsetsListener((v,insets)->{Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;});
  web=new WebView(this);web.setBackgroundColor(getColor(R.color.paper));
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  s.setSupportZoom(false);s.setBuiltInZoomControls(false);s.setMediaPlaybackRequiresUserGesture(true);
  s.setUserAgentString(s.getUserAgentString()+" WinkleStudyAndroid/"+version());
  CookieManager.getInstance().setAcceptCookie(true);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return route(request.getUrl());}
   @Override public void onPageCommitVisible(WebView view,String url){ready=true;}
   @Override public void onPageFinished(WebView view,String url){ready=true;}
   @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){
    if(request.isForMainFrame()){offline.setVisibility(View.VISIBLE);ready=true;}
   }
   @Override public void doUpdateVisitedHistory(WebView view,String url,boolean reload){updateBack();}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public void onProgressChanged(WebView view,int value){progress.setProgress(value);progress.setVisibility(value<100?View.VISIBLE:View.GONE);}
  });
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
  progress.setMax(100);progress.setProgressTintList(getColorStateList(R.color.ink));progress.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(0));
  root.addView(progress,new FrameLayout.LayoutParams(-1,dp(2),Gravity.TOP));
  offline=offlineView();offline.setVisibility(View.GONE);root.addView(offline,new FrameLayout.LayoutParams(-1,-1));
  setContentView(root);
  if(Build.VERSION.SDK_INT>=33)backCallback=(android.window.OnBackInvokedCallback)()->web.goBack();
 }

 View offlineView(){
  LinearLayout col=new LinearLayout(this);col.setOrientation(LinearLayout.VERTICAL);col.setGravity(Gravity.CENTER);col.setBackgroundColor(getColor(R.color.paper));col.setClickable(true);
  TextView text=new TextView(this);text.setText("オフラインです");text.setTextColor(getColor(R.color.ink));text.setTextSize(16);text.setGravity(Gravity.CENTER);col.addView(text);
  Button retry=new Button(this);retry.setStateListAnimator(null);retry.setText("再試行");retry.setOnClickListener(v->{offline.setVisibility(View.GONE);web.reload();});col.addView(retry);
  return col;
 }

 /** true = handled outside the WebView. */
 boolean route(Uri uri){
  String host=uri.getHost(),path=uri.getPath()==null?"":uri.getPath();
  if("https".equals(uri.getScheme())&&HOST.equals(host)){
   if(path.startsWith("/api/auth/signin")){signIn();return true;}
   if(path.startsWith("/downloads/")){external(uri);return true;}
   return false;
  }
  if("accounts.google.com".equals(host)){signIn();return true;}
  external(uri);return true;
 }

 void external(Uri uri){
  try{startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));}
  catch(ActivityNotFoundException ignored){Toast.makeText(this,"開けるアプリがありません",Toast.LENGTH_SHORT).show();}
 }

 static String base64url(byte[] bytes){return Base64.encodeToString(bytes,Base64.URL_SAFE|Base64.NO_PADDING|Base64.NO_WRAP);}

 /** PKCE-style: the verifier never leaves the app until the code comes back to it. */
 void signIn(){
  byte[] random=new byte[32];new SecureRandom().nextBytes(random);
  String verifier=base64url(random),challenge;
  try{challenge=base64url(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII)));}
  catch(NoSuchAlgorithmException e){return;}
  auth().edit().putString("verifier",verifier).commit();
  Uri url=Uri.parse(StudyWidget.SITE+"/app/sign-in?challenge="+challenge);
  try{new androidx.browser.customtabs.CustomTabsIntent.Builder().setShowTitle(false).setUrlBarHidingEnabled(true).build().launchUrl(this,url);}
  catch(ActivityNotFoundException noCustomTabs){external(url);}
 }

 @Override protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);setIntent(intent);
  if(SETUP.equals(intent.getAction())){startActivity(new Intent(this,SetupActivity.class));return;}
  if(SIGN_IN.equals(intent.getAction())){signIn();return;}
  handleAuth(intent);
 }

 boolean handleAuth(Intent intent){
  Uri data=intent.getData();
  if(data==null||!"winkle-study".equals(data.getScheme())||!"auth".equals(data.getHost()))return false;
  String code=data.getQueryParameter("code"),verifier=auth().getString("verifier","");
  intent.setData(null);
  if(code==null||verifier.isEmpty()){web.loadUrl(StudyWidget.SITE+"/");return true;}
  boolean pairWidget=Storage.token(this).isEmpty();
  progress.setVisibility(View.VISIBLE);progress.setIndeterminate(true);
  new Thread(()->{
   JSONObject result=null;
   try{result=exchange(code,verifier,pairWidget);}catch(Exception ignored){}
   auth().edit().remove("verifier").commit();
   JSONObject done=result;
   runOnUiThread(()->{
    if(web==null)return;
    progress.setIndeterminate(false);
    boolean ok=false;
    try{if(done!=null){applySession(done);ok=true;}}catch(Exception ignored){}
    if(!ok)Toast.makeText(this,"ログインできませんでした。もう一度お試しください。",Toast.LENGTH_LONG).show();
    CookieManager.getInstance().flush();
    web.loadUrl(StudyWidget.SITE+"/");
   });
  },"app-sign-in").start();
  return true;
 }

 JSONObject exchange(String code,String verifier,boolean pairWidget) throws Exception {
  HttpsURLConnection conn=(HttpsURLConnection)new URL(StudyWidget.SITE+"/api/app/session").openConnection();
  try{
   conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(15000);conn.setReadTimeout(30000);
   conn.setRequestMethod("POST");conn.setDoOutput(true);
   conn.setRequestProperty("Content-Type","application/json");conn.setRequestProperty("Accept","application/json");
   byte[] body=new JSONObject().put("code",code).put("verifier",verifier).put("widget",pairWidget).toString().getBytes(StandardCharsets.UTF_8);
   try(OutputStream out=conn.getOutputStream()){out.write(body);}
   if(conn.getResponseCode()!=200)throw new IOException("HTTP "+conn.getResponseCode());
   StringBuilder text=new StringBuilder();
   try(Reader r=new InputStreamReader(conn.getInputStream(),StandardCharsets.UTF_8)){char[] b=new char[2048];int n;while((n=r.read(b))!=-1){text.append(b,0,n);if(text.length()>16000)throw new IOException();}}
   return new JSONObject(text.toString());
  }finally{conn.disconnect();}
 }

 void applySession(JSONObject result) throws Exception {
  JSONObject session=result.getJSONObject("session");
  String name=session.getString("name"),value=session.getString("value");
  if(!name.matches("(__Secure-)?next-auth\\.session-token")||!value.matches("[A-Za-z0-9._-]+"))throw new IOException();
  CookieManager.getInstance().setCookie(StudyWidget.SITE,name+"="+value+"; Path=/; Max-Age="+session.getLong("maxAge")+"; Secure; HttpOnly; SameSite=Lax");
  String widget=result.optString("widgetToken","");
  if(widget.matches("ws_[A-Za-z0-9_-]{43}")){Storage.save(this,widget);StudyWidget.render(this);SyncJob.schedule(this);}
 }

 void updateBack(){
  if(Build.VERSION.SDK_INT<33||backCallback==null)return;
  android.window.OnBackInvokedDispatcher dispatcher=getOnBackInvokedDispatcher();
  android.window.OnBackInvokedCallback callback=(android.window.OnBackInvokedCallback)backCallback;
  dispatcher.unregisterOnBackInvokedCallback(callback);
  if(web.canGoBack())dispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,callback);
 }
 @SuppressWarnings("deprecation")
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);if(web!=null)web.saveState(out);}
 @Override protected void onResume(){super.onResume();if(web!=null){web.onResume();updateBack();}}
 @Override protected void onPause(){if(web!=null)web.onPause();CookieManager.getInstance().flush();super.onPause();}
 @Override protected void onDestroy(){if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
