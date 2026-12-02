package app.wrapper;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * جسر الطباعة الحقيقية داخل غلاف أندرويد.
 * ---------------------------------------------------------------------------
 * المشكلة التي يحلّها: نافذة الطباعة في الويب كانت تقول «متصفحك لا يدعم
 * Web Bluetooth» — وهذا صحيح: WebView على أندرويد **لا يدعم** Web Bluetooth
 * إطلاقاً. فالتاجر يرى رسالة عجز ولا طابعة تعمل رغم أن الجهاز يقدر.
 *
 * الحل: أندرويد نفسه يتصل بالطابعة:
 *   • بلوتوث كلاسيكي (SPP/RFCOMM) — أغلب طابعات ESC/POS الحرارية.
 *   • شبكة TCP على المنفذ 9100 — طابعات الواي فاي/LAN.
 * والصفحة ترسل بايتات ESC/POS جاهزة (نفس أمر الطباعة الذي يبنيه الويب)،
 * فتُطبع الفاتورة فوراً بلا «معاينة طباعة» ولا اختيار طابعة في كل مرة.
 */
public class PrinterBridge {

    public interface Host {
        Activity activity();
        void runOnUiThread(Runnable r);
        void requestBtPermission();
    }

    private static final String PREFS = "sanad_printer";
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private final Host host;
    private BluetoothSocket btSocket;
    private String connectedBtAddress = "";
    private String connectedBtName = "";

    public PrinterBridge(Host host) {
        this.host = host;
    }

    private SharedPreferences prefs() {
        return host.activity().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** هل يملك التطبيق إذن البلوتوث؟ (أندرويد 12+ يحتاج BLUETOOTH_CONNECT وقت التشغيل) */
    private boolean hasBtPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        return host.activity().checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
    }

    /** قائمة الطابعات المقترنة بالجهاز — تُعرض للتاجر ليختار. */
    @JavascriptInterface
    public String pairedPrinters() {
        JSONObject out = new JSONObject();
        try {
            if (!hasBtPermission()) {
                out.put("ok", false);
                out.put("reason", "PERMISSION");
                return out.toString();
            }
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null) {
                out.put("ok", false);
                out.put("reason", "NO_BLUETOOTH");
                return out.toString();
            }
            if (!adapter.isEnabled()) {
                out.put("ok", false);
                out.put("reason", "BT_OFF");
                return out.toString();
            }
            JSONArray list = new JSONArray();
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            for (BluetoothDevice d : bonded) {
                JSONObject item = new JSONObject();
                item.put("name", d.getName() == null ? "طابعة" : d.getName());
                item.put("address", d.getAddress());
                list.put(item);
            }
            out.put("ok", true);
            out.put("printers", list);
            out.put("saved", prefs().getString("bt_address", ""));
        } catch (Exception e) {
            return fail("ERROR", String.valueOf(e.getMessage()));
        }
        return out.toString();
    }

    /** ربط طابعة بلوتوث بالعنوان المختار (SPP) — يبقى الاتصال مفتوحاً للطباعة السريعة. */
    @JavascriptInterface
    public String connectBluetooth(String address) {
        JSONObject out = new JSONObject();
        try {
            if (!hasBtPermission()) {
                out.put("ok", false);
                out.put("reason", "PERMISSION");
                return out.toString();
            }
            BluetoothAdapter adapter = BluetoothAdapter.getDefaultAdapter();
            if (adapter == null || !adapter.isEnabled()) {
                out.put("ok", false);
                out.put("reason", "BT_OFF");
                return out.toString();
            }
            BluetoothDevice device = adapter.getRemoteDevice(address);
            closeQuietly();
            adapter.cancelDiscovery();
            btSocket = device.createRfcommSocketToServiceRecord(SPP);
            btSocket.connect();
            connectedBtAddress = address;
            connectedBtName = device.getName() == null ? "طابعة بلوتوث" : device.getName();
            prefs().edit().putString("bt_address", address).putString("bt_name", connectedBtName).apply();
            out.put("ok", true);
            out.put("name", connectedBtName);
        } catch (Exception e) {
            closeQuietly();
            return fail("CONNECT_FAILED", String.valueOf(e.getMessage()));
        }
        return out.toString();
    }

    /** هل توجد طابعة متصلة الآن؟ */
    @JavascriptInterface
    public String printerStatus() {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", true);
            out.put("connected", btSocket != null && btSocket.isConnected());
            out.put("name", connectedBtName);
            out.put("address", connectedBtAddress);
            out.put("savedAddress", prefs().getString("bt_address", ""));
            out.put("savedName", prefs().getString("bt_name", ""));
            out.put("paper", prefs().getString("paper", "58"));
        } catch (Exception e) {
            return fail("STATUS_FAILED", String.valueOf(e.getMessage()));
        }
        return out.toString();
    }

    @JavascriptInterface
    public void setPaper(String paper) {
        prefs().edit().putString("paper", paper).apply();
    }

    /**
     * إرسال بيانات خام (ESC/POS) وصلت من الويب كـ Base64.
     * target: "bluetooth" أو "network".
     */
    @JavascriptInterface
    public String printRaw(String base64, String target, String host, int port) {
        JSONObject out = new JSONObject();
        try {
            byte[] data = Base64.decode(base64, Base64.NO_WRAP);
            if (data.length == 0) {
                out.put("ok", false);
                out.put("reason", "EMPTY");
                return out.toString();
            }
            if ("network".equals(target)) {
                try (Socket socket = new Socket()) {
                    socket.connect(new InetSocketAddress(host, port <= 0 ? 9100 : port), 6000);
                    OutputStream os = socket.getOutputStream();
                    os.write(data);
                    os.flush();
                }
                out.put("ok", true);
                out.put("method", "network");
                return out.toString();
            }

            /* بلوتوث */
            if (btSocket == null || !btSocket.isConnected()) {
                String saved = prefs().getString("bt_address", "");
                if (saved.isEmpty()) {
                    out.put("ok", false);
                    out.put("reason", "NOT_CONNECTED");
                    return out.toString();
                }
                String res = connectBluetooth(saved);
                JSONObject parsed = new JSONObject(res);
                if (!parsed.optBoolean("ok")) return res;
            }
            OutputStream os = btSocket.getOutputStream();
            os.write(data);
            os.flush();
            out.put("ok", true);
            out.put("method", "bluetooth");
            out.put("name", connectedBtName);
        } catch (Exception e) {
            closeQuietly();
            return fail("PRINT_FAILED", String.valueOf(e.getMessage()));
        }
        return out.toString();
    }

    /** اختبار سريع: يطبع سطراً عربياً/إنجليزياً للتأكد أن الطابعة تستجيب. */
    @JavascriptInterface
    public String testPrint(String base64, String target, String host, int port) {
        return printRaw(base64, target, host, port);
    }

    @JavascriptInterface
    public void disconnect() {
        closeQuietly();
    }

    /** ردّ فشل موحّد — بناء نص JSON يدوياً لتفادي JSONException غير المُلتقَط. */
    private String fail(String reason, String message) {
        String msg = message == null ? "" : message.replace("\\", "/").replace("\"", "'");
        return "{\"ok\":false,\"reason\":\"" + reason + "\",\"message\":\"" + msg + "\"}";
    }

    private void closeQuietly() {
        try {
            if (btSocket != null) btSocket.close();
        } catch (Exception ignored) {
        }
        btSocket = null;
        connectedBtAddress = "";
    }
}
