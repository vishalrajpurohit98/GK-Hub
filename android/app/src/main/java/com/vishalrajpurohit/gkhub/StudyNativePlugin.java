package com.vishalrajpurohit.gkhub;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.vishalrajpurohit.gkhub.ListenService;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Set;

@CapacitorPlugin(name = "StudyNative")
public class StudyNativePlugin extends Plugin {
    static final long MAX_SHARE_BYTES = 26214400;
    static final String PREFS = "gkhub";
    private JSObject pendingShare = null;
    public void loadStep0(JSObject jSObject) {
        notifyListeners("listen", jSObject, false);
    }

    @Override
    public void load() {
        ListenService.emitter = new ListenService.Emitter() {
            @Override
            public final void emit(JSObject jSObject) {
                StudyNativePlugin.this.loadStep0(jSObject);
            }
        };
    }

    @PluginMethod
    public void setWidget(PluginCall pluginCall) {
        String string = pluginCall.getString("json", "");
        Context context = getContext();
        context.getSharedPreferences(PREFS, 0).edit().putString("widget", string).apply();
        StudyWidget.updateAll(context);
        pluginCall.resolve();
    }

    @PluginMethod
    public void openUrl(PluginCall pluginCall) {
        String string = pluginCall.getString("url");
        if (string == null || string.isEmpty()) {
            pluginCall.reject("No link");
            return;
        }
        try {
            Intent intent = new Intent("android.intent.action.VIEW", Uri.parse(string));
            intent.addFlags(268435456);
            getContext().startActivity(intent);
            pluginCall.resolve();
        } catch (Exception e) {
            pluginCall.reject("Couldn't open the link", e);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent != null && "android.intent.action.SEND".equals(intent.getAction())) {
            final Intent intent2 = new Intent(intent);
            intent.setAction("android.intent.action.MAIN");
            new Thread(new Runnable() {
                @Override // java.lang.Runnable
                public final void run() {
                    StudyNativePlugin.this.handleOnNewIntentStep1(intent2);
                }
            }).start();
        }
    }
    public void handleOnNewIntentStep1(Intent intent) {
        JSObject readShare = readShare(intent);
        synchronized (this) {
            this.pendingShare = readShare;
        }
        notifyListeners("share", new JSObject(), true);
    }

    @PluginMethod
    public void takeShare(PluginCall pluginCall) {
        JSObject jSObject;
        synchronized (this) {
            jSObject = this.pendingShare;
            this.pendingShare = null;
        }
        if (jSObject == null) {
            jSObject = new JSObject();
        }
        pluginCall.resolve(jSObject);
    }

