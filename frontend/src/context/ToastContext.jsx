import { createContext, useCallback, useRef, useState } from 'react';

export const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounterRef = useRef(1);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ type = 'info', title, message, duration = 4500 }) => {
      const id = idCounterRef.current++;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);
      if (duration > 0) {
        window.setTimeout(() => {
          dismissToast(id);
        }, duration);
      }
      return id;
    },
    [dismissToast]
  );

  const toast = {
    success: (message, title = 'Success') => pushToast({ type: 'success', title, message }),
    error: (message, title = 'Error') => pushToast({ type: 'error', title, message, duration: 6000 }),
    warning: (message, title = 'Warning') => pushToast({ type: 'warning', title, message }),
    info: (message, title = 'Info') => pushToast({ type: 'info', title, message }),
  };

  return (
    <ToastContext.Provider value={{ toasts, toast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
}
