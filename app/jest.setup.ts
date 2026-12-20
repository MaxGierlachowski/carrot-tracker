// Secure storage: an in-memory map instead of the Android keystore.
jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void store.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void store.delete(key)),
  };
});

// Uniwind styles at build time (Metro); tests render without it, in the light theme.
jest.mock("uniwind", () => ({
  useUniwind: () => ({ theme: "light", hasAdaptiveThemes: true }),
  Uniwind: { setTheme: jest.fn() },
  withUniwind: <T>(component: T) => component,
}));

jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(async () => {}) }));
