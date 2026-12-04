package io.github.marck497.menusemanal;

import android.os.Bundle;
import android.os.Environment;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    private static final long MAX_AGE_MS = 24L * 60 * 60 * 1000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        deleteOld(getExternalFilesDir(Environment.DIRECTORY_PICTURES), null);
        deleteOld(getCacheDir(), ".json");
    }

    /**
     * Borra al día siguiente los ficheros temporales que contienen datos
     * personales: las fotos de tickets que hace la cámara del sistema
     * (Pictures/ de la carpeta privada) y las copias o listas que se han
     * enviado con "Compartir" (caché, *.json). La app ya no los necesita.
     */
    private void deleteOld(File dir, String suffix) {
        if (dir == null) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        long now = System.currentTimeMillis();
        for (File f : files) {
            if (f.isFile() && (suffix == null || f.getName().endsWith(suffix)) && now - f.lastModified() > MAX_AGE_MS) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }
}
