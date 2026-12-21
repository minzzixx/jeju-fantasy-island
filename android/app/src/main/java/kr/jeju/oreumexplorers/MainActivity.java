package kr.jeju.oreumexplorers;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** 배포된 인터넷 주소를 앱 화면으로 보여 주는 앱이에요. 서버와 DB는 웹 버전과 똑같이 써요. */
public class MainActivity extends Activity {
    private static final String HOME = "https://jeju-fantasy-island.vercel.app/prototype/village3d.html";
    private static final String HOST = "jeju-fantasy-island.vercel.app";
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                       // 로그인·기록 저장에 필요
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false; // 우리 주소는 앱 안에서
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                return true;                                                                    // 나머지는 브라우저로
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    v.loadData("<meta name='viewport' content='width=device-width'><body style='font-family:sans-serif;text-align:center;padding:48px 20px;background:#fff8e6'>"
                            + "<h2>🏝️ 인터넷에 연결되지 않았어요</h2><p>연결을 확인하고 앱을 다시 열어 주세요.</p></body>", "text/html; charset=utf-8", "UTF-8");
                }
            }
        });

        if (state != null) web.restoreState(state); else web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
