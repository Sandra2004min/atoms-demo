"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { previewDocument } from "@/lib/preview";

type AppData = Record<string, string>;
type Snapshot = { name: string; code: string; data?: AppData };
type ShareState =
  | { status: "loading" | "missing" | "error" }
  | { status: "ready"; snapshot: Snapshot };

const maxDataLength = 100_000;

function isAppData(value: unknown): value is AppData {
  return Boolean(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.values(value).every((item) => typeof item === "string") &&
      JSON.stringify(value).length <= maxDataLength,
  );
}

function readCopy(storageKey: string, initialData: AppData) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw && raw.length <= maxDataLength) {
      const saved: unknown = JSON.parse(raw);
      if (isAppData(saved)) return { data: saved, storageUnavailable: false };
    }
  } catch {
    return { data: initialData, storageUnavailable: true };
  }
  return { data: initialData, storageUnavailable: false };
}

function SharedCanvas({ id, snapshot }: { id: string; snapshot: Snapshot }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const storageKey = `atoms-shared-app-v1:${id}`;
  const [preview] = useState(() => {
    const copy = readCopy(storageKey, snapshot.data ?? {});
    const channel = crypto.randomUUID();
    return {
      channel,
      html: previewDocument(snapshot.code, copy.data, channel, {
        shared: true,
      }),
      storageUnavailable: copy.storageUnavailable,
    };
  });
  const [storageUnavailable, setStorageUnavailable] = useState(
    preview.storageUnavailable,
  );
  const [runtimeError, setRuntimeError] = useState("");

  useLayoutEffect(() => {
    function receive(event: MessageEvent) {
      if (
        event.source !== frame.current?.contentWindow ||
        event.data?.channel !== preview.channel
      ) {
        return;
      }

      if (event.data.type === "error" && typeof event.data.value === "string") {
        setRuntimeError(event.data.value.slice(0, 250));
      }
      if (event.data.type === "storage" && isAppData(event.data.value)) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(event.data.value));
          setStorageUnavailable(false);
        } catch {
          setStorageUnavailable(true);
        }
      }
    }

    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [preview.channel, storageKey]);

  return (
    <main className="shared-app-main">
      <div className="shared-app-heading">
        <h1>{snapshot.name}</h1>
        <p role="status">
          {storageUnavailable
            ? "浏览器暂时无法保存本次操作，刷新后可能丢失更改。"
            : "试用时的数据保存在当前浏览器。"}
        </p>
      </div>
      {runtimeError && (
        <p className="shared-app-warning" role="alert">
          应用运行遇到问题。{runtimeError}
        </p>
      )}
      <iframe
        className="shared-app-frame"
        ref={frame}
        title={snapshot.name}
        sandbox="allow-scripts allow-forms"
        referrerPolicy="no-referrer"
        srcDoc={preview.html}
      />
    </main>
  );
}

export default function SharedApp({ id }: { id: string }) {
  const [state, setState] = useState<ShareState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const response = await fetch(`/api/shares/${encodeURIComponent(id)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (response.status === 404) {
          if (!controller.signal.aborted) setState({ status: "missing" });
          return;
        }
        if (!response.ok) throw new Error();
        const snapshot: Snapshot = await response.json();
        if (!controller.signal.aborted) setState({ status: "ready", snapshot });
      } catch {
        if (!controller.signal.aborted) setState({ status: "error" });
      }
    }

    void load();
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <div className="shared-app">
      <header className="shared-app-topbar">
        <a href="/" className="shared-app-brand">Atoms Demo</a>
      </header>
      {state.status === "ready" ? (
        <SharedCanvas id={id} snapshot={state.snapshot} />
      ) : (
        <main className="shared-app-message" aria-live="polite">
          {state.status === "loading" && <h1>正在打开应用</h1>}
          {state.status === "missing" && (
            <>
              <h1>找不到这个应用</h1>
              <p>请检查链接，或向分享者索取新链接。</p>
            </>
          )}
          {state.status === "error" && (
            <>
              <h1>暂时无法打开应用</h1>
              <p>请稍后重试。</p>
              <button
                type="button"
                onClick={() => {
                  setState({ status: "loading" });
                  setAttempt((current) => current + 1);
                }}
              >
                重新加载
              </button>
            </>
          )}
        </main>
      )}
    </div>
  );
}
