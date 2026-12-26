import React, { useState } from 'react';
import {
  X,
  Github,
  Download,
  Copy,
  Check,
  ExternalLink,
  Terminal,
  Sparkles,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { downloadAllAsZip } from '../utils/adminAuth';

interface GitHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GitHubModal: React.FC<GitHubModalProps> = ({ isOpen, onClose }) => {
  const [copiedCommands, setCopiedCommands] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const gitCommands = `# 1. Inicializa o verifica tu repositorio local
git init
git add .
git commit -m "Ruleta de Cajas Sorpresa Gastronómica"

# 2. Crea tu rama principal
git branch -M main

# 3. Conecta con tu repositorio en GitHub (sustituye TU-USUARIO por tu usuario)
git remote add origin https://github.com/TU-USUARIO/cajas-sorpresa-gastro.git

# 4. Sube el código a GitHub
git push -u origin main`;

  const handleCopyCommands = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(gitCommands);
        setCopiedCommands(true);
        setTimeout(() => setCopiedCommands(false), 3000);
      }
    } catch {
      // ignore
    }
  };

  const handleDownloadZip = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadStatus(null);
    const result = await downloadAllAsZip();
    setIsDownloading(false);
    if (result.success) {
      setDownloadStatus({
        type: 'success',
        text: result.includedBackup
          ? '¡Descarga iniciada! Incluye todo el código + backup-datos.json con tus restaurantes y valoraciones.'
          : '¡Descarga iniciada con todo el código del proyecto!',
      });
    } else {
      setDownloadStatus({
        type: 'error',
        text: result.error || 'No se pudo descargar el archivo .zip.',
      });
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-2xl bg-slate-900 border-2 border-slate-700/80 rounded-3xl p-5 sm:p-7 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-800 border border-slate-700 text-white flex items-center justify-center font-bold shadow-lg">
              <Github className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                <span>Enlace & Código para GitHub</span>
              </h2>
              <p className="text-xs text-slate-400">
                Descarga el proyecto completo o súbelo a tu cuenta de GitHub
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto pr-1 py-4 space-y-5">
          {/* Action Card: Direct ZIP Download */}
          <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-slate-800/80 to-amber-500/10 border border-amber-500/30 shadow-lg space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block mb-1">
                  Opción Rápida Recomendada
                </span>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <span>Descargar Todo (.zip)</span>
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-md">
                  Incluye todo el código (TypeScript, React, Express, Tailwind, reglas de Firebase) y una copia de seguridad de tus datos (<code className="text-amber-300 font-mono">backup-datos.json</code>).
                </p>
              </div>

              <button
                onClick={handleDownloadZip}
                disabled={isDownloading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/20 transition-transform active:scale-95 cursor-pointer shrink-0 disabled:opacity-50"
              >
                {isDownloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{isDownloading ? 'Preparando ZIP...' : 'Descargar Todo (.zip)'}</span>
              </button>
            </div>

            {downloadStatus && (
              <div
                className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  downloadStatus.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                }`}
              >
                {downloadStatus.type === 'success' ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{downloadStatus.text}</span>
              </div>
            )}
          </div>

          {/* Action Card: Step-by-Step for GitHub */}
          <div className="p-5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  Cómo subirlo a tu cuenta de GitHub (3 pasos sencillos)
                </h3>
              </div>

              <a
                href="https://github.com/new"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 border border-slate-700 transition-colors"
              >
                <Github className="w-3.5 h-3.5" />
                <span>Crear Repositorio en GitHub</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            </div>

            <ol className="text-xs text-slate-300 space-y-2 list-decimal list-inside leading-relaxed">
              <li>
                Entra en <a href="https://github.com/new" target="_blank" rel="noopener noreferrer" className="text-amber-400 underline font-semibold">github.com/new</a> y crea un repositorio (ej: <code className="text-amber-300 bg-slate-900 px-1 py-0.5 rounded">cajas-sorpresa-gastro</code>).
              </li>
              <li>
                Descomprime el archivo descargado en tu ordenador y abre la terminal en esa carpeta.
              </li>
              <li>
                Copia y pega estos comandos (reemplazando <code className="text-amber-300">TU-USUARIO</code> con tu nombre de usuario en GitHub):
              </li>
            </ol>

            {/* Terminal snippet with copy button */}
            <div className="relative rounded-xl bg-slate-900 border border-slate-800 p-3.5 font-mono text-xs text-emerald-300 select-all overflow-x-auto">
              <button
                onClick={handleCopyCommands}
                className="absolute top-2.5 right-2.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition-colors cursor-pointer shadow"
              >
                {copiedCommands ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCommands ? '¡Copiado!' : 'Copiar Comandos'}</span>
              </button>
              <pre className="pr-28 whitespace-pre-wrap leading-relaxed text-[11px] sm:text-xs">
                {gitCommands}
              </pre>
            </div>
          </div>

          {/* Information badge */}
          <div className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/60 text-xs text-slate-400 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              El código está 100% listo para ejecutar con <code className="text-amber-300 font-mono">npm install</code> y <code className="text-amber-300 font-mono">npm run dev</code>.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
