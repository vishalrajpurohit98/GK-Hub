package com.vishalrajpurohit.gkhub;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import com.getcapacitor.JSObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;
public class ListenService extends Service implements AudioManager.OnAudioFocusChangeListener {
    static final int AHEAD = 2;
    static final String A_JUMP = "sh.listen.JUMP";
    static final String A_NEXT = "sh.listen.NEXT";
    static final String A_PAUSE = "sh.listen.PAUSE";
    static final String A_PLAY = "sh.listen.PLAY";
    static final String A_PREV = "sh.listen.PREV";
    static final String A_START = "sh.listen.START";
    static final String A_STOP = "sh.listen.STOP";
    static final String A_TOGGLE = "sh.listen.TOGGLE";
    static final String CHANNEL = "listen";
    static final String GEM = "https://generativelanguage.googleapis.com/v1beta/models/";
    static final int NOTIF_ID = 4711;
    static volatile Emitter emitter = null;
    static volatile Config pending = null;
    static volatile ListenService self = null;
    static volatile float speed = 1.0f;
    private AudioManager am;
    private String appliedFor;
    private Config cfg;
    private boolean direct;
    private boolean fallbackTold;
    private boolean focusPaused;
    private AudioFocusRequest focusReq;
    private int generation;
    private final Set<Integer> inFlight;
    private int index;
    private MediaPlayer mp;
    private boolean naturalOff;
    private final BroadcastReceiver noisy;
    private boolean playing;
    private MediaSession session;
    private TextToSpeech tts;
    private final Set<String> ttsFailed;
    private final CountDownLatch ttsInit;
    private volatile boolean ttsReady;
    private String ttsVoiceName;
    private final Map<String, CountDownLatch> ttsWait;
    private PowerManager.WakeLock wake;
    private boolean wantPlay;
    private String state = "stopped";
    private String source = "phone";
    private int loadedIndex = -1;
    private final Handler main = new Handler(Looper.getMainLooper());
    private ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Map<Integer, File> ready = new ConcurrentHashMap();

