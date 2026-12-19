import browser from "webextension-polyfill";
import { browserCapture } from "@/capture/browserCapture";
import { capturePage, type PageCapture } from "@/capture/pageCapture";

export interface ActivePage {
  tabId: number | null;
  title: string;
  url: string;
}

export interface BrowserPlatform {
  getActivePage(): Promise<ActivePage>;
  getLocal<T>(key: string): Promise<T | undefined>;
  setLocal<T>(key: string, value: T): Promise<void>;
  removeLocal(key: string): Promise<void>;
  getSession<T>(key: string): Promise<T | undefined>;
  setSession<T>(key: string, value: T): Promise<void>;
  removeSession(key: string): Promise<void>;
  closePopup(): void;
  /** The page as this browser rendered it. Absent where the browser cannot capture. */
  capturePage?(page: ActivePage): Promise<PageCapture>;
}

type StorageArea = {
  get(key: string): Promise<Record<string, unknown>>;
  set(values: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
};

function storageValue<T>(area: StorageArea, key: string): Promise<T | undefined> {
  return area.get(key).then((result) => result[key] as T | undefined);
}

const local = browser.storage.local as StorageArea;
const session = browser.storage.session as StorageArea;

export const browserPlatform: BrowserPlatform = {
  async getActivePage() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return {
      tabId: typeof tab?.id === "number" ? tab.id : null,
      title: tab?.title?.trim() ?? "",
      url: tab?.url ?? "",
    };
  },
  getLocal: <T>(key: string) => storageValue<T>(local, key),
  setLocal: <T>(key: string, value: T) => local.set({ [key]: value }),
  removeLocal: (key: string) => local.remove(key),
  getSession: <T>(key: string) => storageValue<T>(session, key),
  setSession: <T>(key: string, value: T) => session.set({ [key]: value }),
  removeSession: (key: string) => session.remove(key),
  closePopup: () => window.close(),
  capturePage(page) {
    if (page.tabId === null) return Promise.reject(new Error("No tab to capture."));
    return capturePage(browserCapture, page.tabId, page);
  },
};

