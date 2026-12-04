"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { readAgentStream } from "@/lib/agent-stream";
import "./share-dialog.css";

type ShareDialogProps = {
  name: string;
  versionNumber: number;
  code: string;
  data: Record<string, string>;
  onClose: () => void;
};

export default function ShareDialog({
  name,
  versionNumber,
  code,
  data,
  onClose,
}: ShareDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const linkRef = useRef<HTMLInputElement>(null);
  const [includeData, setIncludeData] = useState(false);
  const [progress, setProgress] = useState("");
  const [adapted, setAdapted] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const hasData = Object.keys(data).length > 0;
  const pending = Boolean(progress);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => requestRef.current?.abort();
  }, []);

  useEffect(() => {
    if (url) linkRef.current?.focus();
  }, [url]);

  async function createLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestRef.current || url) return;
    const request = new AbortController();
    requestRef.current = request;
    setProgress("正在检查并生成链接…");
    setError("");
    try {
      const post = async (appCode: string) => {
        const response = await fetch("/api/shares", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, code: appCode, data: includeData && hasData ? data : undefined }),
          signal: request.signal,
        });
        const payload = (await response.json().catch(() => null)) as {
          id?: string;
          error?: string;
          reason?: string;
        } | null;
        return { response, payload };
      };
      let { response, payload } = await post(code);
      if (response.status === 422 && payload?.reason === "share-compatibility") {
        setProgress("正在适配分享页交互…");
        const repair = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "share-compatibility", code }),
          signal: request.signal,
        });
        const result = await readAgentStream(repair);
        ({ response, payload } = await post(result.code));
        if (response.ok) setAdapted(true);
      }
      if (!response.ok || typeof payload?.id !== "string") {
        setError(payload?.error || "链接暂时无法生成，请重试。");
        return;
      }
      setUrl(new URL(`/share/${encodeURIComponent(payload.id)}`, window.location.origin).href);
    } catch (error) {
      if (!request.signal.aborted) {
        setError(error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : "无法连接分享服务，请重试。");
      }
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setProgress("");
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus("链接已复制。");
    } catch {
      linkRef.current?.focus();
      linkRef.current?.select();
      setCopyStatus("链接已选中，可手动复制。");
    }
  }

  return (
    <dialog
      className="share-dialog"
      ref={dialogRef}
      aria-labelledby="share-title"
      onClose={onClose}
    >
      <header className="share-dialog-heading">
        <div>
          <h2 id="share-title">分享应用</h2>
          <p>{name} · 版本 {versionNumber}</p>
        </div>
        <button className="text-button" type="button" onClick={() => dialogRef.current?.close()}>
          关闭
        </button>
      </header>
      {url ? (
        <div className="share-result">
          <p>拿到链接的人可以打开这一版应用并试用。</p>
          {adapted && <p>分享版本已改用页内交互。</p>}
          <label htmlFor="app-share-url">应用分享链接</label>
          <input id="app-share-url" ref={linkRef} type="url" value={url} readOnly />
          <div className="share-dialog-actions">
            <a className="secondary-button" href={url} target="_blank" rel="noreferrer">
              打开链接
            </a>
            <button className="primary-button" type="button" onClick={() => void copyLink()}>
              复制链接
            </button>
          </div>
          {copyStatus && <p className="share-feedback" role="status">{copyStatus}</p>}
        </div>
      ) : (
        <form onSubmit={(event) => void createLink(event)}>
          <p>链接会保留当前版本，拿到链接的人都可以打开试用。</p>
          <fieldset className="share-options" disabled={pending}>
            <legend>分享内容</legend>
            <label className="share-choice">
              <input
                type="radio"
                name="share-content"
                checked={!includeData}
                onChange={() => setIncludeData(false)}
              />
              <span>
                <strong>只分享应用</strong>
                <span>从应用内置的初始内容开始。</span>
              </span>
            </label>
            <label className="share-choice">
              <input
                type="radio"
                name="share-content"
                checked={includeData}
                disabled={!hasData}
                onChange={() => setIncludeData(true)}
              />
              <span>
                <strong>附上当前应用数据</strong>
                <span>
                  {hasData ? "一并分享预览中保存的数据。请确认内容适合转发。" : "预览中还没有可以附上的数据。"}
                </span>
              </span>
            </label>
          </fieldset>
          {error && <p className="share-error" role="alert">{error}</p>}
          <div className="share-dialog-actions">
            <button className="primary-button" type="submit" disabled={pending}>
              {progress || "生成链接"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