    interface Emitter {
        void emit(JSObject jSObject);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    public ListenService() {
        this.inFlight = ConcurrentHashMap.newKeySet();
        this.ttsInit = new CountDownLatch(1);
        this.ttsWait = new ConcurrentHashMap();
        this.ttsFailed = ConcurrentHashMap.newKeySet();
        this.ttsVoiceName = "";
        this.appliedFor = null;
        this.noisy = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if ("android.media.AUDIO_BECOMING_NOISY".equals(intent.getAction()) && ListenService.this.playing) {
                    ListenService.this.pause();
                }
            }
        };
    }

    static class Config {
        String chapterId;
        int index;
        String key;
        String mode;
        List<String> models;
        List<String> segments;
        String title;
        String voice;
        String phoneVoice = "";
        float speed = 1.0f;

        Config() {
        }
    }

    static void start(Context context, Config config) {
        pending = config;
        speed = config.speed;
        Intent action = new Intent(context, (Class<?>) ListenService.class).setAction(A_START);
        if (Build.VERSION.SDK_INT >= 26) {
            context.startForegroundService(action);
        } else {
            context.startService(action);
        }
    }

    static void command(Context context, final String str, final int i) {
        final ListenService listenService = self;
        if (listenService == null) {
            if (A_STOP.equals(str)) {
                emit("stopped", -1, null);
                return;
            }
            return;
        }
        listenService.main.post(new Runnable() {
            @Override // java.lang.Runnable
            public final void run() {
                listenService.handle(str, i);
            }
        });
    }

    static void setSpeed(float f) {
        speed = Math.max(0.5f, Math.min(2.0f, f));
        final ListenService listenService = self;
        if (listenService != null) {
            Handler handler = listenService.main;
            Objects.requireNonNull(listenService);
            handler.post(new Runnable() {
                @Override // java.lang.Runnable
                public final void run() {
                    listenService.speedChanged();
                }
            });
        }
    }

    static JSObject snapshot() {
        ListenService listenService = self;
        JSObject jSObject = new JSObject();
        if (listenService == null || listenService.cfg == null) {
            jSObject.put("state", "stopped");
            return jSObject;
        }
        jSObject.put("state", listenService.state);
        jSObject.put("index", listenService.index);
        jSObject.put("total", listenService.cfg.segments.size());
        jSObject.put("source", listenService.source);
        jSObject.put("chapterId", listenService.cfg.chapterId);
        return jSObject;
    }

    private static void emit(String str, int i, String str2) {
        Config config;
        Emitter emitter2 = emitter;
        ListenService listenService = self;
        if (emitter2 == null) {
            return;
        }
        JSObject jSObject = new JSObject();
        jSObject.put("state", str);
        if (i >= 0) {
            jSObject.put("index", i);
        }
        if (listenService != null && (config = listenService.cfg) != null) {
            jSObject.put("total", config.segments.size());
            jSObject.put("source", listenService.source);
            jSObject.put("chapterId", listenService.cfg.chapterId);
        }
        if (str2 != null) {
            jSObject.put("message", str2);
        }
        try {
            emitter2.emit(jSObject);
        } catch (Exception unused) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        self = this;
        this.am = (AudioManager) getSystemService("audio");
        PowerManager.WakeLock newWakeLock = ((PowerManager) getSystemService("power")).newWakeLock(1, "GKHub:listen");
        this.wake = newWakeLock;
        newWakeLock.setReferenceCounted(false);
        MediaSession mediaSession = new MediaSession(this, "GKHubListen");
        this.session = mediaSession;
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                ListenService.this.handle(ListenService.A_PLAY, -1);
            }

            @Override
            public void onPause() {
                ListenService.this.handle(ListenService.A_PAUSE, -1);
            }

            @Override
            public void onSkipToNext() {
                ListenService.this.handle(ListenService.A_NEXT, -1);
            }

            @Override
            public void onSkipToPrevious() {
                ListenService.this.handle(ListenService.A_PREV, -1);
            }

            @Override
            public void onStop() {
                ListenService.this.handle(ListenService.A_STOP, -1);
            }
        });
        this.session.setActive(true);
        createChannel();
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(this.noisy, new IntentFilter("android.media.AUDIO_BECOMING_NOISY"), 4);
        } else {
            registerReceiver(this.noisy, new IntentFilter("android.media.AUDIO_BECOMING_NOISY"));
        }
    }

    @Override
    public int onStartCommand(Intent intent, int i, int i2) {
        String action = intent == null ? null : intent.getAction();
        if (A_START.equals(action)) {
            goForeground(buildNotification());
            Config config = pending;
            pending = null;
            if (config == null) {
                stopAll(false);
                return 2;
            }
            begin(config);
        } else if (action != null) {
            if (this.cfg == null) {
                stopSelf();
                return 2;
            }
            handle(action, -1);
        }
        return 2;
    }

    @Override
    public void onTaskRemoved(Intent intent) {
        if (this.playing) {
            return;
        }
        stopAll(true);
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        try {
            unregisterReceiver(this.noisy);
        } catch (Exception unused) {
        }
        try {
            this.session.release();
        } catch (Exception unused2) {
        }
        TextToSpeech textToSpeech = this.tts;
        if (textToSpeech != null) {
            try {
                textToSpeech.shutdown();
            } catch (Exception unused3) {
            }
        }
        this.worker.shutdownNow();
        if (this.wake.isHeld()) {
            this.wake.release();
        }
        abandonFocus();
        if (self == this) {
            self = null;
        }
        super.onDestroy();
    }

    private void begin(Config config) {
        this.generation++;
        this.worker.shutdownNow();
        this.worker = Executors.newSingleThreadExecutor();
        this.ready.clear();
        this.inFlight.clear();
        releasePlayer();
        this.cfg = config;
        this.index = config.index;
        boolean z = !"natural".equals(config.mode) || config.key == null || config.key.isEmpty();
        this.naturalOff = z;
        this.fallbackTold = false;
        this.source = z ? "phone" : "natural";
        this.wantPlay = true;
        this.state = "preparing";
        goForeground(buildNotification());
        this.wake.acquire(1800000L);
        requestFocus();
        ensureTts();
        emit("preparing", this.index, null);
        boolean z2 = this.naturalOff;
        this.direct = z2;
        if (z2) {
            final int i = this.generation;
            this.worker.submit(new Runnable() {
                @Override // java.lang.Runnable
                public final void run() {
                    ListenService.this.beginStep2(i);
                }
            });
        } else {
            prepare(this.index);
            for (int i2 = 1; i2 <= 2; i2++) {
                prepare(this.index + i2);
            }
        }
    }
    public void beginStep2(final int i) {
        try {
            this.ttsInit.await(10L, TimeUnit.SECONDS);
        } catch (InterruptedException unused) {
        }
        if (this.ttsReady) {
            Config config = this.cfg;
            applyVoice(config == null ? "" : config.phoneVoice);
        }
        this.main.post(new Runnable() {
            @Override // java.lang.Runnable
            public final void run() {
                ListenService.this.beginStep1(i);
            }
        });
    }
    public void beginStep1(int i) {
        if (i != this.generation || this.cfg == null) {
            return;
        }
        if (!this.ttsReady) {
            emit("error", -1, "This phone has no text-to-speech voice. Install or turn on \"Speech Services by Google\" in Settings.");
            stopAll(true);
        } else {
            speakFrom(this.index);
        }
    }

    private void speakFrom(int i) {
        Config config = this.cfg;
        if (config == null || this.tts == null) {
            return;
        }
        int size = config.segments.size();
        if (i >= size) {
            finish();
            return;
        }
        this.index = Math.max(0, i);
        try {
            this.tts.stop();
            this.tts.setSpeechRate(speed);
            this.tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(1).setContentType(1).build());
            int i2 = this.index;
            while (true) {
                if (i2 >= size) {
                    break;
                }
                Bundle bundle = new Bundle();
                String str = "s" + this.generation + "_" + i2;
                bundle.putString("utteranceId", str);
                if (this.tts.speak(this.cfg.segments.get(i2), i2 == this.index ? 0 : 1, bundle, str) != 0) {
                    int i3 = this.index;
                    if (i2 == i3) {
                        emit("error", i3, "The phone's voice couldn't start. Check Settings → Text-to-speech output.");
                        stopAll(true);
                        return;
                    }
                } else {
                    i2++;
                }
            }
            this.wantPlay = true;
            this.playing = true;
            this.state = "preparing";
            refresh();
        } catch (Exception e) {
            emit("error", this.index, "The phone's voice couldn't start: " + e.getMessage());
            stopAll(true);
        }
    }
    public void onSpoken(String str, final boolean z, final boolean z2) {
        try {
            String[] split = str.substring(1).split("_");
            final int parseInt = Integer.parseInt(split[0]);
            final int parseInt2 = Integer.parseInt(split[1]);
            this.main.post(new Runnable() {
                @Override // java.lang.Runnable
                public final void run() {
                    ListenService.this.onSpokenStep3(parseInt, z, parseInt2, z2);
                }
            });
        } catch (Exception unused) {
        }
    }
    public void onSpokenStep3(int i, boolean z, int i2, boolean z2) {
        Config config;
        if (i == this.generation && (config = this.cfg) != null && this.direct) {
            if (z) {
                this.index = i2;
                this.playing = true;
                this.state = "playing";
                emit("playing", i2, null);
                refresh();
                return;
            }
            if (z2) {
                if (this.wantPlay) {
                    speakFrom(i2 + 1);
                }
            } else {
                if (i2 < config.segments.size() - 1 || !this.wantPlay) {
                    return;
                }
                finish();
            }
        }
    }
    public void handle(String str, int i) {
        if (this.cfg == null) return;
        switch (str) {
            case "sh.listen.TOGGLE":
                if (this.playing || (this.wantPlay && "preparing".equals(this.state))) {
                    pause();
                } else {
                    resume();
                }
                break;
            case "sh.listen.JUMP":
                jump(i);
                break;
            case "sh.listen.NEXT":
                jump(this.index + 1);
                break;
            case "sh.listen.PLAY":
                resume();
                break;
            case "sh.listen.PREV":
                jump(this.index - 1);
                break;
            case "sh.listen.STOP":
                stopAll(true);
                break;
            case "sh.listen.PAUSE":
                pause();
                break;
        }
    }

    private void resume() {
        this.wantPlay = true;
        requestFocus();
        this.wake.acquire(1800000L);
        if (this.direct) {
            speakFrom(this.index);
            return;
        }
        MediaPlayer mediaPlayer = this.mp;
        if (mediaPlayer != null && this.loadedIndex == this.index) {
            try {
                mediaPlayer.start();
                applySpeed();
                this.playing = true;
                this.state = "playing";
                emit("playing", this.index, null);
                refresh();
                return;
            } catch (Exception unused) {
            }
        }
        this.state = "preparing";
        emit("preparing", this.index, null);
        refresh();
        prepare(this.index);
    }
    public void pause() {
        TextToSpeech textToSpeech;
        this.wantPlay = false;
        if (this.direct && (textToSpeech = this.tts) != null) {
            try {
                textToSpeech.stop();
            } catch (Exception unused) {
            }
        }
        MediaPlayer mediaPlayer = this.mp;
        if (mediaPlayer != null && this.playing) {
            try {
                mediaPlayer.pause();
            } catch (Exception unused2) {
            }
        }
        this.playing = false;
        this.state = "paused";
        emit("paused", this.index, null);
        refresh();
        if (this.wake.isHeld()) {
            this.wake.release();
        }
    }

    private void jump(int i) {
        Config config = this.cfg;
        if (config == null) {
            return;
        }
        if (i >= config.segments.size()) {
            finish();
            return;
        }
        if (this.direct) {
            speakFrom(Math.max(0, i));
            return;
        }
        this.index = Math.max(0, i);
        releasePlayer();
        this.wantPlay = true;
        this.playing = false;
        this.state = "preparing";
        emit("preparing", this.index, null);
        refresh();
        prepare(this.index);
        for (int i2 = 1; i2 <= 2; i2++) {
            prepare(this.index + i2);
        }
    }

    private void finish() {
        emit("ended", this.index, null);
        stopAll(false);
    }

    private void stopAll(boolean z) {
        this.generation++;
        TextToSpeech textToSpeech = this.tts;
        if (textToSpeech != null) {
            try {
                textToSpeech.stop();
            } catch (Exception unused) {
            }
        }
        releasePlayer();
        this.playing = false;
        this.wantPlay = false;
        this.state = "stopped";
        if (z) {
            emit("stopped", -1, null);
        }
        this.cfg = null;
        abandonFocus();
        if (this.wake.isHeld()) {
            this.wake.release();
        }
        if (Build.VERSION.SDK_INT >= 24) {
            stopForeground(1);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private void prepare(final int i) {
        Config config = this.cfg;
        if (config == null || i < 0 || i >= config.segments.size()) {
            return;
        }
        if (this.ready.containsKey(Integer.valueOf(i))) {
            if (i == this.index && this.wantPlay && !this.playing) {
                play(i);
                return;
            }
            return;
        }
        if (this.inFlight.add(Integer.valueOf(i))) {
            final int i2 = this.generation;
            final String str = this.cfg.segments.get(i);
            this.worker.submit(new Runnable() {
                @Override // java.lang.Runnable
                public final void run() {
                    ListenService.this.prepareStep5(str, i, i2);
                }
            });
        }
    }
    private void prepareStep5(String text, final int i, final int gen) {
        File file = null;
        String msg = null;
        String src = "phone";
        try {
            if (!this.naturalOff) {
                try {
                    file = natural(text);
                    src = "natural";
                } catch (QuotaException q) {
                    this.naturalOff = true;
                    msg = q.getMessage();
                } catch (Exception e) {
                    if (!this.fallbackTold) {
                        msg = "Natural voice didn't answer for one part, so the phone's voice read it.";
                    }
                }
            }
            if (file == null) file = device(text);
        } catch (Exception e) {
            if (msg == null) msg = "Couldn't prepare this part: " + e.getMessage();
        }
        final File f = file;
        final String m = msg;
        final String s = src;
        this.main.post(() -> prepareStep4(i, gen, m, f, s));
    }

    public void prepareStep4(int i, int i2, String str, File file, String str2) {
        this.inFlight.remove(Integer.valueOf(i));
        if (i2 != this.generation || this.cfg == null) {
            return;
        }
        if (str != null && !this.fallbackTold) {
            this.fallbackTold = true;
            emit(this.state, this.index, str);
        }
        if (file == null) {
            int i3 = this.index;
            if (i == i3 && this.wantPlay) {
                jump(i3 + 1);
                return;
            }
            return;
        }
        this.ready.put(Integer.valueOf(i), file);
        int i4 = this.index;
        if (i == i4) {
            this.source = str2;
        }
        if (i == i4 && this.wantPlay && !this.playing) {
            play(i);
        }
    }

    private void play(final int i) {
        final File file = this.ready.get(Integer.valueOf(i));
        if (file == null || this.cfg == null) {
            return;
        }
        releasePlayer();
        try {
            MediaPlayer mediaPlayer = new MediaPlayer();
            this.mp = mediaPlayer;
            mediaPlayer.setAudioAttributes(new AudioAttributes.Builder().setUsage(1).setContentType(1).build());
            this.mp.setWakeMode(this, 1);
            this.mp.setDataSource(file.getPath());
            this.mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override
                public final void onCompletion(MediaPlayer mediaPlayer2) {
                    ListenService.this.playStep6(mediaPlayer2);
                }
            });
            this.mp.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                @Override
                public final boolean onError(MediaPlayer mediaPlayer2, int i2, int i3) {
                    boolean playStep8;
                    playStep8 = ListenService.this.playStep8(i, file, mediaPlayer2, i2, i3);
                    return playStep8;
                }
            });
            this.mp.prepare();
            this.loadedIndex = i;
            this.mp.start();
            applySpeed();
            this.playing = true;
            this.state = "playing";
            emit("playing", i, null);
            refresh();
            for (int i2 = 1; i2 <= 2; i2++) {
                prepare(i + i2);
            }
            Iterator it = new ArrayList(this.ready.keySet()).iterator();
            while (it.hasNext()) {
                Integer num = (Integer) it.next();
                if (num.intValue() < i - 1) {
                    this.ready.remove(num);
                }
            }
        } catch (Exception unused) {
            this.ready.remove(Integer.valueOf(i));
            jump(i + 1);
        }
    }
    public void playStep6(MediaPlayer mediaPlayer) {
        onDone();
    }
    public boolean playStep8(int i, File file, MediaPlayer mediaPlayer, int i2, int i3) {
        this.ready.remove(Integer.valueOf(i));
        file.delete();
        this.main.post(new Runnable() {
            @Override // java.lang.Runnable
            public final void run() {
                ListenService.this.playStep7();
            }
        });
        return true;
    }
    public void playStep7() {
        jump(this.index + 1);
    }

    private void onDone() {
        this.playing = false;
        Config config = this.cfg;
        if (config == null) {
            return;
        }
        int i = this.index + 1;
        if (i >= config.segments.size()) {
            finish();
            return;
        }
        this.index = i;
        this.loadedIndex = -1;
        if (this.ready.containsKey(Integer.valueOf(i))) {
            play(i);
            return;
        }
        this.state = "preparing";
        emit("preparing", i, null);
        refresh();
        prepare(i);
    }
    public void speedChanged() {
        if (this.direct) {
            if (this.playing) {
                speakFrom(this.index);
                return;
            }
            return;
        }
        applySpeed();
    }

    private void applySpeed() {
        PlaybackParams playbackParams;
        if (this.mp == null || Build.VERSION.SDK_INT < 23) {
            return;
        }
        try {
            if (this.playing || this.mp.isPlaying()) {
                playbackParams = this.mp.getPlaybackParams();
                playbackParams.setSpeed(speed);
                this.mp.setPlaybackParams(playbackParams);
            }
        } catch (Exception unused) {
        }
    }

    private void releasePlayer() {
        MediaPlayer mediaPlayer = this.mp;
        if (mediaPlayer != null) {
            try {
                mediaPlayer.reset();
                this.mp.release();
            } catch (Exception unused) {
            }
            this.mp = null;
        }
        this.loadedIndex = -1;
        this.playing = false;
    }

    static class QuotaException extends Exception {
        QuotaException(String str) {
            super(str);
        }
    }

    private File cacheFile(String str, String str2) throws Exception {
        File file = new File(getCacheDir(), CHANNEL);
        if (!file.exists()) {
            file.mkdirs();
        }
        byte[] digest = MessageDigest.getInstance("SHA-1").digest((str + "|" + str2).getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : digest) {
            sb.append(String.format(Locale.US, "%02x", Byte.valueOf(b)));
        }
        return new File(file, ((Object) sb) + ".wav");
    }

    /** Gemini speech for one part, cached as a .wav so replays need no network. */
    private File natural(String text) throws Exception {
        File out = cacheFile("n|" + this.cfg.voice, text);
        if (out.exists() && out.length() > 100) return out;
        SharedPreferences prefs = StudyNativePlugin.prefs(this);
        String good = prefs.getString("tts_model", "");
        List<String> models = new ArrayList<>();
        if (!good.isEmpty()) models.add(good);
        for (String m : this.cfg.models) if (!models.contains(m)) models.add(m);
        Exception last = null;
        boolean anyFound = false;
        for (String model : models) {
            int[] formats = good.equals(model)
                    ? new int[]{prefs.getInt("tts_fmt", 0), 1 - prefs.getInt("tts_fmt", 0)}
                    : (version(model) >= 3 ? new int[]{1, 0} : new int[]{0, 1});
            boolean nextModel = false;
            for (int fmt : formats) {
                for (int attempt = 0; attempt < 2; attempt++) {
                    HttpURLConnection c = (HttpURLConnection) new URL(GEM + model + ":generateContent").openConnection();
                    c.setRequestMethod("POST");
                    c.setConnectTimeout(20000);
                    c.setReadTimeout(120000);
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json");
                    c.setRequestProperty("x-goog-api-key", this.cfg.key);
                    try (OutputStream os = c.getOutputStream()) {
                        os.write(body(text, fmt).toString().getBytes(StandardCharsets.UTF_8));
                    }
                    int code = c.getResponseCode();
                    if (code == 200) {
                        byte[] audio = parseAudio(readAll(c.getInputStream()));
                        try (FileOutputStream fo = new FileOutputStream(out)) {
                            fo.write(audio);
                        }
                        prefs.edit().putString("tts_model", model).putInt("tts_fmt", fmt).apply();
                        trimCache();
                        return out;
                    }
                    String err = "";
                    try {
                        err = new String(readAll(c.getErrorStream()), StandardCharsets.UTF_8);
                    } catch (Exception ignored) {
                    }
                    c.disconnect();
                    if (code == 429)
                        throw new QuotaException("Your Gemini voice limit for now is used up, so the phone's voice will read the rest. Audio already made is saved for replays.");
                    if (code == 401 || (code == 403 && err.toLowerCase(Locale.US).contains("api key"))
                            || (code == 400 && err.contains("API_KEY_INVALID")))
                        throw new QuotaException("Your Gemini key wasn't accepted, so the phone's voice is reading. Check the key in the AI tutor settings.");
                    if (code == 403)
                        throw new QuotaException("Gemini voices aren't enabled for your key, so the phone's voice is reading.");
                    if (code == 404) {
                        nextModel = true;
                        break;
                    }
                    anyFound = true;
                    if (code >= 500 && attempt == 0) {
                        Thread.sleep(1500L);
                        continue;
                    }
                    last = new Exception("HTTP " + code + " " + err);
                    break;
                }
                if (nextModel) break;
            }
        }
        if (!anyFound)
            throw new QuotaException("Natural voices aren't available for your Gemini key yet, so the phone's voice is reading.");
        throw last != null ? last : new Exception("No Gemini speech model answered");
    }

    private static int version(String str) {
        Matcher matcher = Pattern.compile("gemini-(\\d+)").matcher(str);
        if (matcher.find()) {
            return Integer.parseInt(matcher.group(1));
        }
        return 0;
    }

    private JSONObject body(String str, int i) throws Exception {
        JSONObject put;
        JSONObject put2 = new JSONObject().put("parts", new JSONArray().put(new JSONObject().put("text", str)));
        if (i == 1) {
            put2.put("role", "user");
        }
        if (i == 1) {
            put = new JSONObject().put("voice", this.cfg.voice);
        } else {
            put = new JSONObject().put("prebuiltVoiceConfig", new JSONObject().put("voiceName", this.cfg.voice));
        }
        return new JSONObject().put("contents", new JSONArray().put(put2)).put("generationConfig", new JSONObject().put("responseModalities", new JSONArray().put("AUDIO")).put("speechConfig", new JSONObject().put("voiceConfig", put)));
    }

    static byte[] parseAudio(byte[] bArr) throws Exception {
        JSONArray jSONArray = new JSONObject(new String(bArr, StandardCharsets.UTF_8)).getJSONArray("candidates").getJSONObject(0).getJSONObject("content").getJSONArray("parts");
        for (int i = 0; i < jSONArray.length(); i++) {
            JSONObject jSONObject = jSONArray.getJSONObject(i);
            JSONObject optJSONObject = jSONObject.optJSONObject("inlineData");
            if (optJSONObject == null) {
                optJSONObject = jSONObject.optJSONObject("inline_data");
            }
            if (optJSONObject != null) {
                String lowerCase = optJSONObject.optString("mimeType", optJSONObject.optString("mime_type", "")).toLowerCase(Locale.US);
                byte[] decode = Base64.decode(optJSONObject.getString("data"), 0);
                if ((decode.length > 12 && decode[0] == 82 && decode[1] == 73 && decode[2] == 70 && decode[3] == 70) || lowerCase.contains("wav")) {
                    return decode;
                }
                Matcher matcher = Pattern.compile("rate=(\\d+)").matcher(lowerCase);
                return wav(decode, matcher.find() ? Integer.parseInt(matcher.group(1)) : 24000);
            }
        }
        throw new Exception("No audio in the reply");
    }

    static byte[] wav(byte[] bArr, int i) {
        int length = bArr.length;
        byte[] bArr2 = new byte[44];
        put(bArr2, 0, "RIFF");
        le32(bArr2, 4, length + 36);
        put(bArr2, 8, "WAVE");
        put(bArr2, 12, "fmt ");
        le32(bArr2, 16, 16);
        le16(bArr2, 20, 1);
        le16(bArr2, 22, 1);
        le32(bArr2, 24, i);
        le32(bArr2, 28, (i * 16) / 8);
        le16(bArr2, 32, 2);
        le16(bArr2, 34, 16);
        put(bArr2, 36, "data");
        le32(bArr2, 40, length);
        byte[] copyOf = Arrays.copyOf(bArr2, length + 44);
        System.arraycopy(bArr, 0, copyOf, 44, length);
        return copyOf;
    }

    private static void put(byte[] bArr, int i, String str) {
        for (int i2 = 0; i2 < 4; i2++) {
            bArr[i + i2] = (byte) str.charAt(i2);
        }
    }

    private static void le32(byte[] bArr, int i, int i2) {
        bArr[i] = (byte) i2;
        bArr[i + 1] = (byte) (i2 >> 8);
        bArr[i + 2] = (byte) (i2 >> 16);
        bArr[i + 3] = (byte) (i2 >> 24);
    }

    private static void le16(byte[] bArr, int i, int i2) {
        bArr[i] = (byte) i2;
        bArr[i + 1] = (byte) (i2 >> 8);
    }

    private static byte[] readAll(InputStream inputStream) throws Exception {
        if (inputStream == null) return new byte[0];
        try (InputStream in = inputStream) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private void trimCache() {
        File[] listFiles = new File(getCacheDir(), CHANNEL).listFiles();
        if (listFiles == null) {
            return;
        }
        long j = 0;
        for (File file : listFiles) {
            j += file.length();
        }
        if (j < 314572800) {
            return;
        }
        Arrays.sort(listFiles, new Comparator() {
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                int compare;
                compare = Long.compare(((File) obj).lastModified(), ((File) obj2).lastModified());
                return compare;
            }
        });
        for (File file2 : listFiles) {
            if (j < 209715200) {
                return;
            }
            j -= file2.length();
            file2.delete();
        }
    }

    private void ensureTts() {
        if (this.tts != null) {
            return;
        }
        TextToSpeech textToSpeech = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() {
            @Override
            public final void onInit(int i) {
                ListenService.this.ensureTtsStep10(i);
            }
        });
        this.tts = textToSpeech;
        textToSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String str) {
                if (str == null || !str.startsWith("s")) {
                    return;
                }
                ListenService.this.onSpoken(str, true, false);
            }

            @Override
            public void onDone(String str) {
                if (str != null && str.startsWith("s")) {
                    ListenService.this.onSpoken(str, false, false);
                    return;
                }
                CountDownLatch countDownLatch = (CountDownLatch) ListenService.this.ttsWait.remove(str);
                if (countDownLatch != null) {
                    countDownLatch.countDown();
                }
            }

            @Override
            public void onError(String str) {
                if (str != null && str.startsWith("s")) {
                    ListenService.this.onSpoken(str, false, true);
                    return;
                }
                ListenService.this.ttsFailed.add(str);
                CountDownLatch countDownLatch = (CountDownLatch) ListenService.this.ttsWait.remove(str);
                if (countDownLatch != null) {
                    countDownLatch.countDown();
                }
            }
        });
    }
    public void ensureTtsStep10(int i) {
        this.ttsReady = i == 0;
        this.ttsInit.countDown();
    }

    private synchronized void applyVoice(String str) {
        Voice voice;
        Voice defaultVoice;
        if (str == null) {
            str = "";
        }
        if (str.equals(this.appliedFor)) {
            return;
        }
        this.appliedFor = str;
        try {
            voice = null;
            if (!str.isEmpty() && this.tts.getVoices() != null) {
                for (Voice v : this.tts.getVoices()) {
                    if (str.equals(v.getName())) {
                        voice = v;
                        break;
                    }
                }
            }
            if (voice == null && (defaultVoice = this.tts.getDefaultVoice()) != null && defaultVoice.getLocale() != null && "en".equals(defaultVoice.getLocale().getLanguage())) {
                voice = defaultVoice;
            }
            if (voice == null) {
                voice = bestEnglish();
            }
            if (voice != null) {
                this.tts.setVoice(voice);
            } else {
                this.tts.setLanguage(new Locale("en", "IN"));
            }
            Voice voice2 = this.tts.getVoice();
            StringBuilder sb = new StringBuilder();
            sb.append(this.tts.getDefaultEngine());
            sb.append("/");
            sb.append(voice2 == null ? "" : voice2.getName());
            this.ttsVoiceName = sb.toString();
        } catch (Exception unused) {
        }
    }

    private Voice bestEnglish() {
        try {
            int i = -1;
            Voice voice = null;
            for (Voice voice2 : this.tts.getVoices()) {
                Locale locale = voice2.getLocale();
                if (locale != null && "en".equals(locale.getLanguage()) && (voice2.getFeatures() == null || !voice2.getFeatures().contains("notInstalled"))) {
                    int quality = voice2.getQuality();
                    if (voice2.isNetworkConnectionRequired()) {
                        quality -= 50;
                    }
                    String country = locale.getCountry();
                    if ("IN".equals(country)) {
                        quality += 30;
                    } else if ("GB".equals(country)) {
                        quality += 20;
                    } else if ("US".equals(country)) {
                        quality += 15;
                    }
                    if (quality > i) {
                        voice = voice2;
                        i = quality;
                    }
                }
            }
            return voice;
        } catch (Exception unused) {
            return null;
        }
    }

    private File device(String str) throws Exception {
        this.ttsInit.await(10L, TimeUnit.SECONDS);
        if (!this.ttsReady) {
            throw new Exception("the phone has no text-to-speech voice");
        }
        Config config = this.cfg;
        applyVoice(config == null ? "" : config.phoneVoice);
        File cacheFile = cacheFile("d|" + this.ttsVoiceName, str);
        if (cacheFile.exists() && cacheFile.length() > 100) {
            return cacheFile;
        }
        String str2 = "u" + System.nanoTime();
        CountDownLatch countDownLatch = new CountDownLatch(1);
        this.ttsWait.put(str2, countDownLatch);
        Bundle bundle = new Bundle();
        bundle.putString("utteranceId", str2);
        if (this.tts.synthesizeToFile(str, bundle, cacheFile, str2) != 0) {
            this.ttsWait.remove(str2);
            throw new Exception("the phone's voice couldn't start");
        }
        if (countDownLatch.await(120L, TimeUnit.SECONDS) && !this.ttsFailed.remove(str2) && cacheFile.exists()) {
            return cacheFile;
        }
        cacheFile.delete();
        throw new Exception("the phone's voice stopped");
    }

    private void requestFocus() {
        if (this.am == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            if (this.focusReq == null) {
                this.focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder().setUsage(1).setContentType(1).build())
                        .setOnAudioFocusChangeListener(this, this.main).build();
            }
            this.am.requestAudioFocus(this.focusReq);
            return;
        }
        this.am.requestAudioFocus(this, 3, 1);
    }

    private void abandonFocus() {
        if (this.am == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            AudioFocusRequest audioFocusRequest = this.focusReq;
            if (audioFocusRequest != null) {
                this.am.abandonAudioFocusRequest(audioFocusRequest);
                return;
            }
            return;
        }
        this.am.abandonAudioFocus(this);
    }

    @Override
    public void onAudioFocusChange(int i) {
        if (i == -1) {
            if (this.playing) {
                pause();
            }
        } else {
            if (i == -2 || i == -3) {
                if (this.playing) {
                    this.focusPaused = true;
                    pause();
                    return;
                }
                return;
            }
            if (i == 1 && this.focusPaused) {
                this.focusPaused = false;
                resume();
            }
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26) {
            return;
        }
        NotificationChannel m = new NotificationChannel(CHANNEL, "Reading aloud", 2);
        m.setDescription("Controls while Study Hub reads a chapter aloud");
        m.setShowBadge(false);
        ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(m);
    }

    private PendingIntent action(String str, int i) {
        return PendingIntent.getService(this, i, new Intent(this, (Class<?>) ListenService.class).setAction(str), 201326592);
    }

    private Notification buildNotification() {
        String str;
        Config config = this.cfg;
        String str2 = config == null ? "Study Hub" : config.title;
        Config config2 = this.cfg;
        int size = config2 == null ? 0 : config2.segments.size();
        String str3 = "preparing".equals(this.state) ? "Getting the next part ready…" : "paused".equals(this.state) ? "Paused" : "Reading";
        StringBuilder sb = new StringBuilder();
        if (size > 0) {
            str = "Part " + (this.index + 1) + " of " + size + " · ";
        } else {
            str = "";
        }
        sb.append(str);
        sb.append(str3);
        sb.append("natural".equals(this.source) ? " · Natural voice" : " · Phone voice");
        String sb2 = sb.toString();
        StringBuilder sb3 = new StringBuilder("gkhub://chapter/");
        Config config3 = this.cfg;
        sb3.append(config3 != null ? Uri.encode(config3.chapterId) : "");
        Intent intent = new Intent("android.intent.action.VIEW", Uri.parse(sb3.toString()));
        intent.setClass(this, MainActivity.class);
        intent.addFlags(805306368);
        PendingIntent activity = PendingIntent.getActivity(this, 11, intent, 201326592);
        Notification.Builder m = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        boolean z = this.playing || "preparing".equals(this.state);
        m.setSmallIcon(R.drawable.ic_stat_study).setContentTitle(str2).setContentText(sb2).setContentIntent(activity).setOnlyAlertOnce(true).setShowWhen(false).setVisibility(1).setOngoing(z).setDeleteIntent(action(A_STOP, 5)).addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous, "Previous", action(A_PREV, 1)).build()).addAction(new Notification.Action.Builder(z ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, z ? "Pause" : "Play", action(A_TOGGLE, 2)).build()).addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next, "Next", action(A_NEXT, 3)).build()).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "Stop", action(A_STOP, 4)).build()).setStyle(new Notification.MediaStyle().setMediaSession(this.session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (Build.VERSION.SDK_INT >= 31) {
            m.setForegroundServiceBehavior(1);
        }
        return m.build();
    }

    private void goForeground(Notification notification) {
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, notification, 2);
        } else {
            startForeground(NOTIF_ID, notification);
        }
    }

    private void refresh() {
        Config config = this.cfg;
        if (config == null) {
            return;
        }
        try {
            int size = config.segments.size();
            this.session.setMetadata(new MediaMetadata.Builder().putString("android.media.metadata.TITLE", this.cfg.title).putString("android.media.metadata.ARTIST", "GK Hub").putString("android.media.metadata.ALBUM", "Part " + (this.index + 1) + " of " + size).build());
            int i = this.playing ? 3 : "preparing".equals(this.state) ? 6 : 2;
            long j = 0;
            try {
                MediaPlayer mediaPlayer = this.mp;
                if (mediaPlayer != null) {
                    j = mediaPlayer.getCurrentPosition();
                }
            } catch (Exception unused) {
            }
            this.session.setPlaybackState(new PlaybackState.Builder().setActions(567L).setState(i, j, this.playing ? speed : 0.0f).build());
            ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NOTIF_ID, buildNotification());
        } catch (Exception unused2) {
        }
    }
}
