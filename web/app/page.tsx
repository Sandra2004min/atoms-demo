"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  newProject,
  type AgentEvent,
  type ChangeSummary,
  type Project,
  type Version,
} from "@/lib/types";
import { loadWorkspace, saveWorkspace } from "@/lib/storage";
import { previewDocument } from "@/lib/preview";
import {
  READING_SAMPLE_CODE,
  READING_SAMPLE_REVISION_CODE,
} from "@/lib/sample";
import VersionHistory from "./version-history";
import Welcome from "./welcome";
import ShareDialog from "./share-dialog";

const stages = ["plan", "build", "check"] as const;
const stageNames = { plan: "分析需求", build: "写代码", check: "检查文件" };
const exampleName = "读书清单 · 示例";
const examplePrompt = "制作一份读书清单，记录书名、作者和阅读状态。";
const exampleRevisionPrompt = "增加搜索，可以按书名和作者查找。";
const exampleTrialPrompt =
  "给在读的书加上阅读进度。每本在读的书都可以记录已读页数和总页数，列表显示进度百分比，刷新后保留。保留书单、搜索、阅读状态和现有数据。";
const exampleSummary: ChangeSummary = {
  description: "可以添加书籍并按阅读状态筛选，书单会保存在当前浏览器。",
  tryIt: "点「添加书籍」，填写书名和作者。",
};
const exampleRevisionSummary: ChangeSummary = {
  description: "书单上方新增了搜索框，可以按书名或作者查找。",
  tryIt: "在搜索框里输入「卡尔维诺」。",
};
const revisionIdeas = [
  {
    label: "优化手机版",
    prompt:
      "请优化在 390px 宽手机屏幕上的体验。检查按钮可点击区域、文字大小和页面溢出，保留已有功能和数据。",
  },
  {
    label: "补充空状态",
    prompt:
      "请检查页面在没有内容和筛选无结果时的表现，加入简短、具体的提示和合适的下一步操作，保留已有功能和数据。",
  },
];
const editorTabs = [
  { id: "preview", label: "预览" },
  { id: "code", label: "代码" },
  { id: "history", label: "版本" },
] as const;

function isReadingExample(project: Project) {
  return (
    project.name === exampleName &&
    project.versions[0]?.prompt === examplePrompt &&
    project.versions[1]?.prompt === exampleRevisionPrompt
  );
}