    private JSObject readShare(Intent intent) {
        Uri uri;
        Object parcelableExtra;
        JSObject jSObject = new JSObject();
        String stringExtra = intent.getStringExtra("android.intent.extra.TEXT");
        String stringExtra2 = intent.getStringExtra("android.intent.extra.SUBJECT");
        if (stringExtra != null) {
            jSObject.put("text", stringExtra);
        }
        if (stringExtra2 != null) {
            jSObject.put("subject", stringExtra2);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            parcelableExtra = intent.getParcelableExtra("android.intent.extra.STREAM", Uri.class);
            uri = (Uri) parcelableExtra;
        } else {
            uri = (Uri) intent.getParcelableExtra("android.intent.extra.STREAM");
        }
        if (uri != null) {
            JSObject jSObject2 = new JSObject();
            ContentResolver contentResolver = getContext().getContentResolver();
            String str = "shared-file";
            long j = -1;
            try (Cursor query = contentResolver.query(uri, null, null, null, null)) {
                if (query != null && query.moveToFirst()) {
                    int nameCol = query.getColumnIndex("_display_name");
                    int sizeCol = query.getColumnIndex("_size");
                    if (nameCol >= 0 && query.getString(nameCol) != null) str = query.getString(nameCol);
                    if (sizeCol >= 0 && !query.isNull(sizeCol)) j = query.getLong(sizeCol);
                }
            } catch (Exception ignored) {
            }
            String type = contentResolver.getType(uri);
            if (type == null) {
                type = intent.getType();
            }
            jSObject2.put("name", str);
            if (type == null) {
                type = "";
            }
            jSObject2.put("mime", type);
            jSObject2.put("size", j);
            if (j > MAX_SHARE_BYTES) {
                jSObject2.put("error", "too-large");
            } else {
                try (InputStream in = contentResolver.openInputStream(uri)) {
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] buf = new byte[65536];
                    long total = 0;
                    int read;
                    while (in != null && (read = in.read(buf)) > 0) {
                        total += read;
                        if (total > MAX_SHARE_BYTES) {
                            jSObject2.put("error", "too-large");
                            break;
                        }
                        out.write(buf, 0, read);
                    }
                    if (!jSObject2.has("error")) {
                        jSObject2.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                    }
                } catch (Exception unused2) {
                    jSObject2.put("error", "unreadable");
                }
            }
            jSObject.put("file", (Object) jSObject2);
        }
        return jSObject;
    }

    @PluginMethod
    public void listenStart(PluginCall pluginCall) {
        JSArray array = pluginCall.getArray("segments", new JSArray());
        JSArray array2 = pluginCall.getArray("models", new JSArray());
        ArrayList arrayList = new ArrayList();
        ArrayList arrayList2 = new ArrayList();
        for (int i = 0; i < array.length(); i++) {
            try {
                arrayList.add(array.getString(i));
            } catch (Exception unused) {
                pluginCall.reject("Bad text");
                return;
            }
        }
        for (int i2 = 0; i2 < array2.length(); i2++) {
            arrayList2.add(array2.optString(i2));
        }
        if (arrayList.isEmpty()) {
            pluginCall.reject("Nothing to read");
            return;
        }
        ListenService.Config config = new ListenService.Config();
        config.title = pluginCall.getString("title", "Study Hub");
        config.chapterId = pluginCall.getString("chapterId", "");
        config.segments = arrayList;
        config.index = Math.max(0, Math.min(arrayList.size() - 1, pluginCall.getInt("index", 0).intValue()));
        config.mode = pluginCall.getString("mode", "phone");
        config.key = pluginCall.getString("key", "");
        config.models = arrayList2;
        config.voice = pluginCall.getString("voice", "Kore");
        config.phoneVoice = pluginCall.getString("phoneVoice", "");
        Double d = pluginCall.getDouble("speed", Double.valueOf(1.0d));
        config.speed = d == null ? 1.0f : d.floatValue();
        ListenService.start(getContext(), config);
        pluginCall.resolve();
    }

    @PluginMethod
    public void listenPause(PluginCall pluginCall) {
        ListenService.command(getContext(), "sh.listen.PAUSE", -1);
        pluginCall.resolve();
    }

    @PluginMethod
    public void listenResume(PluginCall pluginCall) {
        ListenService.command(getContext(), "sh.listen.PLAY", -1);
        pluginCall.resolve();
    }

    @PluginMethod
    public void listenJump(PluginCall pluginCall) {
        ListenService.command(getContext(), "sh.listen.JUMP", pluginCall.getInt("index", 0).intValue());
        pluginCall.resolve();
    }

    @PluginMethod
    public void listenStop(PluginCall pluginCall) {
        ListenService.command(getContext(), "sh.listen.STOP", -1);
        pluginCall.resolve();
    }

    @PluginMethod
    public void listenSpeed(PluginCall pluginCall) {
        Double d = pluginCall.getDouble("speed", Double.valueOf(1.0d));
        ListenService.setSpeed(d == null ? 1.0f : d.floatValue());
        pluginCall.resolve();
    }

    @PluginMethod
    public void listenVoices(final PluginCall pluginCall) {
        final TextToSpeech[] textToSpeechArr = new TextToSpeech[1];
        getActivity().runOnUiThread(new Runnable() {
            @Override // java.lang.Runnable
            public final void run() {
                StudyNativePlugin.this.listenVoicesStep3(textToSpeechArr, pluginCall);
            }
        });
    }
    public void listenVoicesStep3(final TextToSpeech[] textToSpeechArr, final PluginCall pluginCall) {
        textToSpeechArr[0] = new TextToSpeech(getContext(), new TextToSpeech.OnInitListener() {
            @Override
            public final void onInit(int i) {
                StudyNativePlugin.listenVoicesStep2(textToSpeechArr, pluginCall, i);
            }
        });
    }

    static void listenVoicesStep2(TextToSpeech[] holder, PluginCall call, int status) {
        TextToSpeech tts = holder[0];
        JSObject out = new JSObject();
        JSArray list = new JSArray();
        try {
            if (status == TextToSpeech.SUCCESS && tts != null) {
                String engine = tts.getDefaultEngine();
                out.put("engine", engine == null ? "" : engine);
                String label = engine;
                for (TextToSpeech.EngineInfo e : tts.getEngines()) if (e.name.equals(engine)) label = e.label;
                out.put("engineLabel", label == null ? "" : label);
                Voice def = null;
                try {
                    def = tts.getDefaultVoice();
                } catch (Exception ignored) {
                }
                out.put("defaultVoice", def == null ? "" : def.getName());
                Set<Voice> voices = null;
                try {
                    voices = tts.getVoices();
                } catch (Exception ignored) {
                }
                if (voices != null) {
                    for (Voice v : voices) {
                        JSObject o = new JSObject();
                        o.put("name", v.getName());
                        o.put("locale", v.getLocale() == null ? "" : v.getLocale().toLanguageTag());
                        o.put("quality", v.getQuality());
                        o.put("network", v.isNetworkConnectionRequired());
                        o.put("installed", v.getFeatures() == null || !v.getFeatures().contains("notInstalled"));
                        list.put(o);
                    }
                }
            }
            out.put("voices", (Object) list);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Couldn't list the phone's voices", e);
        } finally {
            if (tts != null) tts.shutdown();
        }
    }

    @PluginMethod
    public void listenState(PluginCall pluginCall) {
        pluginCall.resolve(ListenService.snapshot());
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, 0);
    }
}
