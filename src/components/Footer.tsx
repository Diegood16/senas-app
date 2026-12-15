import React from 'react';
import { ShieldCheck, Cpu, Heart } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-800 bg-slate-950/80 px-4 py-6 mt-12 text-xs text-slate-400">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center gap-6">
          <span className="flex items-center gap-1.5 text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Privacidad total: el video nunca sale de tu navegador</span>
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <Cpu className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <span>Inferencia local con MediaPipe y WebAssembly</span>
          </span>
        </div>

        <div className="flex items-center gap-1 text-slate-400">
          <span>Diseñado con</span>
          <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" aria-hidden="true" />
          <span>para la comunidad Sorda y oyentes</span>
        </div>
      </div>
    </footer>
  );
};
