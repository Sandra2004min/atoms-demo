"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  Code2,
  Download,
  FileCode2,
  FolderOpen,
  History,
  Layers3,
  Loader2,
  Menu,
  MessageSquare,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  newProject,
  type AgentEvent,
  type Project,
  type Version,
} from "@/lib/types";
import { loadWorkspace, saveWorkspace } from "@/lib/storage";
import { previewDocument } from "@/lib/preview";
import { SAMPLE_CODE } from "@/lib/sample";

const prompts = [
  {
    icon: "◷",
    title: "专注待办",
    text: "做一个清爽的待办清单，可以新增、完成、删除任务，支持按状态筛选并保存数据。",
  },
  {
    icon: "▦",
    title: "灵感便签",
    text: "做一个彩色便签墙，可以创建、编辑、删除便签，支持搜索并保存内容。",
  },
  {
    icon: "◴",
    title: "番茄时钟",
    text: "做一个精致的番茄钟，支持开始、暂停、重置，能设置专注和休息时长。",
  },
];
const stages = ["plan", "build", "check"] as const;
const stageNames = { plan: "需求分析", build: "编写代码", check: "结果校验" };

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
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState<string[]>([]);
  const [tab, setTab] = useState<"preview" | "code" | "history">("preview");
  const [mobile, setMobile] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [reload, setReload] = useState(0);
  const [runtimeError, setRuntimeError] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const messagesEnd = useRef<HTMLDivElement>(null);
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const activeProject = projects.find((p) => p.id === activeId);
  const version = activeProject?.versions.find(
    (v) => v.id === activeProject.activeVersionId,
  );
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
      setProjects(saved.projects);
      setActiveId(
        saved.projects.some((p) => p.id === saved.activeId)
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
    messagesEnd.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeProject?.messages.length, status, plan]);
  useEffect(() => {
    setRuntimeError("");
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
  function choose(id: string) {
    if (busy) return;
    setActiveId(id);
    setError("");
    setInput("");
    setSidebar(false);
  }
  function createProject() {
    if (busy) return;
    choose("");
    setTab("preview");
  }
  function patchProject(id: string, update: (project: Project) => Project) {
    setProjects((current) => current.map((p) => (p.id === id ? update(p) : p)));
  }
  function openSample() {
    const project = newProject("轻松待办 · 示例");
    const sample: Version = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      code: SAMPLE_CODE,
      prompt: "内置离线示例",
      plan: ["新增与删除任务", "完成状态与筛选", "浏览器数据持久化"],
    };
    project.versions = [sample];
    project.activeVersionId = sample.id;
    project.messages = [
      {
        id: crypto.randomUUID(),
        role: "assistant",
        text: "已打开内置待办示例。可以操作预览、查看代码或导出网页。连接模型后，可继续描述修改需求。",
      },
    ];
    setProjects((current) => [project, ...current]);
    choose(project.id);
    setTab("preview");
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
    setStatus("正在连接需求分析智能体");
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
                text: `已完成第 ${p.versions.length + 1} 个版本。\n${event.plan.map((item) => `• ${item}`).join("\n")}\n\n可以在右侧操作应用，或继续告诉我想调整的地方。`,
              },
            ],
          }));
          setTab("preview");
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
        ? "生成已取消，可以修改需求后重新尝试。"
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
        <a className="brand" href="/" aria-label="Atoms Demo 首页">
          <Layers3 size={25} />
          <span>
            atoms<small>demo</small>
          </span>
        </a>
        <button
          className="new-project"
          onClick={createProject}
          disabled={busy || !loaded}
        >
          <Plus size={18} />
          新建项目
        </button>
        <div className="sidebar-label">
          工作空间 <span>{projects.length}</span>
        </div>
        <nav className="projects" aria-label="项目列表">
          {projects.length === 0 && (
            <p className="no-projects">你的想法，会在这里生长。</p>
          )}
          {projects.map((p) => (
            <div
              className={`project-item ${p.id === activeId ? "selected" : ""}`}
              key={p.id}
            >
              <button disabled={busy} onClick={() => choose(p.id)}>
                <FolderOpen size={16} />
                <span>{p.name}</span>
              </button>
              <button
                disabled={busy}
                className="delete-project"
                aria-label={`删除 ${p.name}`}
                onClick={() => setDeleteId(p.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <p>
            <span className="dot" />
            项目保存在当前浏览器
          </p>
          <div className="profile">
            <span className="avatar">S</span>
            <div>
              Sandra 的工作空间<small>Atoms Demo</small>
            </div>
          </div>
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
              className="icon-button menu-button"
              aria-label="打开项目列表"
              onClick={() => setSidebar(true)}
            >
              <Menu size={19} />
            </button>
            <span>工作空间</span>
            <span className="slash">/</span>
            <strong>{activeProject?.name ?? "新建项目"}</strong>
          </div>
          <div className="top-actions">
            <button
              className="model-button"
              onClick={() => {
                void refreshConfig();
                setConfigOpen(true);
              }}
            >
              <span className={`dot ${config?.ready ? "connected" : ""}`} />
              {config?.ready ? config.model : "连接模型"}
              <ChevronDown size={14} />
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
          <section className="welcome">
            <div className="welcome-content">
              <div className="welcome-symbol">
                <Sparkles size={30} />
              </div>
              <p className="eyebrow">YOUR NEXT IDEA STARTS HERE</p>
              <h1>把想法，变成可以使用的应用。</h1>
              <p className="welcome-description">
                描述你想做什么，AI 帮你构建。
                <br />
                从第一行代码，到可以点击的作品。
              </p>
              <form
                className="prompt-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <textarea
                  aria-label="描述你的应用需求"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="例如，帮我做一个记录每日阅读的打卡应用…"
                  maxLength={4000}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                />
                <div className="prompt-footer">
                  <span>
                    <Sparkles size={14} />
                    描述想法，剩下的交给 AI
                  </span>
                  <button
                    className="send-button"
                    disabled={!input.trim() || !loaded}
                    aria-label="开始构建"
                  >
                    <ArrowUp size={20} />
                  </button>
                </div>
              </form>
              <p className="suggestions-label">从一个小想法开始</p>
              <div className="suggestions">
                {prompts.map((p) => (
                  <button key={p.title} onClick={() => setInput(p.text)}>
                    <span>{p.icon}</span>
                    {p.title}
                    <Plus size={14} />
                  </button>
                ))}
              </div>
              <button
                className="sample-link"
                onClick={openSample}
                disabled={!loaded}
              >
                先体验一个可交互示例 <span>轻松待办</span>
              </button>
            </div>
            <div className="welcome-footnote">
              <Code2 size={15} />
              真实代码 · 即时预览 · 持续迭代
            </div>
          </section>
        ) : (
          <div className="editor-layout">
            <section className="chat-pane" aria-label="与智能体对话">
              <div className="pane-heading">
                <MessageSquare size={16} />
                构建对话<span>AI WORKSPACE</span>
              </div>
              <div className="messages">
                <div className="conversation-start">
                  <span className="agent-avatar">
                    <Sparkles size={18} />
                  </span>
                  <div>
                    <strong>一起把想法做出来</strong>
                    <p>我会梳理需求、编写代码，并把应用呈现在右侧。</p>
                  </div>
                </div>
                {activeProject.messages.map((message) => (
                  <div key={message.id} className={`message ${message.role}`}>
                    {message.role === "assistant" && (
                      <Sparkles className="mini-agent" size={14} />
                    )}
                    <div className="message-text">{message.text}</div>
                  </div>
                ))}
                {busy && (
                  <div className="agent-progress" aria-live="polite">
                    <div className="progress-heading">
                      <Loader2 size={15} className="spin" />
                      {status}
                    </div>
                    <div className="stages">
                      {stages.map((s, index) => (
                        <span
                          className={
                            index <= stages.indexOf(stage) ? "active" : ""
                          }
                          key={s}
                        >
                          {index < stages.indexOf(stage) ? (
                            <Check size={12} />
                          ) : (
                            <span className="dot" />
                          )}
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
                <div ref={messagesEnd} />
              </div>
              <div className="chat-composer">
                {error && (
                  <div className="inline-error" role="alert">
                    {error}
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
                    aria-label="继续描述修改需求"
                    value={input}
                    disabled={busy}
                    onChange={(e) => setInput(e.target.value)}
                    maxLength={4000}
                    placeholder={
                      version
                        ? "继续描述，调整你的应用…"
                        : "描述你想构建的应用…"
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        void submit();
                      }
                    }}
                  />
                  <div className="prompt-footer">
                    <span>
                      {busy ? "正在构建你的想法" : "Ctrl / ⌘ + Enter 发送"}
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
                        <Square size={14} />
                      </button>
                    ) : (
                      <button
                        key="send-message"
                        type="submit"
                        className="send-button"
                        disabled={!input.trim()}
                        aria-label={error ? "重试生成" : "发送修改需求"}
                      >
                        <ArrowUp size={18} />
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </section>
            <section className="preview-pane" aria-label="应用工作区">
              <div className="preview-toolbar">
                <div className="tabs" role="tablist" aria-label="工作区视图">
                  {(
                    [
                      { id: "preview", label: "预览", Icon: Monitor },
                      { id: "code", label: "代码", Icon: Code2 },
                      { id: "history", label: "版本", Icon: History },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      role="tab"
                      aria-selected={tab === id}
                      onClick={() => setTab(id)}
                    >
                      <Icon size={15} />
                      {label}
                      {id === "history" && (
                        <small>{activeProject.versions.length}</small>
                      )}
                    </button>
                  ))}
                </div>
                <div className="preview-actions">
                  <button
                    className="icon-button"
                    aria-label="导出项目 JSON"
                    title="导出项目 JSON"
                    onClick={() =>
                      download(
                        `${activeProject.name}.json`,
                        JSON.stringify(activeProject, null, 2),
                        "application/json",
                      )
                    }
                  >
                    <Download size={16} />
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
                    <FileCode2 size={15} />
                    导出网页
                  </button>
                </div>
              </div>
              {tab === "preview" && (
                <>
                  <div className="browser-bar">
                    <div className="browser-lights">
                      <i />
                      <i />
                      <i />
                    </div>
                    <div className="address-bar">
                      <span className="dot" />
                      {version
                        ? `${activeProject.name} / v${activeProject.versions.findIndex((v) => v.id === version.id) + 1}`
                        : "等待构建"}
                    </div>
                    <div className="viewport-controls">
                      <button
                        className={`icon-button ${!mobile ? "active" : ""}`}
                        aria-label="桌面预览"
                        aria-pressed={!mobile}
                        onClick={() => setMobile(false)}
                      >
                        <Monitor size={16} />
                      </button>
                      <button
                        className={`icon-button ${mobile ? "active" : ""}`}
                        aria-label="手机预览"
                        aria-pressed={mobile}
                        onClick={() => setMobile(true)}
                      >
                        <Smartphone size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label="刷新预览"
                        disabled={!version}
                        onClick={() => setReload((r) => r + 1)}
                      >
                        <RefreshCw size={15} />
                      </button>
                    </div>
                  </div>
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
                        <Layers3 size={45} />
                        <h2>
                          {busy ? "你的应用正在成形" : "这里是想法实现的地方"}
                        </h2>
                        <p>
                          {busy
                            ? "完成生成后，就可以直接操作预览。"
                            : "在左侧描述需求，开始构建第一个版本。"}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="preview-status">
                    <span>
                      <span className={`dot ${version ? "connected" : ""}`} />
                      {version ? "隔离预览已就绪" : "等待生成"}
                    </span>
                    <span>{mobile ? "移动端 · 390px" : "自适应桌面"}</span>
                  </div>
                </>
              )}
              {tab === "code" && (
                <div className="code-panel">
                  <div className="code-filename">
                    <FileCode2 size={15} />
                    index.html
                    <span>
                      {version
                        ? `${version.code.split("\n").length} 行`
                        : "暂无代码"}
                    </span>
                  </div>
                  <pre>
                    <code>
                      {version?.code ??
                        "生成完成后，完整网页代码会显示在这里。"}
                    </code>
                  </pre>
                </div>
              )}
              {tab === "history" && (
                <div className="history-panel">
                  <h2>每一次迭代，都有迹可循。</h2>
                  <p>切换版本后，后续修改会基于选中的代码继续。</p>
                  {activeProject.versions.length === 0 && (
                    <p>第一个版本将在生成完成后出现。</p>
                  )}
                  {[...activeProject.versions].reverse().map((v, i) => (
                    <article className="version-card" key={v.id}>
                      <div>
                        <strong>
                          版本 {activeProject.versions.length - i}
                        </strong>
                        <time>
                          {new Date(v.createdAt).toLocaleString("zh-CN", {
                            hour12: false,
                          })}
                        </time>
                      </div>
                      <p>{v.prompt}</p>
                      <ul>
                        {v.plan.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ul>
                      <button
                        disabled={
                          busy || v.id === activeProject.activeVersionId
                        }
                        onClick={() => {
                          patchProject(activeId, (p) => ({
                            ...p,
                            activeVersionId: v.id,
                          }));
                          setTab("preview");
                        }}
                      >
                        {v.id === activeProject.activeVersionId ? (
                          <>
                            <Check size={14} />
                            当前版本
                          </>
                        ) : (
                          "恢复此版本"
                        )}
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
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
              className="modal-close icon-button"
              autoFocus
              aria-label="关闭模型设置"
              onClick={() => setConfigOpen(false)}
            >
              <X size={19} />
            </button>
            <span className="modal-symbol">
              <Sparkles size={24} />
            </span>
            <h2 id="model-title">连接你的 AI 能力</h2>
            <p>
              {config?.ready
                ? `已配置 ${config.model}，现在可以开始构建。`
                : "在服务端配置 OpenAI 兼容的模型 API，即可开始真实生成。"}
            </p>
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
            <p className="modal-help">
              本地开发时，在 web/.dev.vars
              中填写配置并重启服务。线上在托管平台设置相同环境变量。密钥仅由服务端读取。
            </p>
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
                {config?.ready ? "开始构建" : "体验离线示例"}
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
