package com.lanternhood.lastlantern;

import android.app.DownloadManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {
    private static final String APK_PATH = "apk-updates/the-last-lantern.apk";
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final Pattern RELEASE_URL = Pattern.compile(
        "https://github\\.com/brad-git03/Lanternhood/releases/download/"
            + "[vV]?\\d+(?:\\.\\d+){0,2}(?:-[a-zA-Z0-9.-]+)?(?:%2B[a-zA-Z0-9.-]+)?/the-last-lantern\\.apk"
    );

    private DownloadManager downloads;
    private SharedPreferences saved;
    private long installedVersionCode;

    @Override
    public void load() {
        downloads = getContext().getSystemService(DownloadManager.class);
        saved = getContext().getSharedPreferences("apk-updater", 0);
        try {
            PackageInfo current = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            installedVersionCode = PackageInfoCompat.getLongVersionCode(current);
        } catch (PackageManager.NameNotFoundException error) {
            throw new IllegalStateException(error);
        }
        if (saved.getLong("installedVersionCode", installedVersionCode) != installedVersionCode) {
            clearDownload();
        }
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !RELEASE_URL.matcher(url).matches()) {
            call.reject("Invalid APK release URL");
            return;
        }
        try {
            JSObject existing = downloadStatus(downloadId(url));
            String state = existing.getString("state");
            if ("downloading".equals(state) || "paused".equals(state) || "ready".equals(state)) {
                call.resolve(existing);
                return;
            }
            clearDownload();
            File root = getContext().getExternalFilesDir(null);
            if (root == null) {
                call.reject("APK storage is unavailable");
                return;
            }
            File apk = new File(root, APK_PATH);
            File directory = apk.getParentFile();
            if (!directory.isDirectory() && !directory.mkdirs()) {
                call.reject("Could not prepare APK storage");
                return;
            }
            if (apk.exists() && !apk.delete()) {
                call.reject("Could not replace the previous APK download");
                return;
            }
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url))
                .setTitle("The Last Lantern update")
                .setMimeType(APK_MIME)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalFilesDir(getContext(), null, APK_PATH);
            long id = downloads.enqueue(request);
            saved.edit().putLong("id", id).putString("url", url)
                .putLong("installedVersionCode", installedVersionCode).apply();
            call.resolve(status("downloading"));
        } catch (RuntimeException error) {
            call.reject("Could not start the APK download", error);
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        try {
            call.resolve(downloadStatus(downloadId(call.getString("url"))));
        } catch (RuntimeException error) {
            call.reject("Could not check the APK download", error);
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        try {
            if (downloadId(call.getString("url")) != -1) clearDownload();
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Could not cancel the APK download", error);
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        try {
            long id = downloadId(call.getString("url"));
            if (!"ready".equals(downloadStatus(id).getString("state"))) {
                call.reject("The APK download is incomplete");
                return;
            }
            File directory = getContext().getExternalFilesDir(null);
            File apk = directory == null ? null : new File(directory, APK_PATH);
            PackageManager packages = getContext().getPackageManager();
            String appId = getContext().getPackageName();
            PackageInfo archive = apk == null ? null : packages.getPackageArchiveInfo(apk.getPath(), 0);
            if (archive == null || !appId.equals(archive.packageName)
                || PackageInfoCompat.getLongVersionCode(archive) <= installedVersionCode) {
                clearDownload();
                call.reject("The APK is not a newer version of The Last Lantern");
                return;
            }
            JSObject result = new JSObject();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packages.canRequestPackageInstalls()) {
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + appId)));
                result.put("permissionRequired", true);
            } else {
                Uri contentUri = FileProvider.getUriForFile(getContext(), appId + ".fileprovider", apk);
                Intent installer = new Intent(Intent.ACTION_INSTALL_PACKAGE, contentUri);
                installer.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().startActivity(installer);
                result.put("permissionRequired", false);
            }
            call.resolve(result);
        } catch (RuntimeException error) {
            call.reject("Could not open the Android installer", error);
        }
    }

    private long downloadId(String url) {
        return url != null && url.equals(saved.getString("url", null)) ? saved.getLong("id", -1) : -1;
    }

    private void clearDownload() {
        long id = saved.getLong("id", -1);
        if (id != -1) downloads.remove(id);
        saved.edit().clear().apply();
    }

    private JSObject downloadStatus(long id) {
        if (id == -1) return status("idle");
        try (Cursor row = downloads.query(new DownloadManager.Query().setFilterById(id))) {
            if (row == null || !row.moveToFirst()) return status("idle");
            int state = row.getInt(row.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (state == DownloadManager.STATUS_SUCCESSFUL) return status("ready");
            if (state == DownloadManager.STATUS_FAILED) return status("failed");
            JSObject result = status(state == DownloadManager.STATUS_PAUSED ? "paused" : "downloading");
            long received = row.getLong(row.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = row.getLong(row.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if (total > 0) result.put("progress", Math.min(100, Math.round(100.0 * received / total)));
            return result;
        }
    }

    private static JSObject status(String state) {
        return new JSObject().put("state", state);
    }
}
