declare global {
  interface Window {
    initSendOTP?: (config: Record<string, any>) => void;
    sendOtp?: (identifier: string, onSuccess?: (data: any) => void, onError?: (err: any) => void) => void;
    verifyOtp?: (otp: string | number, onSuccess?: (data: any) => void, onError?: (err: any) => void) => void;
    retryOtp?: (channel?: string | null, onSuccess?: (data: any) => void, onError?: (err: any) => void) => void;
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

export async function initMsg91CustomWidget(options: {
  captchaRenderId: string;
  onSuccess: (accessToken: string) => Promise<void> | void;
  onError: (message: string) => void;
}): Promise<void> {
  await loadMsg91OtpScript();
  if (typeof window.initSendOTP !== 'function') {
    throw new Error('MSG91 initSendOTP is not available');
  }

  window.initSendOTP({
    widgetId: '3667706d6550343738383031',
    tokenAuth: '551095TZsDtgzbxo16b016ebaP1',
    exposeMethods: true,
    captchaRenderId: options.captchaRenderId,
    success: async (data: any) => {
      const token =
        typeof data === 'string'
          ? data
          : data?.message || data?.accessToken || data?.['access-token'] || '';
      if (token) {
        await options.onSuccess(token);
      }
    },
    failure: (err: any) => {
      const msg =
        (typeof err === 'string' ? err : err?.message) ||
        'OTP verification failed or expired. Please try again.';
      options.onError(msg);
    },
  });
}

export function sendMsg91Otp(phone: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window.sendOtp !== 'function') {
      return reject(new Error('OTP service is still loading. Please wait a moment and try again.'));
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('OTP request timed out. Please complete any captcha if shown and try again.'));
      }
    }, 15000);

    const cleanDigits = phone.replace(/\D/g, '').slice(-10);
    const identifier = `91${cleanDigits}`;
    window.sendOtp(
      identifier,
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve();
        }
      },
      (err: any) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error((typeof err === 'string' ? err : err?.message) || 'Failed to send OTP'));
        }
      }
    );
  });
}

export function verifyMsg91Otp(otp: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window.verifyOtp !== 'function') {
      return reject(new Error('OTP widget is not ready.'));
    }
    window.verifyOtp(
      otp,
      (data: any) => {
        const token =
          typeof data === 'string'
            ? data
            : data?.message || data?.accessToken || data?.['access-token'] || '';
        resolve(token);
      },
      (err: any) => reject(new Error((typeof err === 'string' ? err : err?.message) || 'Invalid or expired OTP'))
    );
  });
}

export function retryMsg91Otp(channel: string | null = null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window.retryOtp !== 'function') {
      return reject(new Error('OTP widget is not ready.'));
    }
    window.retryOtp(
      channel,
      () => resolve(),
      (err: any) => reject(new Error((typeof err === 'string' ? err : err?.message) || 'Failed to resend OTP'))
    );
  });
}