function refreshReadingExample(project: Project): Project {
  if (!isReadingExample(project)) return project;
  const [base, revision, ...laterVersions] = project.versions;
  if (
    base.code === READING_SAMPLE_CODE &&
    revision.code === READING_SAMPLE_REVISION_CODE &&
    base.summary &&
    revision.summary &&
    revision.baseVersionId === base.id
  )
    return project;
  return {
    ...project,
    versions: [
      { ...base, code: READING_SAMPLE_CODE, summary: exampleSummary },
      {
        ...revision,
        code: READING_SAMPLE_REVISION_CODE,
        summary: exampleRevisionSummary,
        baseVersionId: base.id,
      },
      ...laterVersions,
    ],
  };
}

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Workspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeId, setActiveId] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [config, setConfig] = useState<{
    ready: boolean;
    model: string;
  } | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<(typeof stages)[number]>("plan");
  const currentStageIndex = stages.indexOf(stage);
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState<string[]>([]);
  const [tab, setTab] = useState<"preview" | "code" | "history">("preview");
  const [compareOnOpen, setCompareOnOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<"chat" | "preview">("chat");
  const [mobile, setMobile] = useState(false);
  const [previewFocus, setPreviewFocus] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [reload, setReload] = useState(0);
  const [runtimeError, setRuntimeError] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const activeProject = projects.find((p) => p.id === activeId);
  const versions = activeProject?.versions ?? [];
  const versionNumber = versions.findIndex(
    (v) => v.id === activeProject?.activeVersionId,
  );
  const version = versions[versionNumber];
  const baseVersionNumber = versions.findIndex(
    (item, index) => index < versionNumber && item.id === version?.baseVersionId,
  );
  const previousVersionNumber =
    baseVersionNumber >= 0 ? baseVersionNumber : versionNumber - 1;
  const previousVersion = versions[previousVersionNumber];
  const comparisonVersion =
    previousVersion ?? (versionNumber === 0 ? versions[1] : undefined);
  const showExampleTrial = Boolean(
    version && versionNumber < 2 && activeProject && isReadingExample(activeProject),
  );
  const changeDescription =
    version?.summary?.description ??
    (previousVersion
      ? version.code === previousVersion.code
        ? "网页代码与上一版相同。"
        : "打开版本对照，查看新版和上一版的页面布局。"
      : "初版网页已就绪，可以直接在预览中操作。");
  const running = useRef(false);

  async function refreshConfig() {
    try {
      const response = await fetch("/api/config", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setConfig(await response.json());
    } catch {
      setConfig(null);
    }
  }
  useEffect(() => {
    try {
      const saved = loadWorkspace();
      setProjects(saved.projects.map(refreshReadingExample));
      setActiveId(
        !saved.activeId || saved.projects.some((p) => p.id === saved.activeId)
          ? saved.activeId
          : (saved.projects[0]?.id ?? ""),
      );
    } catch (cause) {
      setStorageError(
        cause instanceof Error
          ? cause.message
          : "浏览器存储无法读取，当前更改仅保存在内存中。",
      );
      setStorageBlocked(true);
    }
    setLoaded(true);
    void refreshConfig();
    return () => abortRef.current?.abort();
  }, []);
  useEffect(() => {
    if (!loaded || storageBlocked) return;
    try {
      saveWorkspace(projects, activeId);
      setStorageError("");
    } catch {
      setStorageError(
        "浏览器存储已满或被禁用。当前更改尚未持久保存，请导出项目备份。",
      );
    }
  }, [projects, activeId, loaded, storageBlocked]);
  useEffect(() => {
    const messages = messagesRef.current;
    if (messages) messages.scrollTop = messages.scrollHeight;
  }, [activeId, activeProject?.messages.length, status, plan, mobilePane]);
  useEffect(() => {
    setRuntimeError("");
    setCopyStatus("");
  }, [activeId, version?.id, reload]);
  const preview = useMemo(() => {
    const channel = globalThis.crypto?.randomUUID?.() ?? "server-render";
    return {
      channel,
      html: version
        ? previewDocument(
            version.code,
            projectsRef.current.find((p) => p.id === activeId)?.appData ?? {},
            channel,
          )
        : "",
    };
  }, [version?.id, activeId, reload, tab]);
  useEffect(() => {
    if (!configOpen && !deleteId) return;
    const previous = document.activeElement as HTMLElement | null;
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setConfigOpen(false);
        setDeleteId("");
      }
      if (event.key !== "Tab") return;
      const buttons = [
        ...document.querySelectorAll<HTMLElement>(
          '[role="dialog"] button:not(:disabled)',
        ),
      ];
      const first = buttons[0],
        last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("keydown", keyboard);
      previous?.focus();
    };
  }, [configOpen, deleteId]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        event.source !== frameRef.current?.contentWindow ||
        event.data?.channel !== preview.channel
      )
        return;
      if (event.data.type === "error")
        setRuntimeError(String(event.data.value).slice(0, 300));
      if (event.data.type === "storage") {
        const data = event.data.value;
        if (
          !data ||
          typeof data !== "object" ||
          Array.isArray(data) ||
          !Object.values(data).every((v) => typeof v === "string") ||
          JSON.stringify(data).length > 100_000
        )
          return;
        setProjects((current) =>
          current.map((p) => (p.id === activeId ? { ...p, appData: data } : p)),
        );
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [preview.channel, activeId]);
  function choose(id: string, view: "preview" | "history" = "preview") {
    if (busy) return;
    setActiveId(id);
    setError("");
    setInput("");
    setSidebar(false);
    setTab(view);
    setCompareOnOpen(view === "history");
    setPreviewFocus(false);
    setMobilePane(id ? "preview" : "chat");
  }
  function createProject() {
    if (busy) return;
    choose("");
  }
  function patchProject(id: string, update: (project: Project) => Project) {
    setProjects((current) => current.map((p) => (p.id === id ? update(p) : p)));
  }
  function openSample(view: "preview" | "history" = "preview") {
    if (!loaded || running.current) return;
    const existing = projects.find(isReadingExample);
    if (existing) {
      choose(existing.id, view);
      return;
    }
    const project = newProject(exampleName);
    const sample: Version = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      code: READING_SAMPLE_CODE,
      prompt: examplePrompt,
      plan: ["添加书籍，按阅读状态筛选", "在浏览器中保存书单"],
      summary: exampleSummary,
    };
    const revision: Version = {
      ...sample,
      id: crypto.randomUUID(),
      code: READING_SAMPLE_REVISION_CODE,
      prompt: exampleRevisionPrompt,
      plan: ["加入书名和作者搜索", "保留阅读状态与现有书单"],
      summary: exampleRevisionSummary,
      baseVersionId: sample.id,
    };
    project.versions = [sample, revision];
    project.activeVersionId = revision.id;
    project.messages = [
      {
        id: crypto.randomUUID(),
        role: "assistant",
        text: "这是内置读书清单。可以先在预览里搜索一本书，再用「试着改一次」继续修改。",
      },
    ];
    setProjects((current) => [project, ...current]);
    choose(project.id, view);
  }
  function selectPrompt(prompt: string, append = false) {
    setInput((current) => {
      if (!append || !current.trim()) return prompt;
      if (current.includes(prompt)) return current;
      return `${current.trimEnd()}\n${prompt}`.slice(0, 4000);
    });
    requestAnimationFrame(() => composerRef.current?.focus());
  }
  function tryExampleRevision() {
    setPreviewFocus(false);
    setMobilePane("chat");
    selectPrompt(exampleTrialPrompt, true);
  }
  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus("已复制");
    } catch {
      setCopyStatus("复制失败，请选择代码手动复制");
    }
  }
  async function submit(prompt = input) {
    if (!prompt.trim() || running.current || !loaded) return;
    if (!config?.ready) {
      setConfigOpen(true);
      return;
    }
    running.current = true;
    setBusy(true);
    setError("");
    setPlan([]);
    setStage("plan");
    setStatus("正在准备生成…");
    setMobilePane("chat");
    setInput("");
    const project = activeProject ?? newProject(prompt.trim().slice(0, 22));
    const id = project.id;
    const userMessage = {
      id: crypto.randomUUID(),
      role: "user" as const,
      text: prompt.trim(),
    };
    if (!activeProject) {
      setProjects((current) => [
        { ...project, messages: [userMessage] },
        ...current,
      ]);
      setActiveId(id);
    } else
      patchProject(id, (p) => ({
        ...p,
        messages: [...p.messages, userMessage],
      }));
    const controller = new AbortController();
    abortRef.current = controller;
    let completed = false;
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          code: version?.code ?? "",
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "生成请求失败。");
      }
      const reader = response.body?.getReader();
      if (!reader) throw new Error("浏览器无法读取生成结果。");
      const decoder = new TextDecoder();
      let buffer = "";
      const receive = (event: AgentEvent) => {
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "stage") {
          setStage(event.stage);
          setStatus(event.text);
        }
        if (event.type === "plan") setPlan(event.items);
        if (event.type === "result") {
          const nextVersion: Version = {
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            code: event.code,
            plan: event.plan,
            prompt: prompt.trim(),
            summary: event.summary,
            baseVersionId: version?.id,
          };
          patchProject(id, (p) => ({
            ...p,
            updatedAt: nextVersion.createdAt,
            versions: [...p.versions, nextVersion],
            activeVersionId: nextVersion.id,
            messages: [
              ...p.messages,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                text: `版本 ${p.versions.length + 1} 已生成，可以打开预览试用。`,
              },
            ],
          }));
          setTab("preview");
          setMobilePane("preview");
          completed = true;
        }
      };
      try {
        while (true) {
          const { value, done } = await reader.read();
          buffer += decoder.decode(value, { stream: !done });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) if (line.trim()) receive(JSON.parse(line));
          if (done) break;
        }
        if (buffer.trim()) receive(JSON.parse(buffer));
        if (!completed)
          throw new Error("连接已结束，尚未收到完整网页，请重试。");
      } finally {
        await reader.cancel().catch(() => {});
      }
    } catch (cause) {
      const text = controller.signal.aborted
        ? version
          ? "已取消，原版本仍可使用。"
          : "已取消生成。"
        : cause instanceof Error
          ? cause.message
          : "生成失败，请重试。";
      setError(text);
      setInput(prompt);
      patchProject(id, (p) => ({
        ...p,
        messages: [
          ...p.messages,
          { id: crypto.randomUUID(), role: "assistant", text },
        ],
      }));
    } finally {
      running.current = false;
      setBusy(false);
      setStatus("");
      abortRef.current = null;
    }
  }
  return (
    <div className="workspace">
      <aside className={`sidebar ${sidebar ? "is-open" : ""}`}>
        <button
          className="brand"
          type="button"
          onClick={createProject}
          disabled={busy || !loaded}
          aria-label="Atoms Demo 首页"
        >
          <span>
            Atoms<small>Demo</small>
          </span>
        </button>
        <button
          className="new-project"
          onClick={createProject}
          disabled={busy || !loaded}
        >
          新建项目
        </button>
        <div className="sidebar-label">我的项目</div>
        <nav className="projects" aria-label="项目列表">
          {projects.length === 0 && <p className="no-projects">还没有项目</p>}
          {projects.map((p) => (
            <div
              className={`project-item ${p.id === activeId ? "selected" : ""}`}
              key={p.id}
            >
              <button
                disabled={busy}
                aria-current={p.id === activeId ? "true" : undefined}
                onClick={() => choose(p.id)}
                title={p.name}
              >
                <span>{p.name}</span>
              </button>
              <button
                disabled={busy}
                className="delete-project"
                aria-label={`删除 ${p.name}`}
                onClick={() => setDeleteId(p.id)}
              >
                删除
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <p>项目保存在当前浏览器</p>
        </div>
      </aside>
      {sidebar && (
        <button
          className="sidebar-scrim"
          aria-label="关闭侧栏"
          onClick={() => setSidebar(false)}
        />
      )}
      <main className="main">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="text-button menu-button"
              aria-label="打开项目列表"
              aria-expanded={sidebar}
              onClick={() => setSidebar(true)}
            >
              项目
            </button>
            <span>工作空间</span>
            <span className="slash">/</span>
            <strong>{activeProject?.name ?? "新建项目"}</strong>
          </div>
          <div className="top-actions">
            {activeProject && (
              <button
                className="text-button preview-focus-button"
                type="button"
                aria-pressed={previewFocus}
                onClick={() => {
                  if (!previewFocus) setTab("preview");
                  setPreviewFocus(!previewFocus);
                }}
              >
                专注预览
              </button>
            )}
            <button
              className="model-button"
              onClick={() => {
                void refreshConfig();
                setConfigOpen(true);
              }}
            >
              {config?.ready ? config.model : "模型设置"}
            </button>
            <a
              href="https://github.com/Sandra2004min/atoms-demo"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
            </a>
          </div>
        </header>
        {storageError && (
          <div className="warning" role="alert">
            {storageError}
            <button
              onClick={() =>
                download(
                  "atoms-workspace-backup.json",
                  JSON.stringify({ projects, activeId }, null, 2),
                  "application/json",
                )
              }
            >
              导出当前项目
            </button>
          </div>
        )}
        {!activeProject ? (
          <Welcome
            input={input}
            loaded={loaded}
            composerRef={composerRef}
            onInput={setInput}
            onPrompt={selectPrompt}
            onSubmit={() => void submit()}
            onSample={openSample}
          />
        ) : (
          <div className="editor-shell">
            <div className="editor-focus-tabs" aria-label="移动端工作区">
              <button
                type="button"
                aria-pressed={mobilePane === "chat"}
                onClick={() => setMobilePane("chat")}
              >
                对话
              </button>
              <button
                type="button"
                aria-pressed={mobilePane === "preview"}
                onClick={() => setMobilePane("preview")}
              >
                工作区
              </button>
            </div>
            <div
              className="editor-layout"
              data-mobile-pane={mobilePane}
              data-focused={previewFocus}
            >
              <section className="chat-pane" aria-label="与智能体对话">
                <div className="pane-heading">对话</div>
                <div className="messages" ref={messagesRef}>
                  {activeProject.messages.map((message) => (
                    <div key={message.id} className={`message ${message.role}`}>
                      <div className="message-text">{message.text}</div>
                    </div>
                  ))}
                  {busy && (
                    <div className="agent-progress" aria-live="polite">
                      <div className="progress-heading">{status}</div>
                      <div className="stages">
                        {stages.map((s, index) => (
                          <span
                            className={
                              index < currentStageIndex
                                ? "complete"
                                : index === currentStageIndex
                                  ? "active"
                                  : undefined
                            }
                            aria-current={
                              index === currentStageIndex ? "step" : undefined
                            }
                            key={s}
                          >
                            {stageNames[s]}
                          </span>
                        ))}
                      </div>
                      {plan.length > 0 && (
                        <ul>
                          {plan.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
                <div className="chat-composer">
                  {error && (
                    <div className="inline-error" role="alert">
                      {error}
                    </div>
                  )}
                  {version && !busy && (
                    <div className="revision-tools" aria-label="修改建议">
                      {revisionIdeas.map(({ label, prompt }) => (
                        <button
                          type="button"
                          key={label}
                          onClick={() => selectPrompt(prompt, true)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <form
                    className="prompt-box compact"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submit();
                    }}
                  >
                    <textarea
                      ref={composerRef}
                      aria-label="继续描述修改需求"
                      value={input}
                      disabled={busy}
                      onChange={(e) => setInput(e.target.value)}
                      maxLength={4000}
                      placeholder={version ? "想改哪里？" : "描述你想做的应用…"}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                          e.preventDefault();
                          void submit();
                        }
                      }}
                    />
                    <div className="prompt-footer">
                      <span>
                        {busy
                          ? "正在生成"
                          : version
                            ? `基于版本 ${versionNumber + 1}`
                            : "Ctrl / ⌘ + Enter"}
                      </span>
                      {busy ? (
                        <button
                          key="cancel-generation"
                          type="button"
                          className="send-button"
                          onClick={(event) => {
                            event.preventDefault();
                            abortRef.current?.abort();
                          }}
                          aria-label="取消生成"
                        >
                          取消
                        </button>
                      ) : (
                        <button
                          key="send-message"
                          type="submit"
                          className="send-button"
                          disabled={!input.trim()}
                          aria-label={error ? "重试生成" : "发送修改需求"}
                        >
                          {error ? "重试" : "发送"}
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </section>
              <section className="preview-pane" aria-label="应用工作区">
                <div className="preview-toolbar">
                  <div
                    className="tabs"
                    role="tablist"
                    aria-label="工作区视图"
                    onKeyDown={(event) => {
                      const index = editorTabs.findIndex(
                        ({ id }) => id === tab,
                      );
                      const next = {
                        ArrowLeft: (index + 2) % 3,
                        ArrowRight: (index + 1) % 3,
                        Home: 0,
                        End: 2,
                      }[event.key];
                      if (next === undefined) return;
                      event.preventDefault();
                      setCompareOnOpen(false);
                      setTab(editorTabs[next].id);
                      event.currentTarget
                        .querySelectorAll("button")
                        [next]?.focus();
                    }}
                  >
                    {editorTabs.map(({ id, label }) => (
                      <button
                        key={id}
                        id={`editor-tab-${id}`}
                        role="tab"
                        aria-selected={tab === id}
                        aria-controls="editor-tab-panel"
                        tabIndex={tab === id ? 0 : -1}
                        onClick={() => {
                          setCompareOnOpen(false);
                          setTab(id);
                        }}
                      >
                        {label}
                        {id === "history" && (
                          <small>{activeProject.versions.length}</small>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="preview-actions">
                    <button
                      className="text-button"
                      title="导出项目 JSON"
                      onClick={() =>
                        download(
                          `${activeProject.name}.json`,
                          JSON.stringify(activeProject, null, 2),
                          "application/json",
                        )
                      }
                    >
                      备份项目
                    </button>
                    <button
                      className="export-button"
                      disabled={!version}
                      onClick={() =>
                        version &&
                        download(
                          "index.html",
                          version.code,
                          "text/html;charset=utf-8",
                        )
                      }
                    >
                      导出网页
                    </button>
                    <button
                      className="primary-button share-button"
                      type="button"
                      disabled={!version}
                      onClick={() => setShareOpen(true)}
                    >
                      分享应用
                    </button>
                  </div>
                </div>
                <div
                  className="editor-tab-panel"
                  id="editor-tab-panel"
                  role="tabpanel"
                  aria-labelledby={`editor-tab-${tab}`}
                >
                  {tab === "preview" && (
                    <>
                      <div className="browser-bar">
                        <div className="address-bar">
                          {version ? `版本 ${versionNumber + 1}` : "等待生成"}
                          {version && comparisonVersion && (
                            <button
                              className="quick-compare"
                              type="button"
                              title={previousVersion ? `对照版本 ${previousVersionNumber + 1}` : undefined}
                              onClick={() => {
                                setCompareOnOpen(true);
                                setTab("history");
                                document
                                  .getElementById("editor-tab-history")
                                  ?.focus();
                              }}
                            >
                              {previousVersion ? "对照上一版" : "对照版本"}
                            </button>
                          )}
                        </div>
                        <div className="viewport-controls">
                          <button
                            className={`text-button ${!mobile ? "active" : ""}`}
                            aria-label="桌面预览"
                            aria-pressed={!mobile}
                            onClick={() => setMobile(false)}
                          >
                            桌面
                          </button>
                          <button
                            className={`text-button ${mobile ? "active" : ""}`}
                            aria-label="手机预览"
                            aria-pressed={mobile}
                            onClick={() => setMobile(true)}
                          >
                            手机
                          </button>
                          <button
                            className="text-button"
                            aria-label="刷新预览"
                            disabled={!version}
                            onClick={() => setReload((r) => r + 1)}
                          >
                            刷新
                          </button>
                        </div>
                      </div>
                      {version && (
                        <section className="version-note" aria-labelledby="version-note-title">
                          <div className="version-note-copy">
                            <h2 id="version-note-title">本次改动</h2>
                            <p>{changeDescription}</p>
                            {version.summary?.tryIt && (
                              <p className="version-note-tip">{version.summary.tryIt}</p>
                            )}
                          </div>
                          {showExampleTrial && (
                            <button
                              className="secondary-button"
                              type="button"
                              disabled={busy}
                              onClick={tryExampleRevision}
                            >
                              试着改一次
                            </button>
                          )}
                        </section>
                      )}
                      {runtimeError && (
                        <div className="runtime-error" role="alert">
                          预览运行出错 · {runtimeError}
                          <button
                            disabled={busy || !config?.ready}
                            onClick={() =>
                              void submit(
                                `请修复以下运行错误，保留现有功能：${runtimeError}`,
                              )
                            }
                          >
                            让 AI 修复
                          </button>
                        </div>
                      )}
                      <div
                        className={`preview-surface ${mobile ? "mobile-preview" : ""}`}
                      >
                        {version ? (
                          <iframe
                            ref={frameRef}
                            title="生成应用预览"
                            sandbox="allow-scripts allow-forms"
                            srcDoc={preview.html}
                          />
                        ) : (
                          <div className="empty-preview">
                            <h2>{busy ? "正在生成应用" : "暂时没有预览"}</h2>
                            <p>
                              {busy
                                ? "生成完成后，应用会显示在这里。"
                                : "发送需求后即可打开预览。"}
                            </p>
                          </div>
                        )}
                      </div>
                      <div className="preview-status">
                        <span>{version ? "可以直接操作预览" : "等待生成"}</span>
                        <span>{mobile ? "手机预览 · 最大 390px" : "自适应桌面"}</span>
                      </div>
                    </>
                  )}
                  {tab === "code" && (
                    <div className="code-panel">
                      <div className="code-filename">
                        index.html
                        <span>
                          {version
                            ? `${version.code.split("\n").length} 行`
                            : "暂无代码"}
                        </span>
                        {version && (
                          <button
                            className="code-copy"
                            type="button"
                            onClick={() => void copyCode(version.code)}
                          >
                            复制代码
                          </button>
                        )}
                      </div>
                      {copyStatus && (
                        <div className="copy-status" role="status">
                          {copyStatus}
                        </div>
                      )}
                      <pre>
                        <code>
                          {version?.code ??
                            "生成完成后，完整网页代码会显示在这里。"}
                        </code>
                      </pre>
                    </div>
                  )}
                  {tab === "history" && (
                    <VersionHistory
                      key={activeId}
                      versions={activeProject.versions}
                      activeVersionId={activeProject.activeVersionId}
                      initialCompareId={
                        compareOnOpen ? comparisonVersion?.id : undefined
                      }
                      busy={busy}
                      onRestore={(id) => {
                        patchProject(activeId, (p) => ({
                          ...p,
                          activeVersionId: id,
                        }));
                        setTab("preview");
                        document.getElementById("editor-tab-preview")?.focus();
                      }}
                    />
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
      {shareOpen && activeProject && version && (
        <ShareDialog
          name={activeProject.name}
          versionNumber={versionNumber + 1}
          code={version.code}
          data={activeProject.appData}
          onClose={() => setShareOpen(false)}
        />
      )}
      {configOpen && (
        <div className="modal-backdrop" onClick={() => setConfigOpen(false)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="model-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close text-button"
              autoFocus
              aria-label="关闭模型设置"
              onClick={() => setConfigOpen(false)}
            >
              关闭
            </button>
            <h2 id="model-title">模型设置</h2>
            <p>
              {config?.ready
                ? `当前使用 ${config.model} 生成应用。`
                : "当前没有可用的模型配置。仍可打开示例项目。"}
            </p>
            {!config?.ready && (
              <>
                <div className="config-fields">
                  <label>
                    服务地址<code>MODEL_BASE_URL</code>
                  </label>
                  <label>
                    模型名称<code>MODEL_NAME</code>
                  </label>
                  <label>
                    API 密钥<code>MODEL_API_KEY</code>
                  </label>
                </div>
                <p className="modal-help">在服务端设置上述变量后重启服务。</p>
              </>
            )}
            <div className="modal-actions">
              <button
                className="secondary-button"
                onClick={() => {
                  void refreshConfig();
                }}
              >
                刷新配置状态
              </button>
              <button
                className="primary-button"
                onClick={() => {
                  setConfigOpen(false);
                  if (!config?.ready && !busy) openSample();
                }}
              >
                {config?.ready ? "完成" : "打开示例"}
              </button>
            </div>
            <span className="config-status" role="status">
              {config
                ? config.ready
                  ? "服务端密钥已配置"
                  : "服务端尚未配置密钥"
                : "暂时无法读取服务配置"}
            </span>
          </section>
        </div>
      )}
      {deleteId && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
          >
            <h2 id="delete-title">删除这个项目？</h2>
            <p>项目对话、版本与应用数据将从当前浏览器中移除。</p>
            <div className="modal-actions">
              <button
                className="secondary-button"
                autoFocus
                onClick={() => setDeleteId("")}
              >
                取消
              </button>
              <button
                className="danger-button"
                onClick={() => {
                  setProjects((current) =>
                    current.filter((p) => p.id !== deleteId),
                  );
                  if (activeId === deleteId) choose("");
                  setDeleteId("");
                }}
              >
                删除项目
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
