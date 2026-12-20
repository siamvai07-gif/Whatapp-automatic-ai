import { createContext, useCallback, useContext, useState } from 'react';

type ToastType = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  type: ToastType;
  message: string;
}

const Ctx = createContext<{ toast: (type: ToastType, message: string) => void }>({
  toast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((type: ToastType, message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, type, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[92%] max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cxToast(
              'rounded-xl px-4 py-3 text-sm font-semibold shadow-pop border animate-fadeUp backdrop-blur-md',
              t.type === 'success' && 'bg-emerald/15 border-emerald/40 text-emerald-bright',
              t.type === 'error' && 'bg-danger/15 border-danger/40 text-danger',
              t.type === 'info' && 'bg-info/15 border-info/40 text-info'
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

function cxToast(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function useToast() {
  return useContext(Ctx);
}
