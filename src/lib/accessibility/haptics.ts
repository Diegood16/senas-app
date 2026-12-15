export class Haptics {
  public static success(enabled = true): void {
    if (!enabled) return;
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate([40, 60, 80]);
    }
  }

  public static subtle(enabled = true): void {
    if (!enabled) return;
    if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
      navigator.vibrate(30);
    }
  }
}
