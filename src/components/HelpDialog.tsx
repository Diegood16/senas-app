import React, { useEffect, useRef } from 'react';
import { Camera, Cpu, ShieldCheck, X } from 'lucide-react';

interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

export const HelpDialog: React.FC<HelpDialogProps> = ({ open, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="help-title"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={event => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="bg-surface text-text border border-border rounded-panel p-0 max-w-2xl w-[calc(100%-2rem)] backdrop:bg-camera/80 shadow-2xl"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <h2 id="help-title" className="font-display text-xl font-bold text-text">
          Privacidad, ayuda y límites
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ventana de privacidad y límites"
          className="w-11 h-11 rounded-full bg-elevated border border-border-strong text-text hover:border-accent-text inline-flex items-center justify-center transition-colors duration-200"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-6 space-y-6 text-body text-text-soft leading-relaxed max-h-[75vh] overflow-y-auto">
        <section className="space-y-2">
          <h3 className="font-display text-lg font-bold text-text flex items-center gap-2">
            <Camera className="w-5 h-5 text-accent-text" aria-hidden="true" />
            <span>Cómo usar la cámara</span>
          </h3>
          <p>
            En Academia o Transcriptor pulsa <strong>Activar cámara</strong>. Después muestra la
            palma abierta y quieta para calibrar proporciones de tu mano. La letra objetivo no se
            usa como etiqueta del clasificador.
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>El permiso de cámara se solicita únicamente cuando pulsas el botón.</li>
            <li>El video, los 21 puntos y las mediciones se procesan dentro de tu navegador.</li>
            <li>
              Al cambiar de sección o pulsar <strong>Detener</strong>, el stream de video se apaga y
              el bucle de detección se detiene por completo.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="font-display text-lg font-bold text-text flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-success" aria-hidden="true" />
            <span>Privacidad y límites honestos</span>
          </h3>
          <p>
            No se envían video, fotogramas, mediciones ni texto a servidores externos. La lectura
            por voz utiliza la síntesis local de tu navegador. No se promete un porcentaje de
            precisión medido con personas reales: el reconocimiento depende de reglas geométricas
            que pueden fallar por oclusión, iluminación, perspectiva extrema o diferencias de
            movilidad.
          </p>
          <p>
            El diccionario incluye las 26 letras del alfabeto manual ASL (Dominio Público); 21 están
            habilitadas para reconocimiento con cámara y 5 (J, K, Q, X y Z) son solo consulta
            visual. No representa LSCh ni una lengua de señas completa.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="font-display text-lg font-bold text-text flex items-center gap-2">
            <Cpu className="w-5 h-5 text-accent-text" aria-hidden="true" />
            <span>Procesamiento 100 % local</span>
          </h3>
          <p>
            La cámara requiere un contexto seguro (<strong>HTTPS</strong> o{' '}
            <strong>localhost</strong>). Los binarios WebAssembly de MediaPipe y el modelo{' '}
            <code>hand_landmarker</code> están alojados en esta misma aplicación y se cargan bajo
            demanda al activar la cámara.
          </p>
        </section>
      </div>
    </dialog>
  );
};
