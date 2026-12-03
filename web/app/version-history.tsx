"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Columns2, History, RotateCcw, X } from "lucide-react";
import type { Version } from "@/lib/types";
import "./version-history.css";

type VersionHistoryProps = {
  versions: Version[];
  activeVersionId: string;
  initialCompareId?: string;
  busy: boolean;
  onRestore: (id: string) => void;
};

const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeStyle: "short",
});

function layoutDocument(code: string) {
  const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'">`;
  // Install the policy before parsing any generated content, including its head.
  return `<!doctype html>${policy}${code.replace(/^\s*<!doctype html>\s*/i, "")}`;
}

function VersionLayout({
  version,
  label,
}: {
  version: Version;
  label: string;
}) {
  return (
    <figure className="version-layout">
      <figcaption>{label}</figcaption>
      <iframe
        title={`${label}的静态布局`}
        srcDoc={layoutDocument(version.code)}
        sandbox=""
        referrerPolicy="no-referrer"
        tabIndex={-1}
        inert
      />
    </figure>
  );
}

export default function VersionHistory({
  versions,
  activeVersionId,
  initialCompareId,
  busy,
  onRestore,
}: VersionHistoryProps) {
  const [compareId, setCompareId] = useState<string | null>(
    initialCompareId ?? null,
  );
  const comparison = useRef<HTMLElement>(null);
  const currentIndex = versions.findIndex(
    (version) => version.id === activeVersionId,
  );
  const compareIndex = versions.findIndex(
    (version) => version.id === compareId,
  );
  const canCompare =
    currentIndex >= 0 && compareIndex >= 0 && compareIndex !== currentIndex;

  useEffect(() => {
    if (canCompare) comparison.current?.scrollIntoView({ block: "nearest" });
  }, [canCompare, compareId]);

  return (
    <div className="version-history">
      <header className="version-history-heading">
        <h2>版本记录</h2>
        {versions.length === 1 && <p>生成第二版后，可以对照两版布局。</p>}
        {versions.length > 1 && <p>恢复后，下一次修改会从选中的版本继续。</p>}
      </header>

      {versions.length === 0 && (
        <div className="version-history-empty">
          <History size={22} aria-hidden="true" />
          <p>生成第一个应用后，版本会保存在这里。</p>
        </div>
      )}

      {canCompare && (
        <section
          className="version-comparison"
          ref={comparison}
          aria-label="版本布局对照"
        >
          <header className="version-comparison-heading">
            <div>
              <h3>布局对照</h3>
              <p>这里展示初始布局。切到「预览」可操作当前版本。</p>
            </div>
            <button
              type="button"
              onClick={() => setCompareId(null)}
              className="version-action version-action-icon"
              aria-label="关闭布局对照"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </header>
          <div className="version-comparison-grid">
            <VersionLayout
              version={versions[compareIndex]}
              label={`版本 ${compareIndex + 1}`}
            />
            <VersionLayout
              version={versions[currentIndex]}
              label={`当前 · 版本 ${currentIndex + 1}`}
            />
          </div>
        </section>
      )}

      <ol className="version-history-list" reversed>
        {[...versions].reverse().map((version, index) => {
          const number = versions.length - index;
          const isCurrent = version.id === activeVersionId;
          const isComparing = canCompare && version.id === compareId;
          const date = new Date(version.createdAt);
          return (
            <li
              className={`version-entry${isCurrent ? " is-current" : ""}`}
              key={version.id}
            >
              <div className="version-entry-meta">
                <h3>版本 {number}</h3>
                {isCurrent && (
                  <span className="version-current">
                    <Check size={13} aria-hidden="true" />
                    当前
                  </span>
                )}
                {Number.isFinite(date.getTime()) && (
                  <time dateTime={version.createdAt}>
                    {dateFormat.format(date)}
                  </time>
                )}
              </div>
              <p className="version-entry-prompt">{version.prompt}</p>
              {version.plan.length > 0 && (
                <details className="version-plan">
                  <summary>构建计划</summary>
                  <ul>
                    {version.plan.map((step, index) => (
                      <li key={index}>{step}</li>
                    ))}
                  </ul>
                </details>
              )}
              {!isCurrent && (
                <div className="version-entry-actions">
                  <button
                    type="button"
                    className="version-action"
                    aria-pressed={isComparing}
                    aria-label={
                      isComparing
                        ? `收起版本 ${number} 的对照`
                        : `对照版本 ${number} 与当前版本`
                    }
                    disabled={currentIndex < 0}
                    onClick={() =>
                      setCompareId(isComparing ? null : version.id)
                    }
                  >
                    <Columns2 size={15} aria-hidden="true" />
                    {isComparing ? "收起对照" : "对照"}
                  </button>
                  <button
                    type="button"
                    className="version-action"
                    disabled={busy}
                    onClick={() => onRestore(version.id)}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    恢复此版本
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
