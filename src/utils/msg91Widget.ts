declare global {
  interface Window {
    initSendOTP?: (config: Record<string, any>) => void;
  }
}

const PRIMARY_SCRIPT = 'https://verify.msg91.com/otp-provider.js';
const FALLBACK_SCRIPT = 'https://verify.phone91.com/otp-provider.js';

let scriptLoadPromise: Promise<void> | null = null;

export function loadMsg91OtpScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser only'));
  if (typeof window.initSendOTP === 'function') return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    const loadUrl = (url: string, isFallback: boolean) => {
      const script = document.createElement('script');
      script.src = url;
      script.async = true;
      script.onload = () => {
        if (typeof window.initSendOTP === 'function') {
          resolve();
        } else if (!isFallback) {
          loadUrl(FALLBACK_SCRIPT, true);
        } else {
          reject(new Error('MSG91 OTP widget failed to initialize'));
        }
      };
      script.onerror = () => {
        if (!isFallback) {
          loadUrl(FALLBACK_SCRIPT, true);
        } else {
          scriptLoadPromise = null;
          reject(new Error('Failed to load MSG91 OTP widget script'));
        }
      };
      document.head.appendChild(script);
    };

    loadUrl(PRIMARY_SCRIPT, false);
  });

  return scriptLoadPromise;
}

export async function openMsg91DefaultOtpWidget(options: {
  phone?: string;
  onSuccess: (accessToken: string) => Promise<void> | void;
  onError: (message: string) => void;
}): Promise<void> {
  await loadMsg91OtpScript();
  if (typeof window.initSendOTP !== 'function') {
    throw new Error('MSG91 initSendOTP is not available');
  }

  const cleanDigits = (options.phone || '').replace(/\D/g, '').slice(-10);
  const identifier = cleanDigits.length === 10 ? `91${cleanDigits}` : undefined;

  window.initSendOTP({
    widgetId: '3667706d6550343738383031',
    tokenAuth: '551095TZsDtgzbxo16b016ebaP1',
    ...(identifier ? { identifier } : {}),
    exposeMethods: false,
    success: async (data: any) => {
      const token =
        typeof data === 'string'
          ? data
          : data?.message || data?.accessToken || data?.['access-token'] || '';
      if (!token) {
        options.onError('OTP verified but access token was missing. Please retry.');
        return;
      }
      await options.onSuccess(token);
    },
    failure: (err: any) => {
      const msg =
        (typeof err === 'string' ? err : err?.message) ||
        'OTP verification failed or expired. Please try again.';
      options.onError(msg);
    },
  });
}
