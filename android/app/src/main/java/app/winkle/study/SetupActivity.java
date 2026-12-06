package app.winkle.study;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
import android.graphics.Typeface;
import android.widget.*;
import android.view.*;
/** Widget settings: opened from the launcher shortcut or an unpaired widget. Sign-in in the app pairs automatically. */
public class SetupActivity extends Activity {
 int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
 TextView text(String s,int size){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(getColor(R.color.ink));t.setPadding(0,dp(8),0,dp(8));return t;}
 Button flatButton(){Button button=new Button(this);button.setStateListAnimator(null);return button;}
 @Override public void onCreate(Bundle saved){super.onCreate(saved);show();}
 void show(){
  ScrollView scroll=new ScrollView(this);LinearLayout col=new LinearLayout(this);col.setOrientation(LinearLayout.VERTICAL);col.setPadding(dp(24),dp(24),dp(24),dp(24));scroll.addView(col);setContentView(scroll);
  scroll.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});
  TextView title=text("ウィジェット",26);title.setTypeface(null,Typeface.BOLD);col.addView(title);
  boolean paired=!Storage.token(this).isEmpty();
  col.addView(text(paired?"連携済み · キーは端末内に暗号化して保存":"アプリでログインすると、自動で連携します。",14));
  Button open=flatButton();open.setText(paired?"アプリを開く":"ログインして連携");open.setOnClickListener(v->{startActivity(new Intent(this,MainActivity.class).setAction(paired?Intent.ACTION_MAIN:MainActivity.SIGN_IN));finish();});col.addView(open);
  Button add=flatButton();add.setText("ホーム画面にウィジェットを追加");add.setOnClickListener(v->{AppWidgetManager manager=AppWidgetManager.getInstance(this);if(manager.isRequestPinAppWidgetSupported())manager.requestPinAppWidget(new ComponentName(this,StudyWidget.class),null,null);else new AlertDialog.Builder(this).setMessage("ホーム画面の空白を長押し → ウィジェット → Winkle Study を選んでください。").setPositiveButton("OK",null).show();});col.addView(add);
  col.addView(text("約15分ごとに更新します。省電力設定などで遅れることがあります。右上の更新アイコンで再取得、本体をタップするとアプリを開きます。",14));
  TextView manual=text("連携キーを手動で入力",14);manual.setTextColor(getColor(R.color.secondary));col.addView(manual);
  EditText input=new EditText(this);input.setHint("ws_…");input.setSingleLine(true);input.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);input.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);input.setTextColor(getColor(R.color.ink));col.addView(input);
  TextView state=text("",14);col.addView(state);
  Button save=flatButton();save.setText("連携して更新");save.setOnClickListener(v->{String token=input.getText().toString().trim();if(!token.matches("ws_[A-Za-z0-9_-]{43}")){state.setText("連携キーをそのまま貼り付けてください。");return;}try{Storage.save(this,token);input.setText("");StudyWidget.render(this);SyncJob.schedule(this);state.setText("保存しました。ウィジェットの更新を開始します。");}catch(Exception e){state.setText("保存できませんでした。もう一度お試しください。");}});col.addView(save);
  if(paired){Button unlink=flatButton();unlink.setText("この端末の連携を解除");unlink.setOnClickListener(v->new AlertDialog.Builder(this).setMessage("保存したキーと学習時間をこの端末から削除します。キー自体を無効にするにはサイトで連携を解除してください。").setPositiveButton("解除",(d,w)->{Storage.clear(this);SyncJob.cancel(this);StudyWidget.render(this);show();}).setNegativeButton("戻る",null).show());col.addView(unlink);}
 }
}
