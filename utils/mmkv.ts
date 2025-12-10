
export const mmkv = new MMKV();

/** Simpan data */
export const setItem = (key: string, value: unknown): void => {
  try {
    const json = JSON.stringify(value);
    mmkv.set(key, json);
  } catch (err) {
    console.error("MMKV setItem error:", err);
    throw new Error(`Failed to set item with key "${key}": ${err instanceof Error ? err.message : String(err)}`);
  }
};

/** Ambil data */
export const getItem = <T = unknown>(key: string): T | null => {
  try {
    const json = mmkv.getString(key);
    return json ? (JSON.parse(json) as T) : null;
  } catch (err) {
    console.error("MMKV getItem error:", err);
    return null;
  }
};

/** Hapus data */
export const removeItem = (key: string): void => {
  try {
    mmkv.delete(key);
  } catch (err) {
    console.error("MMKV removeItem error:", err);
    throw new Error(`Failed to remove item with key "${key}": ${err instanceof Error ? err.message : String(err)}`);
  }
};
