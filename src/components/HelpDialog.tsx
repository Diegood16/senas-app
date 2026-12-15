import React, { useEffect, useRef } from 'react';
import { Camera, ShieldCheck, Info, X } from 'lucide-react';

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
      className="bg-slate-900 text-slate-100 border border-slate-700 rounded-3xl p-0 max-w-2xl w-[calc(100%-2rem)] backdrop:bg-black/75 shadow-2xl"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
        <h2 id="help-title" className="text-lg font-bold text-white">
          Ayuda, privacidad y límites
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ayuda"
          className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white transition"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-6 space-y-6 text-sm text-slate-300 leading-relaxed max-h-[75vh] overflow-y-auto">
        <section className="space-y-2">
          <h3 className="font-bold text-white flex items-center gap-2">
            <Camera className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>Cómo usar la cámara</span>
          </h3>
          <p>
            En Academia o Transcriptor pulsa <strong>Activar cámara</strong>. Después muestra la
            palma abierta y quieta para el escaneo general. La letra objetivo no se usa como
            etiqueta. Para revisar el seguimiento, activa <strong>Ver puntos</strong>; si cambian la
            luz, la distancia o la persona, pulsa <strong>Recalibrar</strong>.
          </p>
          <ul className="list-disc pl-5 space-y-1 text-slate-300">
            <li>El permiso se solicita solo cuando pulsas un botón.</li>
            <li>
              El video, los puntos y las mediciones se procesan íntegramente en tu dispositivo.
            </li>
            <li>
              Al cambiar de sección o pulsar <strong>Detener cámara</strong>, el stream se apaga y
              el bucle de reconocimiento se cancela.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Privacidad y límites honestos</span>
          </h3>
          <p>
            No se envían video, fotogramas, mediciones, texto ni muestras a terceros. La lectura por
            voz usa la síntesis del navegador. No se promete un porcentaje de precisión medido con
            personas reales y la calibración no elimina diferencias de movilidad, iluminación o
            perspectiva.
          </p>
          <p>
            Las ilustraciones son referencias del alfabeto manual ASL (Dominio Público); no
            representan LSCh ni una lengua de señas completa. El catálogo de consulta tiene 26
            letras; 21 están habilitadas para reconocimiento y cinco (J, K, Q, X y Z) son solo
            consulta visual.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="font-bold text-white flex items-center gap-2">
            <Info className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>Procesamiento 100 % local</span>
          </h3>
          <p>
            La cámara requiere un contexto seguro (<strong>HTTPS</strong> o{' '}
            <strong>localhost</strong>). Tanto los binarios WebAssembly de MediaPipe como el modelo{' '}
            <code>hand_landmarker</code> se sirven localmente desde esta misma aplicación y solo se
            cargan cuando decides activar la cámara.
          </p>
        </section>
      </div>
    </dialog>
  );
};
