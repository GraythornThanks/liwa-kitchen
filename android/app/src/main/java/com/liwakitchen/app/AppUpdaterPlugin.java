package com.liwakitchen.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private volatile File pendingApkFile = null;

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo pInfo = pm.getPackageInfo(getContext().getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionName", pInfo.versionName != null ? pInfo.versionName : "1.0.0");
            ret.put("versionCode", PackageInfoCompat.getLongVersionCode(pInfo));
            ret.put("canInstallPackages", canRequestInstall());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法读取应用版本信息");
        }
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (!isSafeHttpUrl(rawUrl)) {
            call.reject("仅允许打开 HTTP/HTTPS 下载链接");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法调起系统浏览器");
        }
    }

    @PluginMethod
    public void installPending(PluginCall call) {
        File target = pendingApkFile;
        if (target == null || !target.exists()) {
            call.reject("暂无已下载待安装的安装包，请重新下载");
            return;
        }
        launchInstallerOrSettings(target, call);
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String authToken = call.getString("authToken", "").trim();
        if (authToken.isEmpty()) {
            call.reject("请先登录账号后再下载客户端安装包");
            return;
        }
        String rawUrl = call.getString("url", "");
        if (!isSafeHttpUrl(rawUrl)) {
            call.reject("无效的安装包下载地址");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            call.reject("已有安装包正在下载中，请稍候");
            return;
        }

        final String initialHost = Uri.parse(rawUrl.trim()).getHost();
        final String expectedSha256 = call.getString("sha256", "").trim().toLowerCase(Locale.ROOT);
        final String requestedName = call.getString("fileName", "liwa-kitchen-latest.apk");
        final String safeFileName = sanitizeApkFileName(requestedName);

        executor.execute(() -> {
            File partFile = null;
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IllegalStateException("无法创建更新缓存目录");
                }
                cleanOldApks(updatesDir);

                partFile = new File(updatesDir, safeFileName + ".part");
                File finalFile = new File(updatesDir, safeFileName);

                conn = openFollowingRedirects(rawUrl, authToken, initialHost, 5);
                int status = conn.getResponseCode();
                if (status == HttpURLConnection.HTTP_UNAUTHORIZED || status == HttpURLConnection.HTTP_FORBIDDEN) {
                    throw new IllegalStateException("登录凭证已失效，请重新登录后再下载客户端");
                }
                if (status < 200 || status >= 300) {
                    throw new IllegalStateException("下载失败，服务器返回 HTTP " + status);
                }

                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long receivedBytes = 0L;
                long lastNotifyMs = 0L;

                emitProgress(0L, totalBytes, totalBytes > 0 ? 0 : -1);

                try (
                    InputStream in = conn.getInputStream();
                    FileOutputStream out = new FileOutputStream(partFile)
                ) {
                    byte[] buffer = new byte[16 * 1024];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        receivedBytes += read;

                        long now = System.currentTimeMillis();
                        if (now - lastNotifyMs >= 120) {
                            lastNotifyMs = now;
                            int pct = totalBytes > 0
                                ? (int) Math.min(100L, (receivedBytes * 100L) / totalBytes)
                                : -1;
                            emitProgress(receivedBytes, totalBytes, pct);
                        }
                    }
                    out.flush();
                }

                if (receivedBytes <= 0) {
                    throw new IllegalStateException("下载的安装包内容为空");
                }

                String actualSha256 = bytesToHex(digest.digest());
                if (!expectedSha256.isEmpty() && !expectedSha256.equals(actualSha256)) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    throw new IllegalStateException("安装包完整性校验不通过，请重试");
                }

                if (finalFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new IllegalStateException("保存安装包失败");
                }

                emitProgress(receivedBytes, receivedBytes, 100);
                pendingApkFile = finalFile;
                mainHandler.post(() -> launchInstallerOrSettings(finalFile, call));
            } catch (Exception e) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                final String msg = e.getMessage() != null ? e.getMessage() : "下载安装包失败";
                mainHandler.post(() -> call.reject(msg));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloading.set(false);
            }
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        File target = pendingApkFile;
        if (target != null && target.exists() && canRequestInstall()) {
            pendingApkFile = null;
            try {
                startPackageInstaller(target);
            } catch (Exception ignored) {
                // User can still tap install button manually
            }
        }
    }

    private void launchInstallerOrSettings(File apkFile, PluginCall call) {
        try {
            if (!canRequestInstall() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                pendingApkFile = apkFile;
                Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(settingsIntent);

                JSObject ret = new JSObject();
                ret.put("status", "needs_install_permission");
                ret.put("message", "请在系统设置中开启「允许安装此来源应用」，返回后将自动弹出安装界面");
                call.resolve(ret);
                return;
            }

            pendingApkFile = null;
            startPackageInstaller(apkFile);
            JSObject ret = new JSObject();
            ret.put("status", "installer_launched");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("调起系统安装器失败，可尝试使用浏览器下载");
        }
    }

    private void startPackageInstaller(File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
            getContext(),
            getContext().getPackageName() + ".fileprovider",
            apkFile
        );
        Intent installIntent = new Intent(Intent.ACTION_VIEW);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION
        );
        getContext().startActivity(installIntent);
    }

    private boolean canRequestInstall() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return getContext().getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private void emitProgress(long receivedBytes, long totalBytes, int percent) {
        JSObject data = new JSObject();
        data.put("receivedBytes", receivedBytes);
        data.put("totalBytes", totalBytes);
        data.put("percent", percent);
        notifyListeners("downloadProgress", data);
    }

    private static HttpURLConnection openFollowingRedirects(
        String urlStr,
        String authToken,
        String trustedHost,
        int maxRedirects
    ) throws Exception {
        String current = urlStr;
        for (int i = 0; i <= maxRedirects; i++) {
            if (!isSafeHttpUrl(current)) {
                throw new IllegalArgumentException("不安全的重定向地址");
            }
            URL parsedUrl = new URL(current);
            HttpURLConnection conn = (HttpURLConnection) parsedUrl.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15_000);
            conn.setReadTimeout(30_000);
            conn.setRequestProperty("Accept", "application/vnd.android.package-archive,application/octet-stream,*/*");
            if (authToken != null
                && !authToken.isEmpty()
                && trustedHost != null
                && trustedHost.equalsIgnoreCase(parsedUrl.getHost())) {
                conn.setRequestProperty("Authorization", "Bearer " + authToken);
            }
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new IllegalStateException("下载重定向缺少目标地址");
                }
                current = new URL(parsedUrl, location).toString();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("下载重定向次数过多");
    }

    private static boolean isSafeHttpUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        Uri uri = Uri.parse(rawUrl.trim());
        String scheme = uri.getScheme();
        return ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
            && uri.getHost() != null
            && !uri.getHost().isEmpty();
    }

    private static String sanitizeApkFileName(String raw) {
        if (raw == null) return "liwa-kitchen-latest.apk";
        String cleaned = raw.replaceAll("[^A-Za-z0-9._-]", "_");
        if (cleaned.isEmpty() || cleaned.startsWith(".")) {
            cleaned = "liwa-kitchen-latest.apk";
        }
        if (!cleaned.toLowerCase(Locale.ROOT).endsWith(".apk")) {
            cleaned = cleaned + ".apk";
        }
        return cleaned;
    }

    private static void cleanOldApks(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isFile()) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }
}
