import type { RefObject } from "react";
import "./welcome.css";

const prompts = [
  {
    title: "读书清单",
    text: "做一个读书清单。可以添加书名和作者，标记想读、在读或已读，支持筛选并记住阅读进度。",
  },
  {
    title: "随手便签",
    text: "做一个可以搜索的便签板。支持新增、编辑和删除便签，刷新后保留内容。",
  },
  {
    title: "番茄时钟",
    text: "做一个番茄钟。可以设置专注和休息时长，支持开始、暂停和重置，记住上次设置。",
  },
];

type WelcomeProps = {
  input: string;
  loaded: boolean;
  composerRef: RefObject<HTMLTextAreaElement | null>;
  onInput: (value: string) => void;
  onPrompt: (prompt: string) => void;
  onSubmit: () => void;
  onSample: (view: "preview" | "history") => void;
};

export default function Welcome({
  input,
  loaded,
  composerRef,
  onInput,
  onPrompt,
  onSubmit,
  onSample,
}: WelcomeProps) {
  return (
    <div className="welcome">
      <div className="welcome-inner">
        <section className="welcome-hero" aria-labelledby="welcome-title">
          <h1 id="welcome-title">
            你想做<span>什么应用？</span>
          </h1>
          <p className="welcome-description">
            用一句话描述你的想法，生成可以直接试用的网页应用。
          </p>
          <form
            className="prompt-box"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <textarea
              ref={composerRef}
              aria-label="描述你的应用需求"
              value={input}
              onChange={(event) => onInput(event.target.value)}
              placeholder="例如，做一个便签板，可以按标题搜索，刷新后保留内容。"
              maxLength={4000}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  (event.metaKey || event.ctrlKey) &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  onSubmit();
                }
              }}
            />
            <div className="prompt-footer">
              <span className="welcome-shortcut">Ctrl / ⌘ + Enter</span>
              <button
                type="submit"
                className="send-button"
                disabled={!input.trim() || !loaded}
              >
                生成应用
              </button>
            </div>
          </form>
          <div className="welcome-suggestions" role="group" aria-label="示例需求">
            <span>从这里开始</span>
            {prompts.map(({ title, text }) => (
              <button
                key={title}
                type="button"
                onClick={() => onPrompt(text)}
                disabled={!loaded}
              >
                {title}
              </button>
            ))}
          </div>
        </section>

        <section className="sample-showcase" aria-labelledby="sample-title">
          <div className="sample-guide">
            <p className="sample-label">可试用示例</p>
            <h2 id="sample-title">读书清单</h2>
            <p className="sample-description">
              添加一本书，试试按书名或作者搜索，再对照加入搜索前后的两个版本。
            </p>
            <div className="sample-actions">
              <button
                type="button"
                onClick={() => onSample("preview")}
                disabled={!loaded}
              >
                打开示例
              </button>
              <button
                type="button"
                onClick={() => onSample("history")}
                disabled={!loaded}
              >
                对照版本
              </button>
            </div>
          </div>

          <div className="sample-stage" aria-hidden="true">
            <div className="sample-window">
              <div className="sample-window-bar">
                <span>应用预览</span>
                <span>版本 2</span>
              </div>
              <div className="sample-window-body">
                <div className="sample-window-title">
                  <strong>读书清单</strong>
                  <span>添加书籍</span>
                </div>
                <div className="sample-window-search">搜索书名或作者</div>
                <div className="sample-window-row">
                  <span>长日将尽</span>
                  <span>在读</span>
                </div>
                <div className="sample-window-row">
                  <span>始于极限</span>
                  <span>想读</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
