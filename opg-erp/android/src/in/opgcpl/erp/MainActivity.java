package in.opgcpl.erp;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/**
 * OPG ERP — a shell around the live ERP website.
 *
 * The screens come from the server, so any change made in the ERP shows up the next time the app
 * is opened. A new APK is needed only if the name, icon, permissions or minimum Android change.
 *
 * Startup is deliberately plain: no dialogs, no support libraries, and anything that throws is
 * shown on screen instead of killing the app, so a problem can be read off the phone.
 */
public class MainActivity extends Activity {

    public static final String DEFAULT_URL = "https://erp.opgcpl.in";
    private static final String PREFS = "opg", KEY_URL = "siteUrl";
    private static final int REQ_CAMERA = 101, REQ_LOCATION = 102, REQ_FILE = 103, REQ_SHOT = 104;

    private WebView web;
    private String siteUrl;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingCamera;
    private Uri cameraOut;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try {
            siteUrl = prefs().getString(KEY_URL, null);
            if (siteUrl == null || siteUrl.length() == 0) showSetup(null);
            else showWeb(state);
        } catch (Throwable t) {
            showError(t);
        }
    }

    private SharedPreferences prefs() { return getSharedPreferences(PREFS, MODE_PRIVATE); }

    // ---------------------------------------------------------------- first run

    /** A plain form, not a dialog — nothing to depend on but the framework itself. */
    private void showSetup(String problem) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.WHITE);
        int pad = dp(24);
        box.setPadding(pad, dp(48), pad, pad);

        TextView title = new TextView(this);
        title.setText("OPG ERP");
        title.setTextSize(26);
        title.setTextColor(Color.parseColor("#0F2A4A"));
        box.addView(title);

        TextView hint = new TextView(this);
        hint.setText("Type the web address of your ERP. Use https, or the camera and location will not work.");
        hint.setTextColor(Color.parseColor("#55657A"));
        hint.setPadding(0, dp(8), 0, dp(18));
        box.addView(hint);

        if (problem != null) {
            TextView err = new TextView(this);
            err.setText(problem);
            err.setTextColor(Color.parseColor("#B91C1C"));
            err.setPadding(0, 0, 0, dp(12));
            box.addView(err);
        }

        final EditText in = new EditText(this);
        in.setHint("https://erp.yourcompany.in");
        in.setText(prefs().getString(KEY_URL, DEFAULT_URL));
        in.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        in.setSingleLine(true);
        in.setSelectAllOnFocus(true);   // one tap selects the lot, so typing overwrites it
        in.selectAll();
        box.addView(in);

        Button clear = new Button(this);
        clear.setText("Clear");
        box.addView(clear);
        clear.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { in.setText(""); in.requestFocus(); }
        });

        Button go = new Button(this);
        go.setText("Save and open");
        box.addView(go);
        go.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String url = in.getText().toString().trim();
                if (url.length() == 0) { showSetup("Type an address first."); return; }
                if (url.indexOf("http", 1) > 0) {
                    showSetup("That address has two addresses stuck together. Tap Clear, then type only one.");
                    return;
                }
                if (url.indexOf(' ') >= 0) { showSetup("Remove the spaces from the address."); return; }
                if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://" + url;
                while (url.endsWith("/")) url = url.substring(0, url.length() - 1);
                prefs().edit().putString(KEY_URL, url).apply();
                siteUrl = url;
                try { showWeb(null); } catch (Throwable t) { showError(t); }
            }
        });

        ScrollView s = new ScrollView(this);
        s.addView(box);
        setContentView(s);
    }

    // ---------------------------------------------------------------- the ERP

    private void showWeb(Bundle state) {
        web = new WebView(this);
        web.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);                       // field staff location
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setUserAgentString(s.getUserAgentString() + " OPGErpApp/1.0");
        if (Build.VERSION.SDK_INT >= 17) s.setMediaPlaybackRequiresUserGesture(false); // live camera
        if (Build.VERSION.SDK_INT >= 21) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }

        web.setWebViewClient(new WebViewClient() {
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return external(url); }
            @SuppressWarnings("deprecation")
            @Override public void onReceivedError(WebView v, int code, String desc, String url) {
                v.loadDataWithBaseURL(null, offline(desc, url), "text/html", "utf-8", null);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                boolean wantsCamera = false;
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
                }
                if (!wantsCamera) { request.deny(); return; }
                if (has(Manifest.permission.CAMERA)) request.grant(request.getResources());
                else if (Build.VERSION.SDK_INT >= 23) { pendingCamera = request; requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAMERA); }
                else request.deny();
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                boolean ok = has(Manifest.permission.ACCESS_FINE_LOCATION);
                cb.invoke(origin, ok, false);
                if (!ok) askLocation();
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                // A field marked capture (the live photo) must open the camera, not a file list.
                // The page cannot do this itself over plain http, where the browser withholds
                // getUserMedia, so the app does it.
                if (params.isCaptureEnabled() && openCamera()) return true;
                try { startActivityForResult(params.createIntent(), REQ_FILE); return true; }
                catch (Throwable t) { fileCallback = null; return false; }
            }
        });

        web.setDownloadListener(new DownloadListener() {
            @Override public void onDownloadStart(String url, String ua, String disp, String mime, long len) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Throwable ignored) {}
            }
        });

        // window.print() is a no-op in a WebView, so the ERP's print buttons would do nothing.
        // The page calls through to this instead when it is running inside the app.
        web.addJavascriptInterface(new Bridge(), "OPGApp");

        askLocation();
        if (state != null) web.restoreState(state); else web.loadUrl(siteUrl);
    }

    /** The only thing the page may call in the app. Navigation is kept to our own host. */
    private class Bridge {
        @JavascriptInterface public void print() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    try {
                        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                        String job = "OPG ERP document";
                        pm.print(job, web.createPrintDocumentAdapter(job), new PrintAttributes.Builder().build());
                    } catch (Throwable t) {
                        Toast.makeText(MainActivity.this, "Printing is not available on this phone", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }
    }

    // ---------------------------------------------------------------- menu

    @Override public boolean onCreateOptionsMenu(Menu menu) {
        menu.add(0, 1, 0, "Reload");
        menu.add(0, 2, 0, "Change server");
        return true;
    }

    @Override public boolean onOptionsItemSelected(MenuItem item) {
        if (item.getItemId() == 1) { if (web != null) web.reload(); return true; }
        if (item.getItemId() == 2) { web = null; showSetup(null); return true; }
        return super.onOptionsItemSelected(item);
    }

    // ---------------------------------------------------------------- helpers

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private boolean has(String p) {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    private void askLocation() {
        if (Build.VERSION.SDK_INT >= 23 && !has(Manifest.permission.ACCESS_FINE_LOCATION)) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
        }
    }

    /** Our own pages stay inside the app; anything else is handed to the phone. */
    private boolean external(String url) {
        try {
            Uri u = Uri.parse(url);
            String host = u.getHost(), ours = Uri.parse(siteUrl).getHost();
            if (host == null || ours == null || host.equals(ours) || host.endsWith("." + ours)) return false;
            startActivity(new Intent(Intent.ACTION_VIEW, u));
            return true;
        } catch (Throwable t) { return false; }
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == REQ_CAMERA && pendingCamera != null) {
            boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            if (ok) pendingCamera.grant(pendingCamera.getResources()); else pendingCamera.deny();
            if (!ok) Toast.makeText(this, "Camera is needed for the live photo", Toast.LENGTH_LONG).show();
            pendingCamera = null;
        } else if (code == REQ_CAMERA && fileCallback != null) {
            // The permission was asked for from openCamera(); the page is still waiting.
            boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            if (ok && openCamera()) return;
            fileCallback.onReceiveValue(null);
            fileCallback = null;
            if (!ok) Toast.makeText(this, "Camera is needed for the live photo", Toast.LENGTH_LONG).show();
        }
    }

    /**
     * Hands the camera a MediaStore row to write into and launches it. EXTRA_OUTPUT is used
     * rather than the thumbnail the camera returns by default, which is far too small to read
     * a meter from. A MediaStore uri avoids needing a FileProvider, and so avoids the support
     * library this build deliberately does without.
     */
    private boolean openCamera() {
        try {
            boolean needWrite = Build.VERSION.SDK_INT < 29 && !has(Manifest.permission.WRITE_EXTERNAL_STORAGE);
            if (!has(Manifest.permission.CAMERA) || needWrite) {
                if (Build.VERSION.SDK_INT >= 23) requestPermissions(
                    needWrite ? new String[]{Manifest.permission.CAMERA, Manifest.permission.WRITE_EXTERNAL_STORAGE}
                              : new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
                return false;
            }
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Images.Media.DISPLAY_NAME, "opg-" + System.currentTimeMillis() + ".jpg");
            cv.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            cameraOut = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
            if (cameraOut == null) return false;
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, cameraOut);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if (i.resolveActivity(getPackageManager()) == null) return false;
            startActivityForResult(i, REQ_SHOT);
            return true;
        } catch (Throwable t) { cameraOut = null; return false; }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_SHOT && fileCallback != null) {
            Uri[] out = (result == RESULT_OK && cameraOut != null) ? new Uri[]{cameraOut} : null;
            if (out == null && cameraOut != null) {
                try { getContentResolver().delete(cameraOut, null, null); } catch (Throwable ignored) {}
            }
            fileCallback.onReceiveValue(out);
            fileCallback = null; cameraOut = null;
        } else if (code == REQ_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        } else super.onActivityResult(code, result, data);
    }

    @Override public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) { web.goBack(); return true; }
        return super.onKeyDown(keyCode, event);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    /** Anything unexpected is shown, not swallowed — so the phone can tell us what went wrong. */
    private void showError(Throwable t) {
        TextView tv = new TextView(this);
        tv.setPadding(dp(20), dp(40), dp(20), dp(20));
        tv.setTextColor(Color.parseColor("#B91C1C"));
        tv.setGravity(Gravity.START);
        StringBuilder sb = new StringBuilder("OPG ERP could not start.\n\n").append(t).append("\n");
        StackTraceElement[] st = t.getStackTrace();
        for (int i = 0; i < Math.min(6, st.length); i++) sb.append("\n").append(st[i]);
        tv.setText(sb.toString());
        ScrollView s = new ScrollView(this);
        s.addView(tv);
        setContentView(s);
    }

    private static String offline(String why, String url) {
        return "<html><body style='font-family:sans-serif;padding:40px;text-align:center;color:#334'>"
             + "<h2 style='margin-bottom:6px'>Cannot reach the ERP</h2>"
             + "<p style='color:#667'>" + (why == null ? "" : why) + "</p>"
             + "<p style='margin:18px 0 4px;color:#889;font-size:13px'>Tried this address:</p>"
             + "<p style='word-break:break-all;font-family:monospace;font-size:15px;color:#0F2A4A'>"
             + (url == null ? "(none)" : url) + "</p>"
             + "<p style='color:#667'>Check the internet, then use the menu to reload or change the server.</p>"
             + "</body></html>";
    }
}
